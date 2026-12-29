import { del, get, head, list, put, BlobNotFoundError } from '@vercel/blob';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

/** El PDF original. En local se lee de LIBROS_DIR; publicado, del almacén privado. */
export async function leerLibro(archivo, env = process.env) {
  if (env.LIBROS_DIR && !env.VERCEL) return new Uint8Array(await readFile(join(env.LIBROS_DIR, basename(archivo))));
  const r = await get(archivo, { access: 'private' });
  if (!r || r.statusCode !== 200) throw new Error(`no está en el almacén: ${archivo}`);
  return new Uint8Array(await new Response(r.stream).arrayBuffer());
}

/** Guarda un aviso en el almacén privado. Si ya estaba, no escribe: cada escritura cuenta en la cuota de Vercel. */
export async function guardarAviso(archivo, datos) {
  try { await head(archivo); return; } catch (e) { if (!(e instanceof BlobNotFoundError)) throw e; }
  await put(archivo, JSON.stringify(datos), { access: 'private', contentType: 'application/json', allowOverwrite: true });
}

/** Los archivos largos llegan comprimidos y su versión viene como W/"…"; para escribir hay que darla sin eso. */
export const versionDe = (r) => r.blob.etag.replace(/^W\//, '');

/** Un aviso, o null si ya no está. Para el panel vale una copia reciente; para avisar o dar de baja, no. */
export async function leerAviso(archivo, { copia = false } = {}) {
  const r = await get(archivo, { access: 'private', useCache: copia });
  return r?.statusCode === 200 ? { ...(await new Response(r.stream).json()), archivo, version: versionDe(r) } : null;
}
/** Todos los avisos, de 25 en 25. */
export async function leerAvisos(o) {
  const archivos = [], avisos = [];
  let cursor;
  do { const p = await list({ prefix: 'avisos/', cursor, limit: 1000 }); archivos.push(...p.blobs.map((b) => b.pathname)); cursor = p.hasMore ? p.cursor : undefined; } while (cursor);
  for (let i = 0; i < archivos.length; i += 25) avisos.push(...(await Promise.all(archivos.slice(i, i + 25).map((a) => leerAviso(a, o)))).filter(Boolean));
  return avisos;
}
/** Cambia un aviso solo si sigue igual que cuando se leyó: si esa persona se ha dado de baja, no se vuelve a crear. */
export const guardarDeNuevo = (archivo, datos, version) => put(archivo, JSON.stringify(datos), { access: 'private', contentType: 'application/json', allowOverwrite: true, ifMatch: version });
export const borrarAvisos = async (archivos) => { if (archivos.length) await del(archivos); };

/** Archivos JSON del almacén, siempre los de ahora. */
export async function leerJson(archivo) {
  const r = await get(archivo, { access: 'private', useCache: false });
  return r?.statusCode === 200 ? { datos: await new Response(r.stream).json(), version: versionDe(r) } : null;
}
export async function listarNombres(prefix) {
  const archivos = [];
  let cursor;
  do { const p = await list({ prefix, cursor, limit: 1000 }); archivos.push(...p.blobs.map((b) => b.pathname)); cursor = p.hasMore ? p.cursor : undefined; } while (cursor);
  return archivos;
}
export async function listarJson(prefix) {
  const archivos = await listarNombres(prefix), todo = [];
  for (let i = 0; i < archivos.length; i += 25) todo.push(...(await Promise.all(archivos.slice(i, i + 25).map(async (archivo) => { const r = await leerJson(archivo); return r && { archivo, datos: r.datos }; }))).filter(Boolean));
  return todo;
}
/** Lo crea solo si no existía. Devuelve si lo ha creado. */
export async function crearJson(archivo, datos) {
  try { await put(archivo, JSON.stringify(datos), { access: 'private', contentType: 'application/json', allowOverwrite: false }); return true; } catch (e) { if (await leerJson(archivo)) return false; throw e; }
}
