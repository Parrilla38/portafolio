import { ParseSpeeds, PDFDocument, StandardFonts, rgb } from 'pdf-lib';

// Copia personal: nombre, correo y pedido al pie de cada página. No impide compartir el PDF; hace que cada copia tenga dueño.
// Es la versión para la web de libros/motor/personalizar.ts (parrilla-packs).
const MARGEN = 20, MAXIMO = 6, MINIMO = 4;

/** Quita lo que la fuente no sabe dibujar: primero el acento y, si no basta, la letra. */
function dibujable(s, fuente) {
  const cabe = (c) => { try { fuente.encodeText(c); return true; } catch { return false; } };
  return [...s.normalize('NFC').replace(/\s+/g, ' ').trim()]
    .map((c) => (cabe(c) ? c : [...c.normalize('NFD')].filter((x) => /\p{L}/u.test(x) && cabe(x)).join('')))
    .join('').replace(/ {2,}/g, ' ').trim();
}

export async function personalizar(pdf, comprador) {
  const doc = await PDFDocument.load(pdf, { parseSpeed: ParseSpeeds.Fastest }), fuente = await doc.embedFont(StandardFonts.Helvetica);
  let nombre = dibujable(comprador.nombre, fuente) || dibujable(comprador.correo, fuente).split('@')[0] || 'Opositor';
  const resto = ` · ${dibujable(comprador.correo, fuente)} · Pedido ${dibujable(comprador.pedido, fuente)}`;
  const linea = () => `Ejemplar personal de ${nombre}${resto}`;
  const paginas = doc.getPages(), ancho = Math.min(...paginas.map((p) => p.getWidth())) - 2 * MARGEN;
  while (fuente.widthOfTextAtSize(linea(), MINIMO) > ancho && nombre.length > 1) nombre = nombre.slice(0, -1).trimEnd();
  const texto = linea(), size = Math.min(MAXIMO, ancho / fuente.widthOfTextAtSize(texto, 1));
  for (const p of paginas) p.drawText(texto, { x: (p.getWidth() - fuente.widthOfTextAtSize(texto, size)) / 2, y: 6, size, font: fuente, color: rgb(0.36, 0.39, 0.44) });
  doc.setSubject(`Ejemplar personal. Pedido ${comprador.pedido}`);
  return doc.save({ objectsPerTick: Infinity, addDefaultPage: false, updateFieldAppearances: false });
}
