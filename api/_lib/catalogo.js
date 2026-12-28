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
};

// Versión de /condiciones que acepta quien compra. Cámbiala cuando cambien.
export const VERSION_CONDICIONES = '2026-12-28';
export const libroDe = (slug) => (typeof slug === 'string' && Object.hasOwn(LIBROS, slug) ? LIBROS[slug] : null);
