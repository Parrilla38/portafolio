import { autorizado } from './acceso.js';
import { libroDe } from './catalogo.js';

const ID_PEDIDO = /^cs_(test|live)_[A-Za-z0-9]{10,250}$/;

/** Referencia corta y legible del pedido, para el pie del libro y el correo. No sirve para descargar. */
export const referencia = (id) => id.slice(-8).toUpperCase();

/**
 * Decide si una sesión de Stripe da derecho a un libro. Stripe es el registro de pedidos: se pregunta en cada descarga,
 * así que un pago devuelto deja de servir.
 */
export function juzgar(sesion, env = {}) {
  const libro = sesion.metadata?.tipo === 'libro' ? libroDe(sesion.metadata.slug) : null;
  if (!libro || sesion.mode !== 'payment') return { ok: false, motivo: 'no-existe' };
  // En la web publicada solo vale dinero de verdad: un pago de prueba no abre nada.
  if (env.VERCEL_ENV === 'production' && sesion.livemode !== true) return { ok: false, motivo: 'no-existe' };
  if (sesion.payment_status !== 'paid') return { ok: false, motivo: 'sin-pagar' };
  if (sesion.currency !== libro.moneda || !(sesion.amount_total > 0) || String(sesion.amount_total) !== sesion.metadata.precio) return { ok: false, motivo: 'no-existe' };
  const cargo = sesion.payment_intent?.latest_charge;
  if (cargo && typeof cargo === 'object' && (cargo.refunded || cargo.disputed)) return { ok: false, motivo: 'devuelto' };
  // Para cortar un enlace que se ha compartido: en Stripe, metadata del pago «bloqueado» = «si».
  if (sesion.payment_intent?.metadata?.bloqueado === 'si') return { ok: false, motivo: 'bloqueado' };
  const correo = sesion.customer_details?.email?.trim() || '';
  const nombre = sesion.collected_information?.individual_name?.trim() || sesion.customer_details?.name?.trim() || correo.split('@')[0] || 'Opositor';
  return { ok: true, libro, id: sesion.id, comprador: { nombre, correo: correo || 'sin correo', pedido: referencia(sesion.id) } };
}

/** `quien` es lo que trae la petición (ver acceso.js). Sin nada que la acredite, ni se pregunta a Stripe. */
export async function leerPedido(stripe, quien, env = {}) {
  if (!ID_PEDIDO.test(quien.id)) return { ok: false, motivo: 'no-existe' };
  if (!quien.firmado && !quien.navegador) return { ok: false, motivo: 'otro-aparato' };
  try {
    const sesion = await stripe.checkout.sessions.retrieve(quien.id, { expand: ['payment_intent.latest_charge'] }), p = juzgar(sesion, env);
    if (p.motivo === 'no-existe') return p;
    if (!autorizado(quien, sesion)) return { ok: false, motivo: 'otro-aparato' };
    // Sin el cargo a la vista no se sabe si se devolvió: mejor un error que entregar a ciegas.
    if (p.ok && typeof sesion.payment_intent?.latest_charge?.refunded !== 'boolean') throw new Error('Stripe no ha devuelto el cargo');
    return p;
  } catch (e) {
    if (e?.code === 'resource_missing' || e?.statusCode === 404) return { ok: false, motivo: 'no-existe' };
    throw e;
  }
}
