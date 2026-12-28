import { createHmac, timingSafeEqual } from 'node:crypto';

// Quién puede recoger un pedido. El id de Stripe no basta: sale en la dirección de la página de pago y cualquiera puede verlo.
// Hace falta además la clave firmada de ese pedido, que llega por dos sitios: la cookie del navegador que compró o el enlace del correo.
// Se comprueba aquí, sin preguntar a Stripe: una petición inventada no gasta llamadas de la cuenta.
const COOKIE = '__Host-compra';
const iguales = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export function claveDe(id, env) {
  if (!env.SECRETO_ENLACES) throw new Error('falta SECRETO_ENLACES');
  return createHmac('sha256', env.SECRETO_ENLACES).update(id).digest('hex').slice(0, 40);
}
export const cookieDe = (id, env) => `${COOKIE}=${claveDe(id, env)}; Path=/; Max-Age=86400; HttpOnly; Secure; SameSite=Lax`;
/** Lo que trae la petición: el pedido y si su clave es buena. */
export function credencial(peticion, env) {
  const q = new URL(peticion.url).searchParams, id = q.get('pedido') ?? '';
  const cookie = (peticion.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return { id, autorizado: [q.get('clave'), cookie].some((clave) => Boolean(clave) && iguales(clave, claveDe(id, env))) };
}
