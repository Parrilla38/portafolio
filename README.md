# parrillaopos.es · Tienda de libros de Parrilla_Opos

Vende libros digitales por ley. Un clic, pago con Stripe y descarga al momento. HTML, CSS y JS sin build, más unas funciones de Vercel en `api/`.

## Cómo funciona una compra

1. `POST /api/comprar` crea el pago en Stripe y lleva a su página.
2. Al pagar, `/gracias?pedido=…` pregunta a `/api/pedido` y enseña el botón de descarga.
3. `/api/descarga?pedido=…` comprueba el pago en Stripe, lee el PDF del almacén privado y le pone nombre, correo y pedido en cada página.
4. `/api/stripe-webhook` manda el enlace por correo (Resend).

No hay base de datos: el registro de pedidos es Stripe. Un pedido devuelto deja de servir. Si se devuelve solo una parte de un pack, Stripe no lo marca como devuelto: pon `retirados` = `trebep` (varios, unidos con `+`) en la metadata del pago y ese libro deja de descargarse; los demás siguen. No se admiten devoluciones una vez comprado; esto es para cuando un archivo falla y no se puede arreglar. La primera descarga de cada libro queda en el almacén, en `descargas/<8 letras del pedido>-<libro>.json`: para devolver una parte, sigue este orden: 1) pon `retirados` y comprueba que ese libro ya no se descarga; 2) mira si hay nota en `descargas/`; 3) devuelve el dinero en Stripe. Que no haya nota no prueba que no se descargara: si el almacén falla, el libro se entrega sin anotar. Para cortar un enlace compartido, pon `bloqueado` = `si` en la metadata del pago, en Stripe.

El libro solo se entrega al navegador que compró (cookie) o con el enlace firmado del correo.

## Packs

Un pack es una sola compra con varios libros. Los precios están en `PACK` (`api/_lib/catalogo.js`): 2 libros, 49,90 €; 3 libros, 64,90 €. `/api/comprar` acepta `slugs` y el precio lo pone siempre el servidor. El pedido guarda sus libros en la metadata de Stripe (`slug` unido con `+`), y cada uno se descarga con `/api/descarga?pedido=…&libro=<slug>`. Llega un solo correo y se puede dejar una opinión por libro. `/pack`, `/tt/pack` e `/ig/pack` abren «Monta tu pack».

La portada carga `portada.css` y `portada.js` después de `tienda.css` y `tienda.js`; el pago, las muestras y los avisos siguen en `tienda.js`. En ella, cada libro tiene 2 toques: «Ver dentro» abre su ficha y «Añadir» lo mete en el pack. En el móvil, una barra abajo enseña el total y «Comprar» siempre que no se vea el botón de pagar; nunca salta la casilla de aceptación.

## Abrir o cerrar la venta

`/api/venta` solo dice «abierta» si están estas variables en Vercel. Si falta una, como en las vistas previas de Vercel, no se puede comprar: las fichas dicen «Ahora mismo no se puede pagar» y ofrecen la muestra gratis.

| Variable | Qué es |
|---|---|
| `VENTA_ABIERTA` | `si` para vender |
| `STRIPE_SECRET_KEY` | Clave restringida de Stripe |
| `STRIPE_WEBHOOK_SECRET` | Firma del webhook |
| `SECRETO_ENLACES` | Firma de los enlaces del correo: 32 caracteres al azar o más. Si se cambia, dejan de valer los enlaces y los códigos de descuento ya enviados, y cada pedido de 3 libros o más recibe un código nuevo. Tampoco hay que borrar `codigos/` del almacén: es lo único que recuerda qué códigos se han usado |
| `RESEND_API_KEY`, `CORREO_DESDE` | Envío del correo |
| `BLOB_READ_WRITE_TOKEN` | Almacén privado de Vercel con los PDF |

Ninguna clave ni ningún libro completo se guarda en este repositorio, que es público.

## Añadir un libro

1. Genera el PDF en `parrilla-packs` (`npx tsx libros/<ley>/libro.ts`) y súbelo al almacén privado como `libros/<slug>.pdf`.
2. Añádelo en `api/_lib/catalogo.js` y su página (copia `constitucion.html`). En `index.html`, añádelo a «Elige tus libros» (enlace a su ficha, botón «Añadir» y sus cifras en `data-paginas`, `data-trucos` y `data-preguntas`), a las muestras, a los botones de «Qué te llevas» y al pie, y quita su casilla de los avisos. Las páginas y cifras de «Qué te llevas» van en `DENTRO` (`portada.js`); `tests/portada.test.js` comprueba que coinciden con la ficha. A la venta están `constitucion.html`, `ley-39-2015.html`, `ley-40-2015.html`, `igualdad.html` (2 leyes en 1 libro) y `trebep.html`; las leyes en camino solo tienen casilla y enlace corto. Suma también el libro a la tarifa del pack en `index.html`.

## Avisar cuando sale una ley

Las páginas de «Próximamente» y la portada recogen correos con `POST /api/avisar`. Se guardan en el almacén privado (`avisos/`), nunca aquí. Las leyes que admiten aviso están en `EN_CAMINO` (`api/_lib/catalogo.js`); cada una lleva su casilla en `index.html`. Las que no tienen página propia van con enlace corto en `vercel.json`: `/transparencia`, `/tt/transparencia` o `/ig/transparencia` abren la lista con esa ley marcada. Al darle página propia, quítala del enlace sin red y mueve las otras 2 al grupo de las páginas.

Si un libro trae varias leyes, `espera` en el catálogo dice cuáles: quien esperaba cualquiera de ellas recibe un solo correo.

- Ver los correos de una ley: `node herramientas/avisos.mjs lista ley-39-2015`
- Dar de baja: `node herramientas/avisos.mjs borrar correo@ejemplo.es`
- Después de avisar de una ley: `node herramientas/avisos.mjs avisada ley-39-2015`

Las 3 piden `BLOB_READ_WRITE_TOKEN` en el entorno. Lo normal es avisar desde `/panel`: manda un correo por persona con su baja y quita esa ley de su aviso, así que no hace falta `avisada`. A quien ya se avisó no se le vuelve a escribir. En `avisadas/<ley>.json` queda cuántas personas y cuándo, sin correos, y el panel lo enseña. `/api/avisar` va con límite de peticiones por IP en el cortafuegos de Vercel, como comprar, pedido y descarga. En el plan gratuito, pasar de 2.000 escrituras al mes corta el almacén, y con él la entrega de los libros.

## Panel

`/panel` enseña visitas, embudo de cada libro, ventas, clics y lista de espera, siempre en números: sin nombres ni correos. Variables, solo en Production y como sensibles:

| Variable | Qué es |
|---|---|
| `PANEL_CLAVE` | Clave para entrar: 32 caracteres al azar. Al cambiarla se cierran las sesiones |
| `METRICAS_TOKEN` | Clave de Vercel limitada a este proyecto y con caducidad. Ojo: también puede modificarlo |
| `METRICAS_EQUIPO`, `METRICAS_PROYECTO` | Identificadores de Vercel |
| `CRON_SECRET` | Secreto aleatorio largo (16 caracteres o más) que Vercel envía como `Authorization: Bearer <CRON_SECRET>` al cron diario `/api/vigilar-boe`. Sin él, el endpoint devuelve 503 |
| `AVISO_BOE_CORREO` | Opcional: correo destinatario de los avisos automáticos del vigilante del BOE (por defecto `parrilla38apps@gmail.com`) |

Visitas y clics salen de una consulta de Vercel sin documentar (`/v2/observability/query`): si cambia, esa parte lo dice y el resto sigue. Antes de publicar, `/api/panel`, `/api/baja`, `/api/opinion`, `/api/opiniones` y `/api/vigilar-boe` van al límite por IP del cortafuegos de Vercel (recomendado en `/api/vigilar-boe`: 10 peticiones por minuto por IP). Al poner una ley a la venta, rellena `resumen`, `aLaVentaDesde` y `boe` en el catálogo.

Desde `/panel` también puedes lanzar avisos de actualización a compradores de los últimos 365 días (con reanudación por tandas sin duplicados desde el historial) y comprobar manualmente el estado del vigilante del BOE.

## Opiniones

Solo opina quien compró, desde `/gracias` con su enlace, una vez por pedido y hasta 30 días después (art. 20.4 del Real Decreto Legislativo 1/2007). Se guardan en el almacén privado (`opiniones/`) y salen en la ficha al publicarlas en `/panel`. Las malas también se publican.

## Enlaces

- `/ig` y `/tt` llevan a la portada y guardan el origen (`ref`). `/pack`, `/empieza` y `/enlaces` también van a la portada.
- `/tt/constitucion` o `/ig/constitucion` llevan directos a la compra; también valen `ley-39-2015`, `ley-40-2015`, `igualdad`, `trebep`, `muestra`, `muestra-ley-39`, `muestra-ley-40`, `muestra-igualdad` y `muestra-trebep`.
- `/regalo/<slug>`: material gratis de los vídeos. Se añade en `assets/regalos/regalos.js`. `/muestra`, `/muestra-ley-39` y `/muestra-trebep` son las muestras de los libros.
- Lista de espera de la plataforma: `https://www.coposita.es/proximamente`, con el origen en `ref`.

Cada ficha tiene su imagen para compartir (`og-<slug>.png`, 1200 × 630) y la portada, `og-portada.png`, con los 5 libros: hay que rehacerla al sumar uno. No llevan cifras, para que no caduquen.

## Pruebas

`npm install` y `npm test`.
