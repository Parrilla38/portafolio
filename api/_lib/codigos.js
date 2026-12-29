import { createHmac } from 'node:crypto';
import { leerPedido } from './pedido.js';

// Quien se lleva 3 libros o más gana un código personal para otra compra. Vale una sola vez y caduca al año.
export const DESCUENTO = { desde: 3, porcentaje: 30, minutos: 35 }; // minutos: lo que dura abierto un pago con código. Stripe pide 30 como poco

// Sin letras ni números que se confundan al copiarlo (0 y O, 1 e I…).
const LETRAS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
/** El código de un pedido. Sale de una firma: siempre es el mismo para ese pedido y no se puede adivinar. */
export function codigoDe(id, env) {
  if ((env.SECRETO_ENLACES ?? '').length < 32) throw new Error('falta SECRETO_ENLACES');
  const firma = createHmac('sha256', env.SECRETO_ENLACES).update(JSON.stringify(['codigo', id])).digest();
  const c = [...firma.subarray(0, 10)].map((b) => LETRAS[b % LETRAS.length]).join('');
  return `PARRA-${c.slice(0, 5)}-${c.slice(5)}`;
}
/** Lo que ha escrito la persona, con su forma buena, o null si no puede ser un código. */
export function limpiarCodigo(v) {
  if (typeof v !== 'string' || v.length > 40) return null;
  const c = v.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return new RegExp(`^PARRA[${LETRAS}]{10}$`).test(c) ? `PARRA-${c.slice(5, 10)}-${c.slice(10)}` : null;
}
const archivoDe = (codigo) => `codigos/${codigo}.json`;
/** El día de España de un momento, como «2026-12-29». */
const diaDe = (ms) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(ms);
/** El último día que vale: el mismo día del año siguiente, entero. */
const ultimoDia = (p) => { const [a, m, d] = diaDe(p.fecha).split('-').map(Number); return new Date(Date.UTC(a + 1, m - 1, d)); };
export const caduco = (p, ahora) => diaDe(ahora) > ultimoDia(p).toISOString().slice(0, 10);
export const hastaCuando = (p) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(ultimoDia(p));
export const rebajado = (precio) => Math.round((precio * (100 - DESCUENTO.porcentaje)) / 100);

/** El regalo de un pedido, o null si no llega a los libros que hacen falta. */
export const regaloDe = (p, env) => (p.ok && p.libros.length >= DESCUENTO.desde ? { codigo: codigoDe(p.id, env), porcentaje: DESCUENTO.porcentaje, hasta: hastaCuando(p) } : null);
/** Lo deja apuntado para poder usarlo. Repetirlo no cambia nada. */
export async function apuntarCodigo(p, codigo, { leerJson, crearJson }) {
  if (!(await leerJson(archivoDe(codigo)))) await crearJson(archivoDe(codigo), { pedido: p.id });
}

const no = (error, estado = 400) => ({ ok: false, error, estado });
const USADO = 'Ese código ya se ha usado.';
/**
 * Comprueba un código antes de abrir el pago. El código lleva apuntado el último pago que se abrió con él:
 * si se pagó, está usado; si sigue abierto, se cierra. Así nunca hay 2 pagos abiertos con el mismo código.
 */
export async function mirarCodigo(escrito, { env, stripe, leerJson, ahora = Date.now() }) {
  const codigo = limpiarCodigo(escrito), nota = codigo && (await leerJson(archivoDe(codigo)));
  if (!nota) return no('No encuentro ese código. Míralo otra vez en tu correo.');
  // Sin la versión no se puede saber si otra petición se adelanta: mejor no abrir el pago.
  if (!nota.version) throw new Error('el almacén no ha dado la versión del código');
  const p = await leerPedido(stripe, { id: nota.datos.pedido, autorizado: true }, env);
  if (!regaloDe(p, env) || codigoDe(p.id, env) !== codigo) return no('Ese código ya no sirve.');
  if (caduco(p, ahora)) return no(`Ese código caducó el ${hastaCuando(p)}.`);
  if (nota.datos.pago) {
    const previo = await stripe.checkout.sessions.retrieve(nota.datos.pago);
    if (previo.status === 'complete') return no(USADO);
    if (previo.status === 'open') await stripe.checkout.sessions.expire(previo.id); // Si justo se está pagando, Stripe no deja cerrarlo y no se abre otro
  }
  return { ok: true, codigo, nota };
}
/** Apunta el pago recién abierto. Si otra petición se ha adelantado con el mismo código, cierra este y dice que no. */
export async function reservarCodigo({ codigo, nota }, pago, { stripe, guardarDeNuevo }) {
  try { await guardarDeNuevo(archivoDe(codigo), { ...nota.datos, pago }, nota.version); return true; } catch (e) {
    console.error('reservar código', e?.message ?? e);
    await stripe.checkout.sessions.expire(pago).catch((x) => console.error('cerrar pago', x?.message ?? x));
    return false;
  }
}
