import { createHmac } from 'node:crypto';
import { credencial } from './acceso.js';
import { LIBROS } from './catalogo.js';
import { leerPedido, libroPedido } from './pedido.js';
import { MENSAJES, json } from './rutas.js';

// Opiniones: una por cada libro de un pedido pagado y hasta 30 días después de comprar (art. 20.4 de la Ley General de Consumidores).
// Se leen antes de publicarse. No publicar una por ser mala es ilegal: solo se retira por uno de estos motivos.
export const PLAZO_DIAS = 30, MOTIVOS = { insultos: 'Lleva insultos', datos: 'Lleva datos personales', ajena: 'No habla del libro', autor: 'Lo pide quien la escribió' };
const PUBLICAS = 'opiniones/publicas.json';
export const idDeOpinion = (pedido, env) => createHmac('sha256', env.SECRETO_ENLACES).update(JSON.stringify(['opinion', pedido])).digest('hex').slice(0, 40);
const archivoDe = (id) => `opiniones/${id}.json`;
const limpio = (v, max) => (typeof v === 'string' && v.length <= max * 2 ? v.normalize('NFC').replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').trim() : null);
const sinCopia = { 'Cache-Control': 'private, no-store' };

/** GET /api/opiniones: las publicadas, con lo justo para enseñarlas. */
export const verOpiniones = ({ leerJson }) => async (peticion) => {
  if (new URL(peticion.url).search) return json({ error: 'Petición no válida.' }, 400); // con parámetros se saltaría la copia
  try { return json({ libros: (await leerJson(PUBLICAS))?.datos ?? {} }, 200, { 'Cache-Control': 'public, max-age=0, s-maxage=60' }); } catch (e) { console.error('opiniones', e?.message ?? e); return json({ error: 'No he podido leer las opiniones.' }, 502); }
};

/** GET y POST /api/opinion?pedido=…&libro=…: si puede opinar, y guardar su opinión. */
export const opinar = ({ env, stripe, leerJson, crearJson }) => async (peticion) => {
  const escribe = peticion.method === 'POST';
  if (escribe && !/^application\/json\b/i.test(peticion.headers.get('content-type') ?? '')) return json({ error: 'Petición no válida.' }, 415);
  try {
    const p = await leerPedido(stripe(), credencial(peticion, env), env);
    if (!p.ok) { const [estado, error] = MENSAJES[p.motivo]; return json({ error }, estado); }
    const libro = libroPedido(p, peticion);
    if (!libro) { const [estado, error] = MENSAJES['otro-libro']; return json({ error }, estado); }
    const archivo = archivoDe(idDeOpinion(p.comprados.length > 1 ? `${p.id}+${libro.slug}` : p.id, env)), yaEsta = async () => Boolean(await leerJson(archivo));
    const estado = await yaEsta() ? 'hecha' : Date.now() - p.fecha > PLAZO_DIAS * 86400000 ? 'fuera-de-plazo' : 'abierta';
    if (!escribe) return json({ estado }, 200, sinCopia);
    if (estado === 'hecha') return json({ error: 'Ya tengo tu opinión de este libro. Si quieres cambiarla, escríbeme.' }, 409);
    if (estado !== 'abierta') return json({ error: `Solo se puede opinar durante los ${PLAZO_DIAS} días después de comprar.` }, 403);
    let d;
    try { d = await peticion.json(); } catch { return json({ error: 'Petición no válida.' }, 400); }
    const texto = limpio(d?.texto, 600), nombre = limpio(d?.nombre ?? '', 30);
    if (!Number.isInteger(d?.estrellas) || d.estrellas < 1 || d.estrellas > 5) return json({ error: 'Elige de 1 a 5 estrellas.' }, 400);
    if (texto === null || texto.length < 10 || texto.length > 600) return json({ error: 'Cuéntamelo en una frase o dos: entre 10 y 600 letras.' }, 400);
    if (nombre === null || nombre.length > 30) return json({ error: 'El nombre puede tener hasta 30 letras.' }, 400);
    const nueva = await crearJson(archivo, { slug: libro.slug, estrellas: d.estrellas, texto, nombre, pedido: p.comprador.pedido, fecha: new Date().toISOString(), estado: 'pendiente' });
    return nueva ? json({ guardada: true }, 200, sinCopia) : json({ error: 'Ya tengo tu opinión de este libro. Si quieres cambiarla, escríbeme.' }, 409);
  } catch (e) {
    console.error('opinion', e?.message ?? e);
    return json({ error: 'No he podido guardarla. Prueba otra vez en un momento.' }, 502);
  }
};

const leerTodas = async ({ listarJson }) => (await listarJson('opiniones/')).filter((o) => /^opiniones\/[0-9a-f]{40}\.json$/.test(o.archivo)).map(({ archivo, datos }) => ({ id: archivo.slice(10, 50), ...datos }));
/** Para el panel: todas, primero las que esperan. */
export async function opinionesDelPanel(d) {
  const orden = { pendiente: 0, publicada: 1, retirada: 2 };
  return (await leerTodas(d)).sort((a, b) => orden[a.estado] - orden[b.estado] || b.fecha.localeCompare(a.fecha));
}
/** Rehace la lista pública entera. Si otra decisión la cambia a la vez, vuelve a leer y repite: gana siempre lo último decidido. */
async function rehacerPublicas(d) {
  for (let intento = 1; ; intento++) {
    const antes = await d.leerJson(PUBLICAS), libros = {};
    for (const o of (await leerTodas(d)).filter((x) => x.estado === 'publicada' && Object.hasOwn(LIBROS, x.slug)).sort((a, b) => b.fecha.localeCompare(a.fecha)))
      (libros[o.slug] ??= []).push({ estrellas: o.estrellas, texto: o.texto, nombre: o.nombre, fecha: o.fecha.slice(0, 10) });
    try {
      if (antes) await d.guardarDeNuevo(PUBLICAS, libros, antes.version);
      else if (!await d.crearJson(PUBLICAS, libros)) throw new Error('la lista acaba de cambiar');
      return;
    } catch (e) { if (intento === 5) throw e; }
  }
}
/** Publica o retira una opinión. Se puede repetir sin miedo: si algo falló a medias, la siguiente vez lo termina. */
export async function decidirOpinion(d, { id, estado, motivo }) {
  const retira = estado === 'retirada';
  if (!/^[0-9a-f]{40}$/.test(id ?? '') || !(retira || estado === 'publicada') || (retira && !Object.hasOwn(MOTIVOS, motivo ?? ''))) return json({ error: 'Elige un motivo para retirarla.' }, 400, sinCopia);
  try {
    const actual = await d.leerJson(archivoDe(id)), borra = retira && motivo === 'autor';
    if (actual) {
      const { motivo: _, ...datos } = actual.datos;
      await d.guardarDeNuevo(archivoDe(id), { ...datos, estado, ...(retira ? { motivo } : {}) }, actual.version);
    }
    await rehacerPublicas(d);
    if (!actual && !borra) return json({ error: 'Esa opinión ya no está.' }, 404, sinCopia);
    if (borra) await d.borrarAvisos([archivoDe(id)]); // al final: hasta que no ha salido de la web, sigue en el panel
    return json({ hecho: true }, 200, sinCopia);
  } catch (e) {
    console.error('decidir', e?.message ?? e);
    return json({ error: 'No he podido terminarlo y puede haber quedado a medias. Repítelo.' }, 502, sinCopia);
  }
}
