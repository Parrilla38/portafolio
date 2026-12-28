import { claveDe, cookieDe, credencial } from './acceso.js';
import { TEXTO_AVISO, archivoDeAviso, limpiarCorreo, limpiarLeyes } from './avisos.js';
import { VERSION_CONDICIONES, libroDe } from './catalogo.js';
import { correoDeCompra } from './correo.js';
import { juzgar, leerPedido } from './pedido.js';
import { ventaAbierta } from './venta.js';

export const json = (cuerpo, estado = 200, extra = {}) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });
const REF = /^[a-z0-9_-]{1,24}$/;
export const baseDe = (env, peticion) => (env.BASE_URL || (env.VERCEL_ENV === 'production' ? 'https://www.parrillaopos.es' : new URL(peticion.url).origin)).replace(/\/$/, '');

export const MENSAJES = {
  'no-existe': [404, 'No encuentro ese pedido. Abre el enlace del correo tal como te llegó.'],
  'sin-pagar': [402, 'El pago todavía no consta. Si acabas de pagar, espera un momento y recarga.'],
  'otro-aparato': [403, 'Por seguridad, el libro se recoge desde el enlace que te mandamos por correo. Mira también en spam.'],
  bloqueado: [403, 'Este enlace está bloqueado. Escríbeme y lo miramos.'],
  devuelto: [403, 'Este pedido se devolvió, así que el enlace ya no sirve.'],
};

/** GET /api/venta: si se puede comprar. */
export const venta = ({ env }) => async () => json({ abierta: ventaAbierta(env) }, 200, { 'Cache-Control': 'public, max-age=0, s-maxage=60' });

/** POST /api/comprar: crea el pago y devuelve su dirección. */
export const comprar = ({ env, stripe }) => async (peticion) => {
  if (!ventaAbierta(env)) return json({ error: 'La venta se abre muy pronto.' }, 503);
  let datos;
  try { datos = await peticion.json(); } catch { return json({ error: 'Petición no válida.' }, 400); }
  const libro = libroDe(datos?.slug);
  if (!libro) return json({ error: 'Ese libro no existe.' }, 404);
  if (datos.acepta !== true) return json({ error: 'Marca la casilla para recibir el libro al momento.' }, 400);
  const base = baseDe(env, peticion);
  const metadata = { tipo: 'libro', slug: libro.slug, precio: String(libro.precio), ref: typeof datos.ref === 'string' && REF.test(datos.ref) ? datos.ref : 'web', condiciones: VERSION_CONDICIONES, entrega_inmediata: 'aceptada' };
  try {
    const sesion = await stripe().checkout.sessions.create({
      mode: 'payment',
      locale: 'es',
      // Solo tarjeta (incluye Apple Pay y Google Pay): se confirma en el acto y el libro se entrega al momento.
      allowed_payment_method_types: ['card'],
      adaptive_pricing: { enabled: false },
      // Vende Parrilla_Opos, no Stripe por su cuenta: así no depende de cómo esté puesto en el panel.
      managed_payments: { enabled: false },
      line_items: [{ quantity: 1, price_data: { currency: libro.moneda, unit_amount: libro.precio, product_data: { name: libro.titulo, description: libro.descripcion } } }],
      name_collection: { individual: { enabled: true, optional: false } },
      branding_settings: { display_name: 'Parrilla_Opos', background_color: '#FFFDF6', button_color: '#00C853', border_style: 'rounded' },
      custom_text: { submit: { message: `Precio final, IVA incluido. Lo descargas nada más pagar. [Condiciones](${base}/condiciones)` } },
      metadata,
      payment_intent_data: { description: libro.titulo, statement_descriptor_suffix: 'PARRILLAOPOS', metadata },
      success_url: `${base}/gracias?pedido={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/${libro.slug}?ref=${metadata.ref}`,
    });
    return json({ url: sesion.url }, 200, { 'Set-Cookie': cookieDe(sesion.id, env) });
  } catch (e) {
    console.error('comprar', e?.code ?? '', e?.message ?? e);
    return json({ error: 'No he podido abrir el pago. Prueba otra vez en un momento.' }, 502);
  }
};

/** POST /api/avisar: apunta un correo para avisar cuando salga una ley. */
export const avisar = ({ env, guardarAviso }) => async (peticion) => {
  // Con otro tipo, cualquier web podría apuntar correos desde el navegador de sus visitas.
  if (!/^application\/json\b/i.test(peticion.headers.get('content-type') ?? '')) return json({ error: 'Petición no válida.' }, 415);
  let datos;
  try { datos = await peticion.json(); } catch { return json({ error: 'Petición no válida.' }, 400); }
  // Casilla trampa: no se ve, así que solo la rellena un programa. Se le dice que sí y no se guarda nada.
  if (datos?.web) return json({ apuntado: true });
  const correo = limpiarCorreo(datos?.correo), leyes = limpiarLeyes(datos?.leyes);
  if (!correo) return json({ error: 'Revisa el correo: parece que falta algo.' }, 400);
  if (!leyes) return json({ error: 'Marca al menos una ley.' }, 400);
  try {
    if ((env.SECRETO_ENLACES ?? '').length < 32) throw new Error('falta SECRETO_ENLACES');
    const ref = typeof datos.ref === 'string' && REF.test(datos.ref) ? datos.ref : 'web';
    await guardarAviso(archivoDeAviso(correo, leyes, env), { correo, leyes, ref, fecha: new Date().toISOString(), texto: TEXTO_AVISO });
    return json({ apuntado: true });
  } catch (e) {
    console.error('avisar', e?.message ?? e);
    return json({ error: 'No he podido apuntarte. Prueba otra vez en un momento.' }, 502);
  }
};

/** GET /api/pedido?pedido=…: lo que enseña la página de gracias. */
export const pedido = ({ env, stripe }) => async (peticion) => {
  try {
    const p = await leerPedido(stripe(), credencial(peticion, env), env);
    if (!p.ok) { const [estado, error] = MENSAJES[p.motivo]; return json({ error, motivo: p.motivo }, estado); }
    return json({ titulo: p.libro.titulo, correo: p.comprador.correo, pedido: p.comprador.pedido });
  } catch (e) {
    console.error('pedido', e?.message ?? e);
    return json({ error: 'No he podido comprobar el pedido. Recarga en un momento.' }, 502);
  }
};

/** GET /api/descarga?pedido=…: el libro, con el nombre de quien lo compró. */
export const descarga = ({ env, stripe, leerLibro, personalizar }) => async (peticion) => {
  try {
    const p = await leerPedido(stripe(), credencial(peticion, env), env);
    if (!p.ok) { const [estado, error] = MENSAJES[p.motivo]; return json({ error, motivo: p.motivo }, estado); }
    const pdf = await personalizar(await leerLibro(p.libro.archivo), p.comprador);
    // En trozos: una respuesta normal de Vercel no puede pasar de 4,5 MB.
    let i = 0;
    const cuerpo = new ReadableStream({ pull(c) { if (i >= pdf.length) return c.close(); c.enqueue(pdf.subarray(i, i + 65536)); i += 65536; } });
    const ascii = p.libro.descarga.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/"/g, '');
    return new Response(cuerpo, { headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(p.libro.descarga)}`,
      'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex',
    } });
  } catch (e) {
    console.error('descarga', e?.message ?? e);
    return json({ error: 'No he podido preparar tu libro. Prueba otra vez en un momento; si sigue igual, escríbeme.' }, 502);
  }
};

/** POST /api/stripe-webhook: al confirmarse el pago, manda el enlace por correo. */
export const webhook = ({ env, stripe, enviarCorreo }) => async (peticion) => {
  let evento;
  try {
    evento = await stripe().webhooks.constructEventAsync(await peticion.text(), peticion.headers.get('stripe-signature') ?? '', env.STRIPE_WEBHOOK_SECRET ?? '');
  } catch {
    return json({ error: 'Firma no válida.' }, 400);
  }
  // La cuenta de Stripe es la misma de Coposita: lo que no sea un libro no va con esta tienda.
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(evento.type)) return json({ recibido: true });
  const p = juzgar(evento.data.object, env);
  const para = evento.data.object.customer_details?.email;
  if (!p.ok || !para) return json({ recibido: true });
  try {
    const c = correoDeCompra(p, { base: baseDe(env, peticion), clave: claveDe(p.id, env) });
    await enviarCorreo({ para, asunto: c.asunto, texto: c.texto, html: c.html, clave: `libro-${p.id}` }, env);
  } catch (e) {
    console.error('correo', e?.message ?? e);
    return json({ error: 'El correo no ha salido.' }, 500); // Stripe lo reintenta
  }
  return json({ recibido: true });
};
