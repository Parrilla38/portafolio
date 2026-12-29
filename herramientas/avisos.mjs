// La lista de quien ha pedido aviso. Hace falta BLOB_READ_WRITE_TOKEN en el entorno.
//   node herramientas/avisos.mjs lista [ley]     correos, uno por línea y sin repetir
//   node herramientas/avisos.mjs borrar <correo> borra todo lo de ese correo
//   node herramientas/avisos.mjs avisada <ley>   quita esa ley cuando ya se ha avisado, y borra a quien no espera otra
import { del, get, list, put } from '@vercel/blob';
import { libroConLey } from '../api/_lib/catalogo.js';

const [, , orden, valor] = process.argv;
if (!['lista', 'borrar', 'avisada'].includes(orden) || (orden !== 'lista' && !valor)) { console.error('Uso: avisos.mjs lista [ley] | borrar <correo> | avisada <ley>'); process.exit(1); }
// Un libro puede traer varias leyes: «igualdad» cuenta también a quien esperaba «violencia-de-genero»
const delLibro = (l) => libroConLey(l) === libroConLey(valor);
const avisos = [];
let cursor;
do {
  const p = await list({ prefix: 'avisos/', cursor, limit: 1000 });
  for (const b of p.blobs) avisos.push({ ...(await new Response((await get(b.pathname, { access: 'private' })).stream).json()), archivo: b.pathname });
  cursor = p.hasMore ? p.cursor : undefined;
} while (cursor);
if (orden === 'lista') {
  const correos = new Set(avisos.filter((a) => !valor || a.leyes.some(delLibro)).map((a) => a.correo));
  for (const c of [...correos].sort()) console.log(c);
  console.error(`${correos.size} correos`);
} else if (orden === 'avisada') {
  let borrados = 0;
  for (const { archivo, ...a } of avisos.filter((x) => x.leyes.some(delLibro))) {
    const leyes = a.leyes.filter((l) => !delLibro(l));
    if (leyes.length) await put(archivo, JSON.stringify({ ...a, leyes }), { access: 'private', contentType: 'application/json', allowOverwrite: true });
    else { await del(archivo); borrados++; }
  }
  console.error(`${borrados} borrados; el resto sigue esperando otra ley`);
} else {
  const suyos = avisos.filter((a) => a.correo === valor.trim().toLowerCase()).map((a) => a.archivo);
  if (suyos.length) await del(suyos);
  console.error(`${suyos.length} avisos borrados`);
}
