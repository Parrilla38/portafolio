import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { claveDe } from '../api/_lib/acceso.js';
import {
  ESTADO_BOE,
  claveDeCambioBoe,
  extraerNormasModificadoras,
  leyesVigiladas,
  parsearMetadatosBoe,
  rutaVigilarBoe,
  vigilarBoe,
} from '../api/_lib/boe.js';
import { LIBROS, VERSION_CONDICIONES } from '../api/_lib/catalogo.js';
import { correoDeActualizacion, correoDeCambioBoe, correoDeCompra, limpiarEnlaceBoe } from '../api/_lib/correo.js';
import {
  VENTANA_ACTUALIZACIONES_MS,
  baja,
  bajaGet,
  codigoDeBaja,
  codigoDeBajaActualizacion,
  ordenPanel,
  personaDe,
  verPanel,
} from '../api/_lib/panel.js';
import { cookieDeSesion } from '../api/_lib/sesion-panel.js';

const ENV = {
  PANEL_CLAVE: 'clave-de-prueba-larga',
  SECRETO_ENLACES: 's'.repeat(32),
  VERCEL_ENV: 'production',
  CRON_SECRET: 'cron-secreto-super-seguro-32chars',
};
const galleta = (env = ENV) => cookieDeSesion(env).split(';')[0];
const orden = (cuerpo, cookie = galleta()) =>
  new Request('https://tienda.test/api/panel', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify(cuerpo),
  });
const ver = (cookie = galleta()) => new Request('https://tienda.test/api/panel?dias=7', { headers: { cookie } });

const DIA_SEG = 86400;
const AHORA = Date.parse('2026-12-30T10:00:00Z');
const AHORA_SEG = Math.floor(AHORA / 1000);

const sesionCompra = (mas = {}) => ({
  id: 'cs_live_comprador00001',
  livemode: true,
  mode: 'payment',
  payment_status: 'paid',
  currency: 'eur',
  amount_total: 2990,
  created: AHORA_SEG - 10 * DIA_SEG,
  metadata: { tipo: 'libro', slug: 'constitucion', precio: '2990', ref: 'tt' },
  customer_details: { email: 'ana@example.com', name: 'Ana Pérez' },
  payment_intent: { latest_charge: { refunded: false, amount_refunded: 0, disputed: false }, metadata: {} },
  ...mas,
});

function montarPanel({ sesiones = [sesionCompra()], env = ENV, ahora = () => AHORA } = {}) {
  const caja = new Map();
  let avisos = [
    { archivo: `avisos/${'a'.repeat(40)}.json`, correo: 'ana@example.com', leyes: ['regimen-local'], ref: 'web', fecha: '2026-12-28T10:00:00Z' },
  ];
  const correos = [], esperas = [], peticionesBoe = [], stripeListArgs = [], listarJsonPrefijos = [], listarNombresPrefijos = [];
  let versionN = 0;

  return {
    caja,
    correos,
    esperas,
    peticionesBoe,
    stripeListArgs,
    listarJsonPrefijos,
    listarNombresPrefijos,
    avisos: () => avisos,
    d: {
      env,
      ahora,
      stripe: () => ({
        checkout: {
          sessions: {
            list: async function* (args) {
              stripeListArgs.push(args);
              // Simula paginación entregando sesiones en varios pasos
              for (const s of sesiones) yield s;
            },
          },
        },
      }),
      consultarMetricas: async () => [],
      leerAvisos: async () => avisos.map((a) => ({ ...a })),
      leerAviso: async (x) => avisos.find((a) => a.archivo === x) ?? null,
      borrarAvisos: async (xs) => { avisos = avisos.filter((a) => !xs.includes(a.archivo)); },
      leerJson: async (a) => (caja.has(a) ? structuredClone(caja.get(a)) : null),
      crearJson: async (a, datos) => {
        if (caja.has(a)) return false;
        caja.set(a, { datos: structuredClone(datos), version: `v${++versionN}` });
        return true;
      },
      guardarDeNuevo: async (a, datos, version) => {
        if (caja.has(a)) {
          if (version && caja.get(a).version !== version) throw new Error('versión cambiada');
          caja.set(a, { datos: structuredClone(datos), version: `v${++versionN}` });
          return;
        }
        avisos = avisos.map((x) => (x.archivo === a ? { ...datos, archivo: a } : x));
      },
      listarNombres: async (prefijo) => {
        listarNombresPrefijos.push(prefijo);
        return [...caja.keys()].filter((a) => a.startsWith(prefijo));
      },
      listarJson: async (prefijo) => {
        listarJsonPrefijos.push(prefijo);
        return [...caja]
          .filter(([a]) => a.startsWith(prefijo))
          .map(([archivo, { datos }]) => ({ archivo, datos: structuredClone(datos) }));
      },
      enviarCorreo: async (c) => { correos.push(c); },
      esperar: async (ms) => { esperas.push(ms); },
      pedir: async (url) => {
        peticionesBoe.push(url);
        return Response.json({ data: { fecha_actualizacion: '20261201T080000Z', titulo: 'Ley de prueba', estado_consolidacion: { texto: 'Finalizado' }, vigencia_agotada: 'N' } });
      },
    },
  };
}

// 1. Web, copy, legal y configuración
test('web y legal: destacan 1 año de actualizaciones incluidas, cumplen reglas de copy y mantienen CSP y cron', () => {
  const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const paginas = ['index.html', 'constitucion.html', 'ley-39-2015.html', 'ley-40-2015.html', 'trebep.html', 'igualdad.html', 'gracias.html', 'condiciones.html', 'privacidad.html'];
  const emojiRe = /\p{Extended_Pictographic}/u;
  const prohibidas = /\b(aprobarás|garantizado|método infalible)\b/i;

  for (const f of paginas) {
    const html = lee(f);
    assert.ok(!emojiRe.test(html), `Emoji prohibido en ${f}`);
    assert.ok(!prohibidas.test(html), `Palabra prohibida en ${f}`);
    assert.match(html, /1 año de actualizaciones|1 año completo de actualizaciones|actualizaciones incluidas durante 1 año|durante 1 año/i, f);
  }

  const portada = lee('index.html');
  assert.match(portada, /class="sello-act"/);
  assert.match(portada, /id="actualizado"/);
  assert.match(portada, /¿Qué pasa si cambia una ley después de comprar\?/);

  for (const slug of Object.keys(LIBROS)) {
    const ficha = lee(`${slug}.html`);
    assert.match(ficha, /<ul class="confia">[\s\S]*1 año de actualizaciones incluidas[\s\S]*<\/ul>/, slug);
    assert.match(ficha, /id="actualizado"/, slug);
    assert.match(ficha, /¿Está al día\?<\/summary><p>[\s\S]*1 año completo de actualizaciones/, slug);
  }

  const condiciones = lee('condiciones.html');
  assert.match(condiciones, /id="actualizaciones"/);
  assert.match(condiciones, /manda siempre el texto oficial del BOE/i);

  const privacidad = lee('privacidad.html');
  assert.match(privacidad, /Avisos de actualización de los libros que has comprado/);
  assert.match(privacidad, /enlace de baja/);

  assert.equal(VERSION_CONDICIONES, '2026-12-29-actualizaciones');
  for (const l of Object.values(LIBROS)) {
    assert.ok(Array.isArray(l.boe) && l.boe.length >= 1, l.slug);
    for (const id of l.boe) assert.match(id, /^BOE-A-\d{4}-\d+$/);
  }
  assert.deepEqual(LIBROS.igualdad.boe, ['BOE-A-2007-6115', 'BOE-A-2004-21760']);

  const vercel = JSON.parse(lee('vercel.json'));
  const csp = vercel.headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value;
  assert.ok(csp.includes("default-src 'self'"));
  assert.ok(csp.includes("connect-src 'self'"));
  assert.ok(csp.includes("form-action 'none'"));
  assert.deepEqual(vercel.crons, [{ path: '/api/vigilar-boe', schedule: '0 7 * * *' }]);
});

// 2. Correos (compra, actualización, cambio BOE)
test('correos: correoDeCompra, correoDeActualizacion y correoDeCambioBoe cumplen formato, escapado y cabeceras', () => {
  const compra = correoDeCompra(
    { libros: [LIBROS.constitucion], id: 'cs_live_1234567890abcdef', comprador: { pedido: '90ABCDEF' } },
    { base: 'https://www.parrillaopos.es', clave: 'a'.repeat(40) },
  );
  for (const cuerpo of [compra.texto, compra.html]) {
    assert.match(cuerpo, /1 año de actualizaciones/i);
    assert.match(cuerpo, /qué artículo y qué página cambian/i);
  }

  const codigoBaja = codigoDeBajaActualizacion(personaDe('ana@example.com', ENV), ENV);
  const act = correoDeActualizacion({
    libro: LIBROS.constitucion,
    fecha: '30 de diciembre de 2026',
    donde: 'Art. 49 y páginas 112-115 <revisadas>',
    resumen: 'Se actualiza la redacción del artículo 49.',
    enlaceBoe: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2024-3099',
    base: 'https://www.parrillaopos.es',
    pedidoId: 'cs_live_1234567890abcdef',
    clave: 'b'.repeat(40),
    codigoBaja,
  });
  assert.equal(act.asunto, 'Actualización de tu libro: La Constitución, planta por planta');
  assert.ok(act.html.includes('&lt;revisadas&gt;'));
  assert.ok(act.html.includes('https://www.boe.es/diario_boe/txt.php?id=BOE-A-2024-3099'));
  assert.ok(act.texto.includes('https://www.parrillaopos.es/gracias?pedido=cs_live_1234567890abcdef&clave=' + 'b'.repeat(40)));
  assert.ok(act.texto.includes(`/baja?a=${codigoBaja}`));
  assert.equal(act.cabeceras['List-Unsubscribe'], `<https://www.parrillaopos.es/api/baja?a=${codigoBaja}>`);
  assert.equal(act.cabeceras['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');

  // Enlace BOE no oficial se ignora como defensa en profundidad
  const sinBoe = correoDeActualizacion({
    libro: LIBROS.trebep,
    fecha: '30 de diciembre de 2026',
    donde: 'Art. 14',
    resumen: 'Cambio menor.',
    enlaceBoe: 'https://evil.example/boe',
    base: 'https://www.parrillaopos.es',
    pedidoId: 'cs_live_1234567890abcdef',
    clave: 'b'.repeat(40),
    codigoBaja,
  });
  assert.ok(!sinBoe.html.includes('evil.example'));
  assert.ok(!sinBoe.texto.includes('evil.example'));

  const boeMail = correoDeCambioBoe({
    cambio: {
      boeId: 'BOE-A-1978-31229',
      titulo: 'Constitución Española',
      fechaAnterior: '20240217T080000Z',
      fechaActual: '20261230T080000Z',
      normasModificadoras: ['BOE-A-2026-9999: SE MODIFICA el art. 49'],
      libros: [LIBROS.constitucion],
    },
    base: 'https://www.parrillaopos.es',
  });
  assert.match(boeMail.asunto, /BOE-A-1978-31229/);
  assert.ok(boeMail.html.includes('https://www.boe.es/buscar/act.php?id=BOE-A-1978-31229'));
  assert.ok(boeMail.html.includes('https://www.parrillaopos.es/panel'));
  assert.ok(boeMail.texto.includes('BOE-A-2026-9999'));
});

// 3. Baja específica de avisos de actualización
test('baja actualizaciones: firma HMAC, guarda solo hash y no borra la lista de espera', async () => {
  const m = montarPanel();
  const leerOriginal = m.d.leerJson;
  let lecturas = 0;
  m.d.leerJson = async (a) => { lecturas++; return leerOriginal(a); };

  const darse = (a) => baja(m.d)(new Request(`https://tienda.test/api/baja?a=${encodeURIComponent(a)}`, { method: 'POST' }));

  // Códigos manipulados o inválidos no tocan el almacén
  for (const malo of ['act-', 'act-123', `act-${'a'.repeat(64)}`, `act-${personaDe('ana@example.com', ENV)}${'0'.repeat(24)}`]) {
    assert.equal((await darse(malo)).status, 400, malo);
  }
  assert.equal(lecturas, 0);

  // Baja válida de actualizaciones
  const hash = personaDe('ana@example.com', ENV);
  const codigo = codigoDeBajaActualizacion(hash, ENV);
  const r = await darse(codigo);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { borrado: true, tipo: 'actualizaciones', yaEstaba: false });

  // El almacén solo guarda fecha bajo bajas-actualizaciones/<hash>.json, sin correo
  const guardado = m.caja.get(`bajas-actualizaciones/${hash}.json`);
  assert.ok(guardado);
  assert.deepEqual(Object.keys(guardado.datos), ['fecha']);
  assert.doesNotMatch(JSON.stringify([...m.caja]), /ana@example\.com/);

  // La lista de espera previa sigue intacta
  assert.equal(m.avisos().length, 1);
  // Repetir es idempotente
  assert.deepEqual(await (await darse(codigo)).json(), { borrado: true, tipo: 'actualizaciones', yaEstaba: true });

  // La baja de lista de espera previa sigue funcionando igual
  const codEspera = codigoDeBaja(hash, ENV);
  assert.deepEqual(await (await darse(codEspera)).json(), { borrado: true });
  assert.equal(m.avisos().length, 0);
});

// 4. Sistema de avisos de actualización: validación, filtros, ventana 365 días, deduplicación, privacidad
test('avisar-actualizacion: filtra por 365 días, compra más reciente, packs, devueltos/bloqueados/retirados y bajas', async () => {
  const sesiones = [
    // Ana: compró hace 400 días (fuera de ventana) y volvió a comprar hace 20 días -> entra con su compra más reciente
    sesionCompra({ id: 'cs_live_ana_antigua0001', created: AHORA_SEG - 400 * DIA_SEG, customer_details: { email: 'ANA@example.com', name: 'Ana' } }),
    sesionCompra({ id: 'cs_live_ana_reciente002', created: AHORA_SEG - 20 * DIA_SEG, customer_details: { email: 'ana@example.com', name: 'Ana' } }),
    // Luis: compró hace 364 días (dentro del año) -> entra
    sesionCompra({ id: 'cs_live_luis_dentro0003', created: AHORA_SEG - 364 * DIA_SEG, customer_details: { email: 'luis@example.com', name: 'Luis' } }),
    // Marta: compró hace 366 días (fuera del año) -> NO entra
    sesionCompra({ id: 'cs_live_marta_fuera0004', created: AHORA_SEG - 366 * DIA_SEG, customer_details: { email: 'marta@example.com', name: 'Marta' } }),
    // Elena: pack constitucion+trebep hace 15 días, sin retirar constitucion -> entra
    sesionCompra({ id: 'cs_live_elena_pack00005', created: AHORA_SEG - 15 * DIA_SEG, amount_total: 4990, metadata: { tipo: 'libro', slug: 'constitucion+trebep', precio: '4990' }, customer_details: { email: 'elena@example.com', name: 'Elena' } }),
    // Carlos: pack constitucion+trebep pero constitucion retirada -> NO entra
    sesionCompra({ id: 'cs_live_carlos_retir006', created: AHORA_SEG - 5 * DIA_SEG, amount_total: 4990, metadata: { tipo: 'libro', slug: 'constitucion+trebep', precio: '4990' }, customer_details: { email: 'carlos@example.com', name: 'Carlos' }, payment_intent: { metadata: { retirados: 'constitucion' }, latest_charge: { refunded: false, amount_refunded: 2000, disputed: false } } }),
    // Sara: devuelta -> NO entra
    sesionCompra({ id: 'cs_live_sara_devuel0007', created: AHORA_SEG - 5 * DIA_SEG, customer_details: { email: 'sara@example.com', name: 'Sara' }, payment_intent: { latest_charge: { refunded: true, amount_refunded: 2990, disputed: false } } }),
    // Pablo: bloqueado -> NO entra
    sesionCompra({ id: 'cs_live_pablo_bloq00008', created: AHORA_SEG - 5 * DIA_SEG, customer_details: { email: 'pablo@example.com', name: 'Pablo' }, payment_intent: { metadata: { bloqueado: 'si' }, latest_charge: { refunded: false, amount_refunded: 0, disputed: false } } }),
    // Nora: disputada -> NO entra
    sesionCompra({ id: 'cs_live_nora_disp000009', created: AHORA_SEG - 5 * DIA_SEG, customer_details: { email: 'nora@example.com', name: 'Nora' }, payment_intent: { latest_charge: { refunded: false, amount_refunded: 0, disputed: true } } }),
    // Iván: dado de baja de actualizaciones -> NO entra
    sesionCompra({ id: 'cs_live_ivan_baja000010', created: AHORA_SEG - 5 * DIA_SEG, customer_details: { email: 'ivan@example.com', name: 'Iván' } }),
    // Pago de prueba en producción -> NO entra
    sesionCompra({ id: 'cs_test_prueba000000011', livemode: false, created: AHORA_SEG - 2 * DIA_SEG, customer_details: { email: 'test@example.com', name: 'Test' } }),
    // Compra de Coposita -> NO entra
    sesionCompra({ id: 'cs_live_coposita0000012', created: AHORA_SEG - 2 * DIA_SEG, metadata: { usuario_id: 'u1' }, customer_details: { email: 'copo@example.com', name: 'Copo' } }),
    // Compra antigua (400 días) + reciente devuelta -> NO entra
    sesionCompra({ id: 'cs_live_diego_vieja0013', created: AHORA_SEG - 400 * DIA_SEG, customer_details: { email: 'diego@example.com', name: 'Diego' } }),
    sesionCompra({ id: 'cs_live_diego_dev000014', created: AHORA_SEG - 10 * DIA_SEG, customer_details: { email: 'diego@example.com', name: 'Diego' }, payment_intent: { latest_charge: { refunded: true, amount_refunded: 2990, disputed: false } } }),
  ];

  const m = montarPanel({ sesiones });
  // Iván se dio de baja de actualizaciones
  await m.d.crearJson(`bajas-actualizaciones/${personaDe('ivan@example.com', ENV)}.json`, { fecha: '2026-12-29T00:00:00Z' });

  // Sin sesión -> 401
  assert.equal((await ordenPanel(m.d)(orden({ orden: 'avisar-actualizacion', slug: 'constitucion', fecha: '30/12/2026', donde: 'Art. 49', resumen: 'Cambio art. 49.' }, ''))).status, 401);

  // Validaciones de entrada
  for (const mal of [
    { slug: 'regimen-local', fecha: '30/12/2026', donde: 'Art. 1', resumen: 'Cambio.' },
    { slug: 'constitucion', fecha: '', donde: 'Art. 1', resumen: 'Cambio.' },
    { slug: 'constitucion', fecha: '30/12/2026', donde: 'A', resumen: 'Cambio.' },
    { slug: 'constitucion', fecha: '30/12/2026', donde: 'Art. 1', resumen: 'Abc' },
    { slug: 'constitucion', fecha: '30/12/2026', donde: 'Art. 1', resumen: 'Cambio válido.', enlaceBoe: 'https://otro.es/boe' },
    { slug: 'constitucion', fecha: '30/12/2026', donde: 'Art. 1', resumen: 'Cambio válido.', enlaceBoe: 'http://www.boe.es/a' },
    { slug: 'constitucion', fecha: '30/12/2026', donde: 'Art. 1', resumen: 'Cambio válido.', actualizacionId: '../escape' },
  ]) {
    assert.equal((await ordenPanel(m.d)(orden({ orden: 'avisar-actualizacion', ...mal }))).status, 400, JSON.stringify(mal));
  }
  assert.equal(m.correos.length, 0);

  // Envío válido
  const resp = await ordenPanel(m.d)(orden({
    orden: 'avisar-actualizacion',
    slug: 'constitucion',
    actualizacionId: 'reforma-art-49',
    fecha: '30 de diciembre de 2026',
    donde: 'Art. 49 y páginas 112-115',
    resumen: 'Actualizamos el texto del artículo 49 y sus trucos.',
    enlaceBoe: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2024-3099',
  }));
  assert.equal(resp.status, 200);
  const res = await resp.json();
  assert.deepEqual(res, {
    actualizacionId: 'reforma-art-49',
    slug: 'constitucion',
    enviados: 3,
    fallidos: 0,
    quedan: 0,
    totalElegibles: 3,
    yaNotificados: 3,
    lleno: false,
  });

  // Solo Ana (con su pedido reciente), Luis (364 días) y Elena (pack)
  assert.deepEqual(m.correos.map((c) => c.para).sort(), ['ana@example.com', 'elena@example.com', 'luis@example.com']);
  const correoAna = m.correos.find((c) => c.para === 'ana@example.com');
  assert.ok(correoAna.texto.includes('pedido=cs_live_ana_reciente002'));
  assert.ok(correoAna.texto.includes(`clave=${claveDe('cs_live_ana_reciente002', ENV)}`));
  assert.equal(correoAna.clave, `act-constitucion-reforma-art-49-${personaDe('ana@example.com', ENV)}`);

  // El Blob de actualizaciones NO contiene correos, nombres ni IDs de Stripe
  const blobAct = m.caja.get('actualizaciones/constitucion/reforma-art-49.json').datos;
  const serializado = JSON.stringify(blobAct);
  assert.doesNotMatch(serializado, /@example\.com|Ana|Luis|Elena|cs_live_/);
  assert.equal(blobAct.notificados.length, 3);
  assert.ok(blobAct.notificados.every((h) => /^[0-9a-f]{40}$/.test(h)));

  // GET /api/panel devuelve resumen sin correos, nombres, hashes ni IDs de Stripe
  const panelTexto = await (await verPanel(m.d)(ver())).text();
  assert.doesNotMatch(panelTexto, /@example\.com|cs_live_/);
  for (const h of blobAct.notificados) assert.ok(!panelTexto.includes(h));
  const panelJson = JSON.parse(panelTexto);
  assert.equal(panelJson.actualizaciones.length, 1);
  assert.equal(panelJson.actualizaciones[0].notificados, 3);
  assert.equal(panelJson.actualizaciones[0].id, 'reforma-art-49');

  // Repetir con el mismo actualizacionId no envía duplicados
  const rep = await (await ordenPanel(m.d)(orden({
    orden: 'avisar-actualizacion',
    slug: 'constitucion',
    actualizacionId: 'reforma-art-49',
    fecha: '30 de diciembre de 2026',
    donde: 'Art. 49 y páginas 112-115',
    resumen: 'Actualizamos el texto del artículo 49 y sus trucos.',
  }))).json();
  assert.equal(rep.enviados, 0);
  assert.equal(rep.quedan, 0);
  assert.equal(m.correos.length, 3);
  assert.equal(VENTANA_ACTUALIZACIONES_MS, 365 * 86400 * 1000);
});

test('avisar-actualizacion: tandas de 40, pausa 600 ms, parada en 429 y reanudación sin duplicados', async () => {
  const sesiones = Array.from({ length: 45 }, (_, i) =>
    sesionCompra({
      id: `cs_live_lote${String(i).padStart(10, '0')}`,
      customer_details: { email: `user${i}@example.com`, name: `Usuario ${i}` },
    }),
  );
  const m = montarPanel({ sesiones });
  const payload = {
    orden: 'avisar-actualizacion',
    slug: 'constitucion',
    actualizacionId: 'tanda-grande',
    fecha: '30 de diciembre de 2026',
    donde: 'Art. 10 y pág. 50',
    resumen: 'Reforma en bloque.',
  };

  // Primera tanda: 40 enviados, 5 quedan, 39 pausas de 600 ms
  const r1 = await (await ordenPanel(m.d)(orden(payload))).json();
  assert.equal(r1.enviados, 40);
  assert.equal(r1.quedan, 5);
  assert.equal(r1.lleno, false);
  assert.equal(m.esperas.length, 39);
  assert.ok(m.esperas.every((ms) => ms === 600));

  // Segunda tanda: envía solo los 5 que faltan sin repetir ninguno
  const r2 = await (await ordenPanel(m.d)(orden(payload))).json();
  assert.equal(r2.enviados, 5);
  assert.equal(r2.quedan, 0);
  assert.equal(r2.yaNotificados, 45);
  assert.equal(new Set(m.correos.map((c) => c.para)).size, 45);

  // Parada en HTTP 429 guarda los enviados hasta ese momento y permite reanudar
  const m429 = montarPanel({ sesiones: sesiones.slice(0, 5) });
  let enviadosAntes = 0;
  m429.d.enviarCorreo = async (c) => {
    if (enviadosAntes === 2) throw Object.assign(new Error('cupo'), { estado: 429 });
    enviadosAntes++;
    m429.correos.push(c);
  };
  const p1 = await (await ordenPanel(m429.d)(orden({ ...payload, actualizacionId: 'prueba-429' }))).json();
  assert.equal(p1.enviados, 2);
  assert.equal(p1.fallidos, 1);
  assert.equal(p1.quedan, 3);
  assert.equal(p1.lleno, true);

  m429.d.enviarCorreo = async (c) => { m429.correos.push(c); };
  const p2 = await (await ordenPanel(m429.d)(orden({ ...payload, actualizacionId: 'prueba-429' }))).json();
  assert.equal(p2.enviados, 3);
  assert.equal(p2.quedan, 0);
  assert.equal(new Set(m429.correos.map((c) => c.para)).size, 5);
});

// 5. Vigilante del BOE y cron
test('boe: parseo de metadatos y extracción de normas modificadoras', () => {
  const meta = parsearMetadatosBoe(
    { data: { fecha_actualizacion: '20261230T080000Z', titulo: 'Constitución Española', estado_consolidacion: { codigo: '3', texto: 'Finalizado' }, vigencia_agotada: 'N' } },
    'BOE-A-1978-31229',
  );
  assert.deepEqual(meta, {
    boeId: 'BOE-A-1978-31229',
    titulo: 'Constitución Española',
    fechaActualizacion: '20261230T080000Z',
    estadoConsolidacion: 'Finalizado',
    vigenciaAgotada: 'N',
  });
  assert.throws(() => parsearMetadatosBoe({ data: {} }, 'BOE-A-1978-31229'), /fecha_actualizacion/);

  const normas = extraerNormasModificadoras({
    data: {
      referencias: {
        posteriores: [
          { id_norma: 'BOE-A-2011-15210', relacion: { texto: 'SE MODIFICA' }, texto: 'SE MODIFICA el art. 135' },
          { id_norma: 'BOE-A-2024-3099', relacion: { texto: 'SE MODIFICA' }, texto: 'SE MODIFICA el art. 49' },
          { id_norma: 'BOE-A-2020-1000', relacion: { texto: 'SE CITA' }, texto: 'SE CITA en preámbulo' },
        ],
      },
    },
  });
  assert.deepEqual(normas, [
    'BOE-A-2024-3099: SE MODIFICA el art. 49',
    'BOE-A-2011-15210: SE MODIFICA el art. 135',
  ]);
  assert.deepEqual(extraerNormasModificadoras({ data: { referencias: { posteriores: { id_norma: 'BOE-A-2025-1', texto: 'SE DEROGA disp. 1' } } } }), ['BOE-A-2025-1: SE DEROGA disp. 1']);
});

test('vigilarBoe: primera ejecución crea línea base sin alarma; cambio envía correo y fallo de envío reintenta al día siguiente', async () => {
  const m = montarPanel();
  const fechas = Object.fromEntries(leyesVigiladas().map((l) => [l.boeId, '20261201T080000Z']));
  let analisisFalla = false;

  m.d.pedir = async (url) => {
    const id = url.match(/id\/([^/]+)\//)[1];
    if (url.endsWith('/analisis')) {
      if (analisisFalla) return new Response('error', { status: 500 });
      return Response.json({
        data: {
          referencias: {
            posteriores: [{ id_norma: 'BOE-A-2026-8888', relacion: { texto: 'SE MODIFICA' }, texto: 'SE MODIFICA el art. 21' }],
          },
        },
      });
    }
    return Response.json({
      data: {
        fecha_actualizacion: fechas[id],
        titulo: `Ley ${id}`,
        estado_consolidacion: { texto: 'Finalizado' },
        vigencia_agotada: 'N',
      },
    });
  };

  // 1. Primera ejecución: inicializa las 6 leyes sin enviar ningún correo
  const r1 = await vigilarBoe(m.d, { base: 'https://www.parrillaopos.es' });
  assert.equal(r1.total, 6);
  assert.equal(r1.inicializadas, 6);
  assert.equal(r1.cambios.length, 0);
  assert.equal(r1.errores.length, 0);
  assert.equal(m.correos.length, 0);
  assert.ok(m.caja.has(ESTADO_BOE));

  // 2. Segunda ejecución sin cambios: 0 correos
  const r2 = await vigilarBoe(m.d, { base: 'https://www.parrillaopos.es' });
  assert.equal(r2.inicializadas, 0);
  assert.equal(r2.cambios.length, 0);
  assert.equal(m.correos.length, 0);

  // 3. Cambia BOE-A-2007-6115 (Igualdad) pero falla el correo -> no actualiza estado.json para reintentar
  fechas['BOE-A-2007-6115'] = '20261230T090000Z';
  const enviarBien = m.d.enviarCorreo;
  m.d.enviarCorreo = async () => { throw new Error('Resend caído'); };
  const r3 = await vigilarBoe(m.d, { base: 'https://www.parrillaopos.es' });
  assert.equal(r3.cambios.length, 0);
  assert.equal(r3.errores.length, 1);
  assert.equal(m.caja.get(ESTADO_BOE).datos.leyes['BOE-A-2007-6115'].fechaActualizacion, '20261201T080000Z');

  // 4. Al día siguiente vuelve Resend (aunque /analisis falle) -> envía correo y actualiza estado.json
  m.d.enviarCorreo = enviarBien;
  analisisFalla = true;
  const r4 = await vigilarBoe(m.d, { base: 'https://www.parrillaopos.es' });
  assert.equal(r4.cambios.length, 1);
  assert.equal(r4.errores.length, 0);
  assert.equal(m.correos.length, 1);
  assert.equal(m.correos[0].para, 'parrilla38apps@gmail.com');
  assert.equal(m.correos[0].clave, claveDeCambioBoe('BOE-A-2007-6115', '20261230T090000Z'));
  assert.ok(m.correos[0].texto.includes('Igualdad y Violencia de Género'));
  assert.equal(m.caja.get(ESTADO_BOE).datos.leyes['BOE-A-2007-6115'].fechaActualizacion, '20261230T090000Z');

  // 5. Cambia Constitución con /analisis operativo -> incluye normas modificadoras y usa AVISO_BOE_CORREO si existe
  analisisFalla = false;
  m.d.env = { ...ENV, AVISO_BOE_CORREO: 'alertas@example.com' };
  fechas['BOE-A-1978-31229'] = '20261231T080000Z';
  const r5 = await vigilarBoe(m.d, { base: 'https://www.parrillaopos.es' });
  assert.equal(r5.cambios.length, 1);
  assert.equal(m.correos[1].para, 'alertas@example.com');
  assert.ok(m.correos[1].texto.includes('BOE-A-2026-8888: SE MODIFICA el art. 21'));
});

test('vigilar-boe endpoint y orden comprobar-boe: autorización estricta por CRON_SECRET y sesión del panel', async () => {
  const m = montarPanel();
  const req = (headers = {}) => new Request('https://tienda.test/api/vigilar-boe', { method: 'GET', headers });

  // Sin CRON_SECRET en entorno -> 503 sin filtrar nada
  const sinSecreto = await rutaVigilarBoe({ ...m.d, env: { ...ENV, CRON_SECRET: '' } })(req({ authorization: 'Bearer x' }));
  assert.equal(sinSecreto.status, 503);
  assert.ok(!(await sinSecreto.text()).includes('CRON_SECRET'));

  // Sin cabecera o token incorrecto -> 401
  for (const headers of [{}, { authorization: 'Basic abc' }, { authorization: 'Bearer mal' }, { authorization: `Bearer ${ENV.CRON_SECRET}x` }]) {
    assert.equal((await rutaVigilarBoe(m.d)(req(headers))).status, 401);
  }

  // Con CRON_SECRET correcto -> 200
  const ok = await rutaVigilarBoe(m.d)(req({ authorization: `Bearer ${ENV.CRON_SECRET}` }));
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.total, 6);
  assert.equal(body.inicializadas, 6);

  // Comprobación manual desde /panel: exige sesión
  assert.equal((await ordenPanel(m.d)(orden({ orden: 'comprobar-boe' }, ''))).status, 401);
  const manual = await ordenPanel(m.d)(orden({ orden: 'comprobar-boe' }));
  assert.equal(manual.status, 200);
  assert.equal((await manual.json()).boe.leyes.length, 6);
});

// 6. Correcciones de auditoría: reanudación al día siguiente, GET /api/baja, CRON_SECRET corto, enlaceBoe con new URL(), Stripe status:complete, listarNombres sin N+1 y presupuesto BOE
test('auditoría: reanudación al día siguiente con actualizacionId explícito, sin duplicados y metadatos completos en GET /api/panel', async () => {
  const sesiones = Array.from({ length: 42 }, (_, i) =>
    sesionCompra({
      id: `cs_live_dia${String(i).padStart(11, '0')}`,
      customer_details: { email: `op${i}@example.com`, name: `Opositor ${i}` },
    }),
  );
  // Añade una sesión con latest_charge sin expandir para verificar defensa en profundidad
  sesiones.push(sesionCompra({ id: 'cs_live_sin_expand001', customer_details: { email: 'sinexpand@example.com', name: 'Sin Expandir' }, payment_intent: 'pi_sin_expandir' }));

  let reloj = AHORA;
  const m = montarPanel({ sesiones, ahora: () => reloj });
  await m.d.crearJson(`bajas-actualizaciones/${personaDe('op0@example.com', ENV)}.json`, { fecha: '2026-12-29T00:00:00Z' });

  // Día 1: primera tanda (40 de 41 elegibles porque op0 está dado de baja y sin_expand se descarta)
  const r1 = await (await ordenPanel(m.d)(orden({
    orden: 'avisar-actualizacion',
    slug: 'constitucion',
    fecha: '30 de diciembre de 2026',
    donde: 'Art. 49 y pág. 112',
    resumen: 'Actualización del artículo 49.',
    enlaceBoe: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2024-3099',
  }))).json();
  assert.equal(r1.enviados, 40);
  assert.equal(r1.quedan, 1);
  assert.equal(r1.totalElegibles, 41);

  // Verifica status: 'complete' en Stripe y listarNombres sin N+1 para bajas-actualizaciones/
  assert.equal(m.stripeListArgs[0].status, 'complete');
  assert.deepEqual(m.stripeListArgs[0].expand, ['data.payment_intent.latest_charge']);
  assert.ok(m.listarNombresPrefijos.includes('bajas-actualizaciones/'));
  assert.ok(!m.listarJsonPrefijos.includes('bajas-actualizaciones/'));
  assert.ok(!m.correos.some((c) => c.para === 'sinexpand@example.com'));

  // GET /api/panel devuelve todos los metadatos para reanudar sin PII ni hashes
  const panelTexto = await (await verPanel(m.d)(ver())).text();
  assert.doesNotMatch(panelTexto, /@example\.com|cs_live_/);
  const actPanel = JSON.parse(panelTexto).actualizaciones[0];
  assert.equal(actPanel.id, r1.actualizacionId);
  assert.equal(actPanel.slug, 'constitucion');
  assert.equal(actPanel.fecha, '30 de diciembre de 2026');
  assert.equal(actPanel.donde, 'Art. 49 y pág. 112');
  assert.equal(actPanel.resumen, 'Actualización del artículo 49.');
  assert.equal(actPanel.enlaceBoe, 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2024-3099');
  assert.equal(actPanel.notificados, 40);

  // Día 2 (24 horas después): reanudación explícita con actPanel.id envía solo el 1 comprador que faltaba, 0 duplicados
  reloj = AHORA + 86400 * 1000;
  const r2 = await (await ordenPanel(m.d)(orden({
    orden: 'avisar-actualizacion',
    actualizacionId: actPanel.id,
    slug: actPanel.slug,
    fecha: actPanel.fecha,
    donde: actPanel.donde,
    resumen: actPanel.resumen,
    enlaceBoe: actPanel.enlaceBoe,
  }))).json();
  assert.equal(r2.actualizacionId, actPanel.id);
  assert.equal(r2.enviados, 1);
  assert.equal(r2.quedan, 0);
  assert.equal(r2.yaNotificados, 41);
  assert.equal(m.correos.length, 41);
  assert.equal(new Set(m.correos.map((c) => c.para)).size, 41);

  // Panel cliente incluye botón Reanudar y Empezar aviso nuevo
  const panelJs = readFileSync(new URL('../panel.js', import.meta.url), 'utf8');
  assert.match(panelJs, /texto:'Reanudar'/);
  assert.match(panelJs, /texto:'Empezar aviso nuevo'/);
});

test('auditoría: GET /api/baja redirige 302 a /baja sin mutar estado y CRON_SECRET corto devuelve 503', async () => {
  const codigoAct = codigoDeBajaActualizacion(personaDe('ana@example.com', ENV), ENV);
  const rAct = bajaGet(new Request(`https://tienda.test/api/baja?a=${codigoAct}`, { method: 'GET' }));
  assert.equal(rAct.status, 302);
  assert.equal(rAct.headers.get('location'), `/baja?a=${codigoAct}`);
  assert.equal(rAct.headers.get('cache-control'), 'private, no-store');

  const rMal = bajaGet(new Request('https://tienda.test/api/baja?a=https://evil.test', { method: 'GET' }));
  assert.equal(rMal.status, 302);
  assert.equal(rMal.headers.get('location'), '/baja');

  const m = montarPanel();
  for (const corto of ['', '123456789012345', 'corto']) {
    const r = await rutaVigilarBoe({ ...m.d, env: { ...ENV, CRON_SECRET: corto } })(
      new Request('https://tienda.test/api/vigilar-boe', { headers: { authorization: `Bearer ${corto}` } }),
    );
    assert.equal(r.status, 503, corto);
  }

  // Presupuesto global de tiempo en vigilarBoe: corta limpiamente y guarda estado
  const resTiempo = await vigilarBoe({ ...m.d, presupuestoMs: -1 }, { base: 'https://www.parrillaopos.es' });
  assert.equal(resTiempo.errores[0].fase, 'tiempo');
  assert.ok(m.caja.has(ESTADO_BOE));
});

test('auditoría: validación estricta de enlaceBoe con new URL() rechaza casos peligrosos', async () => {
  assert.equal(limpiarEnlaceBoe('https://www.boe.es/diario_boe/txt.php?id=BOE-A-2024-3099'), 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2024-3099');
  const invalidos = [
    'https://www.boe.es/',
    'https://www.boe.es',
    'http://www.boe.es/buscar/act.php?id=BOE-A-1978-31229',
    'https://user:pass@www.boe.es/buscar/act.php?id=BOE-A-1978-31229',
    'https://www.boe.es:8443/buscar/act.php?id=BOE-A-1978-31229',
    'https://www.boe.es/buscar/act.php?id=BOE-A-1978-31229\nX',
    'https://www.boe.es/buscar/act.php?id="x"',
    'https://www.boe.es/buscar/act.php?id=<script>',
    'https://www.boe.es.evil.test/buscar/act.php?id=BOE-A-1978-31229',
    'javascript:alert(1)',
  ];
  const m = montarPanel();
  for (const enlaceBoe of invalidos) {
    assert.equal(limpiarEnlaceBoe(enlaceBoe), null, enlaceBoe);
    const r = await ordenPanel(m.d)(orden({
      orden: 'avisar-actualizacion',
      slug: 'constitucion',
      fecha: '30/12/2026',
      donde: 'Art. 1',
      resumen: 'Cambio válido.',
      enlaceBoe,
    }));
    assert.equal(r.status, 400, enlaceBoe);
  }
  assert.equal(m.correos.length, 0);
});
