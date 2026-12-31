import { claveDe, cookieDe, credencial } from './acceso.js';
import { TEXTO_AVISO, archivoDeAviso, limpiarCorreo, limpiarLeyes } from './avisos.js';
import { VERSION_CONDICIONES, compraDe, nombreDe } from './catalogo.js';
import { DESCUENTO, apuntarCodigo, mirarCodigo, rebajado, regaloDe, reservarCodigo } from './codigos.js';
import { correoDeCompra } from './correo.js';
import { juzgar, leerPedido, libroPedido } from './pedido.js';
import { ventaAbierta } from './venta.js';

export const json = (cuerpo, estado = 200, extra = {}) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });
const REF = /^[a-z0-9_-]{1,24}$/;
export const baseDe = (env, peticion) => (env.BASE_URL || (env.VERCEL_ENV === 'production' ? 'https://www.parrillaopos.es' : new URL(peticion.url).origin)).replace(/\/$/, '');

export const MENSAJES = {
  'no-existe': [404, 'No encuentro ese pedido. Abre el enlace del correo tal como te llegó.'],
  'sin-pagar': [402, 'El pago todavía no consta. Si acabas de pagar, espera un momento y recarga.'],
  'otro-aparato': [403, 'Por seguridad, el libro se recoge desde el enlace que te mandamos por correo. Mira también en spam.'],
  'otro-libro': [404, 'Ese libro no está en tu pedido. Vuelve al enlace del correo.'],
  bloqueado: [403, 'Este enlace está bloqueado. Escríbeme y lo miramos.'],
  devuelto: [403, 'Este pedido se devolvió, así que el enlace ya no sirve.'],
};

/** GET /api/venta: si se puede comprar. */
export const venta = ({ env }) => async () => json({ abierta: ventaAbierta(env) }, 200, { 'Cache-Control': 'public, max-age=0, s-maxage=60' });

/** POST /api/comprar: crea el pago y devuelve su dirección. */
export const comprar = ({ env, stripe, leerJson, guardarDeNuevo }) => async (peticion) => {
  if (!ventaAbierta(env)) return json({ error: 'Ahora mismo no se puede pagar. Prueba en un rato.' }, 503);
  let datos;
  try { datos = await peticion.json(); } catch { return json({ error: 'Petición no válida.' }, 400); }
  const esPack = datos?.slugs !== undefined, compra = compraDe(esPack ? datos.slugs : [datos?.slug]);
  if (!compra) return json({ error: 'Ese libro no existe.' }, 404);
  if (datos.acepta !== true) return json({ error: `Marca la casilla para recibir ${compra.libros.length > 1 ? 'los libros' : 'el libro'} al momento.` }, 400);
  const base = baseDe(env, peticion);
  let rebaja = null;
  if (datos.codigo !== undefined && datos.codigo !== '') {
    try { rebaja = await mirarCodigo(datos.codigo, { env, stripe: stripe(), leerJson }); } catch (e) {
      console.error('código', e?.message ?? e);
      return json({ error: 'No he podido comprobar tu código. Prueba otra vez en un momento.' }, 502);
    }
    if (!rebaja.ok) return json({ error: rebaja.error }, rebaja.estado);
  }
  const precio = rebaja ? rebajado(compra.precio) : compra.precio, conCodigo = rebaja ? `&codigo=${rebaja.codigo}` : '';
  const metadata = { tipo: 'libro', slug: compra.slug, precio: String(precio), ...(rebaja ? { codigo: rebaja.codigo } : {}), ref: typeof datos.ref === 'string' && REF.test(datos.ref) ? datos.ref : 'web', condiciones: VERSION_CONDICIONES, entrega_inmediata: 'aceptada' };
  try {
    const sesion = await stripe().checkout.sessions.create({
      mode: 'payment',
      locale: 'es',
      // Solo tarjeta (incluye Apple Pay y Google Pay): se confirma en el acto y el libro se entrega al momento.
      allowed_payment_method_types: ['card'],
      adaptive_pricing: { enabled: false },
      // Vende Parrilla_Opos, no Stripe por su cuenta: así no depende de cómo esté puesto en el panel.
      managed_payments: { enabled: false },
      line_items: [{ quantity: 1, price_data: { currency: compra.moneda, unit_amount: precio, product_data: { name: compra.titulo, description: rebaja ? `${compra.descripcion} Precio con tu código de descuento.` : compra.descripcion } } }],
      name_collection: { individual: { enabled: true, optional: false } },
      branding_settings: { display_name: 'Parrilla_Opos', background_color: '#FFFDF6', button_color: '#00C853', border_style: 'rounded' },
      custom_text: { submit: { message: `Precio final, IVA incluido. ${compra.libros.length > 1 ? 'Los' : 'Lo'} descargas nada más pagar. [Condiciones](${base}/condiciones)` } },
      metadata,
      payment_intent_data: { description: compra.titulo, statement_descriptor_suffix: 'PARRILLAOPOS', metadata },
      // Con código, el pago dura poco abierto: así no se puede guardar para después de caducar o de que se devuelva el otro pedido.
      ...(rebaja ? { expires_at: Math.floor(Date.now() / 1000) + DESCUENTO.minutos * 60 } : {}),
      success_url: `${base}/gracias?pedido={CHECKOUT_SESSION_ID}`,
      cancel_url: esPack ? `${base}/?ref=${metadata.ref}&libros=${compra.libros.map((l) => l.slug).join(',')}${conCodigo}#pack` : `${base}/${compra.slug}?ref=${metadata.ref}${conCodigo}`,
    });
    if (rebaja && !(await reservarCodigo(rebaja, sesion.id, { stripe: stripe(), guardarDeNuevo }))) return json({ error: 'No he podido aplicar tu código. Prueba otra vez en un momento.' }, 409);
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
export const pedido = ({ env, stripe, leerJson, crearJson, topeNota = 3000 }) => async (peticion) => {
  try {
    const p = await leerPedido(stripe(), credencial(peticion, env), env);
    if (!p.ok) { const [estado, error] = MENSAJES[p.motivo]; return json({ error, motivo: p.motivo }, estado); }
    let regalo = regaloDe(p, env);
    // Un código que no se ha podido apuntar no se enseña: no serviría. Los libros se entregan igual.
    if (regalo) try { await conTope(apuntarCodigo(p, regalo.codigo, { leerJson, crearJson }), topeNota); } catch (e) { console.error('apuntar código', e?.message ?? e); regalo = null; }
    return json({ ...(regalo ? { regalo } : {}), titulo: nombreDe(p.libros), correo: p.comprador.correo, pedido: p.comprador.pedido, libros: p.libros.map(({ slug, titulo }) => ({ slug, titulo })) });
  } catch (e) {
    console.error('pedido', e?.message ?? e);
    return json({ error: 'No he podido comprobar el pedido. Recarga en un momento.' }, 502);
  }
};

/** Lo que tarde más de `ms` se da por fallido: el almacén puede pasarse minutos reintentando. */
const conTope = (promesa, ms) => { let reloj; return Promise.race([promesa, new Promise((_, no) => { reloj = setTimeout(() => no(new Error('tarda demasiado')), ms); })]).finally(() => clearTimeout(reloj)); };
/** Anota la primera descarga de cada libro. Mira antes si ya está: cada escritura cuenta en la cuota de Vercel. */
const anotarDescarga = async (archivo, { leerJson, crearJson }) => { if (!(await leerJson(archivo))) await crearJson(archivo, { fecha: new Date().toISOString() }); };

/** GET /api/descarga?pedido=…&libro=…: el libro, con el nombre de quien lo compró. */
export const descarga = ({ env, stripe, leerLibro, personalizar, leerJson, crearJson, topeNota = 3000 }) => async (peticion) => {
  try {
    const p = await leerPedido(stripe(), credencial(peticion, env), env);
    if (!p.ok) { const [estado, error] = MENSAJES[p.motivo]; return json({ error, motivo: p.motivo }, estado); }
    const libro = libroPedido(p, peticion);
    if (!libro) { const [estado, error] = MENSAJES['otro-libro']; return json({ error }, estado); }
    const pdf = await personalizar(await leerLibro(libro.archivo), p.comprador);
    // La primera descarga de cada libro queda anotada, por si hay una reclamación. Si no se puede anotar en 3 segundos, se entrega igual.
    try { await conTope(anotarDescarga(`descargas/${p.comprador.pedido}-${libro.slug}.json`, { leerJson, crearJson }), topeNota); } catch (e) { console.error('anotar descarga', e?.message ?? e); }
    // En trozos: una respuesta normal de Vercel no puede pasar de 4,5 MB.
    let i = 0;
    const cuerpo = new ReadableStream({ pull(c) { if (i >= pdf.length) return c.close(); c.enqueue(pdf.subarray(i, i + 65536)); i += 65536; } });
    const ascii = libro.descarga.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/"/g, '');
    return new Response(cuerpo, { headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(libro.descarga)}`,
      'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex',
    } });
  } catch (e) {
    console.error('descarga', e?.message ?? e);
    return json({ error: 'No he podido preparar tu libro. Prueba otra vez en un momento; si sigue igual, escríbeme.' }, 502);
  }
};

/** POST /api/stripe-webhook: al confirmarse el pago, manda el enlace por correo. */
export const webhook = ({ env, stripe, enviarCorreo, leerJson, crearJson, topeNota = 3000 }) => async (peticion) => {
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
    const regalo = regaloDe(p, env), c = correoDeCompra(p, { base: baseDe(env, peticion), clave: claveDe(p.id, env), regalo });
    await enviarCorreo({ para, asunto: c.asunto, texto: c.texto, html: c.html, clave: `libro-${p.id}` }, env);
    // Después del correo: los libros van primero. Si falla, Stripe repite el aviso; Resend no repite el correo durante 24 horas.
    if (regalo) await conTope(apuntarCodigo(p, regalo.codigo, { leerJson, crearJson }), topeNota);
  } catch (e) {
    console.error('correo', e?.message ?? e);
    return json({ error: 'El correo no ha salido.' }, 500); // Stripe lo reintenta
  }
  return json({ recibido: true });
};
