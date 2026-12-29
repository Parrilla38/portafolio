import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claveDe } from '../api/_lib/acceso.js';
import { EN_CAMINO } from '../api/_lib/catalogo.js';
import { consultarVercel, listaDeDias, medianoche, ventasDe, visitasYClics } from '../api/_lib/metricas.js';
import { baja, codigoDeBaja, ordenPanel, verPanel } from '../api/_lib/panel.js';
import { cookieDeSesion } from '../api/_lib/sesion-panel.js';

const ENV = { PANEL_CLAVE: 'clave-de-prueba-larga', SECRETO_ENLACES: 's'.repeat(32), VERCEL_ENV: 'production' };
const galleta = (env = ENV, ahora) => cookieDeSesion(env, ahora).split(';')[0];
const ver = (cookie = '', dias = 7) => new Request(`https://tienda.test/api/panel?dias=${dias}`, { headers: { cookie } });
const orden = (cuerpo, cookie = '', mas = {}) => new Request('https://tienda.test/api/panel', { method: 'POST', headers: { 'content-type': 'application/json', cookie, ...mas }, body: JSON.stringify(cuerpo) });
const id = (c) => c.repeat(40);
const AVISOS = () => [
  { archivo: `avisos/${id('a')}.json`, correo: 'ana@example.com', leyes: ['ley-39-2015'], ref: 'tt', fecha: '2026-12-28T10:00:00Z' },
  { archivo: `avisos/${id('b')}.json`, correo: 'ana@example.com', leyes: ['ley-39-2015', 'regimen-local'], ref: 'tt', fecha: '2026-12-28T11:00:00Z' },
  { archivo: `avisos/${id('c')}.json`, correo: 'leo@example.com', leyes: ['regimen-local'], ref: 'web', fecha: '2026-12-28T12:00:00Z' },
];
const sesion = (mas = {}) => ({ id: 'cs_live_a1B2c3D4e5F6', livemode: true, created: Math.floor(Date.now() / 1000), payment_status: 'paid', amount_total: 2990, metadata: { tipo: 'libro', slug: 'constitucion', ref: 'tt' }, payment_intent: { latest_charge: { amount_refunded: 0, disputed: false } }, ...mas });
function montar({ sesiones = [sesion()], env = ENV } = {}) {
  let avisos = AVISOS(); const correos = [], consultas = [], caja = new Map();
  return { correos, consultas, avisos: () => avisos, d: {
    env, stripe: () => ({ checkout: { sessions: { list: async function* () { yield* sesiones; } } } }),
    consultarMetricas: async (o) => { consultas.push(o); return [{ eventName: 'comprar', requestPath: '/constitucion', referrerHostname: '', deviceType: 'mobile', timestamp: '2026-12-28T00:00:00.000Z', personas: 4, veces: 9 }, { eventName: 'Others', requestPath: 'Others', referrerHostname: 'Others', deviceType: 'tablet', timestamp: '2020-01-01T00:00:00.000Z', personas: 0, veces: 0 }]; },
    leerAvisos: async () => avisos.map((a) => ({ ...a })), leerAviso: async (x) => avisos.find((a) => a.archivo === x) ?? null,
    leerJson: async (a) => caja.get(a) ?? null, crearJson: async (a, datos) => { caja.set(a, { datos, version: 'v1' }); return true; },
    guardarDeNuevo: async (archivo, datos) => { if (caja.has(archivo)) { caja.set(archivo, { datos, version: 'v2' }); return; } avisos = avisos.map((a) => (a.archivo === archivo ? { ...datos, archivo } : a)); },
    borrarAvisos: async (xs) => { avisos = avisos.filter((a) => !xs.includes(a.archivo)); },
    enviarCorreo: async (c) => { correos.push(c); }, esperar: async () => {}, listarJson: async (p) => [...caja].filter(([a]) => a.startsWith(p)).map(([archivo, { datos }]) => ({ archivo, datos })),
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
  assert.deepEqual(d.espera.leyes.map((l) => [l.slug, l.esperan, l.aLaVenta]), [...Object.keys(EN_CAMINO).map((l) => [l, l === 'regimen-local' ? 2 : 0, false]), ['ley-39-2015', 1, true]]);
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
  for (const x of [c.texto, c.html]) { assert.match(x, /29,90 €/); assert.match(x, /\/baja\?a=[0-9a-f]{64}/); assert.doesNotMatch(x, /ana@/); }
  assert.match(c.cabeceras['List-Unsubscribe'], /\/api\/baja\?a=[0-9a-f]{64}>$/);
  assert.deepEqual(m.avisos().map((a) => [a.correo, a.leyes]), [['ana@example.com', ['regimen-local']], ['leo@example.com', ['regimen-local']]]);
  assert.deepEqual(await (await pide('ley-39-2015')).json(), { enviados: 0, fallidos: 0, quedan: 0, lleno: false }); // repetir no repite
  for (const ley of ['regimen-local', '__proto__', undefined]) assert.equal((await pide(ley)).status, 400); // aún no está a la venta
});
test('avisar: quien ya ha recibido el aviso sale de la espera, y el panel dice a cuántos y cuándo, sin correos', async () => {
  const m = montar(), leyDelPanel = async () => { const t = await (await verPanel(m.d)(ver(galleta()))).text(); assert.doesNotMatch(t, /@example\.com/); return JSON.parse(t).espera.leyes.find((l) => l.slug === 'ley-39-2015'); };
  assert.equal((await leyDelPanel()).avisadas, null);
  await avisa(m);
  const l = await leyDelPanel();
  assert.equal(l.esperan, 0); assert.equal(l.avisadas.personas, 1); assert.ok(Date.now() - Date.parse(l.avisadas.ultimo) < 5000);
  await avisa(m); // repetir no envía ni vuelve a contar
  assert.equal(m.correos.length, 1); assert.equal((await leyDelPanel()).avisadas.personas, 1);
  const n = montar(); n.d.leerJson = async () => { throw new Error('caído'); };
  assert.deepEqual(await avisa(n), { enviados: 1, fallidos: 0, quedan: 0, lleno: false }); // si no se puede anotar, el envío vale igual
  assert.ok(!n.avisos().some((a) => a.leyes.includes('ley-39-2015')));
});
test('avisar: quien esperaba Igualdad, Violencia de género o las dos recibe un solo correo, y el panel los suma', async () => {
  const m = montar(), a = (letra, correo, leyes) => ({ ...AVISOS()[0], archivo: `avisos/${id(letra)}.json`, correo, leyes });
  const vivos = new Map([a('a', 'uno@example.com', ['igualdad']), a('b', 'uno@example.com', ['regimen-local', 'violencia-de-genero']), a('c', 'dos@example.com', ['violencia-de-genero']), a('d', 'tres@example.com', ['igualdad', 'violencia-de-genero']), a('e', 'cuatro@example.com', ['regimen-local'])].map((x) => [x.archivo, x]));
  m.d.leerAvisos = async () => [...vivos.values()]; m.d.leerAviso = async (f) => vivos.get(f) ?? null;
  m.d.borrarAvisos = async (fs) => { for (const f of fs) vivos.delete(f); };
  const guardar = m.d.guardarDeNuevo; m.d.guardarDeNuevo = async (f, x, v) => { if (f.startsWith('avisos/')) vivos.set(f, { ...x, archivo: f }); else return guardar(f, x, v); };
  const panel = async () => (await (await verPanel(m.d)(ver(galleta()))).json()).espera.leyes;
  const antes = await panel();
  assert.equal(antes.find((l) => l.slug === 'igualdad').esperan, 3); assert.ok(antes.find((l) => l.slug === 'igualdad').aLaVenta);
  assert.ok(!antes.some((l) => l.slug === 'violencia-de-genero'));
  assert.deepEqual(await (await ordenPanel(m.d)(orden({ orden: 'avisar', ley: 'igualdad' }, galleta()))).json(), { enviados: 3, fallidos: 0, quedan: 0, lleno: false });
  assert.deepEqual(m.correos.map((c) => c.para).sort(), ['dos@example.com', 'tres@example.com', 'uno@example.com']);
  assert.deepEqual([...vivos.values()].map((x) => [x.correo, x.leyes]).sort(), [['cuatro@example.com', ['regimen-local']], ['uno@example.com', ['regimen-local']]]);
});
test('avisar: si se envía pero no se puede quitar de la lista, no se cuenta y al repetir usa la misma clave', async () => {
  const m = montar(), guardar = m.d.guardarDeNuevo, borrar = m.d.borrarAvisos;
  m.d.guardarDeNuevo = async (a, ...x) => { if (a.startsWith('avisos/')) throw new Error('caído'); return guardar(a, ...x); };
  assert.equal((await ordenPanel(m.d)(orden({ orden: 'avisar', ley: 'ley-39-2015' }, galleta()))).status, 502);
  const cuenta = async () => (await (await verPanel(m.d)(ver(galleta()))).json()).espera.leyes.find((l) => l.slug === 'ley-39-2015').avisadas;
  assert.equal(await cuenta(), null);
  m.d.guardarDeNuevo = guardar; m.d.borrarAvisos = borrar; const otro = { ...AVISOS()[0], archivo: `avisos/${id('d')}.json` }; m.d.leerAvisos = async () => [otro]; m.d.leerAviso = async () => otro; await avisa(m); // el reintento parte de otro archivo de la misma persona
  assert.equal(m.correos.length, 2); assert.equal(m.correos[0].clave, m.correos[1].clave); assert.doesNotMatch(m.correos[0].clave, /ana|@/);
  assert.equal((await cuenta()).personas, 1);
});
test('panel: si no se leen las cuentas de avisadas, lo dice', async () => {
  const m = montar(); m.d.listarJson = async (p) => { if (p === 'avisadas/') throw new Error('caído'); return []; };
  const { espera } = await (await verPanel(m.d)(ver(galleta()))).json();
  assert.equal(espera.sinCuentas, true); assert.equal(espera.personas, 2);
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
test('baja: el enlace de cualquier correo de salida borra todos los avisos de esa persona, los que tenga entonces', async () => {
  const a = (letra, correo, leyes) => ({ ...AVISOS()[0], archivo: `avisos/${id(letra)}.json`, correo, leyes }), leo = a('e', 'leo@example.com', ['regimen-local']);
  for (const suyos of [
    [a('a', 'ana@example.com', ['igualdad', 'violencia-de-genero']), a('b', 'ana@example.com', ['regimen-local', 'igualdad'])], // el primero se queda sin leyes
    [a('a', 'ana@example.com', ['igualdad']), a('b', 'ana@example.com', ['regimen-local'])], // el que sigue vivo no esperaba Igualdad
    [a('a', 'ana@example.com', ['igualdad'])], // no queda ninguno, y luego se vuelve a apuntar
  ]) {
    const m = montar(); await m.d.borrarAvisos(AVISOS().map((x) => x.archivo));
    let avisos = [...suyos, leo]; m.d.leerAvisos = async () => avisos; m.d.leerAviso = async (f) => avisos.find((x) => x.archivo === f) ?? null;
    m.d.borrarAvisos = async (fs) => { avisos = avisos.filter((x) => !fs.includes(x.archivo)); };
    const guardar = m.d.guardarDeNuevo; m.d.guardarDeNuevo = async (f, x, v) => { if (!f.startsWith('avisos/')) return guardar(f, x, v); avisos = avisos.map((y) => (y.archivo === f ? { ...x, archivo: f } : y)); };
    assert.equal((await (await ordenPanel(m.d)(orden({ orden: 'avisar', ley: 'igualdad' }, galleta()))).json()).enviados, 1);
    if (suyos.length === 1) avisos.push(a('c', 'ana@example.com', ['transparencia']));
    assert.equal(avisos.filter((x) => x.correo === 'ana@example.com').length, 1);
    const codigo = m.correos[0].cabeceras['List-Unsubscribe'].match(/a=([0-9a-f]{64})/)[1];
    assert.equal((await (await darseDeBaja(m, codigo)).json()).borrado, true);
    assert.deepEqual(avisos.map((x) => x.correo), ['leo@example.com']);
    assert.equal((await (await darseDeBaja(m, codigo)).json()).borrado, false); // ya no hay nada: no se dice «borrado»
  }
});
test('fechas: el día empieza a medianoche de España, en invierno y en verano', () => {
  assert.equal(new Date(medianoche('2026-12-28')).toISOString(), '2026-12-27T23:00:00.000Z');
  assert.equal(new Date(medianoche('2026-07-01')).toISOString(), '2026-06-30T22:00:00.000Z');
  assert.deepEqual(listaDeDias(2, Date.parse('2026-12-28T23:30:00Z')), ['2026-12-28', '2026-12-29']);
});
test('visitas: pregunta solo por la web publicada, y sin clave o con error lo dice', async () => {
  const env = { METRICAS_TOKEN: 't', METRICAS_EQUIPO: 'team_x', METRICAS_PROYECTO: 'prj_x' }, o = { que: 'visits', por: ['requestPath'], desde: 0, hasta: 86400000 };
  let visto; const r = await consultarVercel(o, env, async (u, p) => { visto = [new URL(u), p.headers.Authorization]; return Response.json({ data: [{ requestPath: '/', visitors: 5, pageviews: 8 }] }); });
  assert.deepEqual(r, [{ requestPath: '/', personas: 5, veces: 8 }]);
  assert.equal(visto[0].pathname, '/v1/query/web-analytics/visits/aggregate'); assert.deepEqual(visto[0].searchParams.getAll('by'), ['requestPath']); assert.equal(visto[0].searchParams.get('projectId'), env.METRICAS_PROYECTO); assert.match(visto[1], /^Bearer /);
  await assert.rejects(consultarVercel(o, {}), /METRICAS_/);
  await assert.rejects(consultarVercel(o, env, async () => new Response('', { status: 403 })), /403/);
});
test('visitas: 90 días se piden en trozos que Vercel admite, sin dejar ninguno', async () => {
  const pedidos = [], dias = listaDeDias(90), consultar = async (o) => { if (o.por[0] !== 'day') return []; pedidos.push(o); const f = []; for (let t = o.desde; t <= o.hasta; t += 86400000) f.push({ timestamp: new Date(t).toISOString(), personas: 1, veces: 2 }); return f; };
  const w = await visitasYClics({ consultar, env: {}, dias, ahora: Date.now() });
  assert.ok(pedidos.every((o) => o.hasta - o.desde < 61 * 86400000)); assert.ok(w.porDia.slice(0, -1).every((d) => d.personas === 1)); assert.equal(w.porDia.length, 90);
});
