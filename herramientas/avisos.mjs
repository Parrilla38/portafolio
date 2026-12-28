// La lista de quien ha pedido aviso. Hace falta BLOB_READ_WRITE_TOKEN en el entorno.
//   node herramientas/avisos.mjs lista [ley]     correos, uno por línea y sin repetir
//   node herramientas/avisos.mjs borrar <correo> borra todo lo de ese correo
import { del, get, list } from '@vercel/blob';

const [, , orden, valor] = process.argv;
if (!['lista', 'borrar'].includes(orden) || (orden === 'borrar' && !valor)) { console.error('Uso: avisos.mjs lista [ley] | borrar <correo>'); process.exit(1); }
const avisos = [];
let cursor;
do {
  const p = await list({ prefix: 'avisos/', cursor, limit: 1000 });
  for (const b of p.blobs) avisos.push({ archivo: b.pathname, ...(await new Response((await get(b.pathname, { access: 'private' })).stream).json()) });
  cursor = p.hasMore ? p.cursor : undefined;
} while (cursor);
if (orden === 'lista') {
  const correos = new Set(avisos.filter((a) => !valor || a.leyes.includes(valor)).map((a) => a.correo));
  for (const c of [...correos].sort()) console.log(c);
  console.error(`${correos.size} correos`);
} else {
  const suyos = avisos.filter((a) => a.correo === valor.trim().toLowerCase()).map((a) => a.archivo);
  if (suyos.length) await del(suyos);
  console.error(`${suyos.length} avisos borrados`);
}
