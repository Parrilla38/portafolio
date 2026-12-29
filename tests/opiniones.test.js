import assert from 'node:assert/strict';
import { test } from 'node:test';
import { versionDe } from '../api/_lib/almacen.js';
import { claveDe } from '../api/_lib/acceso.js';
import { decidirOpinion, idDeOpinion, opinar, opinionesDelPanel, verOpiniones } from '../api/_lib/opiniones.js';

const ENV = { SECRETO_ENLACES: 's'.repeat(32) }, ID = 'cs_test_a1B2c3D4e5F6g7H8i9';
const sesion = (mas = {}) => ({ id: ID, mode: 'payment', payment_status: 'paid', currency: 'eur', amount_total: 2490, created: Math.floor(Date.now() / 1000) - 86400, metadata: { tipo: 'libro', slug: 'constitucion', precio: '2490' }, customer_details: { email: 'ana@example.com', name: 'Ana Pérez' }, payment_intent: { latest_charge: { refunded: false, disputed: false } }, ...mas });
function montar(s = sesion()) {
  const caja = new Map(); let version = 0; const pon = (a, datos) => caja.set(a, { datos: structuredClone(datos), version: `v${++version}` });
  return { caja, d: { env: ENV, stripe: () => ({ checkout: { sessions: { retrieve: async () => s } } }),
    leerJson: async (a) => caja.get(a) ?? null, listarJson: async (p) => [...caja].filter(([a]) => a.startsWith(p)).map(([archivo, { datos }]) => ({ archivo, datos })),
    crearJson: async (a, x) => { if (caja.has(a)) return false; pon(a, x); return true; },
    guardarDeNuevo: async (a, x, v) => { if (caja.get(a)?.version !== v) throw new Error('versión vieja'); pon(a, x); }, borrarAvisos: async (xs) => xs.forEach((a) => caja.delete(a)) } };
}
const pide = (cuerpo, { clave = claveDe(ID, ENV), tipo = 'application/json' } = {}) => new Request(`https://tienda.test/api/opinion?pedido=${ID}&clave=${clave}`, cuerpo ? { method: 'POST', headers: { 'content-type': tipo }, body: JSON.stringify(cuerpo) } : {});
const BUENA = { estrellas: 2, texto: 'Me esperaba más test,\u0000\nla verdad.', nombre: ' Ana ' }, id = idDeOpinion(ID, ENV);
const publicas = async (m) => (await (await verOpiniones(m.d)(new Request('https://tienda.test/api/opiniones'))).json()).libros;

test('opinar: solo quien pagó, con su enlace, en 30 días y una vez', async () => {
  const no = async (m, r, estado) => { assert.equal((await opinar(m.d)(r)).status, estado); assert.equal(m.caja.size, 0); };
  await no(montar(), pide(BUENA, { clave: '0'.repeat(40) }), 403);
  await no(montar(sesion({ payment_status: 'unpaid' })), pide(BUENA), 402);
  await no(montar(sesion({ payment_intent: { latest_charge: { refunded: true } } })), pide(BUENA), 403);
  await no(montar(sesion({ created: Math.floor(Date.now() / 1000) - 31 * 86400 })), pide(BUENA), 403);
  await no(montar(), pide(BUENA, { tipo: 'text/plain' }), 415);
  for (const mal of [{ estrellas: 0 }, { estrellas: 6 }, { estrellas: 4.5 }, { estrellas: '5' }, { texto: 'corto' }, { texto: 'a'.repeat(601) }, { texto: ['x'] }, { nombre: 'n'.repeat(31) }, { nombre: {} }]) await no(montar(), pide({ ...BUENA, ...mal }), 400);
  const m = montar();
  assert.deepEqual(await (await opinar(m.d)(pide())).json(), { estado: 'abierta' });
  assert.equal((await opinar(m.d)(pide(BUENA))).status, 200);
  assert.deepEqual(await (await opinar(m.d)(pide())).json(), { estado: 'hecha' });
  assert.equal((await opinar(m.d)(pide({ ...BUENA, estrellas: 5 }))).status, 409);
  const o = m.caja.get(`opiniones/${id}.json`).datos;
  assert.equal(o.texto, 'Me esperaba más test, la verdad.'); assert.equal(o.estrellas, 2);
  assert.doesNotMatch(JSON.stringify([...m.caja]), /ana@example\.com|Pérez|cs_test/);
});
test('opiniones: no salen hasta publicarlas, y retirarlas pide un motivo que no es que sea mala', async () => {
  const m = montar(); await opinar(m.d)(pide(BUENA));
  assert.deepEqual(await publicas(m), {});
  assert.equal((await opinionesDelPanel(m.d))[0].estado, 'pendiente');
  assert.equal((await decidirOpinion(m.d, { id, estado: 'publicada' })).status, 200);
  const [o] = (await publicas(m)).constitucion;
  assert.deepEqual(Object.keys(o).sort(), ['estrellas', 'fecha', 'nombre', 'texto']); // ni el pedido
  assert.equal(o.estrellas, 2);
  for (const mala of [{ id, estado: 'retirada' }, { id, estado: 'retirada', motivo: 'mala' }, { id, estado: 'retirada', motivo: 'constructor' }, { id: '../x', estado: 'publicada' }, { id, estado: 'otra' }]) assert.equal((await decidirOpinion(m.d, mala)).status, 400);
  assert.equal((await publicas(m)).constitucion.length, 1);
  assert.equal((await decidirOpinion(m.d, { id, estado: 'retirada', motivo: 'datos' })).status, 200);
  assert.deepEqual(await publicas(m), {});
  await decidirOpinion(m.d, { id, estado: 'retirada', motivo: 'autor' });
  assert.equal(m.caja.has(`opiniones/${id}.json`), false);
});
const otra = 'b'.repeat(40);
const conDos = () => { const m = montar(); for (const [k, texto] of [[id, 'La primera opinión.'], [otra, 'Llámame al 600 000 000.']]) m.caja.set(`opiniones/${k}.json`, { datos: { slug: 'constitucion', estrellas: 4, texto, nombre: '', pedido: 'X', fecha: '2026-12-28T10:00:00.000Z', estado: 'publicada' }, version: `i${k}` }); return m; };
test('opiniones: si retirarla falla a medias, repetirlo la quita de la web', async () => {
  for (const motivo of ['datos', 'autor']) {
    const m = conDos(); await decidirOpinion(m.d, { id, estado: 'publicada' }); assert.equal((await publicas(m)).constitucion.length, 2);
    const listar = m.d.listarJson; m.d.listarJson = async () => { throw new Error('caído'); };
    assert.equal((await decidirOpinion(m.d, { id: otra, estado: 'retirada', motivo })).status, 502);
    m.d.listarJson = listar; assert.ok((await opinionesDelPanel(m.d)).some((o) => o.id === otra)); // sigue en el panel
    assert.equal((await decidirOpinion(m.d, { id: otra, estado: 'retirada', motivo })).status, 200);
    assert.equal((await publicas(m)).constitucion.length, 1); assert.equal(m.caja.has(`opiniones/${otra}.json`), motivo !== 'autor');
  }
});
test('opiniones: dos decisiones a la vez no se pisan', async () => {
  const m = conDos(); await decidirOpinion(m.d, { id, estado: 'publicada' });
  const listar = m.d.listarJson; let una = true;
  m.d.listarJson = async (p) => { const vista = await listar(p); if (una) { una = false; assert.equal((await decidirOpinion(m.d, { id: otra, estado: 'retirada', motivo: 'datos' })).status, 200); } return vista; };
  assert.equal((await decidirOpinion(m.d, { id, estado: 'publicada' })).status, 200);
  assert.deepEqual((await publicas(m)).constitucion.map((o) => o.texto), ['La primera opinión.']);
});
test('opiniones: con parámetros no se lee el almacén', async () => {
  assert.equal((await verOpiniones({ leerJson: () => assert.fail() })(new Request('https://tienda.test/api/opiniones?x=1'))).status, 400);
});
test('almacén: la versión de un archivo comprimido vale para volver a guardarlo', () => {
  assert.equal(versionDe({ blob: { etag: 'W/"abc"' } }), '"abc"'); assert.equal(versionDe({ blob: { etag: '"abc"' } }), '"abc"');
});
test('pack: una opinión por cada libro comprado, y de los demás ninguna', async () => {
  const m = montar(sesion({ amount_total: 4990, metadata: { tipo: 'libro', slug: 'constitucion+trebep', precio: '4990' } }));
  const con = (libro, cuerpo) => new Request(`https://tienda.test/api/opinion?pedido=${ID}&clave=${claveDe(ID, ENV)}&libro=${libro}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) });
  for (const l of ['constitucion', 'trebep']) assert.equal((await opinar(m.d)(con(l, BUENA))).status, 200);
  assert.deepEqual([...m.caja.values()].map((x) => x.datos.slug).sort(), ['constitucion', 'trebep']);
  assert.equal((await opinar(m.d)(con('trebep', BUENA))).status, 409);
  assert.equal((await opinar(m.d)(con('ley-39-2015', BUENA))).status, 404);
  assert.equal((await opinar(m.d)(pide(BUENA))).status, 404); // sin decir cuál
});
test('pack: si se devuelve un libro, la opinión ya dada del otro sigue contando', async () => {
  const s = sesion({ amount_total: 4990, metadata: { tipo: 'libro', slug: 'constitucion+trebep', precio: '4990' } }), m = montar(s);
  const con = (libro) => new Request(`https://tienda.test/api/opinion?pedido=${ID}&clave=${claveDe(ID, ENV)}&libro=${libro}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(BUENA) });
  assert.equal((await opinar(m.d)(con('constitucion'))).status, 200);
  s.payment_intent.metadata = { retirados: 'trebep' };
  assert.equal((await opinar(m.d)(con('constitucion'))).status, 409);
  assert.equal((await opinar(m.d)(con('trebep'))).status, 404);
});
