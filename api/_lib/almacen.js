import { get } from '@vercel/blob';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

/** El PDF original. En local se lee de LIBROS_DIR; publicado, del almacén privado. */
export async function leerLibro(archivo, env = process.env) {
  if (env.LIBROS_DIR && !env.VERCEL) return new Uint8Array(await readFile(join(env.LIBROS_DIR, basename(archivo))));
  const r = await get(archivo, { access: 'private' });
  if (!r || r.statusCode !== 200) throw new Error(`no está en el almacén: ${archivo}`);
  return new Uint8Array(await new Response(r.stream).arrayBuffer());
}
