import { createHmac, timingSafeEqual } from 'node:crypto';
import { claveDeSalida } from './avisos.js';
import { EN_CAMINO, LIBROS, libroConLey, libroDe } from './catalogo.js';
import { correoDeSalida } from './correo.js';
import { diaDe, listaDeDias, resumenDeEspera, ventasDe, visitasYClics } from './metricas.js';
import { MOTIVOS, decidirOpinion, opinionesDelPanel } from './opiniones.js';
import { baseDe, json } from './rutas.js';
import { claveBuena, cookieDeSesion, cookieFuera, dentro, panelListo } from './sesion-panel.js';

const PRIVADO = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' };
const no = (error, estado) => json({ error }, estado, PRIVADO);
const DIAS = [1, 7, 30, 90], POR_TANDA = 40;

/** GET /api/panel?dias=7. Si una fuente falla, las demás se enseñan igual y se dice cuál falta. */
export const verPanel = (d) => async (peticion) => {
  const { env, stripe, consultarMetricas, leerAvisos } = d;
  if (!dentro(peticion, env)) return no('Entra con tu clave.', 401);
  const pedidos = Number(new URL(peticion.url).searchParams.get('dias')), ahora = Date.now(), dias = listaDeDias(DIAS.includes(pedidos) ? pedidos : 7, ahora);
  const leer = async (nombre, f) => { try { return await f(); } catch (e) { console.error('panel', nombre, e?.message ?? e); return null; } };
  const [web, ventas, espera, opiniones] = await Promise.all([
    leer('visitas', () => visitasYClics({ consultar: consultarMetricas, env, dias, ahora })),
    leer('ventas', () => ventasDe({ stripe: stripe(), env, dias })),
    leer('espera', async () => resumenDeEspera(await leerAvisos({ copia: true }), EN_CAMINO, await leer('avisadas', () => leerAvisadas(d)))),
    leer('opiniones', () => opinionesDelPanel(d)),
  ]);
  return json({
    leido: new Date(ahora).toISOString(), dias, web, ventas, espera, opiniones, motivos: MOTIVOS,
    libros: Object.values(LIBROS).map((l) => ({ slug: l.slug, titulo: l.titulo, precio: l.precio, desde: diaDe(Date.parse(l.aLaVentaDesde)) })),
  }, 200, PRIVADO);
};

/** POST /api/panel: entrar, salir o avisar a quien espera una ley que ya está a la venta. */
export const ordenPanel = (d) => async (peticion) => {
  const { env } = d, sitio = peticion.headers.get('sec-fetch-site');
  if (sitio && sitio !== 'same-origin') return no('Petición no válida.', 403);
  if (!/^application\/json\b/i.test(peticion.headers.get('content-type') ?? '')) return no('Petición no válida.', 415);
  let datos;
  try { datos = await peticion.json(); } catch { return no('Petición no válida.', 400); }
  if (datos?.orden === 'entrar') {
    if (!panelListo(env)) return no('El panel no tiene clave puesta en Vercel.', 503);
    return claveBuena(datos.clave, env) ? json({ dentro: true }, 200, { ...PRIVADO, 'Set-Cookie': cookieDeSesion(env) }) : no('Esa clave no es.', 401);
  }
  if (!dentro(peticion, env)) return no('Entra con tu clave.', 401);
  if (datos?.orden === 'salir') return json({ dentro: false }, 200, { ...PRIVADO, 'Set-Cookie': cookieFuera() });
  if (datos?.orden === 'avisar') return avisarSalida(d, datos.ley, baseDe(env, peticion));
  if (datos?.orden === 'opinion') return decidirOpinion(d, datos);
  return no('Petición no válida.', 400);
};

// A cuántas personas se ha avisado de cada ley y cuándo. Solo números: el correo se borra al avisar.
const AVISADAS = 'avisadas/';
const leerAvisadas = async ({ listarJson }) => Object.fromEntries((await listarJson(AVISADAS)).map(({ archivo, datos }) => [archivo.slice(AVISADAS.length, -5), datos]));
/** Los correos ya han salido: si esto falla, se apunta en el registro y no se repite ningún envío. */
async function anotarAvisadas({ leerJson, crearJson, guardarDeNuevo }, ley, cuantas) {
  const archivo = `${AVISADAS}${ley}.json`;
  for (let intento = 1; cuantas && intento <= 3; intento++) {
    try {
      const antes = await leerJson(archivo), datos = { personas: (antes?.datos.personas ?? 0) + cuantas, ultimo: new Date().toISOString() };
      if (antes) await guardarDeNuevo(archivo, datos, antes.version); else if (!await crearJson(archivo, datos)) continue;
      return;
    } catch (e) { console.error('avisadas', e?.message ?? e); }
  }
}

/** Un correo por persona. Al salir, esa ley se quita de su aviso, y si no esperaba otra se borra su correo. */
async function avisarSalida(d, ley, base) {
  const { env, leerAvisos, leerAviso, guardarDeNuevo, borrarAvisos, enviarCorreo, esperar } = d;
  const libro = libroDe(ley), limite = Date.now() + 40000;
  if (!libro) return no('Esa ley todavía no está a la venta.', 400);
  const espera = (a) => a?.leyes.some((l) => libroConLey(l) === ley);
  const quitar = async ({ archivo, version, ...a }) => {
    const leyes = a.leyes.filter((l) => libroConLey(l) !== ley);
    if (leyes.length) await guardarDeNuevo(archivo, { ...a, leyes }, version); else await borrarAvisos([archivo]);
  };
  let enviados = 0, quitados = 0, fallidos = 0, bajas = 0, lleno = false;
  try {
    const personas = new Map();
    for (const a of await leerAvisos()) if (espera(a)) personas.set(a.correo, [...(personas.get(a.correo) ?? []), a.archivo]);
    // Sin orden fijo: unas direcciones que fallen siempre no dejan sin aviso a las de detrás.
    for (const [para, archivos] of [...personas].map((p) => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map((x) => x[1])) {
      if (enviados >= POR_TANDA || Date.now() > limite) break;
      if (enviados + fallidos) await esperar(600); // Resend limita los envíos por segundo
      // Se vuelve a mirar justo antes: puede haberse dado de baja mientras salían los demás.
      const avisos = [];
      for (const archivo of archivos) { const a = await leerAviso(archivo); if (espera(a)) avisos.push(a); }
      if (!avisos.length) { bajas++; continue; }
      // Queda un solo aviso con esta ley, y se quita después de enviar: si algo falla, sigue en la lista y no recibe dos correos.
      const suyo = avisos.find((a) => a.leyes.length > 1) ?? avisos[0], codigo = codigoDeBaja(personaDe(para, env), env);
      for (const a of avisos) if (a !== suyo) await quitar(a);
      try {
        await enviarCorreo({ para, ...correoDeSalida({ libro, base, codigo }), clave: claveDeSalida(para, ley, env), cabeceras: { 'List-Unsubscribe': `<${base}/api/baja?a=${codigo}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }, env);
      } catch (e) {
        fallidos++; console.error('salida', e?.message ?? e);
        if (e?.estado === 429) { lleno = true; break; } // Sin cupo: se para, para no dejar sin correo a quien compra
        continue;
      }
      enviados++;
      try { await quitar(suyo); } catch (e) { if (await leerAviso(suyo.archivo)) throw e; } // Se dio de baja mientras salía
      quitados++; // Quien sigue en la lista no cuenta como avisado: al repetir se contaría dos veces
    }
    await anotarAvisadas(d, ley, quitados);
    return json({ enviados, fallidos, quedan: personas.size - enviados - bajas, lleno }, 200, PRIVADO);
  } catch (e) {
    console.error('salida', e?.message ?? e);
    await anotarAvisadas(d, ley, quitados);
    return no(`Se ha parado a medias. Correos enviados: ${enviados}. Recarga antes de repetir.`, 502);
  }
}

/** Quién es, sin decir su correo: sirve aunque sus avisos cambien o se borren después. */
const personaDe = (correo, env) => createHmac('sha256', env.SECRETO_ENLACES).update(JSON.stringify(['persona', correo])).digest('hex').slice(0, 40);
/** Lo que lleva el enlace de baja: la persona y su firma. En los correos de antes del 30-12-2026, un aviso y su firma. Un código inventado se rechaza sin tocar el almacén. */
export const codigoDeBaja = (id, env) => { if (!env.SECRETO_ENLACES) throw new Error('falta SECRETO_ENLACES'); return id + createHmac('sha256', env.SECRETO_ENLACES).update(JSON.stringify(['baja', id])).digest('hex').slice(0, 24); };

/** POST /api/baja?a=…: borra todos los avisos de esa persona. El código no dice de quién es. */
export const baja = ({ env, leerAvisos, leerAviso, borrarAvisos }) => async (peticion) => {
  const codigo = new URL(peticion.url).searchParams.get('a') ?? '';
  try {
    if (!/^[0-9a-f]{64}$/.test(codigo) || !timingSafeEqual(Buffer.from(codigo), Buffer.from(codigoDeBaja(codigo.slice(0, 40), env)))) return no('Ese enlace no está completo. Escríbeme y te borro.', 400);
    const quien = codigo.slice(0, 40), antiguo = await leerAviso(`avisos/${quien}.json`);
    const suyos = (await leerAvisos()).filter((a) => (antiguo && a.correo === antiguo.correo) || personaDe(a.correo, env) === quien);
    if (!suyos.length) return json({ borrado: false, error: 'Este enlace ya no tiene ningún correo guardado. Si te has vuelto a apuntar, escríbeme y te borro.' }, 200, PRIVADO);
    await borrarAvisos(suyos.map((a) => a.archivo));
    return json({ borrado: true }, 200, PRIVADO);
  } catch (e) {
    console.error('baja', e?.message ?? e);
    return no('No he podido borrarlo. Prueba otra vez en un momento.', 502);
  }
};
