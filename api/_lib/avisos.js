import { createHmac } from 'node:crypto';
import { EN_CAMINO } from './catalogo.js';

const CORREO = /^[a-z0-9_][a-z0-9._%+-]{0,63}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/;
export const TEXTO_AVISO = 'aviso-de-salida-2026-12-28';

/** El correo limpio, o null si no lo parece. */
export function limpiarCorreo(v) {
  if (typeof v !== 'string' || v.length > 254) return null;
  const correo = v.trim().toLowerCase();
  return CORREO.test(correo) ? correo : null;
}

/** Las leyes pedidas, sin repetir y en orden, o null si alguna no está en camino. */
export function limpiarLeyes(v) {
  if (!Array.isArray(v) || !v.length || v.length > 20) return null;
  if (!v.every((l) => typeof l === 'string' && Object.hasOwn(EN_CAMINO, l))) return null;
  return [...new Set(v)].sort();
}

/** Una clave fija por persona y ley: si el envío se repite, Resend no manda un segundo correo. Resend solo recuerda la clave un tiempo: un envío a medias se repite el mismo día. */
export const claveDeSalida = (correo, ley, env) => `salida-${ley}-${createHmac('sha256', env.SECRETO_ENLACES).update(JSON.stringify(['salida', correo, ley])).digest('hex').slice(0, 40)}`;

/** Mismo correo y mismas leyes, mismo archivo: apuntarse 2 veces no duplica. El correo no se ve en el nombre. */
export const archivoDeAviso = (correo, leyes, env) =>
  `avisos/${createHmac('sha256', env.SECRETO_ENLACES).update(JSON.stringify(['aviso', correo, leyes])).digest('hex').slice(0, 40)}.json`;
