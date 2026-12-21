// Lista de regalos descargables de /regalo/<slug>.
// Para añadir uno nuevo (un vídeo nuevo):
//   1. Copia el PDF a assets/regalos/ (nombre en minúsculas, sin espacios ni tildes).
//   2. Añade una entrada aquí abajo. La clave es el slug de la URL: parrillaopos.es/regalo/<slug>
//   3. Pon en Muse el enlace parrillaopos.es/regalo/<slug>?ref=ig (o ?ref=tt).
// Campos:
//   titulo      Título del recurso, tal cual aparece en el PDF.
//   resaltado   Parte del título que se subraya en amarillo (debe estar dentro de titulo). Opcional.
//   etiqueta    Texto pequeño encima del título (p. ej. «Esquema gratis · Constitución»).
//   descripcion Una o dos frases sacadas del propio PDF. Nada que el PDF no diga.
//   archivo     Nombre del PDF dentro de assets/regalos/.
//   paginas     Número de páginas del PDF.
//   color       Color de la portada: lila, azul, verde, rosa, naranja o amarillo.
//   relacionado Ancla de la tienda que más encaja (planning, test, esquemas, temario o pack).
//   fecha       Día de publicación (AAAA-MM-DD). Ordena la lista de /regalo.
//   nota, saludo  Textos de arriba si el recurso no viene de un vídeo. Opcionales.
window.REGALOS = {
  "muestra": {
    titulo: "Tu pack, en 16 páginas",
    resaltado: "en 16 páginas",
    etiqueta: "Muestra gratis · Pack completo",
    descripcion: "Páginas reales del pack: temario, esquemas, test con soluciones, tarjetas, convocatoria, planning y guías. Ejemplo de Administrativo del Estado (C1), Tema 1: La Constitución.",
    archivo: "muestra-pack-parrilla-opos.pdf",
    paginas: 16,
    color: "amarillo",
    relacionado: "pack",
    fecha: "2026-12-21",
    nota: "míralo por dentro",
    saludo: "Aquí tienes la muestra del pack"
  },
  "constitucion": {
    titulo: "La Constitución en trucos para el test",
    resaltado: "en trucos",
    etiqueta: "Esquema gratis · Constitución",
    descripcion: "Lo que más se pregunta, la trampa con la que te lo preguntan y el truco para no fallarlo. Del Título preliminar a la reforma constitucional.",
    archivo: "constitucion-en-trucos.pdf",
    paginas: 8,
    color: "lila",
    relacionado: "esquemas",
    fecha: "2026-12-15"
  },
  "plazos": {
    titulo: "Cómo contar un plazo sin quedarte fuera",
    resaltado: "un plazo",
    etiqueta: "Hoja gratis · Ley 39/2015",
    descripcion: "Diez días hábiles para subsanar (art. 68.1). Cinco reglas y un ejemplo resuelto con fechas.",
    archivo: "contar-un-plazo.pdf",
    paginas: 1,
    color: "verde",
    relacionado: "temario",
    fecha: "2026-12-16"
  },
  "vigente": {
    titulo: "¿Está al día tu temario?",
    resaltado: "al día",
    etiqueta: "Checklist gratis · Antes de estudiar cada tema",
    descripcion: "Cinco comprobaciones. Si fallas en una, para y actualiza ese tema antes de seguir.",
    archivo: "temario-al-dia.pdf",
    paginas: 1,
    color: "azul",
    relacionado: "temario",
    fecha: "2026-12-16"
  },
  "hoja": {
    titulo: "Hoja de respuestas de 10 en 10",
    resaltado: "de 10 en 10",
    etiqueta: "Simulacro gratis · 100 preguntas",
    descripcion: "Imprímela y úsala en tus simulacros. Marca las dos casillas de cada bloque cuando compruebes que número y casilla coinciden.",
    archivo: "hoja-de-respuestas.pdf",
    paginas: 2,
    color: "naranja",
    relacionado: "test",
    fecha: "2026-12-16"
  }
};
