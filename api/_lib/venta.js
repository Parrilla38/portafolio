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
export const ventaAbierta = (env) => env.VENTA_ABIERTA === 'si' && vendedorDe(env) !== null && Boolean(env.STRIPE_SECRET_KEY);
