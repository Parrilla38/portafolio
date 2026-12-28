import { libroDe } from './catalogo.js';

const ID_PEDIDO = /^cs_(test|live)_[A-Za-z0-9]{10,250}$/;

/** Referencia corta y legible del pedido, para el pie del libro y el correo. No sirve para descargar. */
export const referencia = (id) => id.slice(-8).toUpperCase();

/**
 * Decide si una sesión de Stripe da derecho a un libro. Stripe es el registro de pedidos: se pregunta en cada descarga,
 * así que un pago devuelto deja de servir.
 */
export function juzgar(sesion) {
  const libro = sesion.metadata?.tipo === 'libro' ? libroDe(sesion.metadata.slug) : null;
  if (!libro || sesion.mode !== 'payment') return { ok: false, motivo: 'no-existe' };
  if (sesion.payment_status !== 'paid') return { ok: false, motivo: 'sin-pagar' };
  if (sesion.currency !== libro.moneda || !(sesion.amount_total > 0)) return { ok: false, motivo: 'no-existe' };
  const cargo = sesion.payment_intent?.latest_charge;
  if (cargo && typeof cargo === 'object' && (cargo.refunded || cargo.disputed)) return { ok: false, motivo: 'devuelto' };
  const correo = sesion.customer_details?.email?.trim() || '';
  const nombre = sesion.collected_information?.individual_name?.trim() || sesion.customer_details?.name?.trim() || correo.split('@')[0] || 'Opositor';
  return { ok: true, libro, id: sesion.id, comprador: { nombre, correo: correo || 'sin correo', pedido: referencia(sesion.id) } };
}

export async function leerPedido(stripe, id) {
  if (typeof id !== 'string' || !ID_PEDIDO.test(id)) return { ok: false, motivo: 'no-existe' };
  try {
    return juzgar(await stripe.checkout.sessions.retrieve(id, { expand: ['payment_intent.latest_charge'] }));
  } catch (e) {
    if (e?.code === 'resource_missing' || e?.statusCode === 404) return { ok: false, motivo: 'no-existe' };
    throw e;
  }
}
