// Material gratis de /regalo/<slug>.
// Para añadir uno nuevo (un vídeo nuevo):
//   1. Copia el PDF a assets/regalos/ (nombre en minúsculas, sin espacios ni tildes) y su primera página como .webp con el mismo nombre (600 px de ancho).
//   2. Añade una entrada aquí abajo. La clave es el final del enlace: parrillaopos.es/regalo/<slug>
//   3. En el vídeo, usa parrillaopos.es/regalo/<slug>?ref=ig (o ?ref=tt).
// libro (opcional): el libro que se ofrece debajo; si falta, el de la Constitución.
// Campos: titulo, descripcion (nada que el PDF no diga), archivo, paginas y fecha (AAAA-MM-DD, ordena la lista).
window.REGALOS = {
  "bachiller": {
    titulo: "2.165 plazas con Bachiller: todo para apuntarte",
    descripcion: "Hacienda y Seguridad Social comparadas: requisitos, examen, solicitud paso a paso, papeles, calendario hasta el 26 de enero y los dos temarios.",
    archivo: "2165-plazas-bachiller.pdf",
    paginas: 10,
    fecha: "2026-12-29"
  },
  "muestra": {
    titulo: "Muestra del libro de la Constitución",
    descripcion: "Mira el libro por dentro: el edificio entero y el principio de la Corona, con la ley en claro y sus trucos.",
    archivo: "libro-constitucion-muestra.pdf",
    paginas: 12,
    fecha: "2026-12-29"
  },
  "muestra-ley-39": {
    titulo: "Muestra del libro de la Ley 39/2015",
    descripcion: "Mira el libro por dentro: la ruta entera y cómo se cuentan los plazos, con la ley en claro y sus trucos.",
    archivo: "libro-ley-39-muestra.pdf",
    paginas: 12,
    fecha: "2026-12-29",
    libro: "ley-39-2015"
  },
  "muestra-ley-40": {
    titulo: "Muestra del libro de la Ley 40/2015",
    descripcion: "Mira el libro por dentro: el hotel entero, qué es la competencia y las 5 figuras que te cambian, con la ley en claro, sus trucos y su práctica.",
    archivo: "muestra-ley-40.pdf",
    paginas: 12,
    fecha: "2026-12-29",
    libro: "ley-40-2015"
  },
  "muestra-igualdad": {
    titulo: "Muestra del libro de Igualdad y Violencia de Género",
    descripcion: "Mira el libro por dentro: el plano del barrio, la discriminación directa e indirecta y el acoso sexual, con la ley en claro, sus trucos y su práctica.",
    archivo: "muestra-igualdad.pdf",
    paginas: 12,
    fecha: "2026-12-29",
    libro: "igualdad"
  },
  "muestra-trebep": {
    titulo: "Muestra del libro del TREBEP",
    descripcion: "Mira el libro por dentro: el archivador entero y los cuerpos, escalas y grupos, con la ley en claro, sus trucos y su práctica.",
    archivo: "muestra-trebep.pdf",
    paginas: 12,
    fecha: "2026-12-29",
    libro: "trebep"
  },
  "justicia": {
    titulo: "Justicia: todo para apuntarte a Tramitación o a Auxilio",
    descripcion: "1.010 plazas con Bachiller y 335 con la ESO: plazas de cada territorio, examen, solicitud paso a paso, papeles, fechas y los dos temarios. Hasta el viernes 29 de enero de 2027.",
    archivo: "justicia-tramitacion-auxilio.pdf",
    paginas: 11,
    fecha: "2026-12-31"
  },
  "constitucion": {
    titulo: "La Constitución en trucos para el test",
    descripcion: "Lo que más se pregunta, la trampa con la que te lo preguntan y el truco para no fallarlo. Del Título preliminar a la reforma constitucional.",
    archivo: "constitucion-en-trucos.pdf",
    paginas: 8,
    fecha: "2026-12-15"
  },
  "plazos": {
    titulo: "Cómo contar un plazo sin quedarte fuera",
    descripcion: "Diez días hábiles para subsanar (art. 68.1). Cinco reglas y un ejemplo resuelto con fechas.",
    archivo: "contar-un-plazo.pdf",
    paginas: 1,
    fecha: "2026-12-16"
  },
  "vigente": {
    titulo: "¿Está al día tu temario?",
    descripcion: "Cinco comprobaciones. Si fallas en una, para y actualiza ese tema antes de seguir.",
    archivo: "temario-al-dia.pdf",
    paginas: 1,
    fecha: "2026-12-16"
  },
  "hoja": {
    titulo: "Hoja de respuestas de 10 en 10",
    descripcion: "Imprímela y úsala en tus simulacros. Marca las dos casillas de cada bloque cuando compruebes que número y casilla coinciden.",
    archivo: "hoja-de-respuestas.pdf",
    paginas: 2,
    fecha: "2026-12-16"
  }
};
