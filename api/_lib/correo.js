import { nombreDe } from './catalogo.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function correoDeCompra({ libros, id, comprador }, { base, clave, regalo = null }) {
  const usar = regalo && `${base}/?codigo=${regalo.codigo}#pack`;
  const varios = libros.length > 1, tuyo = varios ? 'tus libros' : 'tu libro';
  const enlace = `${base}/gracias?pedido=${encodeURIComponent(id)}&clave=${clave}`;
  const texto = [
    ...(varios ? ['Aquí tienes tus libros:', ...libros.map((l) => `- ${l.titulo}`)] : [`Aquí tienes tu libro: ${libros[0].titulo}`]), '', `${varios ? 'Descárgalos' : 'Descárgalo'} aquí: ${enlace}`, '',
    'Guarda este correo: el enlace es personal y te sirve para volver a descargar ' + tuyo + '. No lo compartas, porque cada ejemplar lleva tu nombre.', '',
    `Tu compra incluye 1 año de actualizaciones desde hoy: si cambia la ley en los próximos 12 meses, actualizaremos ${tuyo}, te avisaremos por correo indicándote exactamente qué artículo y qué página cambian, y podrás volver a descargar la nueva edición desde este mismo enlace sin pagar nada más.`, '',
    `Cuando ${varios ? 'los' : 'lo'} hayas usado, ese mismo enlace te deja poner tu opinión. Tienes 30 días y me ayuda mucho, sea buena o mala.`, '',
    ...(regalo ? [`Un regalo por llevarte ${libros.length} libros: un ${regalo.porcentaje} % de descuento en otra compra, sea un libro o un pack.`, `Tu código: ${regalo.codigo}`, `Vale una sola vez, hasta el ${regalo.hasta}. Úsalo aquí: ${usar}`, ''] : []),
    `Pedido: ${comprador.pedido}`,
    `Pediste ${varios ? 'recibirlos' : 'recibirlo'} al momento y aceptaste que, una vez comprado, pierdes el derecho a desistir y no se admiten devoluciones. Si el archivo falla, lo arreglamos.`,
    `Condiciones: ${base}/condiciones`, '', 'En el extracto del banco puede salir como «COPOSITA* PARRILLAOPOS».', 'Si algo no funciona o necesitas factura, responde a este correo o escribe a parrilla38apps@gmail.com.', '', 'Parrilla_Opos',
  ].join('\n').trim();
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#FFFDF6;font-family:Arial,Helvetica,sans-serif;color:#14161a"><div style="max-width:520px;margin:0 auto;padding:28px 20px">
<p style="font-weight:800;margin:0 0 18px">Parrilla_Opos</p>
<h1 style="font-size:26px;line-height:1.15;margin:0 0 12px">Aquí tienes ${tuyo}</h1>
<p style="font-size:17px;line-height:1.5;margin:0 0 20px">${libros.map((l) => esc(l.titulo)).join('<br>')}</p>
<p style="margin:0 0 22px"><a href="${esc(enlace)}" style="display:inline-block;background:#00C853;color:#14161a;font-weight:800;font-size:18px;text-decoration:none;border:3px solid #14161a;border-radius:12px;padding:13px 22px">Descargar ${varios ? 'mis libros' : 'mi libro'}</a></p>
<p style="font-size:15px;line-height:1.5;margin:0 0 14px">Guarda este correo: el enlace es personal y te sirve para volver a descargar ${tuyo}. No lo compartas, porque cada ejemplar lleva tu nombre.</p>
<p style="font-size:15px;line-height:1.5;margin:0 0 14px"><b>1 año de actualizaciones incluidas:</b> si cambia la ley en los próximos 12 meses, actualizaremos ${tuyo}, te avisaremos por correo indicándote exactamente qué artículo y qué página cambian, y podrás volver a descargar la nueva edición desde este mismo enlace sin pagar nada más.</p>
<p style="font-size:15px;line-height:1.5;margin:0 0 14px">Cuando ${varios ? 'los' : 'lo'} hayas usado, ese mismo enlace te deja <a href="${esc(enlace)}#opinion" style="color:#14161a">poner tu opinión</a>. Tienes 30 días y me ayuda mucho, sea buena o mala.</p>
${regalo ? `<div style="border:3px solid #14161a;border-radius:12px;background:#FFE9A8;padding:14px 16px;margin:0 0 18px"><p style="font-size:16px;line-height:1.45;margin:0 0 8px"><b>Un regalo por llevarte ${libros.length} libros:</b> un ${regalo.porcentaje} % de descuento en otra compra, sea un libro o un pack.</p><p style="font-size:20px;font-weight:800;margin:0 0 8px"><a href="${esc(usar)}" style="color:#14161a">${regalo.codigo}</a></p><p style="font-size:14px;line-height:1.45;margin:0">Vale una sola vez, hasta el ${regalo.hasta}.</p></div>\n` : ''}<p style="font-size:14px;line-height:1.5;color:#4a505c;margin:0 0 14px">Pedido ${esc(comprador.pedido)}. Pediste ${varios ? 'recibirlos' : 'recibirlo'} al momento y aceptaste que, una vez comprado, pierdes el derecho a desistir y no se admiten devoluciones. Si el archivo falla, lo arreglamos. <a href="${base}/condiciones" style="color:#14161a">Condiciones</a>.</p>
<p style="font-size:14px;line-height:1.5;color:#4a505c;margin:0">En el extracto del banco puede salir como «COPOSITA* PARRILLAOPOS». Si algo no funciona o necesitas factura, responde a este correo o escribe a <a href="mailto:parrilla38apps@gmail.com" style="color:#14161a">parrilla38apps@gmail.com</a>.</p>
</div></body></html>`;
  return { asunto: `${varios ? 'Tus libros' : 'Tu libro'}: ${nombreDe(libros)}`, texto, html };
}

/** El aviso para quien pidió saber cuándo salía una ley. */
export function correoDeSalida({ libro, base, codigo }) {
  const enlace = `${base}/${libro.slug}?ref=aviso`, fuera = `${base}/baja?a=${codigo}`, precio = `${(libro.precio / 100).toFixed(2).replace('.', ',')} €`;
  const texto = [
    'Hola:', '', `Me pediste que te avisara, y ya está: «${libro.titulo}» ha salido a la venta.`, '',
    libro.resumen, '', `Cuesta ${precio}, un solo pago, y es tuyo para siempre.`, '', `Mira cómo es por dentro: ${enlace}`, '', 'Un saludo,', 'Parrilla_Opos', '',
    `Te escribo solo porque dejaste tu correo en parrillaopos.es para saber cuándo salía. ¿No quieres más avisos? Date de baja: ${fuera}`,
  ].join('\n');
  const p = (t, mas = '') => `<p style="font-size:17px;line-height:1.5;margin:0 0 16px${mas}">${t}</p>`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#FFFDF6;font-family:Arial,Helvetica,sans-serif;color:#14161a"><div style="max-width:520px;margin:0 auto;padding:28px 20px">
<p style="font-weight:800;margin:0 0 18px">Parrilla_Opos</p>
<h1 style="font-size:26px;line-height:1.15;margin:0 0 14px">Ya está aquí: ${esc(libro.titulo)}</h1>
${p('Me pediste que te avisara, y ya ha salido a la venta.')}
${p(esc(libro.resumen))}
${p(`Cuesta <b>${precio}</b>, un solo pago, y es tuyo para siempre.`)}
<p style="margin:0 0 24px"><a href="${esc(enlace)}" style="display:inline-block;background:#00C853;color:#14161a;font-weight:800;font-size:18px;text-decoration:none;border:3px solid #14161a;border-radius:12px;padding:13px 22px">Ver el libro por dentro</a></p>
<p style="font-size:14px;line-height:1.5;color:#4a505c;margin:0">Te escribo solo porque dejaste tu correo en parrillaopos.es para saber cuándo salía. ¿No quieres más avisos? <a href="${esc(fuera)}" style="color:#14161a">Date de baja</a>.</p>
</div></body></html>`;
  return { asunto: `Ya está a la venta: ${libro.titulo}`, texto, html };
}

const CONTROL_O_HTML = /[\u0000-\u001f\u007f<>"]/;

/** Valida estrictamente un enlace oficial del BOE con new URL(), o devuelve null si no es válido. */
export function limpiarEnlaceBoe(valor) {
  if (typeof valor !== 'string') return null;
  const s = valor.trim();
  if (!s || s.length > 400 || CONTROL_O_HTML.test(s) || /\s/.test(s)) return null;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' || u.hostname !== 'www.boe.es' || u.username || u.password || u.port || u.pathname.length <= 1) return null;
  return u.href;
}

/** Aviso a compradores cuando se actualiza un libro durante su año de actualizaciones incluidas. */
export function correoDeActualizacion({ libro, fecha, donde, resumen, enlaceBoe = '', base, pedidoId, clave, codigoBaja }) {
  const nombre = libro.nombre ?? libro.titulo;
  const enlace = `${base}/gracias?pedido=${encodeURIComponent(pedidoId)}&clave=${encodeURIComponent(clave)}`;
  const fuera = `${base}/baja?a=${encodeURIComponent(codigoBaja)}`;
  const boe = limpiarEnlaceBoe(enlaceBoe) ?? '';
  const texto = [
    'Hola:', '',
    `Hemos actualizado tu libro «${nombre}» (${fecha}).`, '',
    `Dónde está el cambio: ${donde}`,
    `Qué cambia: ${resumen}`,
    ...(boe ? ['', `Texto oficial en el BOE: ${boe}`] : []), '',
    `Vuelve a descargar la nueva edición desde tu mismo enlace personal, sin pagar nada más: ${enlace}`, '',
    'Este aviso forma parte del año de actualizaciones incluidas con tu compra.', '',
    'Si no quieres recibir más avisos de actualización por correo, date de baja aquí: ' + fuera,
    'Darte de baja solo detiene estos avisos; tu enlace de descarga sigue activo.', '',
    'Si algo no funciona, responde a este correo o escribe a parrilla38apps@gmail.com.', '', 'Parrilla_Opos',
  ].join('\n');
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#FFFDF6;font-family:Arial,Helvetica,sans-serif;color:#14161a"><div style="max-width:520px;margin:0 auto;padding:28px 20px">
<p style="font-weight:800;margin:0 0 18px">Parrilla_Opos</p>
<h1 style="font-size:25px;line-height:1.15;margin:0 0 12px">Actualización de tu libro: ${esc(nombre)}</h1>
<p style="font-size:15px;line-height:1.5;color:#4a505c;margin:0 0 16px">Fecha de actualización: ${esc(fecha)}</p>
<div style="border:3px solid #14161a;border-radius:12px;background:#BDF3CF;padding:14px 16px;margin:0 0 18px">
<p style="font-size:16px;line-height:1.45;margin:0 0 8px"><b>Dónde está el cambio:</b> ${esc(donde)}</p>
<p style="font-size:16px;line-height:1.45;margin:0"><b>Qué cambia:</b> ${esc(resumen)}</p>
${boe ? `<p style="font-size:14px;line-height:1.45;margin:10px 0 0"><a href="${esc(boe)}" style="color:#14161a">Ver texto oficial en el BOE</a></p>` : ''}
</div>
<p style="margin:0 0 22px"><a href="${esc(enlace)}" style="display:inline-block;background:#00C853;color:#14161a;font-weight:800;font-size:18px;text-decoration:none;border:3px solid #14161a;border-radius:12px;padding:13px 22px">Descargar la nueva edición</a></p>
<p style="font-size:14px;line-height:1.5;color:#4a505c;margin:0 0 12px">Este aviso forma parte del año de actualizaciones incluidas con tu compra. Tu enlace personal sigue siendo el mismo y no tienes que pagar nada más.</p>
<p style="font-size:14px;line-height:1.5;color:#4a505c;margin:0">¿No quieres recibir correos de actualización? <a href="${esc(fuera)}" style="color:#14161a">Date de baja de estos avisos</a>. Darte de baja no borra ni revoca tu enlace de descarga. Si algo falla, escribe a <a href="mailto:parrilla38apps@gmail.com" style="color:#14161a">parrilla38apps@gmail.com</a>.</p>
</div></body></html>`;
  const cabeceras = {
    'List-Unsubscribe': `<${base}/api/baja?a=${encodeURIComponent(codigoBaja)}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
  return { asunto: `Actualización de tu libro: ${nombre}`, texto, html, cabeceras };
}

/** Aviso interno automático cuando el vigilante detecta una reforma consolidada en el BOE. */
export function correoDeCambioBoe({ cambio, base }) {
  const libros = cambio.libros.map((l) => l.titulo).join(', ');
  const enlaceBoe = `https://www.boe.es/buscar/act.php?id=${encodeURIComponent(cambio.boeId)}`;
  const panel = `${base}/panel`;
  const normas = Array.isArray(cambio.normasModificadoras) ? cambio.normasModificadoras : [];
  const texto = [
    'Aviso automático del vigilante del BOE:', '',
    `Ley: ${cambio.titulo} (${cambio.boeId})`,
    `Libros afectados: ${libros}`,
    `Fecha anterior en BOE: ${cambio.fechaAnterior}`,
    `Fecha nueva en BOE: ${cambio.fechaActual}`,
    ...(normas.length ? ['', 'Normas modificadoras recientes:', ...normas.map((n) => `- ${n}`)] : []), '',
    `Ver texto consolidado en el BOE: ${enlaceBoe}`,
    `Abrir el panel para avisar a compradores tras actualizar el PDF: ${panel}`,
  ].join('\n');
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#FFFDF6;font-family:Arial,Helvetica,sans-serif;color:#14161a"><div style="max-width:560px;margin:0 auto;padding:28px 20px">
<p style="font-weight:800;margin:0 0 14px">Parrilla_Opos · Vigilante del BOE</p>
<h1 style="font-size:24px;line-height:1.15;margin:0 0 14px">Cambio detectado en ${esc(cambio.boeId)}</h1>
<p style="font-size:16px;line-height:1.5;margin:0 0 10px"><b>Ley:</b> ${esc(cambio.titulo)}</p>
<p style="font-size:16px;line-height:1.5;margin:0 0 10px"><b>Libros afectados:</b> ${esc(libros)}</p>
<p style="font-size:15px;line-height:1.5;margin:0 0 14px"><b>Fecha anterior:</b> ${esc(cambio.fechaAnterior)}<br><b>Fecha nueva:</b> ${esc(cambio.fechaActual)}</p>
${normas.length ? `<p style="font-size:15px;line-height:1.4;margin:0 0 6px"><b>Normas modificadoras recientes:</b></p><ul style="font-size:14px;line-height:1.45;margin:0 0 18px;padding-left:20px">${normas.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
<p style="margin:0 0 14px"><a href="${esc(enlaceBoe)}" style="display:inline-block;background:#FFB224;color:#14161a;font-weight:800;font-size:16px;text-decoration:none;border:3px solid #14161a;border-radius:12px;padding:11px 18px">Ver ley en el BOE</a></p>
<p style="font-size:14px;line-height:1.5;color:#4a505c;margin:0">Cuando subas el PDF actualizado, avisa a los compradores desde <a href="${esc(panel)}" style="color:#14161a">${esc(panel)}</a>.</p>
</div></body></html>`;
  return { asunto: `Cambio en el BOE (${cambio.boeId}): ${cambio.libros.map((l) => l.titulo.split(',')[0]).join(', ')}`, texto, html };
}

/** Lo envía con Resend. La clave de idempotencia evita un segundo correo si Stripe repite el aviso. */
export async function enviarCorreo({ para, asunto, texto, html, clave, cabeceras }, env, pedir = fetch) {
  const r = await pedir('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': clave },
    body: JSON.stringify({ from: env.CORREO_DESDE || 'Parrilla_Opos <libros@parrillaopos.es>', to: [para], reply_to: env.CORREO_RESPUESTA || 'parrilla38apps@gmail.com', subject: asunto, text: texto, html, ...(cabeceras ? { headers: cabeceras } : {}) }),
  });
  if (!r.ok) throw Object.assign(new Error(`Resend respondió ${r.status}`), { estado: r.status });
}
