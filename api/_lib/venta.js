// Quién vende y cómo escribirle está en /aviso-legal y /condiciones.
// No se cobra si después no se puede entregar: hacen falta el pago, el aviso del pago, el correo, la firma de enlaces y el almacén.
export function ventaAbierta(env) {
  const almacen = env.BLOB_READ_WRITE_TOKEN || env.BLOB_STORE_ID || (env.LIBROS_DIR && !env.VERCEL);
  const listo = env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && env.RESEND_API_KEY && (env.SECRETO_ENLACES ?? '').length >= 32 && almacen;
  const claveReal = env.VERCEL_ENV !== 'production' || /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY ?? '');
  return env.VENTA_ABIERTA === 'si' && Boolean(listo) && claveReal;
}
