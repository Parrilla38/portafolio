import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claveDe } from '../api/_lib/acceso.js';
import { consultarVercel, listaDeDias, medianoche, ventasDe } from '../api/_lib/metricas.js';
import { baja, codigoDeBaja, ordenPanel, verPanel } from '../api/_lib/panel.js';
import { cookieDeSesion } from '../api/_lib/sesion-panel.js';

const ENV = { PANEL_CLAVE: 'clave-de-prueba-larga', SECRETO_ENLACES: 's'.repeat(32), VERCEL_ENV: 'production' };
const galleta = (env = ENV, ahora) => cookieDeSesion(env, ahora).split(';')[0];
const ver = (cookie = '', dias = 7) => new Request(`https://tienda.test/api/panel?dias=${dias}`, { headers: { cookie } });
const orden = (cuerpo, cookie = '', mas = {}) => new Request('https://tienda.test/api/panel', { method: 'POST', headers: { 'content-type': 'application/json', cookie, ...mas }, body: JSON.stringify(cuerpo) });
const id = (c) => c.repeat(40);
const AVISOS = () => [
  { archivo: `avisos/${id('a')}.json`, correo: 'ana@example.com', leyes: ['ley-39-2015'], ref: 'tt', fecha: '2026-12-28T10:00:00Z' },
  { archivo: `avisos/${id('b')}.json`, correo: 'ana@example.com', leyes: ['ley-39-2015', 'trebep'], ref: 'tt', fecha: '2026-12-28T11:00:00Z' },
  { archivo: `avisos/${id('c')}.json`, correo: 'leo@example.com', leyes: ['trebep'], ref: 'web', fecha: '2026-12-28T12:00:00Z' },
];
const sesion = (mas = {}) => ({ id: 'cs_live_a1B2c3D4e5F6', livemode: true, created: Math.floor(Date.now() / 1000), payment_status: 'paid', amount_total: 2990, metadata: { tipo: 'libro', slug: 'constitucion', ref: 'tt' }, payment_intent: { latest_charge: { amount_refunded: 0, disputed: false } }, ...mas });
function montar({ sesiones = [sesion()], env = ENV } = {}) {
  let avisos = AVISOS(); const correos = [], consultas = [];
  return { correos, consultas, avisos: () => avisos, d: {
    env, stripe: () => ({ checkout: { sessions: { list: async function* () { yield* sesiones; } } } }),
    consultarMetricas: async (o) => { consultas.push(o); return { resumen: [{ event_name: 'comprar', request_path: '/constitucion', referrer_hostname: '', device_type: 'mobile', n: 4 }], serie: [] }; },
    leerAvisos: async () => avisos.map((a) => ({ ...a })), leerAviso: async (x) => avisos.find((a) => a.archivo === x) ?? null,
    guardarDeNuevo: async (archivo, datos) => { avisos = avisos.map((a) => (a.archivo === archivo ? { ...datos, archivo } : a)); },
    borrarAvisos: async (xs) => { avisos = avisos.filter((a) => !xs.includes(a.archivo)); },
    enviarCorreo: async (c) => { correos.push(c); }, esperar: async () => {}, listarJson: async () => [],
  } };
}

test('panel: sin sesión buena no se ve ni se hace nada', async () => {
  const [nombre, valor] = galleta().split('='), pedido = claveDe('cs_live_a1B2c3D4e5F6', ENV), fin = valor.split('.')[0];
  const malas = ['', `${nombre}=`, `${nombre}=${fin}.${'0'.repeat(64)}`, `${nombre}=${Number(fin) + 1}.${valor.split('.')[1]}`, `${nombre}=${fin}.${pedido}`, `__Host-compra=${pedido}`, galleta(ENV, Date.now() - 8 * 86400000), galleta({ PANEL_CLAVE: 'otra-clave-de-prueba' })];
  for (const c of malas) {
    const m = montar();
    assert.equal((await verPanel(m.d)(ver(c))).status, 401, c);
    assert.equal((await ordenPanel(m.d)(orden({ orden: 'avisar', ley: 'ley-39-2015' }, c))).status, 401, c);
    assert.equal(m.correos.length + m.consultas.length, 0);
  }
});
test('panel: solo abre con la clave, y sin clave puesta no abre con nada', async () => {
  const m = montar(), buena = await ordenPanel(m.d)(orden({ orden: 'entrar', clave: ENV.PANEL_CLAVE }));
  assert.equal(buena.status, 200);
  const c = buena.headers.get('set-cookie');
  assert.match(c, /^__Host-panel=.*HttpOnly; Secure; SameSite=Strict$/);
  assert.equal((await verPanel(m.d)(ver(c.split(';')[0]))).status, 200);
  for (const clave of ['', 'x', null, ['a'], `${ENV.PANEL_CLAVE} `]) assert.equal((await ordenPanel(m.d)(orden({ orden: 'entrar', clave }))).status, 401);
  for (const PANEL_CLAVE of [undefined, '', 'corta']) assert.equal((await ordenPanel(montar({ env: { ...ENV, PANEL_CLAVE } }).d)(orden({ orden: 'entrar', clave: PANEL_CLAVE ?? '' }))).status, 503);
  assert.equal((await ordenPanel(m.d)(orden({ orden: 'entrar', clave: ENV.PANEL_CLAVE }, '', { 'sec-fetch-site': 'cross-site' }))).status, 403);
  assert.equal((await ordenPanel(m.d)(orden({ orden: 'salir' }, galleta(), { 'content-type': 'text/plain' }))).status, 415);
});
test('panel: enseña números, sin guardarse en caché y sin correos ni nombres', async () => {
  const m = montar(), r = await verPanel(m.d)(ver(galleta())), t = await r.text(), d = JSON.parse(t);
  assert.equal(r.headers.get('cache-control'), 'private, no-store');
  assert.doesNotMatch(t, /@example\.com|cs_live_/);
  assert.equal(d.dias.length, 7);
  assert.equal(d.espera.personas, 2);
  assert.deepEqual(d.espera.leyes.map((l) => [l.slug, l.esperan, l.aLaVenta]), [['ley-40-2015', 0, false], ['trebep', 2, false], ['ley-39-2015', 1, true]]);
  assert.equal(d.web.fichas.constitucion.vieron, 4);
  assert.ok(m.consultas.every((c) => c.desde >= medianoche(d.dias[0])));
});
test('panel: si una fuente se cae, las otras se siguen viendo', async () => {
  const m = montar(); m.d.consultarMetricas = async () => { throw new Error('caído'); };
  const d = await (await verPanel(m.d)(ver(galleta()))).json();
  assert.equal(d.web, null); assert.equal(d.ventas.lista.length, 1); assert.equal(d.espera.personas, 2);
});
test('ventas: fuera lo de Coposita y las pruebas; lo devuelto se resta y se ve', async () => {
  const devuelta = sesion({ id: 'cs_live_devuelta0', payment_intent: { latest_charge: { amount_refunded: 2990 } } });
  const m = montar({ sesiones: [sesion(), devuelta, sesion({ metadata: { usuario_id: 'u' } }), sesion({ livemode: false }), sesion({ payment_status: 'unpaid', payment_intent: null })] });
  const v = await ventasDe({ stripe: m.d.stripe(), env: ENV, dias: listaDeDias(1) });
  assert.equal(v.abiertos.constitucion, 3);
  assert.deepEqual(v.lista.map((x) => x.estado).sort(), ['devuelto', 'pagado']);
  assert.equal(v.cobrado - v.devuelto, 2990);
});
test('avisar de una salida: un correo por persona, con su baja, y solo se le quita esa ley', async () => {
  const m = montar(), pide = async (ley) => ordenPanel(m.d)(orden({ orden: 'avisar', ley }, galleta()));
  assert.deepEqual(await (await pide('ley-39-2015')).json(), { enviados: 1, fallidos: 0, quedan: 0, lleno: false });
  assert.equal(m.correos.length, 1);
  const [c] = m.correos;
  assert.equal(c.para, 'ana@example.com');
  for (const x of [c.texto, c.html]) { assert.match(x, /24,90 €/); assert.match(x, new RegExp(`/baja\\?a=${codigoDeBaja(id('b'), ENV)}`)); }
  assert.match(c.cabeceras['List-Unsubscribe'], /\/api\/baja\?a=b{40}[0-9a-f]{24}>$/);
  assert.deepEqual(m.avisos().map((a) => [a.correo, a.leyes]), [['ana@example.com', ['trebep']], ['leo@example.com', ['trebep']]]);
  assert.deepEqual(await (await pide('ley-39-2015')).json(), { enviados: 0, fallidos: 0, quedan: 0, lleno: false }); // repetir no repite
  for (const ley of ['trebep', '__proto__', undefined]) assert.equal((await pide(ley)).status, 400); // aún no está a la venta
});
const avisa = async (m) => (await ordenPanel(m.d)(orden({ orden: 'avisar', ley: 'ley-39-2015' }, galleta()))).json();
const darseDeBaja = (m, a) => baja(m.d)(new Request(`https://tienda.test/api/baja?a=${encodeURIComponent(a)}`, { method: 'POST' }));
test('avisar: si un correo no sale, sigue en la lista, y sin cupo se para', async () => {
  const m = montar(); m.d.enviarCorreo = async () => { throw new Error('caído'); };
  assert.deepEqual(await avisa(m), { enviados: 0, fallidos: 1, quedan: 1, lleno: false });
  assert.equal(m.avisos().filter((a) => a.correo === 'ana@example.com' && a.leyes.includes('ley-39-2015')).length, 1);
  const n = montar(); let veces = 0; const mas = [...n.avisos(), { ...AVISOS()[0], archivo: `avisos/${id('d')}.json`, correo: 'eva@example.com' }];
  n.d.leerAvisos = async () => mas; n.d.leerAviso = async (x) => mas.find((a) => a.archivo === x);
  n.d.enviarCorreo = async () => { veces++; throw Object.assign(new Error('cupo'), { estado: 429 }); };
  assert.equal((await avisa(n)).lleno, true); assert.equal(veces, 1);
});
test('avisar: quien se da de baja a mitad no recibe nada, y no se le vuelve a apuntar', async () => {
  const m = montar(), leer = m.d.leerAvisos;
  m.d.leerAvisos = async () => { const r = await leer(); await m.d.borrarAvisos([`avisos/${id('a')}.json`, `avisos/${id('b')}.json`]); return r; };
  assert.deepEqual(await avisa(m), { enviados: 0, fallidos: 0, quedan: 0, lleno: false });
  assert.equal(m.correos.length, 0);
  const n = montar(); n.d.enviarCorreo = async () => n.d.borrarAvisos([`avisos/${id('b')}.json`]);
  n.d.guardarDeNuevo = async () => { throw new Error('ya no es la misma versión'); };
  assert.equal((await avisa(n)).enviados, 1);
  assert.deepEqual(n.avisos().map((a) => a.correo), ['leo@example.com']);
});
test('baja: borra todo lo de esa persona, y un código inventado no toca el almacén', async () => {
  const m = montar(), leer = m.d.leerAviso; let lecturas = 0;
  m.d.leerAviso = async (x) => { lecturas++; return leer(x); };
  for (const a of ['', 'x', '../libros/constitucion.pdf', id('a'), id('a') + '0'.repeat(24)]) assert.equal((await darseDeBaja(m, a)).status, 400);
  assert.equal(lecturas, 0);
  assert.equal((await (await darseDeBaja(m, codigoDeBaja(id('f'), ENV))).json()).borrado, false); // ya no está: no se dice «borrado»
  assert.equal(m.avisos().length, 3);
  assert.equal((await darseDeBaja(m, codigoDeBaja(id('a'), ENV))).status, 200);
  assert.deepEqual(m.avisos().map((a) => a.correo), ['leo@example.com']);
});
test('fechas: el día empieza a medianoche de España, en invierno y en verano', () => {
  assert.equal(new Date(medianoche('2026-12-28')).toISOString(), '2026-12-27T23:00:00.000Z');
  assert.equal(new Date(medianoche('2026-07-01')).toISOString(), '2026-06-30T22:00:00.000Z');
  assert.deepEqual(listaDeDias(2, Date.parse('2026-12-28T23:30:00Z')), ['2026-12-28', '2026-12-29']);
});
test('visitas: pregunta solo por la web publicada, y sin clave o con error lo dice', async () => {
  const env = { METRICAS_TOKEN: 't', METRICAS_EQUIPO: 'team_x', METRICAS_PROYECTO: 'prj_x' }, o = { que: 'pageview', unicos: true, por: ['request_path'], desde: 0, hasta: 86400000 };
  let visto; const r = await consultarVercel(o, env, async (u, p) => { visto = JSON.parse(p.body); return Response.json({ summary: [{ request_path: '/', vercel_analytics_pageview_count_unique_visitor_id: 5 }], data: [] }); });
  assert.deepEqual(r.resumen, [{ request_path: '/', n: 5 }]);
  assert.match(visto.filter, /environment eq 'production'/); assert.deepEqual(visto.scope.projectIds, ['prj_x']);
  await assert.rejects(consultarVercel(o, {}), /METRICAS_/);
  await assert.rejects(consultarVercel(o, env, async () => new Response('', { status: 403 })), /403/);
});
