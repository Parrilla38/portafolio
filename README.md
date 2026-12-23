# Portafolio · @parrilla_opos

Web personal de Jesús: IA, oposiciones, apps y herramientas para opositores.

Sitio estático (HTML + CSS + JS, sin build). Vercel lo sirve tal cual: framework «Other», sin comando de build, carpeta raíz `/`.
`vercel.json` activa URLs limpias (`/aviso-legal`, `/privacidad`), la página 404 y cabeceras de seguridad y caché.

## Poner tu dominio (cuando lo compres)

1. **Vercel** → proyecto → *Settings* → *Domains* → *Add* → escribe tu dominio (por ejemplo `midominio.es`) y también `www.midominio.es`.
2. **En tu registrador** (donde compraste el dominio) crea los registros DNS que te enseñe Vercel en esa pantalla (normalmente un registro `A` para el dominio y un `CNAME` para `www`). Vercel pone el candado HTTPS solo.
3. **Avisa a la web de su dirección** (canonical, imagen para compartir, sitemap), desde la carpeta del portafolio en el PC:

   ```
   python scripts/preparar_despliegue.py https://midominio.es
   ```

   y sube el cambio:

   ```
   cd despliegue/parrilla-opos
   git add --all index.html aviso-legal.html privacidad.html 404.html robots.txt sitemap.xml
   git commit -m "Dominio propio"
   git push
   ```

4. Opcional: da de alta el sitemap (`https://midominio.es/sitemap.xml`) en Google Search Console.

## Qué hay aquí

- `index.html`: la web. `aviso-legal.html`, `privacidad.html`, `404.html` y `legal.css`.
- `assets/`: imágenes WebP, tráiler comprimido y fuentes propias (Bricolage Grotesque y Schibsted Grotesk, licencia SIL OFL).
- `og.png`: imagen al compartir el enlace. `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`.
- `robots.txt` y `sitemap.xml`: los genera el script con el dominio.

## Regalos descargables (`/regalo/<slug>`)

Página única (`regalo.html`) para el material gratis de los vídeos. `vercel.json` reescribe `/regalo/<slug>` a esa página, y ella lee el regalo de `assets/regalos/regalos.js`.

Para añadir el regalo de un vídeo nuevo:

1. Copia el PDF a `assets/regalos/` (minúsculas, sin espacios ni tildes).
2. Añade su entrada en `assets/regalos/regalos.js` (los campos están explicados arriba del archivo). La descripción sale del propio PDF.
3. En Muse, el enlace es `https://parrillaopos.es/regalo/<slug>?ref=ig` (o `?ref=tt`).

`regalos.js` se sirve sin caché (`vercel.json`): con la caché de 7 días del resto de `assets/`, un móvil que ya había abierto un regalo seguía con la lista vieja y los regalos nuevos salían como «No encuentro ese regalo» (2026-12-16).

**Muestra del pack**: `https://parrillaopos.es/muestra` redirige a `/regalo/muestra`. El PDF se genera en `parrilla-packs` con `npm run muestra:corta` y se copia a `assets/regalos/muestra-pack-completo.pdf`. Si cambian los precios de `/pack`, hay que regenerarlo: la última página los lleva.

`/regalo` sin slug lista todos los regalos. Un slug que no existe muestra el aviso, la lista y la tienda. Eventos: `regalo_descarga`, `regalo_ver_todo`, `regalo_cab_tienda`, `regalo_otro` y una por tarjeta de la tienda (`regalo_esquemas`, `regalo_test`, `regalo_planning`, `regalo_temario` y `regalo_pack`), todos con `data: {ref, recurso}`.

Sin cookies y sin llamadas a terceros al cargar. La única analítica es Vercel Web Analytics (sin cookies), servida desde el propio dominio.

## Cuestionario de venta (`/empieza`)

`empieza.html` lleva a la persona del producto al mensaje de Instagram, con una pregunta por pantalla. `?p=pack|temario|planning|test|esquemas|medida` entra con el producto elegido y `?ref=` conserva el origen.

- Todo es obligatorio. La palabra clave (`CLAVE`) solo sale con todo contestado y las tres casillas marcadas.
- Precios, tramos y pasos de cada producto están arriba del script (`TRAMOS` y `PRODUCTOS`). Si cambian los precios de `/pack`, hay que cambiarlos también ahí.
- El mensaje lleva la palabra sola en la primera línea. ManyOpos tiene que tenerla dada de alta.
- `medida` (varias oposiciones o temario muy grande) no enseña precio ni pide aceptar: dos preguntas y la palabra `MEDIDA`.
- Las respuestas no se guardan ni se envían. Los eventos (`empieza_paso`, `empieza_no_encaja`, `empieza_instagram`, `empieza_correo`…) solo llevan `{ref, producto, paso}`.

## Eventos de clic

Cada botón de compra, contacto o tutor de `index.html` lleva `data-evento`. Al hacer clic se envía `window.va('event', {name, data: {ref}})`, donde `ref` es el de la URL o `web`.

| Evento | Qué mide |
|---|---|
| `cta_hero` | Botón de compra de la cabecera y del hero |
| `cta_miedos` | Botón al final de «Si te suena alguno de estos tres» |
| `cta_oferta` | Botón al final de «Lo que recibes» y del bloque del tutor |
| `cta_precio` | Botón del precio y de «Cómo funciona» |
| `cta_cierre` | Cierre y enlace a la plantilla |
| `cta_barra_fija` | Barra fija del móvil |
| `pack_instagram` | Instagram desde el bloque de la plantilla |
| `pack_correo` | Cualquier botón de correo |
| `muestra_*` | Clic hacia la muestra gratis; el final dice desde dónde: `portada`, `abanico`, `barra`, `ficha`, `faq`, `gratis` (portada), `pack`, `incluye`, `demo` (`/pack`) y `enlaces` |
| `portada_guia`, `guia_*` | Selector «¿Qué necesitas?»: abrirlo y opción elegida |
| `punto_*`, `rec_*` | Lo mismo en `/enlaces` |
| `como_instagram`, `como_correo` | Botones de «Cómo se pide» |
| `tutor_probar` | Enlace al tutor en Coposita |
| `plantilla_copiada` | Reservado (copiar plantilla, todavía no existe) |
| `selector_tramo` | Reservado (selector de tramo, todavía no existe) |

Los eventos personalizados de Vercel Web Analytics pueden requerir plan de pago. Sin él no se verán en el panel y habrá que contar los clics por fuera (mensajes que llegan a ig.me y al correo).
