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
window.REGALOS = {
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
  }
};
