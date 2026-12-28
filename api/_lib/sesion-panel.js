import { createHmac, timingSafeEqual } from 'node:crypto';

// Entrada al panel: una sola clave (PANEL_CLAVE) y una cookie firmada. Al cambiar la clave, dejan de valer las sesiones abiertas.
const COOKIE = '__Host-panel', DURA = 7 * 24 * 3600;
const firma = (env, ...datos) => createHmac('sha256', env.PANEL_CLAVE).update(JSON.stringify(['panel', ...datos])).digest();
export const panelListo = (env) => (env.PANEL_CLAVE ?? '').length >= 16;

/** Se comparan las firmas, no las claves: así tarda lo mismo acierte o no, y da igual el largo. */
export const claveBuena = (clave, env) => panelListo(env) && typeof clave === 'string' && clave.length <= 200 && timingSafeEqual(firma(env, 'clave', clave), firma(env, 'clave', env.PANEL_CLAVE));

const cookie = (valor, dura) => `${COOKIE}=${valor}; Path=/; Max-Age=${dura}; HttpOnly; Secure; SameSite=Strict`;
export const cookieDeSesion = (env, ahora = Date.now()) => { const fin = Math.floor(ahora / 1000) + DURA; return cookie(`${fin}.${firma(env, 'sesion', fin).toString('hex')}`, DURA); };
export const cookieFuera = () => cookie('', 0);

export function dentro(peticion, env, ahora = Date.now()) {
  if (!panelListo(env)) return false;
  const valor = (peticion.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '';
  const m = /^(\d{10})\.([0-9a-f]{64})$/.exec(valor);
  return Boolean(m) && Number(m[1]) * 1000 > ahora && timingSafeEqual(Buffer.from(m[2], 'hex'), firma(env, 'sesion', Number(m[1])));
}
