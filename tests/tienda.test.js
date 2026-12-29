import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import Stripe from 'stripe';
import { EN_CAMINO, LIBROS, PACK, compraDe, precioDe } from '../api/_lib/catalogo.js';
import { DESCUENTO, caduco, codigoDe, hastaCuando, limpiarCodigo, rebajado } from '../api/_lib/codigos.js';
import { claveDe, cookieDe, credencial } from '../api/_lib/acceso.js';
import { enviarCorreo } from '../api/_lib/correo.js';
import { personalizar } from '../api/_lib/personalizar.js';
import { avisar, comprar, descarga, pedido, venta, webhook } from '../api/_lib/rutas.js';

const ID = 'cs_test_a1B2c3D4e5F6g7H8i9';
const ENV = { VENTA_ABIERTA: 'si', STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_prueba', RESEND_API_KEY: 're_x', SECRETO_ENLACES: 's'.repeat(32), BLOB_READ_WRITE_TOKEN: 'b' };
const COOKIE = cookieDe(ID, ENV).split(';')[0];
const META = { tipo: 'libro', slug: 'constitucion', precio: '2990' };
const sesion = (mas = {}) => ({
  id: ID, mode: 'payment', payment_status: 'paid', currency: 'eur', amount_total: 2990, metadata: { ...META, ref: 'tt' },
  customer_details: { email: 'ana@example.com', name: 'Ana Pérez' }, payment_intent: { latest_charge: { refunded: false, disputed: false } }, ...mas,
});
const pdfDe = async (paginas) => { const d = await PDFDocument.create(); for (let i = 0; i < paginas; i++) d.addPage([420, 595]); return d.save(); };
function montar({ s = sesion(), env = ENV } = {}) {
  const creadas = [], correos = [], real = new Stripe('sk_test_x');
  const stripe = () => ({
    checkout: { sessions: {
      create: async (p) => { creadas.push(p); return { id: ID, url: 'https://checkout.stripe.com/c/pay/x' }; },
      retrieve: async (id) => { if (!s || id !== s.id) throw Object.assign(new Error('no'), { code: 'resource_missing' }); return s; },
    } }, webhooks: real.webhooks,
  });
  const notas = new Map();
  return { creadas, correos, notas, d: { env, stripe, leerJson: async (a) => (notas.has(a) ? { datos: notas.get(a) } : null), crearJson: async (a, datos) => { if (notas.has(a)) return false; notas.set(a, datos); return true; }, leerLibro: async () => pdfDe(3), personalizar, enviarCorreo: async (c) => { correos.push(c); } } };
}
const post = (cuerpo) => new Request('https://tienda.test/api/comprar', { method: 'POST', body: JSON.stringify(cuerpo) });
const de = (ruta, id = ID, cookie = COOKIE) => new Request(`https://tienda.test/api/${ruta}?pedido=${id}`, { headers: { cookie } });

test('comprar: el precio y el libro los pone el servidor, y el origen llega a Stripe', async () => {
  const m = montar(), r = await comprar(m.d)(post({ slug: 'constitucion', ref: 'tt', acepta: true, precio: 1 }));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { url: 'https://checkout.stripe.com/c/pay/x' });
  const c = m.creadas[0];
  assert.equal(c.line_items[0].price_data.unit_amount, 2990);
  assert.equal(c.line_items[0].price_data.currency, 'eur');
  assert.deepEqual(c.allowed_payment_method_types, ['card']); // Stripe retiró payment_method_types el 30-09-2026
  assert.equal('payment_method_types' in c, false);
  assert.deepEqual(c.managed_payments, { enabled: false });
  assert.equal(c.metadata.ref, 'tt');
  assert.equal(c.metadata.entrega_inmediata, 'aceptada');
  assert.equal(c.metadata.precio, '2990');
  const galleta = r.headers.get('set-cookie');
  assert.match(galleta, /^__Host-compra=.+HttpOnly; Secure; SameSite=Lax$/);
  assert.deepEqual(credencial(de('pedido', ID, galleta.split(';')[0]), ENV), { id: ID, autorizado: true });
  assert.equal(c.success_url, 'https://tienda.test/gracias?pedido={CHECKOUT_SESSION_ID}');
});
test('comprar: con la venta cerrada o sin algo para entregar no se cobra', async () => {
  for (const env of [{ ...ENV, VENTA_ABIERTA: undefined },
    ...['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'RESEND_API_KEY', 'SECRETO_ENLACES', 'BLOB_READ_WRITE_TOKEN'].map((k) => ({ ...ENV, [k]: undefined })), { ...ENV, VERCEL_ENV: 'production' }]) {
    const m = montar({ env }), r = await comprar(m.d)(post({ slug: 'constitucion', acepta: true }));
    assert.equal(r.status, 503);
    assert.equal(m.creadas.length, 0);
    assert.deepEqual(await (await venta(m.d)()).json(), { abierta: false });
  }
});
test('comprar: hace falta aceptar la entrega inmediata y pedir un libro que exista', async () => {
  const m = montar();
  assert.equal((await comprar(m.d)(post({ slug: 'constitucion' }))).status, 400);
  assert.equal((await comprar(m.d)(post({ slug: 'constitucion', acepta: 'si' }))).status, 400);
  assert.equal((await comprar(m.d)(post({ slug: '__proto__', acepta: true }))).status, 404);
  assert.equal((await comprar(m.d)(new Request('https://tienda.test', { method: 'POST', body: 'x' }))).status, 400);
  assert.equal(m.creadas.length, 0);
});
test('comprar: un origen raro no llega a Stripe', async () => {
  for (const ref of ['<script>', ['tt'], { a: 1 }, 7]) {
    const m = montar(); await comprar(m.d)(post({ slug: 'constitucion', acepta: true, ref }));
    assert.equal(m.creadas[0].metadata.ref, 'web');
  }
});

test('una cookie o una clave inventadas no llegan a preguntar a Stripe', async () => {
  let consultas = 0;
  const m = montar(), d = { ...m.d, stripe: () => ({ checkout: { sessions: { retrieve: async () => { consultas++; throw new Error('no debía'); } } } }) };
  const otro = cookieDe('cs_test_otroPedido123', ENV).split(';')[0];
  for (const ruta of [pedido, descarga]) {
    for (const cookie of ['__Host-compra=x', '__Host-compra=\u00e9'.padEnd(54, '0'), `__Host-compra=${'0'.repeat(40)}`, otro, '']) assert.equal((await ruta(d)(de('pedido', ID, cookie))).status, 403);
    assert.equal((await ruta(d)(de('pedido', `${ID}&clave=${'0'.repeat(40)}`, ''))).status, 403);
  }
  assert.equal(consultas, 0);
});
test('descarga: el pago hecho entrega el PDF entero con el pedido del comprador', async () => {
  const r = await descarga(montar().d)(de('descarga'));
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /^attachment; filename="La Constitucion/);
  assert.match(r.headers.get('cache-control'), /no-store/);
  const doc = await PDFDocument.load(await r.arrayBuffer());
  assert.equal(doc.getPageCount(), 3);
  assert.equal(doc.getSubject(), 'Ejemplar personal. Pedido F6G7H8I9');
});
test('descarga: sin nombre también se entrega', async () => {
  const r = await descarga(montar({ s: sesion({ customer_details: { email: 'ana@example.com', name: null } }) }).d)(de('descarga'));
  assert.equal(r.status, 200);
});
test('descarga: no se entrega si no toca', async () => {
  const casos = [
    [sesion({ payment_status: 'unpaid' }), 402], [sesion({ metadata: { ...META, tipo: 'pack' } }), 404], [sesion({ metadata: {} }), 404],
    [sesion({ metadata: { ...META, slug: 'otro' } }), 404], [sesion({ mode: 'subscription' }), 404], [sesion({ amount_total: 0 }), 404], [sesion({ currency: 'usd' }), 404], [sesion({ amount_total: 1 }), 404],
    [sesion({ payment_intent: { metadata: { bloqueado: 'si' }, latest_charge: { refunded: false } } }), 403], [sesion({ payment_intent: 'pi_1' }), 502],
    [sesion({ payment_intent: { latest_charge: { refunded: true } } }), 403], [sesion({ payment_intent: { latest_charge: { disputed: true } } }), 403],
  ];
  for (const [s, estado] of casos) {
    assert.equal((await descarga(montar({ s }).d)(de('descarga'))).status, estado);
    assert.equal((await pedido(montar({ s }).d)(de('pedido'))).status, estado);
  }
  // Un pedido que no existe no se distingue de uno ajeno, salvo que se traiga su clave firmada.
  const raro = 'cs_live_inventado1234567890';
  assert.equal((await descarga(montar().d)(de('descarga', raro))).status, 403);
  assert.equal((await descarga(montar().d)(de('descarga', raro, cookieDe(raro, ENV).split(';')[0]))).status, 404);
  for (const id of ['', 'cs_test_corto', '../../x']) assert.equal((await descarga(montar().d)(de('descarga', encodeURIComponent(id)))).status, 404);
});
test('acceso: con el id a secas no se entrega ni se ve el correo; con el enlace del correo, sí', async () => {
  const con = (clave) => new Request(`https://tienda.test/api/x?pedido=${ID}${clave ? `&clave=${clave}` : ''}`);
  const nadie = montar(); nadie.d.stripe = () => ({ checkout: { sessions: { retrieve: async () => { throw new Error('no debe preguntar a Stripe'); } } } });
  assert.equal((await descarga(nadie.d)(con(''))).status, 403);
  for (const peticion of [de('x', ID, '__Host-compra=otro'), con(claveDe('cs_test_otro1234567890', ENV)), con('x')]) {
    for (const ruta of [pedido, descarga]) {
      const r = await ruta(montar().d)(peticion.clone()), texto = await r.text();
      assert.equal(r.status, 403); assert.ok(!texto.includes('ana@example.com'));
    }
  }
  assert.equal((await descarga(montar().d)(con(claveDe(ID, ENV)))).status, 200);
});
test('publicada, un pago de prueba no entrega nada', async () => {
  const env = { ...ENV, VERCEL_ENV: 'production' };
  assert.equal((await descarga(montar({ env }).d)(de('descarga'))).status, 404);
  assert.equal((await descarga(montar({ env, s: sesion({ livemode: true }) }).d)(de('descarga'))).status, 200);
  const m = montar({ env }); await webhook(m.d)(await aviso(evento(sesion())));
  assert.equal(m.correos.length, 0);
});
test('pedido: enseña título, correo y referencia, nada más', async () => {
  assert.deepEqual(await (await pedido(montar().d)(de('pedido'))).json(), { titulo: 'La Constitución, planta por planta', correo: 'ana@example.com', pedido: 'F6G7H8I9', libros: [{ slug: 'constitucion', titulo: 'La Constitución, planta por planta' }] });
});

async function aviso(evento, secreto = ENV.STRIPE_WEBHOOK_SECRET) {
  const payload = JSON.stringify(evento);
  const firma = await new Stripe('sk_test_x').webhooks.generateTestHeaderStringAsync({ payload, secret: secreto });
  return new Request('https://tienda.test/api/stripe-webhook', { method: 'POST', body: payload, headers: { 'stripe-signature': firma } });
}
const evento = (s, type = 'checkout.session.completed') => ({ id: 'evt_1', object: 'event', type, data: { object: s } });
test('aviso de Stripe: manda el correo con el enlace y clave fija por pedido', async () => {
  const m = montar(), r = await webhook(m.d)(await aviso(evento(sesion({ payment_intent: 'pi_1' }))));
  assert.equal(r.status, 200);
  assert.equal(m.correos.length, 1);
  assert.equal(m.correos[0].para, 'ana@example.com');
  assert.equal(m.correos[0].clave, `libro-${ID}`);
  assert.ok(m.correos[0].texto.includes(`https://tienda.test/gracias?pedido=${ID}&clave=${claveDe(ID, ENV)}`));
  assert.ok(m.correos[0].texto.includes('parrilla38apps@gmail.com'));
});
test('aviso de Stripe: firma falsa fuera, y lo de Coposita se ignora sin error', async () => {
  const m = montar();
  assert.equal((await webhook(m.d)(await aviso(evento(sesion()), 'whsec_otro'))).status, 400);
  for (const e of [evento(sesion({ mode: 'subscription', metadata: { usuario_id: 'u' } })), evento(sesion({ metadata: { tipo: 'pack' } })), evento({ id: 'in_1' }, 'invoice.paid'), evento(sesion({ payment_status: 'unpaid' }))])
    assert.equal((await webhook(m.d)(await aviso(e))).status, 200);
  assert.equal(m.correos.length, 0);
});
test('aviso de Stripe: si el correo falla, se devuelve error para que Stripe lo repita', async () => {
  const m = montar(); m.d.enviarCorreo = async () => { throw new Error('caído'); };
  assert.equal((await webhook(m.d)(await aviso(evento(sesion())))).status, 500);
});
test('correo: usa la clave de idempotencia y avisa si Resend lo rechaza', async () => {
  let visto; const c = { para: 'a@example.com', asunto: 's', texto: 't', html: 'h', clave: 'libro-x' };
  await enviarCorreo(c, ENV, async (u, o) => { visto = o; return { ok: true }; });
  assert.equal(visto.headers['Idempotency-Key'], 'libro-x');
  await assert.rejects(enviarCorreo(c, ENV, async () => ({ ok: false, status: 422 })), /422/);
});

const apuntar = (cuerpo, tipo = 'application/json') => new Request('https://tienda.test/api/avisar', { method: 'POST', headers: { 'content-type': tipo }, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) });
function montarAvisos(env = ENV) { const guardados = []; return { guardados, d: { env, guardarAviso: async (archivo, datos) => { guardados.push({ archivo, datos }); } } }; }
test('avisar: guarda el correo limpio con sus leyes, y repetir no crea otro archivo', async () => {
  const m = montarAvisos();
  assert.deepEqual(await (await avisar(m.d)(apuntar({ correo: ' Ana@Example.com ', leyes: ['regimen-local', 'transparencia', 'regimen-local'], ref: 'tt' }))).json(), { apuntado: true });
  await avisar(m.d)(apuntar({ correo: 'ana@example.com', leyes: ['transparencia', 'regimen-local'], ref: '<x>' }));
  const [a, b] = m.guardados;
  assert.equal(a.datos.correo, 'ana@example.com');
  assert.deepEqual(a.datos.leyes, ['regimen-local', 'transparencia']);
  assert.equal(a.datos.ref, 'tt'); assert.equal(b.datos.ref, 'web');
  assert.match(a.archivo, /^avisos\/[0-9a-f]{40}\.json$/);
  assert.equal(a.archivo, b.archivo);
});
test('avisar: correo malo, ley que no está en camino o petición rota no guardan nada', async () => {
  const m = montarAvisos();
  for (const correo of ['', 'ana', 'ana@', 'ana@example', 'a b@example.com', 'ana@example.com,b@example.com', '`id`@example.com', 'x|calc&@example.com', '-a@example.com', 'a\u0007@example.com', `${'a'.repeat(250)}@example.com`, ['ana@example.com'], null])
    assert.equal((await avisar(m.d)(apuntar({ correo, leyes: ['regimen-local'] }))).status, 400);
  for (const leyes of [[], undefined, 'trebep', ['constitucion'], ['ley-39-2015'], ['trebep'], ['ley-40-2015'], ['igualdad'], ['violencia-de-genero'], ['__proto__'], [['transparencia']]])
    assert.equal((await avisar(m.d)(apuntar({ correo: 'ana@example.com', leyes }))).status, 400);
  assert.equal((await avisar(m.d)(apuntar({ correo: 'ana@example.com', leyes: ['regimen-local'] }, 'text/plain'))).status, 415); // otra web
  for (const roto of ['x', 'null']) assert.equal((await avisar(m.d)(apuntar(roto))).status, 400);
  assert.equal(m.guardados.length, 0);
});
test('avisar: la casilla trampa no guarda, y un fallo del almacén se dice', async () => {
  const m = montarAvisos();
  assert.equal((await avisar(m.d)(apuntar({ correo: 'ana@example.com', leyes: ['regimen-local'], web: 'x' }))).status, 200);
  assert.equal(m.guardados.length, 0);
  m.d.guardarAviso = async () => { throw new Error('caído'); };
  assert.equal((await avisar(m.d)(apuntar({ correo: 'ana@example.com', leyes: ['regimen-local'] }))).status, 502);
  assert.equal((await avisar(montarAvisos({ ...ENV, SECRETO_ENLACES: '' }).d)(apuntar({ correo: 'ana@example.com', leyes: ['regimen-local'] }))).status, 502);
});
test('cada ley en camino tiene su casilla en la portada y su enlace corto o su página', () => {
  const portada = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), { redirects } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const casillas = [...portada.matchAll(/name="leyes" value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(casillas.sort(), Object.keys(EN_CAMINO).sort());
  const cubre = (red, ley) => redirects.some((r) => new RegExp(`^${red}/:ley\\(([^)]*\\|)?${ley}(\\||\\))`).test(r.source));
  for (const ley of casillas) {
    assert.ok(cubre('/tt', ley) && cubre('/ig', ley), ley);
    assert.ok(cubre('', ley) || existsSync(new URL(`../${ley}.html`, import.meta.url)), ley);
  }
});
test('la Ley 39/2015 se cobra con su precio y entrega su propio archivo', async () => {
  const m = montar(); await comprar(m.d)(post({ slug: 'ley-39-2015', ref: 'ig', acepta: true, precio: 1 }));
  const c = m.creadas[0];
  assert.equal(c.line_items[0].price_data.unit_amount, LIBROS['ley-39-2015'].precio);
  assert.equal(c.metadata.slug, 'ley-39-2015');
  const n = montar({ s: sesion({ amount_total: LIBROS['ley-39-2015'].precio, metadata: { tipo: 'libro', slug: 'ley-39-2015', precio: String(LIBROS['ley-39-2015'].precio), ref: 'ig' } }) });
  let pedido; n.d.leerLibro = async (...a) => { pedido = a; return pdfDe(3); };
  const r = await descarga(n.d)(de('descarga'));
  assert.equal(r.status, 200);
  assert.match(JSON.stringify(pedido), /libros\/ley-39-2015\.pdf/);
  assert.match(r.headers.get('content-disposition'), /filename="La Ley 39-2015/);
});
test('el TREBEP se cobra con su precio y entrega su propio archivo', async () => {
  const m = montar(); await comprar(m.d)(post({ slug: 'trebep', ref: 'ig', acepta: true, precio: 1 }));
  const c = m.creadas[0];
  assert.equal(c.line_items[0].price_data.unit_amount, LIBROS['trebep'].precio);
  assert.equal(c.metadata.slug, 'trebep');
  const n = montar({ s: sesion({ amount_total: LIBROS['trebep'].precio, metadata: { tipo: 'libro', slug: 'trebep', precio: String(LIBROS['trebep'].precio), ref: 'ig' } }) });
  let pedido; n.d.leerLibro = async (...a) => { pedido = a; return pdfDe(3); };
  const r = await descarga(n.d)(de('descarga'));
  assert.equal(r.status, 200);
  assert.match(JSON.stringify(pedido), /libros\/trebep\.pdf/);
  assert.match(r.headers.get('content-disposition'), /filename="El TREBEP/);
});
const SUELTO = 2990, euros = (c) => `${(c / 100).toFixed(2).replace('.', ',')} €`;
const ESCRITOS = [euros(SUELTO), ...Object.entries(PACK).flatMap(([n, p]) => [euros(p), euros(n * SUELTO - p)])];
const DOS = { tipo: 'libro', slug: 'constitucion+trebep', precio: String(PACK[2]), ref: 'tt' };
const pack = (mas = {}) => sesion({ amount_total: PACK[2], metadata: DOS, ...mas });
const deLibro = (ruta, libro) => new Request(`https://tienda.test/api/${ruta}?pedido=${ID}${libro === undefined ? '' : `&libro=${libro}`}`, { headers: { cookie: COOKIE } });
test('pack: el servidor pone el precio según cuántos libros son, en cualquier orden', async () => {
  const m = montar(), r = await comprar(m.d)(post({ slugs: ['trebep', 'constitucion'], ref: 'tt', acepta: true, precio: 1 }));
  assert.equal(r.status, 200);
  const c = m.creadas[0];
  assert.equal(c.line_items.length, 1);
  assert.equal(c.line_items[0].price_data.unit_amount, 4990);
  assert.equal(c.metadata.slug, 'constitucion+trebep');
  assert.equal(c.metadata.precio, '4990');
  assert.equal(c.cancel_url, 'https://tienda.test/?ref=tt&libros=constitucion,trebep#pack');
  await comprar(m.d)(post({ slugs: Object.keys(LIBROS), acepta: true }));
  assert.equal(m.creadas[1].line_items[0].price_data.unit_amount, 8690);
  await comprar(m.d)(post({ slugs: ['trebep'], acepta: true }));
  assert.equal(m.creadas[2].line_items[0].price_data.unit_amount, 2990);
  assert.equal(m.creadas[2].metadata.slug, 'trebep');
});
test('pack: repetidos, inventados, vacíos o de otro tipo no llegan a Stripe', async () => {
  const m = montar();
  for (const slugs of [[], ['trebep', 'trebep'], ['trebep', 'transparencia'], ['trebep', '__proto__'], [['trebep'], 'constitucion'], ['constitucion+trebep'], [null], 'trebep', { 0: 'trebep' }])
    assert.equal((await comprar(m.d)(post({ slugs, acepta: true }))).status, 404, JSON.stringify(slugs));
  assert.equal((await comprar(m.d)(post({ slugs: ['trebep', 'constitucion'] }))).status, 400); // sin aceptar
  assert.equal(m.creadas.length, 0);
});
test('pack: siempre sale más barato que por separado, y hay precio para todos los libros juntos', () => {
  for (const [n, precio] of Object.entries(PACK)) assert.ok(precio < n * SUELTO);
  assert.equal(compraDe(Object.keys(LIBROS)).precio, PACK[Object.keys(LIBROS).length]);
});
test('pack: entrega cada libro comprado y ninguno más', async () => {
  const m = montar({ s: pack() }), leidos = []; m.d.leerLibro = async (a) => { leidos.push(a); return pdfDe(3); };
  for (const l of ['constitucion', 'trebep']) assert.equal((await descarga(m.d)(deLibro('descarga', l))).status, 200);
  assert.deepEqual(leidos, ['libros/constitucion.pdf', 'libros/trebep.pdf']);
  for (const l of ['ley-39-2015', 'otro', '__proto__', '', undefined]) assert.equal((await descarga(m.d)(deLibro('descarga', l))).status, 404, String(l));
  assert.equal(leidos.length, 2);
  assert.equal((await descarga(montar().d)(deLibro('descarga', 'trebep'))).status, 404); // quien compró solo la Constitución
  assert.deepEqual((await (await pedido(m.d)(de('pedido'))).json()).libros.map((l) => l.slug), ['constitucion', 'trebep']);
});
test('pack: sin pagar, devuelto, con otro importe o con un libro que no existe no se entrega', async () => {
  for (const [s, estado] of [[pack({ payment_status: 'unpaid' }), 402], [pack({ payment_intent: { latest_charge: { refunded: true } } }), 403], [pack({ amount_total: 2990 }), 404], [pack({ metadata: { ...DOS, slug: 'constitucion+otro' } }), 404], [pack({ metadata: { ...DOS, slug: 'constitucion+' } }), 404]])
    assert.equal((await descarga(montar({ s }).d)(deLibro('descarga', 'constitucion'))).status, estado);
});
test('pack: devolver un libro corta solo ese, y sin ninguno el pedido está devuelto', async () => {
  const con = (retirados) => montar({ s: pack({ payment_intent: { metadata: { retirados }, latest_charge: { refunded: false, amount_refunded: 2000, disputed: false } } }) }).d;
  assert.equal((await descarga(con('trebep'))(deLibro('descarga', 'trebep'))).status, 404);
  assert.equal((await descarga(con('trebep'))(deLibro('descarga', 'constitucion'))).status, 200);
  assert.deepEqual((await (await pedido(con('trebep'))(de('pedido'))).json()).libros.map((l) => l.slug), ['constitucion']);
  for (const todos of ['constitucion+trebep', 'trebep, constitucion', 'TREBEP; Constitucion']) assert.equal((await descarga(con(todos))(deLibro('descarga', 'constitucion'))).status, 403);
  assert.equal((await descarga(con(''))(deLibro('descarga', 'trebep'))).status, 200);
});
test('descarga: se anota la primera de cada libro, sin datos personales, y si no se puede anotar se entrega igual', async () => {
  const m = montar({ s: pack() }), nota = `descargas/${ID.slice(-8).toUpperCase()}-trebep.json`;
  await descarga(m.d)(deLibro('descarga', 'trebep')); const primera = m.notas.get(nota);
  let escrituras = 0; const crear = m.d.crearJson; m.d.crearJson = (...x) => { escrituras++; return crear(...x); };
  await descarga(m.d)(deLibro('descarga', 'trebep')); assert.equal(escrituras, 0); // repetir no gasta cuota
  assert.deepEqual([...m.notas.keys()], [nota]); assert.deepEqual(Object.keys(primera), ['fecha']); assert.equal(m.notas.get(nota), primera);
  m.d.topeNota = 20;
  for (const falla of ['leerJson', 'crearJson']) for (const f of [async () => { throw new Error('caído'); }, () => new Promise(() => {})]) // cae al momento o no contesta nunca
    assert.equal((await descarga({ ...m.d, [falla]: f })(deLibro('descarga', 'constitucion'))).status, 200);
});
test('correo: confirma que, una vez comprado, no hay devoluciones, en libro suelto y en pack', async () => {
  for (const s of [pack({ payment_intent: 'pi_1' }), sesion({ payment_intent: 'pi_1' })]) {
    const m = montar({ s }); await webhook(m.d)(await aviso(evento(s)));
    for (const x of [m.correos[0].texto, m.correos[0].html]) assert.match(x, /pierdes el derecho a desistir y no se admiten devoluciones\. Si el archivo falla, lo arreglamos/);
  }
});
test('pack: un solo correo con todos los títulos', async () => {
  const m = montar({ s: pack() }); await webhook(m.d)(await aviso(evento(pack({ payment_intent: 'pi_1' }))));
  assert.equal(m.correos.length, 1);
  for (const t of ['La Constitución, planta por planta', 'El TREBEP, cajón a cajón']) { assert.ok(m.correos[0].texto.includes(t)); assert.ok(m.correos[0].html.includes(t)); }
  assert.equal(m.correos[0].asunto, 'Tus libros: La Constitución y El TREBEP');
});
test('la portada ofrece en el pack los libros a la venta, con sus precios', () => {
  const portada = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.deepEqual([...portada.matchAll(/name="libros" value="([^"]+)"/g)].map((m) => m[1]).sort(), Object.keys(LIBROS).sort());
  const tarifas = Object.fromEntries([...portada.matchAll(/<li data-n="(\d)"><span>[^<]*<\/span><b>([^<]+)<\/b>/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual(tarifas, Object.fromEntries(Object.keys(LIBROS).map((_, i) => [i + 1, euros(precioDe(i + 1) || SUELTO)])));
});
test('la portada deja ver cada libro por dentro sin marcarlo, y cada ficha lleva a su contenido y al pack', () => {
  const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), portada = lee('index.html');
  const filas = [...portada.matchAll(/<li class="tomo"><a href="\/([^"]+)"[^>]*>.*?<\/a><label[^>]*><input type="checkbox" name="libros" value="([^"]+)"/g)];
  assert.deepEqual(filas.map((m) => m[1]).sort(), Object.keys(LIBROS).sort());
  for (const [, enlace, valor] of filas) assert.equal(enlace, valor);
  for (const slug of Object.keys(LIBROS)) {
    const ficha = lee(`${slug}.html`);
    assert.ok(ficha.includes(`href="/?libros=${slug}#pack"`) && ficha.includes('href="#trae"') && ficha.includes('id="trae"'), slug);
    assert.ok(ficha.includes(`/og-${slug}.png`) && existsSync(new URL(`../og-${slug}.png`, import.meta.url)), slug);
  }
});
test('el precio escrito en la web es el que se cobra', async () => {
  for (const f of ['index.html', 'constitucion.html', 'ley-39-2015.html', 'ley-40-2015.html', 'igualdad.html', 'trebep.html', 'regalo.html', 'regalo.js']) {
    const precios = (await readFile(new URL(`../${f}`, import.meta.url), 'utf8')).match(/\d+,\d\d €/g);
    assert.ok(precios.length); for (const l of Object.values(LIBROS)) assert.equal(l.precio, SUELTO);
    for (const p of precios) assert.ok(ESCRITOS.includes(p), `${f}: ${p}`);
  }
});
test('quien compró a otro precio sigue teniendo su libro', async () => {
  const s = sesion({ amount_total: 2490, metadata: { ...META, precio: '2490' } });
  assert.equal((await pedido(montar({ s }).d)(de('pedido'))).status, 200);
});
test('devoluciones: las casillas de compra dicen lo mismo que las condiciones', async () => {
  for (const f of ['index', 'constitucion', 'ley-39-2015', 'ley-40-2015', 'igualdad', 'trebep', 'condiciones']) {
    const h = readFileSync(new URL(`../${f}.html`, import.meta.url), 'utf8');
    assert.match(h, /una vez comprados?, (pierdo el derecho a desistir y )?no se admiten devoluciones/i); assert.doesNotMatch(h, /puedo pedir que me devuelvan|si todavía no has descargado/i);
  }
});
test('precios: cada libro de más cuesta menos que el anterior, y desde el sexto 10 €', () => {
  const total = [0, SUELTO, ...[2, 3, 4, 5, 6, 7, 12].map(precioDe)];
  assert.deepEqual(total.slice(1), [2990, 4990, 6490, 7690, 8690, 9690, 10690, 15690]);
  for (let n = 3; n <= 5; n++) assert.ok(total[n] - total[n - 1] < total[n - 1] - total[n - 2]);
  for (const f of ['constitucion', 'ley-39-2015', 'ley-40-2015', 'igualdad', 'trebep', 'index']) assert.match(readFileSync(new URL(`../${f}.html`, import.meta.url), 'utf8'), new RegExp(`segundo (libro )?te sale por ${(PACK[2] - SUELTO) / 100} ?(&nbsp;)?€ y el tercero por ${(PACK[3] - PACK[2]) / 100} ?(&nbsp;)?€`));
});

// Código de descuento: un Stripe y un almacén de mentira que recuerdan lo que pasa.
const TRES = Object.keys(LIBROS).slice(0, 3).join('+'), CODIGO = codigoDe(ID, ENV);
const tres = (mas = {}) => sesion({ amount_total: PACK[3], created: Math.floor(Date.now() / 1000), metadata: { tipo: 'libro', slug: TRES, precio: String(PACK[3]) }, ...mas });
function conCodigo(s = tres()) {
  const m = montar({ s }), pagos = new Map([[ID, s]]), versiones = new Map(); let n = 0;
  const checkout = { sessions: {
    create: async (p) => { m.creadas.push(p); const id = `cs_test_nuevoPago000${++n}`; pagos.set(id, { id, status: 'open' }); return { id, url: `https://checkout.stripe.com/c/pay/${n}` }; },
    retrieve: async (id) => { if (!pagos.has(id)) throw Object.assign(new Error('no'), { code: 'resource_missing' }); return pagos.get(id); },
    expire: async (id) => { const p = pagos.get(id); if (p.status !== 'open') throw new Error('no está abierto'); p.status = 'expired'; },
  } }, webhooks = m.d.stripe().webhooks;
  m.d.stripe = () => ({ checkout, webhooks });
  const crear = m.d.crearJson; m.d.crearJson = async (a, d) => { const si = await crear(a, d); if (si) versiones.set(a, 1); return si; };
  m.d.leerJson = async (a) => (m.notas.has(a) ? { datos: m.notas.get(a), version: versiones.get(a) } : null);
  m.d.guardarDeNuevo = async (a, d, v) => { if (versiones.get(a) !== v) throw new Error('ha cambiado'); m.notas.set(a, d); versiones.set(a, v + 1); };
  return { ...m, pagos, compra: (mas = {}) => comprar(m.d)(post({ slug: 'trebep', acepta: true, codigo: CODIGO, ...mas })) };
}
const ganado = async (s) => { const m = conCodigo(s); await pedido(m.d)(de('pedido')); return m; };

test('código: lo gana quien se lleva 3 libros o más, se ve al pagar y llega en el correo', async () => {
  const m = conCodigo(), d = await (await pedido(m.d)(de('pedido'))).json();
  assert.equal(d.regalo.codigo, CODIGO); assert.equal(d.regalo.porcentaje, 30);
  assert.deepEqual(m.notas.get(`codigos/${CODIGO}.json`), { pedido: ID });
  await webhook(m.d)(await aviso(evento(tres({ payment_intent: 'pi_1' }))));
  for (const x of [m.correos[0].texto, m.correos[0].html]) { assert.ok(x.includes(CODIGO)); assert.match(x, /una sola vez, hasta el \d+ de/); }
  for (const s of [pack(), sesion()]) {
    const o = conCodigo(s); assert.equal((await (await pedido(o.d)(de('pedido'))).json()).regalo, undefined);
    await webhook(o.d)(await aviso(evento({ ...s, payment_intent: 'pi_1' }))); assert.doesNotMatch(o.correos[0].texto, /PARRA-/); assert.equal(o.notas.size, 0);
  }
});
test('código: baja un 30 % un libro o un pack, y ese pago entrega sus libros', async () => {
  const m = await ganado(), r = await m.compra({ codigo: ` ${CODIGO.toLowerCase().replaceAll('-', ' ')} `, ref: 'tt' });
  assert.equal(r.status, 200);
  assert.equal(m.creadas[0].line_items[0].price_data.unit_amount, 2093);
  assert.deepEqual([m.creadas[0].metadata.precio, m.creadas[0].metadata.codigo], ['2093', CODIGO]);
  assert.equal(m.creadas[0].cancel_url, `https://tienda.test/trebep?ref=tt&codigo=${CODIGO}`);
  const s = sesion({ amount_total: 2093, metadata: m.creadas[0].metadata });
  assert.equal((await descarga(montar({ s }).d)(de('descarga'))).status, 200);
  const o = await ganado(); await o.compra({ slug: undefined, slugs: ['trebep', 'constitucion'] });
  assert.equal(o.creadas[0].line_items[0].price_data.unit_amount, rebajado(PACK[2]));
  assert.match(o.creadas[0].cancel_url, new RegExp(`&codigo=${CODIGO}#pack$`));
});
test('código: vale una sola vez, y volver atrás no lo gasta', async () => {
  const m = await ganado();
  assert.equal((await m.compra()).status, 200); assert.equal((await m.compra()).status, 200);
  assert.deepEqual([m.pagos.get('cs_test_nuevoPago0001').status, m.pagos.get('cs_test_nuevoPago0002').status], ['expired', 'open']); // nunca 2 abiertos
  m.pagos.get('cs_test_nuevoPago0002').status = 'complete';
  const r = await m.compra(); assert.equal(r.status, 400); assert.match((await r.json()).error, /ya se ha usado/); assert.equal(m.creadas.length, 2);
});
test('código: el pago con descuento se cierra a la media hora, y sin él no cambia nada', async () => {
  const m = await ganado(), antes = Math.floor(Date.now() / 1000); await m.compra(); await m.compra({ codigo: '' });
  const minutos = (m.creadas[0].expires_at - antes) / 60; assert.ok(minutos > 31 && minutos <= DESCUENTO.minutos + 1, String(minutos)); // Stripe pide 30 como poco
  assert.equal('expires_at' in m.creadas[1], false);
});
test('código: si el almacén no dice la versión, no se abre el pago', async () => {
  const m = await ganado(), leer = m.d.leerJson; m.d.leerJson = async (a) => { const n = await leer(a); return n && { ...n, version: '' }; };
  assert.equal((await m.compra()).status, 502); assert.equal(m.creadas.length, 0);
});
test('código: vale hasta que acaba en España el día escrito, un año después', () => {
  for (const [compra, dia, vale, noVale] of [
    ['2026-12-29T10:00:00Z', '29 de diciembre de 2027', '2027-12-29T22:59:00Z', '2027-12-29T23:01:00Z'],
    ['2027-03-01T23:30:00Z', '2 de marzo de 2028', '2028-03-02T22:59:00Z', '2028-03-02T23:01:00Z'], // en España ya era día 2
    ['2028-02-29T10:00:00Z', '1 de marzo de 2029', '2029-03-01T22:59:00Z', '2029-03-01T23:01:00Z'],
    ['2027-07-15T10:00:00Z', '15 de julio de 2028', '2028-07-15T21:59:00Z', '2028-07-15T22:01:00Z'],
  ]) { const p = { fecha: Date.parse(compra) }; assert.equal(hastaCuando(p), dia); assert.equal(caduco(p, Date.parse(vale)), false, vale); assert.equal(caduco(p, Date.parse(noVale)), true, noVale); }
});
test('código: 2 peticiones a la vez no dejan 2 pagos abiertos', async () => {
  const m = await ganado(), estados = (await Promise.all([m.compra(), m.compra(), m.compra()])).map((r) => r.status);
  assert.equal(estados.filter((e) => e === 200).length, 1);
  assert.equal([...m.pagos.values()].filter((p) => p.status === 'open').length, 1);
});
test('código: inventado, caducado, de un pedido devuelto o sin poder comprobarlo no abre el pago', async () => {
  for (const codigo of ['PARRA-AAAAA-AAAAA', 'x', 7, null, ['PARRA'], '../../avisos/a', 'Ñ'.repeat(99)]) { const m = await ganado(); assert.equal((await m.compra({ codigo })).status, 400, String(codigo)); assert.equal(m.creadas.length, 0); }
  const viejo = await ganado(tres({ created: Math.floor(Date.now() / 1000) - 367 * 86400 })), r = await viejo.compra();
  assert.equal(r.status, 400); assert.match((await r.json()).error, /caducó/);
  for (const pago of [{ latest_charge: { refunded: true } }, { latest_charge: { disputed: true, refunded: false } }, { metadata: { retirados: 'ley-39-2015' }, latest_charge: { refunded: false } }]) {
    const m = await ganado(); m.pagos.set(ID, tres({ payment_intent: pago })); assert.equal((await m.compra()).status, 400); assert.equal(m.creadas.length, 0);
  }
  const caido = await ganado(); caido.d.leerJson = async () => { throw new Error('caído'); }; assert.equal((await caido.compra()).status, 502); assert.equal(caido.creadas.length, 0);
  const cerca = await ganado(); assert.equal((await cerca.compra({ codigo: '' })).status, 200); assert.equal(cerca.creadas[0].line_items[0].price_data.unit_amount, SUELTO);
});
test('código: si no se puede apuntar, los libros se entregan igual y Stripe repite el aviso', async () => {
  const m = conCodigo(); m.d.crearJson = async () => { throw new Error('caído'); };
  const r = await pedido(m.d)(de('pedido')), d = await r.json(); assert.equal(r.status, 200); assert.equal(d.regalo, undefined); assert.equal(d.libros.length, 3);
  assert.equal((await webhook(m.d)(await aviso(evento(tres({ payment_intent: 'pi_1' }))))).status, 500); assert.equal(m.correos.length, 1);
});
test('código: no se confunde al copiarlo y cambia con cada pedido', () => {
  assert.match(CODIGO, /^PARRA-[A-HJKMNP-TV-Z2-9]{5}-[A-HJKMNP-TV-Z2-9]{5}$/);
  assert.equal(limpiarCodigo(CODIGO.toLowerCase()), CODIGO); assert.notEqual(codigoDe('cs_test_otroPedido123', ENV), CODIGO);
});
test('código: si el almacén se queda colgado, el aviso de Stripe no espera para siempre', async () => {
  const m = conCodigo(); m.d.leerJson = () => new Promise(() => {}); m.d.topeNota = 20;
  assert.equal((await webhook(m.d)(await aviso(evento(tres({ payment_intent: 'pi_1' }))))).status, 500); assert.equal(m.correos.length, 1);
});
test('código: ninguna página lo manda a la analítica', async () => {
  const { readdirSync } = await import('node:fs'), raiz = new URL('../', import.meta.url); let n = 0;
  for (const f of readdirSync(raiz).filter((x) => x.endsWith('.html'))) {
    const t = readFileSync(new URL(f, raiz), 'utf8'); if (!t.includes('/_vercel/insights/')) continue; n++;
    const w = {}; new Function('window', t.match(/<script>(window\.va=.*?)<\/script>/)[1])(w);
    const [nombre, limpia] = w.vaq[0]; assert.equal(nombre, 'beforeSend', f);
    assert.deepEqual(limpia({ type: 'pageview', url: `https://x.es/?ref=tt&codigo=${CODIGO}#pack` }), { type: 'pageview', url: 'https://x.es/?ref=tt#pack' }, f);
  }
  assert.ok(n >= 9);
});
