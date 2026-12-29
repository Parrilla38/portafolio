import { libroDe } from './catalogo.js';

const ID_PEDIDO = /^cs_(test|live)_[A-Za-z0-9]{10,250}$/;

/** Referencia corta y legible del pedido, para el pie del libro y el correo. No sirve para descargar. */
export const referencia = (id) => id.slice(-8).toUpperCase();

/**
 * Decide si una sesión de Stripe da derecho a sus libros. Stripe es el registro de pedidos: se pregunta en cada descarga,
 * así que un pago devuelto deja de servir. `comprados` es lo que pagó; `libros`, lo que aún puede descargar.
 */
export function juzgar(sesion, env = {}) {
  // Un pack lleva sus libros unidos con «+». Si falta uno en el catálogo, no se entrega a medias.
  const libros = sesion.metadata?.tipo === 'libro' ? String(sesion.metadata.slug).split('+').map(libroDe) : [];
  if (!libros.length || !libros.every(Boolean) || sesion.mode !== 'payment') return { ok: false, motivo: 'no-existe' };
  // En la web publicada solo vale dinero de verdad: un pago de prueba no abre nada.
  if (env.VERCEL_ENV === 'production' && sesion.livemode !== true) return { ok: false, motivo: 'no-existe' };
  if (sesion.payment_status !== 'paid') return { ok: false, motivo: 'sin-pagar' };
  if (sesion.currency !== libros[0].moneda || !(sesion.amount_total > 0) || String(sesion.amount_total) !== sesion.metadata.precio) return { ok: false, motivo: 'no-existe' };
  const cargo = sesion.payment_intent?.latest_charge;
  if (cargo && typeof cargo === 'object' && (cargo.refunded || cargo.disputed)) return { ok: false, motivo: 'devuelto' };
  // Para cortar un enlace que se ha compartido: en Stripe, metadata del pago «bloqueado» = «si».
  if (sesion.payment_intent?.metadata?.bloqueado === 'si') return { ok: false, motivo: 'bloqueado' };
  // Si se devuelve solo una parte de un pack: en Stripe, metadata del pago «retirados» = los libros devueltos, unidos con «+».
  const retirados = (sesion.payment_intent?.metadata?.retirados ?? '').toLowerCase().split(/[^a-z0-9-]+/).filter(Boolean), quedan = libros.filter((l) => !retirados.includes(l.slug));
  if (retirados.some((s) => !libros.some((l) => l.slug === s))) console.error('retirados', referencia(sesion.id), 'hay un libro que no está en el pedido');
  if (!quedan.length) return { ok: false, motivo: 'devuelto' };
  const correo = sesion.customer_details?.email?.trim() || '';
  const nombre = sesion.collected_information?.individual_name?.trim() || sesion.customer_details?.name?.trim() || correo.split('@')[0] || 'Opositor';
  return { ok: true, libros: quedan, comprados: libros, id: sesion.id, fecha: (sesion.created ?? 0) * 1000, comprador: { nombre, correo: correo || 'sin correo', pedido: referencia(sesion.id) } };
}

/** El libro del pedido que se pide con ?libro=…. Si solo compró uno, no hace falta decirlo. */
export function libroPedido(p, peticion) {
  const slug = new URL(peticion.url).searchParams.get('libro');
  return (slug === null && p.libros.length === 1 ? p.libros[0] : p.libros.find((l) => l.slug === slug)) ?? null;
}

/** `quien` es lo que trae la petición (ver acceso.js). Sin la clave buena, ni se pregunta a Stripe. */
export async function leerPedido(stripe, quien, env = {}) {
  if (!ID_PEDIDO.test(quien.id)) return { ok: false, motivo: 'no-existe' };
  if (!quien.autorizado) return { ok: false, motivo: 'otro-aparato' };
  try {
    const sesion = await stripe.checkout.sessions.retrieve(quien.id, { expand: ['payment_intent.latest_charge'] }), p = juzgar(sesion, env);
    // Sin el cargo a la vista no se sabe si se devolvió: mejor un error que entregar a ciegas.
    if (p.ok && typeof sesion.payment_intent?.latest_charge?.refunded !== 'boolean') throw new Error('Stripe no ha devuelto el cargo');
    return p;
  } catch (e) {
    if (e?.code === 'resource_missing' || e?.statusCode === 404) return { ok: false, motivo: 'no-existe' };
    throw e;
  }
}
