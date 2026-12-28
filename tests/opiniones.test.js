import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claveDe } from '../api/_lib/acceso.js';
import { decidirOpinion, idDeOpinion, opinar, opinionesDelPanel, verOpiniones } from '../api/_lib/opiniones.js';

const ENV = { SECRETO_ENLACES: 's'.repeat(32) }, ID = 'cs_test_a1B2c3D4e5F6g7H8i9';
const sesion = (mas = {}) => ({ id: ID, mode: 'payment', payment_status: 'paid', currency: 'eur', amount_total: 2490, created: Math.floor(Date.now() / 1000) - 86400, metadata: { tipo: 'libro', slug: 'constitucion', precio: '2490' }, customer_details: { email: 'ana@example.com', name: 'Ana Pérez' }, payment_intent: { latest_charge: { refunded: false, disputed: false } }, ...mas });
function montar(s = sesion()) {
  const caja = new Map(); let version = 0; const pon = (a, datos) => caja.set(a, { datos: structuredClone(datos), version: `v${++version}` });
  return { caja, d: { env: ENV, stripe: () => ({ checkout: { sessions: { retrieve: async () => s } } }),
    leerJson: async (a) => caja.get(a) ?? null, listarJson: async (p) => [...caja].filter(([a]) => a.startsWith(p)).map(([archivo, { datos }]) => ({ archivo, datos })),
    guardarJson: async (a, x) => pon(a, x), crearJson: async (a, x) => { if (caja.has(a)) return false; pon(a, x); return true; },
    guardarDeNuevo: async (a, x, v) => { assert.equal(caja.get(a).version, v); pon(a, x); }, borrarAvisos: async (xs) => xs.forEach((a) => caja.delete(a)) } };
}
const pide = (cuerpo, { clave = claveDe(ID, ENV), tipo = 'application/json' } = {}) => new Request(`https://tienda.test/api/opinion?pedido=${ID}&clave=${clave}`, cuerpo ? { method: 'POST', headers: { 'content-type': tipo }, body: JSON.stringify(cuerpo) } : {});
const BUENA = { estrellas: 2, texto: 'Me esperaba más test,\u0000\nla verdad.', nombre: ' Ana ' }, id = idDeOpinion(ID, ENV);
const publicas = async (m) => (await (await verOpiniones(m.d)()).json()).libros;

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
