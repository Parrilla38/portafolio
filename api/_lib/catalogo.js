// Lo que se vende. El precio manda desde aquí, nunca desde el navegador.
// El PDF vive en el almacén privado de Vercel (Blob): este repositorio es público y no puede llevarlo.
export const LIBROS = {
  constitucion: {
    slug: 'constitucion',
    titulo: 'La Constitución, planta por planta',
    resumen: 'Son 848 páginas con la Constitución entera, resumida y ordenada como un edificio, más de 480 trucos y 223 preguntas con solución.',
    descripcion: 'La Constitución entera, resumida y con trucos para el test. Libro digital en PDF.',
    precio: 2990, // El precio va escrito también en index, constitucion, ley-39-2015, ley-40-2015, igualdad, trebep, regalo.html y regalo.js: una prueba lo comprueba.
    moneda: 'eur',
    aLaVentaDesde: '2026-12-28T15:30:00+01:00', // El embudo del panel cuenta desde aquí
    archivo: 'libros/constitucion.pdf',
    descarga: 'La Constitución, planta por planta · Parrilla_Opos.pdf',
    boe: ['BOE-A-1978-31229'],
  },
  'ley-39-2015': {
    slug: 'ley-39-2015',
    titulo: 'La Ley 39/2015, parada a parada',
    resumen: 'Son 848 páginas con la ley entera, resumida y contada como un viaje en tren, más de 530 trucos y 175 preguntas con solución.',
    descripcion: 'La Ley 39/2015 entera, resumida y con trucos para el test. Libro digital en PDF.',
    precio: 2990,
    moneda: 'eur',
    aLaVentaDesde: '2026-12-28T20:55:00+01:00',
    archivo: 'libros/ley-39-2015.pdf',
    descarga: 'La Ley 39-2015, parada a parada · Parrilla_Opos.pdf',
    boe: ['BOE-A-2015-10565'],
  },
  'ley-40-2015': {
    slug: 'ley-40-2015',
    titulo: 'La Ley 40/2015, puerta a puerta',
    resumen: 'Son 1.114 páginas con la ley entera, contada como un hotel, más de 690 trucos y 325 preguntas con solución.',
    descripcion: 'La Ley 40/2015 entera, en claro y con trucos para el test. Libro digital en PDF.',
    precio: 2990,
    moneda: 'eur',
    aLaVentaDesde: '2026-12-29T17:45:00+01:00',
    archivo: 'libros/ley-40-2015.pdf',
    descarga: 'La Ley 40-2015, puerta a puerta · Parrilla_Opos.pdf',
    boe: ['BOE-A-2015-10566'],
  },
  trebep: {
    slug: 'trebep',
    titulo: 'El TREBEP, cajón a cajón',
    resumen: 'Son 810 páginas con la ley entera, contada como un archivador, más de 450 trucos y 145 preguntas con solución.',
    descripcion: 'El TREBEP entero, en claro y con trucos para el test. Libro digital en PDF.',
    precio: 2990,
    moneda: 'eur',
    aLaVentaDesde: '2026-12-29T12:20:00+01:00',
    archivo: 'libros/trebep.pdf',
    descarga: 'El TREBEP, cajón a cajón · Parrilla_Opos.pdf',
    boe: ['BOE-A-2015-11719'],
  },
  igualdad: {
    slug: 'igualdad',
    titulo: 'Igualdad y Violencia de Género, calle a calle',
    resumen: 'Son 831 páginas con las 2 leyes enteras, contadas como un barrio, más de 510 trucos y 250 preguntas con solución.',
    descripcion: 'La Ley de Igualdad y la de Violencia de Género enteras, en claro y con trucos para el test. Libro digital en PDF.',
    precio: 2990,
    moneda: 'eur',
    aLaVentaDesde: '2026-12-29T20:07:00+01:00',
    archivo: 'libros/igualdad.pdf',
    descarga: 'Igualdad y Violencia de Género, calle a calle · Parrilla_Opos.pdf',
    boe: ['BOE-A-2007-6115', 'BOE-A-2004-21760'],
    espera: ['igualdad', 'violencia-de-genero'], // Se podía pedir aviso de cada ley por separado
  },
};

// Leyes en camino: de estas se puede pedir aviso. Al ponerse una a la venta, pasa a LIBROS y sale de aquí.
// La portada lleva una casilla por cada una y vercel.json su enlace corto (/transparencia, /tt/transparencia): una prueba lo comprueba.
export const EN_CAMINO = {
  'regimen-local': 'Régimen Local (Ley 7/1985)',
  'contratos-publicos': 'Contratos públicos (Ley 9/2017)',
  transparencia: 'Transparencia (Ley 19/2013)',
  'proteccion-de-datos': 'Protección de datos (Ley Orgánica 3/2018)',
  'riesgos-laborales': 'Prevención de riesgos laborales (Ley 31/1995)',
  'estatuto-marco': 'Estatuto Marco (Ley 55/2003)',
  'autonomia-del-paciente': 'Autonomía del paciente (Ley 41/2002)',
  'general-de-sanidad': 'General de Sanidad (Ley 14/1986)',
};

// Versión de /condiciones que acepta quien compra. Cámbiala cuando cambien.
export const VERSION_CONDICIONES = '2026-12-29-actualizaciones';
/** El libro que trae la ley de la que se pidió aviso; si aún no está, la misma ley. */
export const libroConLey = (ley) => Object.values(LIBROS).find((l) => l.espera?.includes(ley))?.slug ?? ley;
export const libroDe = (slug) => (typeof slug === 'string' && Object.hasOwn(LIBROS, slug) ? LIBROS[slug] : null);

// Pack: quien compra elige los libros y el precio depende de cuántos son. Va escrito también en index y en la ficha de cada libro: una prueba lo comprueba.
// Cada libro que se añade cuesta menos que el anterior; desde el sexto, 10 € cada uno.
export const PACK = { 2: 4990, 3: 6490, 4: 7690, 5: 8690 };
export const precioDe = (cuantos) => PACK[Math.min(cuantos, 5)] + Math.max(0, cuantos - 5) * 1000;
const corto = (l) => l.titulo.split(',')[0];
/** «La Constitución, planta por planta» si es uno; «La Constitución y El TREBEP» si son varios. */
export const nombreDe = (libros) => (libros.length === 1 ? libros[0].titulo : `${libros.slice(0, -1).map(corto).join(', ')} y ${corto(libros.at(-1))}`);
/** Lo que se cobra por esos libros, o null si no se venden así. El orden en que se piden da igual. */
export function compraDe(slugs) {
  if (!Array.isArray(slugs) || !slugs.length || new Set(slugs).size !== slugs.length || !slugs.every((s) => libroDe(s))) return null;
  const libros = Object.values(LIBROS).filter((l) => slugs.includes(l.slug)), uno = libros.length === 1, precio = uno ? libros[0].precio : precioDe(libros.length);
  return { libros, precio, moneda: libros[0].moneda, slug: libros.map((l) => l.slug).join('+'), titulo: uno ? libros[0].titulo : `Pack de ${libros.length} libros: ${nombreDe(libros)}`, descripcion: uno ? libros[0].descripcion : `${nombreDe(libros)}. Un libro digital en PDF de cada ley.` };
}
