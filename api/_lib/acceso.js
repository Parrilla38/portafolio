import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// Quién puede recoger un pedido. El id de Stripe no basta: sale en la dirección de la página de pago y cualquiera puede verlo.
// Vale el navegador que empezó la compra (cookie) o el enlace firmado que va en el correo.
const COOKIE = '__Host-compra';
const huella = (s) => createHash('sha256').update(s).digest('hex');
const iguales = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function nuevaCompra() {
  const secreto = randomBytes(24).toString('base64url');
  return { navegador: huella(secreto), cookie: `${COOKIE}=${secreto}; Path=/; Max-Age=86400; HttpOnly; Secure; SameSite=Lax` };
}
export function claveDe(id, env) {
  if (!env.SECRETO_ENLACES) throw new Error('falta SECRETO_ENLACES');
  return createHmac('sha256', env.SECRETO_ENLACES).update(id).digest('hex').slice(0, 40);
}
/** Lo que trae la petición, antes de preguntar nada a Stripe. */
export function credencial(peticion, env) {
  const q = new URL(peticion.url).searchParams, id = q.get('pedido') ?? '', clave = q.get('clave') ?? '';
  const cookie = (peticion.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return { id, firmado: clave !== '' && iguales(clave, claveDe(id, env)), navegador: cookie ? huella(cookie) : '' };
}
export const autorizado = (c, sesion) => c.firmado || (c.navegador !== '' && iguales(c.navegador, sesion.metadata?.navegador));
