// Lo que se vende. El precio manda desde aquí, nunca desde el navegador.
// El PDF vive en el almacén privado de Vercel (Blob): este repositorio es público y no puede llevarlo.
export const LIBROS = {
  constitucion: {
    slug: 'constitucion',
    titulo: 'La Constitución, planta por planta',
    resumen: 'Son 531 páginas con la Constitución entera, resumida y ordenada como un edificio, más de 200 trucos y 223 preguntas con solución.',
    descripcion: 'La Constitución entera, resumida y con trucos para el test. Libro digital en PDF.',
    precio: 2990, // El precio va escrito también en index, constitucion, ley-39-2015, trebep, regalo.html y regalo.js: una prueba lo comprueba.
    moneda: 'eur',
    aLaVentaDesde: '2026-12-28T15:30:00+01:00', // El embudo del panel cuenta desde aquí
    archivo: 'libros/constitucion.pdf',
    descarga: 'La Constitución, planta por planta · Parrilla_Opos.pdf',
  },
  'ley-39-2015': {
    slug: 'ley-39-2015',
    titulo: 'La Ley 39/2015, parada a parada',
    resumen: 'Son 503 páginas con la ley entera, resumida y contada como un viaje en tren, más de 190 trucos y 175 preguntas con solución.',
    descripcion: 'La Ley 39/2015 entera, resumida y con trucos para el test. Libro digital en PDF.',
    precio: 2990,
    moneda: 'eur',
    aLaVentaDesde: '2026-12-28T20:55:00+01:00',
    archivo: 'libros/ley-39-2015.pdf',
    descarga: 'La Ley 39-2015, parada a parada · Parrilla_Opos.pdf',
  },
  trebep: {
    slug: 'trebep',
    titulo: 'El TREBEP, cajón a cajón',
    resumen: 'Son 810 páginas con la ley entera, contada como un archivador, más de 450 trucos y 145 preguntas con solución.',
    descripcion: 'El TREBEP entero, en claro y con trucos para el test. Libro digital en PDF.',
    precio: 2990,
    moneda: 'eur',
    aLaVentaDesde: '2026-12-29T12:00:00+01:00', // Ajustar a la hora real al publicar
    archivo: 'libros/trebep.pdf',
    descarga: 'El TREBEP, cajón a cajón · Parrilla_Opos.pdf',
  },
};

// Leyes en camino: de estas se puede pedir aviso. Al ponerse una a la venta, pasa a LIBROS y sale de aquí.
// La portada lleva una casilla por cada una y vercel.json su enlace corto (/igualdad, /tt/igualdad): una prueba lo comprueba.
export const EN_CAMINO = {
  'ley-40-2015': 'Ley 40/2015',
  'regimen-local': 'Régimen Local (Ley 7/1985)',
  'contratos-publicos': 'Contratos públicos (Ley 9/2017)',
  transparencia: 'Transparencia (Ley 19/2013)',
  igualdad: 'Igualdad (Ley Orgánica 3/2007)',
  'violencia-de-genero': 'Violencia de género (Ley Orgánica 1/2004)',
  'proteccion-de-datos': 'Protección de datos (Ley Orgánica 3/2018)',
  'riesgos-laborales': 'Prevención de riesgos laborales (Ley 31/1995)',
  'estatuto-marco': 'Estatuto Marco (Ley 55/2003)',
  'autonomia-del-paciente': 'Autonomía del paciente (Ley 41/2002)',
  'general-de-sanidad': 'General de Sanidad (Ley 14/1986)',
};

// Versión de /condiciones que acepta quien compra. Cámbiala cuando cambien.
export const VERSION_CONDICIONES = '2026-12-28b';
export const libroDe = (slug) => (typeof slug === 'string' && Object.hasOwn(LIBROS, slug) ? LIBROS[slug] : null);
