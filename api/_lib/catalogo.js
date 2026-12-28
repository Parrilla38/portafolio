// Lo que se vende. El precio manda desde aquí, nunca desde el navegador.
// El PDF vive en el almacén privado de Vercel (Blob): este repositorio es público y no puede llevarlo.
export const LIBROS = {
  constitucion: {
    slug: 'constitucion',
    titulo: 'La Constitución, planta por planta',
    descripcion: 'La Constitución entera, resumida y con trucos para el test. Libro digital en PDF.',
    precio: 2990,
    moneda: 'eur',
    archivo: 'libros/constitucion.pdf',
    descarga: 'La Constitución, planta por planta · Parrilla_Opos.pdf',
  },
  'ley-39-2015': {
    slug: 'ley-39-2015',
    titulo: 'La Ley 39/2015, parada a parada',
    descripcion: 'La Ley 39/2015 entera, resumida y con trucos para el test. Libro digital en PDF.',
    precio: 2990, // PROPUESTO: lo decide Jesús antes de publicar. También va escrito en ley-39-2015.html y regalo.js.
    moneda: 'eur',
    archivo: 'libros/ley-39-2015.pdf',
    descarga: 'La Ley 39-2015, parada a parada · Parrilla_Opos.pdf',
  },
};

// Leyes en camino: de estas se puede pedir aviso. Al ponerse una a la venta, pasa a LIBROS y sale de aquí.
export const EN_CAMINO = { 'ley-40-2015': 'Ley 40/2015', trebep: 'TREBEP' };

// Versión de /condiciones que acepta quien compra. Cámbiala cuando cambien.
export const VERSION_CONDICIONES = '2026-12-28';
export const libroDe = (slug) => (typeof slug === 'string' && Object.hasOwn(LIBROS, slug) ? LIBROS[slug] : null);
