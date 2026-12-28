import { LIBROS } from './catalogo.js';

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

/** Pregunta a Vercel. `por`: en qué se reparte. `unicos`: personas distintas de cada día en vez de veces. */
export async function consultarVercel({ que, por = [], unicos = false, desde, hasta, filtro = '', limite = 100 }, env, pedir = fetch) {
  if (!env.METRICAS_TOKEN || !env.METRICAS_EQUIPO || !env.METRICAS_PROYECTO) throw new Error('faltan las variables METRICAS_');
  const metric = `vercel.analytics_${que}.count`, aggregation = unicos ? 'unique/visitor_id' : 'sum';
  const r = await pedir(`https://api.vercel.com/v2/observability/query?teamId=${encodeURIComponent(env.METRICAS_EQUIPO)}`, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${env.METRICAS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      scope: { type: 'project', ownerId: env.METRICAS_EQUIPO, projectIds: [env.METRICAS_PROYECTO] }, metric, aggregation,
      startTime: new Date(desde).toISOString(), endTime: new Date(hasta).toISOString(), granularity: { days: 1 }, bucketTimezone: ZONA,
      ...(por.length ? { groupBy: por } : {}), filter: `environment eq 'production'${filtro ? ` and ${filtro}` : ''}`, limit: limite,
    }),
  });
  if (!r.ok) throw new Error(`Vercel respondió ${r.status}`);
  const d = await r.json(), columna = metric.replace(/\./g, '_') + (unicos ? '_unique_visitor_id' : '_sum');
  const fila = (f) => ({ ...Object.fromEntries(por.map((p) => [p, f[p] ?? ''])), n: Number(f[columna]) || 0 });
  return { resumen: (d.summary ?? []).map(fila).sort((a, b) => b.n - a.n), serie: (d.data ?? []).map((f) => ({ dia: diaDe(Date.parse(f.timestamp)), ...fila(f) })) };
}

// Vercel devuelve como mucho 100 filas: estos se piden aparte para que su total no dependa de cuántos clics distintos haya.
const CLAVE = ['comprar', 'avisame', 'llega_tt', 'llega_ig', 'llega_aviso'];

export async function visitasYClics({ consultar, env, dias, ahora }) {
  const desde = medianoche(dias[0]), hasta = ahora, q = (o) => consultar({ desde, hasta, ...o }, env);
  const libros = Object.values(LIBROS);
  const [personas, veces, paginas, clics, clave, origenes, aparatos, ...fichas] = await Promise.all([
    q({ que: 'pageview', unicos: true }), q({ que: 'pageview' }),
    q({ que: 'pageview', unicos: true, por: ['request_path'] }),
    q({ que: 'event', por: ['event_name', 'request_path'] }),
    q({ que: 'event', por: ['event_name'], filtro: `(${CLAVE.map((c) => `event_name eq '${c}'`).join(' or ')})` }),
    q({ que: 'pageview', unicos: true, por: ['referrer_hostname'], limite: 30 }),
    q({ que: 'pageview', unicos: true, por: ['device_type'], limite: 10 }),
    // El embudo de cada libro cuenta desde que se puede comprar: antes, su página no vendía.
    ...libros.flatMap((l) => {
      const o = { desde: Math.max(desde, Date.parse(l.aLaVentaDesde)), unicos: true, filtro: `request_path eq '/${l.slug}'` };
      return [q({ ...o, que: 'pageview' }), q({ ...o, que: 'event', filtro: `${o.filtro} and event_name eq 'comprar'` })];
    }),
  ]);
  const total = (r) => r.resumen.reduce((t, f) => t + f.n, 0), del = (r, d) => r.serie.filter((f) => f.dia === d).reduce((t, f) => t + f.n, 0);
  return {
    personas: total(personas), veces: total(veces),
    porDia: dias.map((dia) => ({ dia, personas: del(personas, dia), veces: del(veces, dia) })),
    paginas: paginas.resumen.map((f) => ({ pagina: f.request_path, n: f.n })),
    clics: clics.resumen.map((f) => ({ clic: f.event_name, pagina: f.request_path, n: f.n })),
    clave: Object.fromEntries(CLAVE.map((c) => [c, clave.resumen.find((f) => f.event_name === c)?.n ?? 0])),
    origenes: origenes.resumen.map((f) => ({ web: f.referrer_hostname, n: f.n })),
    aparatos: aparatos.resumen.map((f) => ({ aparato: f.device_type, n: f.n })),
    fichas: Object.fromEntries(libros.map((l, i) => [l.slug, { vieron: total(fichas[i * 2]), pulsaron: total(fichas[i * 2 + 1]) }])),
  };
}

/** Las compras de la tienda. La cuenta de Stripe es la misma de Coposita: solo cuenta lo marcado como libro. */
export async function ventasDe({ stripe, env, dias }) {
  const desde = Math.floor(medianoche(dias[0]) / 1000), abiertos = {}, lista = [];
  let vistos = 0, completo = true;
  for await (const s of stripe.checkout.sessions.list({ created: { gte: desde }, limit: 100, expand: ['data.payment_intent.latest_charge'] })) {
    if (++vistos > TOPE_PAGOS) { completo = false; break; }
    if (s.metadata?.tipo !== 'libro' || (env.VERCEL_ENV === 'production' && s.livemode !== true)) continue;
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

/** Quién espera cada ley, solo en números: los correos no salen del almacén. */
export function resumenDeEspera(avisos, nombres) {
  const personas = (l) => new Set(avisos.filter((a) => !l || a.leyes.includes(l)).map((a) => a.correo)).size;
  const leyes = [...new Set([...Object.keys(nombres), ...avisos.flatMap((a) => a.leyes)])];
  const porDia = {};
  for (const a of avisos) { const d = diaDe(Date.parse(a.fecha)); porDia[d] = (porDia[d] ?? 0) + 1; }
  return { personas: personas(), porDia, leyes: leyes.map((slug) => ({ slug, nombre: nombres[slug] ?? LIBROS[slug]?.titulo ?? slug, esperan: personas(slug), aLaVenta: Object.hasOwn(LIBROS, slug) })) };
}
