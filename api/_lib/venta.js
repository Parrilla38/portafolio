// La venta solo está abierta si alguien la enciende Y consta quién vende (Ley 34/2002, art. 10).
// VENDEDOR = {"nombre":"…","nif":"…","direccion":"…","correo":"…"}
export function vendedorDe(env) {
  try {
    const v = JSON.parse(env.VENDEDOR ?? '');
    const campos = ['nombre', 'nif', 'direccion', 'correo'];
    return campos.every((c) => typeof v[c] === 'string' && v[c].trim()) ? Object.fromEntries(campos.map((c) => [c, v[c].trim()])) : null;
  } catch {
    return null;
  }
}
// No se cobra si después no se puede entregar: hacen falta el pago, el aviso del pago, el correo, la firma de enlaces y el almacén.
export function ventaAbierta(env) {
  const almacen = env.BLOB_READ_WRITE_TOKEN || env.BLOB_STORE_ID || (env.LIBROS_DIR && !env.VERCEL);
  const listo = env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && env.RESEND_API_KEY && (env.SECRETO_ENLACES ?? '').length >= 32 && almacen;
  const claveReal = env.VERCEL_ENV !== 'production' || /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY ?? '');
  return env.VENTA_ABIERTA === 'si' && vendedorDe(env) !== null && Boolean(listo) && claveReal;
}
