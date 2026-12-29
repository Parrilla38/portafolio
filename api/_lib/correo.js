import { nombreDe } from './catalogo.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function correoDeCompra({ libros, id, comprador }, { base, clave, regalo = null }) {
  const usar = regalo && `${base}/?codigo=${regalo.codigo}#pack`;
  const varios = libros.length > 1, tuyo = varios ? 'tus libros' : 'tu libro';
  const enlace = `${base}/gracias?pedido=${encodeURIComponent(id)}&clave=${clave}`;
  const texto = [
    ...(varios ? ['Aquí tienes tus libros:', ...libros.map((l) => `- ${l.titulo}`)] : [`Aquí tienes tu libro: ${libros[0].titulo}`]), '', `${varios ? 'Descárgalos' : 'Descárgalo'} aquí: ${enlace}`, '',
    'Guarda este correo: el enlace es personal y te sirve para volver a descargar ' + tuyo + '. No lo compartas, porque cada ejemplar lleva tu nombre.', '',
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

/** Lo envía con Resend. La clave de idempotencia evita un segundo correo si Stripe repite el aviso. */
export async function enviarCorreo({ para, asunto, texto, html, clave, cabeceras }, env, pedir = fetch) {
  const r = await pedir('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': clave },
    body: JSON.stringify({ from: env.CORREO_DESDE || 'Parrilla_Opos <libros@parrillaopos.es>', to: [para], reply_to: env.CORREO_RESPUESTA || 'parrilla38apps@gmail.com', subject: asunto, text: texto, html, ...(cabeceras ? { headers: cabeceras } : {}) }),
  });
  if (!r.ok) throw Object.assign(new Error(`Resend respondió ${r.status}`), { estado: r.status });
}
