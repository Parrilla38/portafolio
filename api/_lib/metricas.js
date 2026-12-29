import { LIBROS, libroConLey } from './catalogo.js';

// Los números del panel. Visitas y clics salen de Vercel Web Analytics; las ventas, de Stripe. Aquí no se guarda nada.
const ZONA = 'Europe/Madrid', DIA = 86400000, TOPE_PAGOS = 3000;
const deMadrid = new Intl.DateTimeFormat('sv-SE', { timeZone: ZONA, dateStyle: 'short', timeStyle: 'medium' });
/** El día de España, AAAA-MM-DD. */
export const diaDe = (ms) => deMadrid.format(ms).slice(0, 10);
/** El instante en que empieza ese día en España, también con el cambio de hora. */
export function medianoche(dia) {
  const utc = Date.parse(`${dia}T00:00:00Z`);
  for (const horas of [2, 1]) if (deMadrid.format(utc - horas * 3600000) === `${dia} 00:00:00`) return utc - horas * 3600000;
  return utc;
}
/** Los últimos `dias` días, contando hoy. */
export function listaDeDias(dias, ahora = Date.now()) {
  const hoy = Date.parse(`${diaDe(ahora)}T12:00:00Z`);
  return Array.from({ length: dias }, (_, i) => new Date(hoy - (dias - 1 - i) * DIA).toISOString().slice(0, 10));
}

/**
 * Pregunta a la API oficial de Vercel Web Analytics. `que`: visits o events; `por`: en qué se reparte.
 * `personas` son distintas dentro de cada día. Fuera de los días, las horas de inicio y fin se respetan.
 */
export async function consultarVercel({ que, por, desde, hasta, filtro, limite = 100 }, env, pedir = fetch) {
  if (!env.METRICAS_TOKEN || !env.METRICAS_EQUIPO || !env.METRICAS_PROYECTO) throw new Error('faltan las variables METRICAS_');
  const q = new URLSearchParams({ teamId: env.METRICAS_EQUIPO, projectId: env.METRICAS_PROYECTO, since: desde, until: hasta, limit: limite, ...(filtro ? { filter: filtro } : {}) });
  for (const p of por) q.append('by', p);
  const r = await pedir(`https://api.vercel.com/v1/query/web-analytics/${que}/aggregate?${q}`, { signal: AbortSignal.timeout(15000), headers: { Authorization: `Bearer ${env.METRICAS_TOKEN}` } });
  if (!r.ok) throw new Error(`Vercel respondió ${r.status}`);
  return (await r.json()).data.map(({ visitors, pageviews, count, ...f }) => ({ ...f, personas: visitors ?? 0, veces: pageviews ?? count ?? 0 }));
}

// Vercel devuelve como mucho 100 filas y junta el resto en «Others»: estos se piden aparte para que su total sea siempre exacto.
const CLAVE = ['comprar', 'comprar_pack', 'avisame', 'llega_tt', 'llega_ig', 'llega_aviso'], RESTO = 'Others';

export async function visitasYClics({ consultar, env, dias, ahora }) {
  const desde = medianoche(dias[0]), q = (o) => consultar({ desde, hasta: ahora, ...o }, env);
  const libros = Object.values(LIBROS);
  const [porDia, paginas, clics, clave, origenes, aparatos, ...fichas] = await Promise.all([
    // Vercel corta los días en horario UTC y no da más de 62 de una vez
    Promise.all(dias.filter((_, i) => i % 60 === 0).map((d) => q({ que: 'visits', por: ['day'], desde: Date.parse(d), hasta: Math.min(ahora, Date.parse(d) + 59 * DIA) }))).then((t) => t.flat()),
    q({ que: 'visits', por: ['requestPath'] }),
    q({ que: 'events', por: ['eventName', 'requestPath'] }),
    q({ que: 'events', por: ['eventName'], filtro: `eventName in (${CLAVE.map((c) => `'${c}'`).join(',')})` }),
    q({ que: 'visits', por: ['referrerHostname'], limite: 30 }),
    q({ que: 'visits', por: ['deviceType'] }),
    // El embudo de cada libro cuenta desde que se puede comprar: antes, su página no vendía.
    ...libros.flatMap((l) => {
      const o = { desde: Math.max(desde, Date.parse(l.aLaVentaDesde)), por: ['requestPath'], filtro: `requestPath eq '/${l.slug}'` };
      return [q({ ...o, que: 'visits' }), q({ ...o, que: 'events', filtro: `${o.filtro} and eventName eq 'comprar'` })];
    }),
  ]);
  const total = (filas, k) => filas.reduce((t, f) => t + f[k], 0), lista = (filas, k, pon) => filas.filter((f) => f[k] !== RESTO).sort((a, b) => b.personas - a.personas).map(pon);
  const delDia = Object.fromEntries(porDia.map((f) => [f.timestamp.slice(0, 10), f]));
  return {
    personas: total(aparatos, 'personas'), veces: total(aparatos, 'veces'), // Cada visitante usa un solo aparato, así que su suma es el total
    porDia: dias.map((dia) => ({ dia, personas: delDia[dia]?.personas ?? 0, veces: delDia[dia]?.veces ?? 0 })),
    paginas: lista(paginas, 'requestPath', (f) => ({ pagina: f.requestPath, n: f.personas })),
    clics: clics.filter((f) => f.eventName !== RESTO && f.requestPath !== RESTO).map((f) => ({ clic: f.eventName, pagina: f.requestPath, n: f.veces })).sort((a, b) => b.n - a.n),
    clave: Object.fromEntries(CLAVE.map((c) => [c, clave.find((f) => f.eventName === c)?.veces ?? 0])),
    origenes: lista(origenes, 'referrerHostname', (f) => ({ web: f.referrerHostname, n: f.personas })),
    aparatos: lista(aparatos, 'deviceType', (f) => ({ aparato: f.deviceType, n: f.personas })),
    fichas: Object.fromEntries(libros.map((l, i) => [l.slug, { vieron: total(fichas[i * 2], 'personas'), pulsaron: total(fichas[i * 2 + 1], 'personas') }])),
  };
}

/** Las compras de la tienda. La cuenta de Stripe es la misma de Coposita: solo cuenta lo marcado como libro. */
export async function ventasDe({ stripe, env, dias }) {
  const desde = Math.floor(medianoche(dias[0]) / 1000), abiertos = {}, lista = [];
  let vistos = 0, completo = true;
  for await (const s of stripe.checkout.sessions.list({ created: { gte: desde }, limit: 100, expand: ['data.payment_intent.latest_charge'] })) {
    if (++vistos > TOPE_PAGOS) { completo = false; break; }
    if (s.metadata?.tipo !== 'libro' || !s.metadata.slug || (env.VERCEL_ENV === 'production' && s.livemode !== true)) continue;
    const slug = s.metadata.slug, ref = s.metadata.ref || 'web';
    abiertos[slug] = (abiertos[slug] ?? 0) + 1;
    if (s.payment_status !== 'paid') continue;
    const cargo = s.payment_intent?.latest_charge, sabido = cargo && typeof cargo === 'object';
    const devuelto = sabido ? cargo.amount_refunded ?? 0 : 0;
    lista.push({
      pedido: s.id.slice(-8).toUpperCase(), slug, ref, fecha: new Date(s.created * 1000).toISOString(), dia: diaDe(s.created * 1000), importe: s.amount_total, devuelto,
      estado: !sabido ? 'sin comprobar' : cargo.disputed ? 'en disputa' : devuelto >= s.amount_total ? 'devuelto' : devuelto ? 'devuelto en parte' : 'pagado',
    });
  }
  return { completo, abiertos, lista: lista.sort((a, b) => b.fecha.localeCompare(a.fecha)), cobrado: lista.reduce((t, v) => t + v.importe, 0), devuelto: lista.reduce((t, v) => t + v.devuelto, 0) };
}

/** Quién espera cada ley, solo en números: los correos no salen del almacén. `cuentas`, null si no se han podido leer. */
export function resumenDeEspera(avisos, nombres, cuentas = {}) {
  const avisadas = cuentas ?? {};
  const personas = (l) => new Set(avisos.filter((a) => !l || a.leyes.some((x) => libroConLey(x) === l)).map((a) => a.correo)).size;
  const leyes = [...new Set([...Object.keys(nombres), ...avisos.flatMap((a) => a.leyes.map(libroConLey)), ...Object.keys(avisadas)])];
  const porDia = {};
  for (const a of avisos) { const d = diaDe(Date.parse(a.fecha)); porDia[d] = (porDia[d] ?? 0) + 1; }
  return { personas: personas(), porDia, sinCuentas: cuentas === null, leyes: leyes.map((slug) => ({ slug, nombre: nombres[slug] ?? LIBROS[slug]?.titulo ?? slug, esperan: personas(slug), avisadas: avisadas[slug] ?? null, aLaVenta: Object.hasOwn(LIBROS, slug) })) };
}
