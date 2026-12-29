import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { claveDe } from './acceso.js';
import { claveDeSalida, limpiarCorreo } from './avisos.js';
import { estadoBoeDelPanel, vigilarBoe } from './boe.js';
import { EN_CAMINO, LIBROS, libroConLey, libroDe } from './catalogo.js';
import { correoDeActualizacion, correoDeSalida, limpiarEnlaceBoe } from './correo.js';
import { diaDe, listaDeDias, resumenDeEspera, ventasDe, visitasYClics } from './metricas.js';
import { MOTIVOS, decidirOpinion, opinionesDelPanel } from './opiniones.js';
import { juzgar } from './pedido.js';
import { baseDe, json } from './rutas.js';
import { claveBuena, cookieDeSesion, cookieFuera, dentro, panelListo } from './sesion-panel.js';

const PRIVADO = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' };
const no = (error, estado) => json({ error }, estado, PRIVADO);
const DIAS = [1, 7, 30, 90], POR_TANDA = 40;
const ACTUALIZACIONES = 'actualizaciones/';
const BAJAS_ACT = 'bajas-actualizaciones/';
export const VENTANA_ACTUALIZACIONES_MS = 365 * 86400 * 1000;
const ID_ACTUALIZACION = /^[a-z0-9][a-z0-9-]{2,60}$/;

/** GET /api/panel?dias=7. Si una fuente falla, las demás se enseñan igual y se dice cuál falta. */
export const verPanel = (d) => async (peticion) => {
  const { env, stripe, consultarMetricas, leerAvisos } = d;
  if (!dentro(peticion, env)) return no('Entra con tu clave.', 401);
  const pedidos = Number(new URL(peticion.url).searchParams.get('dias')), ahora = (d.ahora ?? Date.now)(), dias = listaDeDias(DIAS.includes(pedidos) ? pedidos : 7, ahora);
  const leer = async (nombre, f) => { try { return await f(); } catch (e) { console.error('panel', nombre, e?.message ?? e); return null; } };
  const [web, ventas, espera, opiniones, actualizaciones, boe] = await Promise.all([
    leer('visitas', () => visitasYClics({ consultar: consultarMetricas, env, dias, ahora })),
    leer('ventas', () => ventasDe({ stripe: stripe(), env, dias })),
    leer('espera', async () => resumenDeEspera(await leerAvisos({ copia: true }), EN_CAMINO, await leer('avisadas', () => leerAvisadas(d)))),
    leer('opiniones', () => opinionesDelPanel(d)),
    leer('actualizaciones', () => leerActualizaciones(d)),
    leer('boe', () => estadoBoeDelPanel(d)),
  ]);
  return json({
    leido: new Date(ahora).toISOString(), dias, web, ventas, espera, opiniones, actualizaciones, boe, motivos: MOTIVOS,
    libros: Object.values(LIBROS).map((l) => ({ slug: l.slug, titulo: l.titulo, precio: l.precio, desde: diaDe(Date.parse(l.aLaVentaDesde)), boe: l.boe ?? [] })),
  }, 200, PRIVADO);
};

/** POST /api/panel: entrar, salir, avisar de salidas, avisar de actualizaciones, comprobar BOE u opiniones. */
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
  if (datos?.orden === 'avisar-actualizacion') return avisarActualizacion(d, datos, baseDe(env, peticion));
  if (datos?.orden === 'comprobar-boe') return comprobarBoe(d, baseDe(env, peticion));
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

/** Resumen de actualizaciones enviadas, sin correos, nombres ni identificadores de compradores. */
async function leerActualizaciones({ listarJson }) {
  return (await listarJson(ACTUALIZACIONES))
    .map(({ datos }) => ({
      id: datos.id,
      slug: datos.slug,
      fecha: datos.fecha,
      donde: datos.donde,
      resumen: datos.resumen,
      enlaceBoe: datos.enlaceBoe || '',
      creado: datos.creado,
      actualizado: datos.actualizado || datos.creado,
      notificados: Array.isArray(datos.notificados) ? datos.notificados.length : 0,
    }))
    .sort((a, b) => String(b.actualizado ?? '').localeCompare(String(a.actualizado ?? '')));
}

/** Comprobación manual del vigilante del BOE desde /panel. */
async function comprobarBoe(d, base) {
  try {
    return json(await vigilarBoe(d, { base }), 200, PRIVADO);
  } catch (e) {
    console.error('panel boe', e?.message ?? e);
    return no('No he podido comprobar el BOE. Prueba otra vez en un momento.', 502);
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

const limpiaLinea = (v, min, max) => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length >= min && s.length <= max ? s : null;
};
const limpiaTexto = (v, min, max) => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').replace(/[ \t]+/g, ' ').trim();
  return s.length >= min && s.length <= max ? s : null;
};

/**
 * Compradores válidos de un libro dentro de la ventana de 1 año (365 días).
 * Cubre compras sueltas y packs, excluye devueltos/disputados/bloqueados/retirados y bajas de actualizaciones,
 * y si una persona compró el mismo libro varias veces conserva la compra válida más reciente.
 */
export async function compradoresDeLibro(d, slug, ahora = (d.ahora ?? Date.now)()) {
  const { env, stripe, listarJson, listarNombres } = d;
  const corte = ahora - VENTANA_ACTUALIZACIONES_MS;
  const desdeSeg = Math.floor(corte / 1000);
  const porCorreo = new Map();

  for await (const s of stripe().checkout.sessions.list({ status: 'complete', created: { gte: desdeSeg }, limit: 100, expand: ['data.payment_intent.latest_charge'] })) {
    if (s.metadata?.tipo !== 'libro') continue;
    const p = juzgar(s, env);
    if (!p.ok) continue;
    const cargo = s.payment_intent?.latest_charge;
    if (!cargo || typeof cargo !== 'object' || typeof cargo.refunded !== 'boolean') continue;
    if (cargo.refunded || cargo.disputed || (cargo.amount_refunded ?? 0) >= s.amount_total) continue;
    if (!p.libros.some((l) => l.slug === slug)) continue;
    if (!(p.fecha >= corte)) continue;
    const correo = limpiarCorreo(s.customer_details?.email ?? '');
    if (!correo) continue;
    const prev = porCorreo.get(correo);
    if (!prev || p.fecha > prev.fecha) {
      porCorreo.set(correo, { correo, personaHash: personaDe(correo, env), pedidoId: p.id, fecha: p.fecha });
    }
  }

  const archivosBajas = listarNombres ? await listarNombres(BAJAS_ACT) : (await listarJson(BAJAS_ACT)).map(({ archivo }) => archivo);
  const bajas = new Set(archivosBajas.map((archivo) => archivo.slice(BAJAS_ACT.length, -5)));
  return [...porCorreo.values()].filter((c) => !bajas.has(c.personaHash));
}

async function guardarActualizacion({ leerJson, crearJson, guardarDeNuevo }, archivo, baseDatos, nuevosHashes, ahoraIso) {
  for (let intento = 1; intento <= 3; intento++) {
    const antes = await leerJson(archivo);
    const ya = Array.isArray(antes?.datos?.notificados) ? antes.datos.notificados : [];
    const merged = [...new Set([...ya, ...nuevosHashes])];
    const datos = { ...baseDatos, creado: antes?.datos?.creado ?? baseDatos.creado, actualizado: ahoraIso, notificados: merged };
    try {
      if (antes) await guardarDeNuevo(archivo, datos, antes.version);
      else if (!(await crearJson(archivo, datos))) continue;
      return merged.length;
    } catch (e) {
      if (intento === 3) throw e;
    }
  }
  return nuevosHashes.length;
}

/** Envía avisos de actualización a compradores válidos de un libro en los últimos 365 días, por tandas e idempotente. */
async function avisarActualizacion(d, datos, base) {
  const { env, leerJson, enviarCorreo, esperar } = d;
  const ahora = (d.ahora ?? Date.now)(), ahoraIso = new Date(ahora).toISOString();
  const libro = libroDe(datos?.slug);
  if (!libro) return no('Ese libro no está a la venta.', 400);
  const fecha = limpiaLinea(datos?.fecha, 3, 40);
  if (!fecha) return no('Indica la fecha de la actualización.', 400);
  const donde = limpiaLinea(datos?.donde, 3, 200);
  if (!donde) return no('Indica exactamente dónde está el cambio (artículo y página).', 400);
  const resumen = limpiaTexto(datos?.resumen, 5, 1200);
  if (!resumen) return no('Escribe un resumen breve del cambio.', 400);
  let enlaceBoe = '';
  if (datos?.enlaceBoe !== undefined && datos?.enlaceBoe !== null && datos?.enlaceBoe !== '') {
    const limpio = limpiarEnlaceBoe(datos.enlaceBoe);
    if (!limpio) return no('El enlace del BOE debe ser una dirección oficial válida de https://www.boe.es/.', 400);
    enlaceBoe = limpio;
  }
  let actualizacionId;
  if (datos?.actualizacionId !== undefined && datos?.actualizacionId !== null && datos?.actualizacionId !== '') {
    if (typeof datos.actualizacionId !== 'string' || !ID_ACTUALIZACION.test(datos.actualizacionId)) return no('Identificador de actualización no válido.', 400);
    actualizacionId = datos.actualizacionId;
  } else {
    const huella = createHash('sha256').update(JSON.stringify([libro.slug, fecha, donde, resumen, enlaceBoe])).digest('hex').slice(0, 8);
    actualizacionId = `${diaDe(ahora)}-${huella}`;
  }

  const archivo = `${ACTUALIZACIONES}${libro.slug}/${actualizacionId}.json`;
  const limite = Date.now() + 40000;
  let enviados = 0, fallidos = 0, bajas = 0, lleno = false;
  const nuevosNotificados = [];
  const metaBase = { id: actualizacionId, slug: libro.slug, fecha, donde, resumen, enlaceBoe, creado: ahoraIso };

  try {
    const antes = await leerJson(archivo);
    const yaSet = new Set(Array.isArray(antes?.datos?.notificados) ? antes.datos.notificados : []);
    const compradores = await compradoresDeLibro(d, libro.slug, ahora);
    const pendientes = compradores.filter((c) => !yaSet.has(c.personaHash));

    for (const c of [...pendientes].map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1])) {
      if (enviados >= POR_TANDA || Date.now() > limite) break;
      if (enviados + fallidos) await esperar(600);
      if (await leerJson(`${BAJAS_ACT}${c.personaHash}.json`)) { bajas++; continue; }
      const clave = claveDe(c.pedidoId, env);
      const codigoBaja = codigoDeBajaActualizacion(c.personaHash, env);
      const correo = correoDeActualizacion({ libro, fecha, donde, resumen, enlaceBoe, base, pedidoId: c.pedidoId, clave, codigoBaja });
      try {
        await enviarCorreo({
          para: c.correo,
          asunto: correo.asunto,
          texto: correo.texto,
          html: correo.html,
          clave: `act-${libro.slug}-${actualizacionId}-${c.personaHash}`,
          cabeceras: correo.cabeceras,
        }, env);
      } catch (e) {
        fallidos++; console.error('actualizacion', e?.message ?? e);
        if (e?.estado === 429) { lleno = true; break; }
        continue;
      }
      enviados++;
      nuevosNotificados.push(c.personaHash);
      yaSet.add(c.personaHash);
    }

    let yaNotificados = yaSet.size;
    if (antes || nuevosNotificados.length || compradores.length === 0) {
      yaNotificados = await guardarActualizacion(d, archivo, metaBase, nuevosNotificados, ahoraIso);
    }
    const quedan = Math.max(0, pendientes.length - enviados - bajas);
    return json({ actualizacionId, slug: libro.slug, enviados, fallidos, quedan, totalElegibles: Math.max(0, compradores.length - bajas), yaNotificados, lleno }, 200, PRIVADO);
  } catch (e) {
    console.error('actualizacion', e?.message ?? e);
    if (nuevosNotificados.length) {
      try { await guardarActualizacion(d, archivo, metaBase, nuevosNotificados, ahoraIso); } catch (g) { console.error('actualizacion guardar', g?.message ?? g); }
    }
    return no(`Se ha parado a medias. Correos enviados: ${enviados}. Recarga antes de repetir.`, 502);
  }
}

/** Quién es, sin decir su correo: sirve aunque sus avisos cambien o se borren después. */
export const personaDe = (correo, env) => createHmac('sha256', env.SECRETO_ENLACES).update(JSON.stringify(['persona', correo])).digest('hex').slice(0, 40);
/** Lo que lleva el enlace de baja: la persona y su firma. En los correos de antes del 30-12-2026, un aviso y su firma. Un código inventado se rechaza sin tocar el almacén. */
export const codigoDeBaja = (id, env) => { if (!env.SECRETO_ENLACES) throw new Error('falta SECRETO_ENLACES'); return id + createHmac('sha256', env.SECRETO_ENLACES).update(JSON.stringify(['baja', id])).digest('hex').slice(0, 24); };
/** Código firmado específico para darse de baja de avisos de actualización (no toca la lista de espera ni los enlaces de descarga). */
export const codigoDeBajaActualizacion = (id, env) => { if (!env.SECRETO_ENLACES) throw new Error('falta SECRETO_ENLACES'); return `act-${id}${createHmac('sha256', env.SECRETO_ENLACES).update(JSON.stringify(['baja-act', id])).digest('hex').slice(0, 24)}`; };

/** GET /api/baja: redirección 302 de solo lectura a /baja para clientes antiguos que abren List-Unsubscribe con GET. */
export const bajaGet = (peticion) => {
  const a = new URL(peticion.url).searchParams.get('a') ?? '';
  const destino = /^(act-)?[0-9a-f]{64}$/.test(a) ? `/baja?a=${encodeURIComponent(a)}` : '/baja';
  return new Response(null, { status: 302, headers: { Location: destino, ...PRIVADO } });
};

/** POST /api/baja?a=…: borra avisos de lista de espera o registra la baja de avisos de actualización. */
export const baja = ({ env, leerAvisos, leerAviso, borrarAvisos, leerJson, crearJson }) => async (peticion) => {
  const codigo = new URL(peticion.url).searchParams.get('a') ?? '';
  try {
    if (codigo.startsWith('act-')) {
      if (!/^act-[0-9a-f]{64}$/.test(codigo) || !timingSafeEqual(Buffer.from(codigo), Buffer.from(codigoDeBajaActualizacion(codigo.slice(4, 44), env)))) return no('Ese enlace no está completo. Escríbeme y te borro.', 400);
      const quien = codigo.slice(4, 44), archivo = `${BAJAS_ACT}${quien}.json`;
      const ya = await leerJson(archivo);
      if (!ya) await crearJson(archivo, { fecha: new Date().toISOString() });
      return json({ borrado: true, tipo: 'actualizaciones', yaEstaba: Boolean(ya) }, 200, PRIVADO);
    }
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
