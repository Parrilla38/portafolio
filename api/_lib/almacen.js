import { get, head, put, BlobNotFoundError } from '@vercel/blob';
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
