# Estándar visual de Desértica

Esta es la regla para cualquier cambio de interfaz: páginas, componentes, estilos y textos que se ven. Sale de lo que la web ya hace bien (tokens de `src/styles.css`, componentes de `libs/ui`, patrones repetidos). Si algo no está aquí, se resuelve con lo más parecido que ya existe y se añade a este documento en el mismo cambio. Los fallos que hoy incumplen la regla están en [`REVISION-VISUAL.md`](REVISION-VISUAL.md).

Al final hay una [lista de verificación](#lista-de-verificación) que se pasa antes de subir cualquier cambio que toque la interfaz.

## 1. Colores: solo tokens

Los colores viven como variables en `src/styles.css` (`:root` para claro, `.dark` para oscuro) y el CMS puede sobrescribirlas (`core/theme/cms-theme.ts`). En componentes se usan **solo** a través de sus clases de Tailwind:

| Token | Para qué | Clases |
|---|---|---|
| `background` / `foreground` | Fondo de página y texto normal | `bg-background`, `text-foreground` |
| `card` / `card-foreground` | Tarjetas y paneles (`hlmCard`) | `bg-card`, `text-card-foreground` |
| `popover` / `popover-foreground` | Menús, calendario, aviso de cookies | `bg-popover`, `text-popover-foreground` |
| `primary` / `primary-foreground` | Acción principal, selección activa | `bg-primary`, `text-primary-foreground`, `text-primary` |
| `secondary`, `muted`, `accent` (+ `-foreground`) | Fondos suaves, bloques de apoyo, hover | `bg-muted`, `bg-secondary`, `hover:bg-muted` |
| `muted-foreground` | Texto secundario (notas, bajadas, metadatos) | `text-muted-foreground` |
| `destructive` | Errores y acciones de borrar | `text-destructive`, `variant="destructive"` |
| `border`, `input`, `ring` | Bordes, fondo de campos, foco | `border-border`, `bg-input/50`, `ring-ring/30` |
| `tierra` (+ `-foreground`) | Acento terracota: ver §1 bis | `text-tierra`, `bg-tierra text-tierra-foreground`, `eyebrow` |
| `arena` (+ `-foreground`) | Acento de marca | `bg-arena text-arena-foreground` |

Reglas:

- **Prohibido** escribir colores sueltos en componentes y CSS de páginas: nada de `#fff`, `rgb(...)`, `oklch(...)` ni de la paleta de Tailwind (`text-white`, `bg-black/60`, `bg-amber-400`, `text-gray-500`…).
- Cada fondo va con su pareja de texto: `bg-primary` con `text-primary-foreground`, `bg-card` con `text-card-foreground`, etc.
- Se permite opacidad sobre un token (`hover:bg-primary/80`, `bg-input/50`, `ring-ring/30`), no inventar tonos nuevos.
- ¿Hace falta un color nuevo? Se añade como token en `:root` **y** en `.dark` de `src/styles.css`, con su campo en el tema del CMS (ver `CLAUDE.md`, "Everything editable belongs in Strapi").
- El logo de cabecera y pie (`app-brand-mark`) es el horizontal oficial del kit de marca (`logo-horizontal-oscuro.svg`), sin fondo y en el color del texto: no se recolorea ni se redibuja.
- Excepciones conocidas, y ninguna más: el verde de marca de WhatsApp en `core/layout/whatsapp-fab.ts`; el texto blanco y el degradado oscuro **sobre fotos** (ver §9), que deben salir de una sola clase compartida y no copiarse en cada CSS.

## 1 bis. Color de acento (terracota)

El terracota (`tierra`) da carácter a la página: unos toques cálidos que acompañan al verde y al crema. Es un acento, no un color de trabajo: si se quita, la página se sigue entendiendo igual.

**Proporción**: alrededor del 10 % de lo que se ve en pantalla, en piezas pequeñas (números, rayas, iconos, palabras sueltas). Nunca un bloque de fondo grande.

**Sí, para:**

| Uso | Clases | Dónde |
|---|---|---|
| Antetítulo sobre un título de sección | `eyebrow` (utilidad de `styles.css`: `text-tierra text-xs font-medium tracking-widest uppercase`) | portada, nosotros, ficha (destino sobre el `h1`), fecha del blog |
| Números del itinerario y la línea que los une | `text-tierra`, línea `bg-tierra/40` | `tour-timeline.ts` |
| Iconos informativos | `text-tierra` en el `ng-icon` | "Cómo se corre" (`tour-features.ts`), garantías del panel (`tour-assurances.ts`), viñetas de "Qué incluye" (`marker:text-tierra`) |
| Dato que pide atención sin ser error | `text-tierra font-medium` | "N cupos disponibles" cuando quedan 3 o menos (`booking-panel.ts`, `FEW_SEATS`); con más, gris |
| Lo elegido o la página actual en barras de texto | `text-tierra` + raya `bg-tierra` debajo (o `underline decoration-2`) | idioma y moneda, enlace del menú de la página actual (escritorio y móvil) |
| Etiquetas de tarjeta ("Más vendido", "Nuevo", "Últimos cupos") | `hlmBadge variant="tierra"` | solo con dato real del CMS o la API; hoy no hay ninguno, así que no se muestra ninguna |
| Detalles decorativos | `bg-tierra` (rayas cortas `h-px w-8`), `stroke-tierra` (onda del pie), borde y comillas de citas (`content-body.css`) | tarjetas, cabeceras con foto, pie, blog |

**No, para:**

- Botones y acciones: siguen en `primary` (verde). Un enlace o botón terracota compite con el CTA.
- Errores y avisos de fallo: siguen en `destructive`. El terracota y el rojo de error tienen una luminosidad parecida (contraste entre ellos 1,1-1,3:1), así que en formularios el terracota se limita al `*` de obligatorio (§6) y nunca va junto a un mensaje de error; se distinguen por el tono (marrón anaranjado frente a rojo vivo) y porque el error siempre va con su texto y su borde en el campo.
- Pantallas de estado (decisión del dueño, 30-11-2026): "no encontrada" (404) y "próximamente" usan `<app-status-page>` (`core/layout/status-page.ts`): colibrí, antetítulo terracota, título, una línea y los botones de salida. El error del servidor (500) es HTML suelto con el mismo diseño (`src/error-page.ts`), para que salga aunque Angular falle. Cuando falla solo una parte de la página (disponibilidad, una reserva, el descargo) va `<app-load-error>` (`core/layout/load-error.ts`): mensaje en `destructive`, "Reintentar" si la parte puede volver a cargar y WhatsApp si el número es real.
- Textos largos (párrafos, bajadas, descripciones): se leen en `foreground` o `muted-foreground`.
- Fondos grandes o secciones enteras.
- Texto sobre fotos (ahí manda §9); sí se permite la raya decorativa `bg-tierra`.

**Contraste comprobado** (WCAG, texto pequeño necesita 4,5:1):

| Pareja | Claro | Oscuro |
|---|---|---|
| `text-tierra` sobre `background` | 5,3 | 6,0 |
| `text-tierra` sobre `card` | 5,6 | 5,3 |
| `text-tierra` sobre `muted` | 4,9 | 4,5 |
| `text-tierra-foreground` sobre `bg-tierra` | 5,3 | 6,0 |

Los valores de oscuro (terracota claro con texto oscuro) y su copia en el tema del CMS están en §8.

## 2. Tipografía

Una sola familia, Radio Canada (`font-sans`; `font-heading` es la misma en peso 700). El tamaño base lo fija `html` (17 px en móvil, 18 px desde 640 px): no se toca, todo lo demás es relativo a él.

**Excepción: el blog** (`features/blog`, decisión del dueño, 30-11-2026). Tiene voz de periódico: la cabecera ("Crónicas de Desértica"), los títulos de portada, sección y artículo, los títulos de bloque y el texto del artículo usan `font-document` (XCharter, la serif que ya carga la web para documentos). Tarjetas, antetítulos, metadatos, botones y la barra de secciones siguen en Radio Canada. El texto del artículo lleva capitular y citas grandes (`.content-body--article` en `content-body.css`). En ninguna otra página se usa la serif.

| Uso | Clases |
|---|---|
| Título de página (`h1`) | `font-heading text-4xl text-balance sm:text-5xl` |
| Título de portada o de cabecera con foto | `font-heading text-4xl text-balance sm:text-6xl` |
| Título de sección (`h2`) | `font-heading text-2xl text-balance sm:text-3xl` |
| Subtítulo, título de tarjeta o bloque (`h3`) | `font-heading text-xl` |
| Bajada bajo un título | `text-lg text-muted-foreground` |
| Texto corrido | `text-base` (por defecto) |
| Interfaz: etiquetas, botones, campos, notas, pie | `text-sm` |
| Antetítulo sobre un título | `eyebrow` (terracota, ver §1 bis) |
| Dato corto (horas, "Desde") | `text-xs font-medium tracking-wide uppercase` |

Reglas:

- Solo esos tamaños. Nada de `text-[13px]`, `text-[0.65rem]` ni `font-size: clamp(...)` en CSS.
- Pesos: normal, `font-medium` (etiquetas, botones, enlaces de navegación) y `font-heading` (títulos). Nada de `font-bold` o `font-semibold` sueltos.
- Mayúsculas siempre con la clase `uppercase`, nunca escritas en el texto traducido ("DESDE" debe ser "Desde" + `uppercase`).
- Espaciado de letras: `tracking-wide` o `tracking-tight` (el antetítulo `eyebrow` trae `tracking-widest`); nada de `tracking-[0.22em]`.
- Un solo `h1` por página y títulos en orden (`h1` → `h2` → `h3`).

## 3. Espaciado y maquetación

Solo la escala de Tailwind (múltiplos de 4 px: `gap-3`, `p-5`, `py-12`…). Valores entre corchetes solo para alturas ligadas a la cabecera (`min-h-[calc(100svh-var(--header-h))]`) y proporciones de foto (§9).

| Qué | Clases |
|---|---|
| Contenedor de páginas y listados | `mx-auto max-w-6xl px-4 sm:px-6` |
| Contenedor de texto y formularios | `mx-auto max-w-3xl px-4 sm:px-6` (formularios cortos: `max-w-2xl`) |
| Estado centrado (vacío, 404, gracias) | `mx-auto max-w-md px-4 py-12 text-center` |
| Margen vertical de página de texto o formulario | `py-12` |
| Margen vertical de sección (portada, nosotros) | `py-16 sm:py-20` |
| Entre bloques de un formulario | `gap-6` en el contenedor del formulario |
| Dentro de un campo (etiqueta, control, error) | lo que trae `hlmField` |
| Relleno de tarjeta o panel | `p-5` (compacto: `p-4`) |
| Rejilla de tarjetas / de fotos | `gap-6` / `gap-3` |

Elementos del mismo tipo llevan el mismo espaciado en todas las páginas. Si dos formularios separan sus campos distinto, uno está mal.

## 4. Estilo Spartan "lyra": esquinas rectas, bordes finos

Decisión del dueño (30-11-2026): toda la web usa el estilo "lyra" de Spartan. Lo fija el código, no el CMS (el campo `radius` del tema en Strapi ya no se lee).

- **Esquinas rectas en todo**: `--radius: 0` en `styles.css`. Toda la escala `rounded-sm` … `rounded-4xl` de Spartan es un múltiplo de ese valor, así que las clases que traen `libs/ui` y las de la web quedan rectas sin tocarlas. No se añade ningún radio nuevo a mano.
- **Redondo solo lo que es un icono o una señal**: `rounded-full` en botones de icono sobre fotos (visor), el botón flotante de WhatsApp, el número del carrito, el círculo de icono de un estado vacío y las rayitas de la navegación.
- **Tarjetas con borde, sin sombra**: `hlmCard` lleva `ring-1 ring-border`. La sombra se queda solo en lo que flota (menús, popovers, diálogos, el aviso de cookies y el "papel" legal).
- **Campos con borde visible y fondo blanco** (`bg-card`, para que sobre el fondo crema se lean como campos): `border-input` (`--input`, un tono más oscuro que `--border`) en input, textarea, select, date picker, combobox y en las tarjetas de opción hechas sobre `hlm-radio-group`.

## 5. Botones

Siempre `hlmBtn` sobre `<button>` o `<a>`. Nunca un botón hecho a mano con `bg-primary … h-10 px-5`.

Texto: `default`, `outline`, `secondary` y `destructive` van en versalitas espaciadas (`text-xs font-semibold tracking-[0.12em] uppercase`, ya viene en `libs/ui`), como las etiquetas de las tarjetas de tour ("4 HORAS"). `ghost` y `link` quedan en minúsculas normales porque viven dentro del texto.

| Variante | Cuándo |
|---|---|
| `default` | La acción principal. **Una sola** por pantalla o bloque ("Reservar", "Crear mi reserva", "Enviar"). |
| `outline` | Acción secundaria al lado de la principal ("Agregar al carrito", "Cambiar mi selección", "Descargar itinerario", "Consultar por WhatsApp"). |
| `secondary` | Acción terciaria sobre fondo de color, o botón sobre foto. |
| `ghost` | Acciones de barra: cabecera, cerrar, menú. |
| `link` | Acción dentro de un texto. |
| `destructive` | Borrar, quitar del carrito, cancelar una reserva. |

Tamaños: `size="default"` (36 px) normal, `sm` (32 px) solo en barras densas, `lg` (40 px) para la acción principal de una página o un formulario. En móvil la acción principal de un formulario o panel va a todo el ancho (`class="w-full sm:w-auto"`), y la secundaria igual debajo.

**Botones de icono**: siempre `size="icon"`, `icon-sm` o `icon-lg`, que son cuadrados de tamaño fijo y salen redondos. Nunca con `px-*`/`py-*` ni ancho propio (así salen ovalados). Siempre con `aria-label` traducido.

```html
<button hlmBtn variant="ghost" size="icon" type="button" [attr.aria-label]="'a11y.closeMenu' | translate: i18n.locale()">
  <ng-icon name="lucideX" />
</button>
```

Mientras una acción carga: el botón queda `[disabled]`, cambia su texto a la forma "…ndo" ("Creando tu reserva…") y no se quita de la pantalla.

## 6. Formularios y selecciones

Estructura fija, como en Contacto y Checkout:

```html
<div hlmField>
  <label hlmFieldLabel for="c-email">{{ 'checkout.email' | translate: i18n.locale() }}</label>
  <input hlmInput id="c-email" type="email" autocomplete="email" formControlName="email" />
  <hlm-field-error>{{ 'checkout.errorEmail' | translate: i18n.locale() }}</hlm-field-error>
</div>
```

Grupos de opciones van en `<fieldset hlmFieldSet>` con `<legend hlmFieldLegend>`.

Errores, en todos los formularios: el mensaje va debajo de su campo, corto, y el formulario crece para mostrarlo (no se reserva el hueco). Al enviar con errores, el cursor va al primer campo con error y la página lo trae a la vista si quedó fuera: `injectFocusFirstInvalid()` (`core/forms/focus-first-invalid.ts`), llamado en el `return` del envío inválido.

Qué control usar:

| Necesidad | Control (`libs/ui`) |
|---|---|
| Texto de una línea / varias | `hlmInput` / `hlmTextarea` |
| Teléfono | el componente de `features/contact/phone.ts` (país con bandera + número), en todos los formularios |
| Elegir 1 de **2 o 3** opciones cortas (Grupo/Privado, ES/EN, USD/PEN) | **segmentado**: `hlm-toggle-group` de selección única |
| Elegir 1 de 2 a 4 opciones con descripción o precio | `hlm-radio-group` (la tarjeta entera es el radio, ver abajo) |
| Elegir 1 de 5 o más | select de `libs/ui/select` |
| Lista larga que conviene buscar (países) | `hlm-combobox` |
| Activar/desactivar algo que se aplica al momento (preferencias) | `hlm-switch` |
| Aceptar condiciones o marcar varias cosas | `hlm-checkbox` |
| Fecha de una salida | las próximas (hasta 4) como tarjetas de un toque (`hlm-radio-group`, la tarjeta entera es el radio, la elegida con `border-primary` y ✓; "Quedan N" en terracota si quedan 3 o menos) y "Ver más fechas" abre el calendario (`booking-panel.ts`) |
| Fecha | `hlm-calendar` en popover, con el idioma de la página; los días sin salida van desactivados (la disponibilidad nunca se marca con colores) |
| Cantidad (personas) | botones `size="icon-sm" variant="outline"` con el número en medio (patrón de `tour-book.ts`) |

Reglas:

- **Prohibido** `<input type="checkbox">`, `<input type="radio">` y `<select>` nativos: no siguen el modo oscuro ni el resto de la web.
- **Un control que parece elegible debe serlo.** Una tarjeta con borde, fondo, hover o puntero es un radio, casilla o segmento real (con `role`, teclado y estado `aria-checked`/`aria-pressed`). Si solo informa, no lleva hover, ni puntero, ni aspecto de seleccionado.
- La opción elegida se ve sin ambigüedad: `bg-primary text-primary-foreground` o borde `border-primary` más el indicador del control.
  - Excepción: los selectores de idioma y moneda de la cabecera (`core/layout/locale-switcher.ts`, `currency-switcher.ts`) son texto como los enlaces del menú (elegida en `text-tierra` y `font-semibold` con una raya fina `bg-tierra` debajo, el resto en `text-muted-foreground`), para que el CTA sea lo único verde de la cabecera.
- Obligatorios y opcionales (decisión del dueño): cada campo obligatorio lleva un `*` tras la etiqueta, en terracota y oculto al lector de pantalla (`<span class="text-tierra" aria-hidden="true">*</span>`), y el control lleva `required` (o `aria-required`). Lo que no lleva asterisco es opcional: nunca se escribe "(opcional)". Al inicio de cada formulario va una sola línea con `<app-required-note />` (`core/forms/required-note.ts`): "Los campos con * son obligatorios." en `text-sm text-muted-foreground`, con el asterisco también en terracota. El rojo (`destructive`) queda solo para errores reales.
- El texto de ejemplo (`placeholder`) muestra un ejemplo ("987 654 321", "¿Qué tienes pensado?") y nunca repite la etiqueta.
- Errores debajo del campo con `<hlm-field-error>`, en `text-destructive`, después de tocar el campo o enviar. Un error de todo el formulario va en un `<p role="alert">` encima de los botones.

## 7. Estados obligatorios

Todo lo que se puede tocar tiene estos estados. Los componentes de `libs/ui` ya los traen; lo hecho a mano debe copiarlos.

| Estado | Cómo |
|---|---|
| Hover | `hover:bg-muted` (ítems), `hover:bg-primary/80` (principal), `hover:text-foreground` (enlaces en gris) |
| Foco con teclado | `focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:border-ring` (como `hlmBtn` e `hlmInput`); en enlaces de texto `focus-visible:underline` además del anillo. Nunca `outline-none` sin un anillo a cambio. |
| Desactivado | atributo `disabled`; se ve con `disabled:opacity-50` y no reacciona. Debe quedar claro por qué (texto de ayuda cerca). |
| Cargando | botón desactivado con texto "…ndo"; contenido que llega con `hlm-skeleton` del mismo tamaño que lo que va a mostrar. |
| Error | campo con borde y anillo `destructive` (lo pone `hlmInput` al ser inválido) y mensaje debajo. |
| Vacío | frase que explica y una acción (carrito vacío → "Ver tours"). Una lista vacía mantiene la forma de la llena: el carrito vacío conserva sus dos columnas (nota compacta donde van los tours, "Resumen" a la derecha en escritorio) y debajo una fila completa de 4 tours (los vistos primero, luego los destacados; carrusel deslizable bajo 1024 px). |
| Seleccionado | estado del control (`aria-checked`, `aria-pressed`, `aria-current="page"` en navegación) y su estilo. |

## 8. Contraste (WCAG AA)

- Texto normal: 4,5:1 contra su fondo. Texto grande (24 px o más, o 18,7 px en negrita): 3:1. Bordes de campos e iconos que se pueden tocar: 3:1.
- Las parejas de tokens (`bg-X` + `text-X-foreground`) deben cumplir en claro **y** en oscuro. Quien cambie un token en `styles.css` o en el tema del CMS lo comprueba en los dos modos.
- `text-muted-foreground` solo sobre `background`, `card` o `muted`, nunca sobre fotos ni sobre `primary`.
- Texto sobre fotos solo con el degradado oscuro compartido (§9).
- En oscuro, `primary` y `tierra` son tonos claros con texto oscuro (`*-foreground` = el fondo de la página), no texto claro sobre color medio: así pasan AA y siguen leyéndose como texto sobre el fondo.
- El tema del CMS no puede romper una pareja: `core/theme/cms-theme.ts` descarta del CMS cualquier pareja `X` / `X-foreground` en hex por debajo de 4,5:1 y deja la de `styles.css`.

Valores medidos (27-11-2026), fondo / texto:

| Pareja | Claro (CMS) | Oscuro (`styles.css`) | Oscuro, hex para el CMS |
|---|---|---|---|
| `primary` / `primary-foreground` | 5,49 | 6,40 (4,52 en hover `/80`) | `#8da16a` / `#16170c` |
| `tierra` / `tierra-foreground` | 5,26 | 5,97 | `#d87b63` / `#16170c` |
| `arena` / `arena-foreground` | — | 8,45 | sin cambio |
| `accent` / `accent-foreground` | — | 12,11 | sin cambio |
| `muted` / `muted-foreground` | 5,13 | 7,50 | sin cambio |
| `muted-foreground` sobre `background` / `card` | — | 9,96 / 8,79 | sin cambio |
| `destructive` sobre `background` / `card` | 4,49 ⚠ (falla por poco; pendiente, fuera de A6) | 6,25 / 5,52 | sin cambio |
| `primary` como texto sobre `background` / `card` | — | 6,40 / 5,64 | — |
| `tierra` como texto sobre `background` / `card` | — | 5,97 / 5,25 | — |

Antes, en oscuro: `primary` 3,35:1 y `tierra` 3,58:1 (texto claro sobre color medio).

## 9. Imágenes

- Imágenes del CMS con `<img [ngSrc]>` (`NgOptimizedImage`) con `width`, `height` y `sizes`: el cargador de `core/images/remote-image-loader.ts` las manda por `/_img` (WebP al ancho justo). Nunca `<img src>` directo a otro dominio; un dominio nuevo va en `IMAGE_HOSTS`.
- En `public/` solo van logos, sellos legales y marcas de pago.
- Proporción fija siempre, con `object-cover` y el punto de foco del CMS (`[style.object-position]="tour().imageFocus"`):
  - `aspect-square`: tarjetas de tour y pasos del día
  - `aspect-[16/10]`: galería de la ficha
  - `aspect-[4/3]`: fotos dentro de texto
  - `aspect-[9/16]`: vídeos verticales
  - Cabeceras con foto: altura fija con `h-[min(50svh,28rem)]` o similar ya existente
- Esquinas rectas (`rounded-none`).
- Texto encima de una foto: blanco sobre el degradado oscuro compartido, nunca copiado en el CSS de cada página.
- `alt` con la descripción que da el CMS; `alt=""` solo si la foto es decorativa y el texto de al lado ya dice lo mismo.

## 10. Textos

- Todo texto visible sale de `src/locales/es.json` **y** `en.json` (o del CMS) con el pipe `translate`. Nada de texto fijo en plantillas ni en TypeScript, ni siquiera "Tours", "Total" o "WhatsApp".
- Frases completas por clave. No se arma una frase con trozos ("Acepto los" + "política de privacidad"): se crea `checkout.acceptPrivacy` con la frase entera, así concuerdan género y número en cada idioma. Si una parte de la frase es un enlace, va entre corchetes dentro de la misma clave (`checkout.acceptDoc.PRIVACY`: "Acepto la [política de privacidad]").
- Plurales con dos claves (`tour.adult` / `tour.adults`) y se elige por cantidad. Nunca "1 adultos".
- Precios con un único formato en toda la web: `US$ 45`, `US$ 13.50`, `S/ 1,250` (prefijo `US$` o `S/`, espacio fijo, decimales solo si hay céntimos; igual en español e inglés). Siempre con `formatMoney` (`core/booking/format.ts`) o, en plantillas con importes en unidades, el pipe `price`. Nunca `$USD`, `S/PEN` ni `$` a secas. Fechas y horas con `Intl` en el idioma de la página; el calendario también.
- Nota al pie de precio: cada importe al que se refiere lleva un `*` pegado en gris (`<span class="text-muted-foreground" aria-hidden="true">*</span>`, nunca terracota: el `*` terracota es solo para campos obligatorios) y la nota va debajo como `<p class="text-muted-foreground text-xs" id="…-tax-note">` que empieza por `<span aria-hidden="true">(*) </span>` seguido de `booking.taxIncluded` ("(*) Los precios incluyen impuestos." / "(*) Prices include taxes."; el texto es editable en el CMS sin el `(*)`); cada opción de precio la enlaza con `aria-describedby`. Igual en ficha y carrito.
- Nada de *Lorem ipsum*, "XXXX", "undefined" ni "PRÓXIMAMENTE" de relleno en contenido publicado. Los datos de contacto en `XXXX` se ocultan (ya lo hace el código).
- Mismo nombre para lo mismo en toda la web: si el panel dice "Reserva ahora, paga después", el checkout no dice "Pagar un depósito ahora".

## 11. Modo oscuro

- Solo tokens: si un componente usa solo tokens, el modo oscuro sale solo. `bg-white`, `text-black` y controles nativos lo rompen.
- Todo cambio se mira también en oscuro (botón de luna en la cabecera, o `document.documentElement.classList.add('dark')`).
- Las fotos no se oscurecen ni invierten. Los widgets de terceros (captcha) se piden en el tema actual cuando lo permiten.

## 12. Móvil primero (375 px)

- Se diseña primero a 375 px y se añade lo de pantallas grandes con `sm:`, `md:`, `lg:`.
- Nada se sale en horizontal a 375 px (el script de la revisión mide `scrollWidth`).
- Zona de toque mínima de 36 px (botón `default`) para acciones; 24 px absoluto para cualquier cosa que se toque.
- Acción principal de formularios y paneles a todo el ancho en móvil.
- Lo flotante (WhatsApp, aviso de cookies) no tapa acciones ni texto: la página deja espacio abajo y el aviso de cookies no pasa de un tercio de la pantalla.
- Barra fija abajo (patrón de la ficha y del checkout): `fixed inset-x-0 bottom-0 z-30 bg-background/95 border-t backdrop-blur-md`, con `pb-[max(0.75rem,env(safe-area-inset-bottom))]`, en móvil y tableta (bajo `lg`, igual que la ficha, que apila el panel hasta 1024 px). Va en `<body>` (el `transform` del ScrollSmoother rompe `fixed` dentro de la página) y activa `FloatingUi.bottomBar`: la página reserva `h-20` al final y el botón de WhatsApp sube por encima. En la ficha muestra "Desde $45 [Reservar]" y, con la salida elegida, "(Resumen ˄) [Reservar $90]"; se oculta mientras el panel se ve.
- Panel de reserva de la ficha (escritorio, desde `lg`): va solo en su columna, que ocupa las tres filas de la cuadrícula (`lg:grid-rows-[auto_auto_1fr]`: descripción, itinerario y, debajo, WhatsApp, "Descargar itinerario" y garantías). El panel acompaña el scroll dentro de su columna: con el ScrollSmoother `position: sticky` no funciona, así que `BookingPanel` lo desplaza con GSAP. Si cabe en la pantalla se queda bajo la cabecera; si no, baja hasta que se ve su final y se queda ahí. Siempre deja libre el botón de WhatsApp (6,5 rem abajo). En móvil y tableta el orden es descripción, panel, extras e itinerario, y manda la barra fija de abajo. El bloque termina con margen abajo (`pb-10 sm:pb-14`).
- El panel pide lo mínimo para reservar: fecha, idioma, formato y personas, y luego total y "Reservar" / "Agregar al carrito". Cuánto pagar ahora (todo o el adelanto) se elige una sola vez, en el checkout. Bajo el total, dos motivos para reservar con ✓ terracota (`booking.depositPerk` "Reserva hoy con $X (30 %); el resto, el día del tour." y `booking.dateChangePerk` "Cambio de fecha gratis hasta 24 h antes.", el mismo plazo que `booking.cancellationShort`). En el móvil, el botón de la barra fija lleva debajo "o $X hoy".
- Tour ya en el carrito: el panel muestra "✓ En tu viaje" (✓ en terracota) y una tarjeta por cada fecha del carrito (foto, fecha y hora, personas, formato, idioma y total), con "Ver carrito" (principal) y "Agregar otra fecha" (`outline`), que vuelve a abrir el formulario con "Volver a tu viaje". Si la fecha elegida ya está en el carrito, el botón dice "Actualizar en el carrito". La barra de móvil muestra "✓ En tu viaje [Ver carrito]".
- Carrito: cada tour con foto al lado del título y, en el móvil, precio y acciones en una sola fila; "Quitar" es un botón de icono (papelera, `ghost`, con `aria-label` "Quitar: <tour>"). El resumen no repite la política entera: una línea ✓ terracota (`booking.dateChangePerk`) con "Ver política"; la política completa se muestra y se acepta en el checkout.
- Checkout: el tiempo que se guardan los cupos es una píldora con reloj y la cuenta (`⏱ 14:55`) a la derecha del título "Reserva", sin frase (la frase "Tus cupos están guardados por" queda para lectores de pantalla y como `title`). En el móvil va en la barra fija del resumen, bajo el importe. Reloj terracota; en el último minuto, todo en rojo.
- Checkout en dos pasos, como Airbnb y Viator: **cards apiladas**. Arriba, "← Reserva" (la flecha vuelve atrás). La card del paso activo está abierta, con su título numerado (número terracota), los campos y los botones dentro ("Continuar"; "Volver" + "Pagar" a la derecha, con la nota de Culqi y el candado debajo). La otra se ve cerrada: "② Pago" en gris mientras rellenas el paso 1, y "① Tus datos" plegada en una línea con lo escrito y "Editar" cuando estás en el paso 2. La cabecera del checkout es mínima: logo y "¿Dudas? WhatsApp" (las demás páginas de pago siguen con flecha y "Pago seguro"). El temporizador va como franja sobre el resumen (en el móvil, en la barra fija) y "Cambiar fecha o personas" es un enlace dentro del resumen. "Continuar" valida solo el paso 1 y enfoca el primer error; si al pagar falla algo del paso 1, vuelve a él. El campo WhatsApp es obligatorio.
- Checkout, condiciones: al final, justo antes de "Pagar". El resumen de la política de cancelación y **una sola casilla** (`checkout.acceptAll`: "Acepto los [términos y condiciones], la [política de cancelación] y la [política de privacidad].", cada parte entre corchetes es un enlace). La reserva sigue enviando el id de los tres documentos.

## 13. Piezas que ya existen (reusar antes de crear)

| Pieza | Dónde |
|---|---|
| Tarjeta de tour (foto cuadrada, degradado, título en mayúsculas, "Desde") | `core/layout/tour-card.ts` |
| Llamada con foto | `core/layout/photo-cta.ts` |
| Tarjeta o panel | `hlmCard` + `hlmCardContent` / `border-border border p-5` |
| Bloque de beneficios con iconos | `features/tours/detail/tour-assurances.ts` |
| Detalles plegables | `hlm-accordion` (`tour-full-details.ts`) |
| Insignia (ubicación, etiqueta) | `hlmBadge` |
| Selector de cantidad | `features/tours/detail/tour-book.ts` |
| Teléfono con país | `features/contact/phone-country.ts` (selector, dentro del `hlm-input-group-addon` del número) y `features/contact/phone.ts` (validación y formato) |
| Iconos | `ng-icon` de `@ng-icons/lucide`, a `size-4` dentro de botones (lo pone `hlmBtn`) |
| Enlaces a WhatsApp | El logo de WhatsApp en monocromo (`whatsappGlyph` de `core/layout/footer-social-icons.ts`, `currentColor`, `aria-hidden="true"`), nunca un bocadillo genérico. El verde de marca solo en el botón flotante (`whatsapp-fab.ts`) |

Un patrón nuevo se construye con `libs/ui` y, si se repite, se convierte en componente en `core/layout`.

## 14. Documentos legales

Términos, privacidad, código de conducta ESNNA, cancelación y cookies (`/terms`, `/privacy`, `/conduct`, `/cancellation`, `/cookies`) se ven todos igual: un documento formal sobre el fondo de la web (`features/content/legal-document.ts`, lo usa `content-page.ts`). El texto es siempre la versión publicada en el backoffice (`/public/legal-documents/{kind}`), nunca la página del CMS.

- **Papel** vertical (como una hoja A4): `article.legal-paper` centrado, `bg-card text-card-foreground border-border border shadow-sm`, `max-w-2xl` (unos 70 caracteres por línea), `px-6 py-10 sm:px-14 sm:py-16`. Esquinas rectas: es una hoja, no un panel (excepción a §4).
- **Cabecera** centrada: título `font-document text-3xl`, "Vigente desde [fecha]" (nunca el número de versión: se guarda como evidencia pero no se muestra al cliente, ni aquí ni en el checkout ni en el descargo) y, si `/public/company` da RUC, "razón social · RUC", ambas en `text-sm text-muted-foreground`.
- **Índice** generado de los `##` (`legal-outline.ts`), con enlaces `routerLink` + `fragment` a cada sección. Las secciones que el backoffice no numeró reciben "N.". En pantallas grandes se ve abierto; bajo `sm` va en un `hlm-accordion` plegado.
- **Tipografía**: solo el documento usa `font-document` (Charter, decisión del dueño: XCharter alojada en `public/fonts` con su licencia libre de Bitstream, `XCHARTER-LICENSE.txt`; nada de CDNs; el resto de la web sigue en Radio Canada). Texto justificado desde `sm` (en 375 px queda alineado a la izquierda: justificado deja huecos) con `hyphens: auto` y el `lang` del documento en el papel, interlineado 1,6, títulos de sección `text-xl` en negrita alineados a la izquierda, tablas con filetes estilo booktabs (2 px arriba y abajo, 1 px bajo la cabecera, sin rejilla) en `currentColor`. Estilos en `legal-document.css`.
- **PDF** (decisión del dueño: el documento se compone de verdad con LaTeX). Lo genera el API con Tectonic (`desertica-api`, `src/modules/compliance/legal-pdf/`, `GET /public/legal-documents/{kind}/pdf`) y la web lo sirve en `/api/legal-pdf/{kind}?locale=` (`src/legal-pdf-proxy.ts`, la única respuesta que se deja enmarcar: `frame-ancestors 'self'`). Charter (XCharter), A4 vertical con márgenes amplios, logo oficial oscuro en el encabezado, razón social, RUC y "Página N de M" en el pie, título, "Vigente desde el [fecha]" e índice. Nunca el número de versión.
- **Visor** (cuando el API da el PDF; el servidor lo comprueba al pintar la página): el papel se ensancha (`max-w-3xl px-4 py-8 sm:px-8 sm:py-10`) y, bajo la cabecera, van "Abrir PDF" (`outline`) y "Descargar PDF" (`ghost`, `download`) y un `hlm-accordion type="multiple"` con dos desplegables cerrados (decisión del dueño: la página no abre con el visor ocupando la pantalla): "Ver el PDF", con el visor del navegador en un `iframe` (`h-[85svh]`, `loading="lazy"`: el PDF solo se descarga al abrirlo; desplazarse, zoom, descargar e imprimir los da el propio visor), y "Ver en texto" con el índice y el texto a ancho de lectura (`max-w-2xl`). El texto queda siempre en el HTML para lectores de pantalla y buscadores. Bajo `sm` no hay `iframe` (los móviles no muestran bien un PDF dentro de una página): solo los botones y "Ver en texto".
- **Sin PDF** (el API no lo da o falla, se registra con `console.error`): el papel muestra el texto directamente, con "Descargar PDF" e "Imprimir" (`hlmBtn variant="ghost" size="sm"`) arriba a la derecha, que abren la impresión del navegador. La hoja de impresión deja solo el papel: sin cabecera, pie, WhatsApp, aviso de cookies ni botones, índice abierto, A4 con márgenes de 2,5/2,2 cm, letra de 11 pt y tinta negra. El negro de impresión es la única excepción a §1 en esta página.
- **Modo oscuro**: el papel se oscurece con los tokens (`card` / `card-foreground`, `muted-foreground` sobre `card` 8,79:1). Se eligió oscurecer y no dejar una hoja blanca porque un rectángulo blanco grande en una página oscura deslumbra, y con tokens el contraste AA sale solo; la impresión siempre es negro sobre blanco.
- **Sin documento** (no publicado en ese idioma o el API falla): el mismo papel con el título, "Este documento estará disponible pronto.", "Si lo necesitas, escríbenos a [correo]." y el botón `outline` de WhatsApp (los que sean `XXXX` no salen). Nunca una página vacía. El servidor lo registra: `console.warn` si el API responde 404 o no hay `API_URL`, `console.error` si falla.

## Lista de verificación

Pásala antes de subir (commit y push) cualquier cambio visible.

- [ ] Sin colores sueltos: solo clases de tokens (§1).
- [ ] Terracota solo como acento (§1 bis): nunca en botones, errores ni textos largos.
- [ ] Tamaños de letra, espaciados y radios de las tablas (§2-§4); nada entre corchetes salvo las excepciones.
- [ ] Botones con `hlmBtn`, una sola acción principal por bloque, botones de icono con `size="icon*"` y `aria-label` (§5).
- [ ] Controles de `libs/ui`, ninguno nativo; lo que parece elegible se puede elegir (§6).
- [ ] Hover, foco con teclado (probado con Tab), desactivado, cargando y error (§7).
- [ ] Contraste AA en claro y en oscuro (§8).
- [ ] Imágenes con `ngSrc`, proporción fija y `alt` (§9).
- [ ] Todo texto en `es.json` y `en.json`, frases completas, plurales bien, sin relleno (§10).
- [ ] Mirado a 375 px y a 1280 px, en claro y en oscuro, en `/es` y en `/en` (§11-§12).
- [ ] Nada se desborda a 375 px y lo flotante no tapa acciones (§12).
- [ ] Documentos legales: visor del PDF de LaTeX y "Ver en texto", papel vertical, índice, Charter, sin número de versión, vista de impresión y aviso "disponible pronto" (§14).
- [ ] Si se añadió un patrón o una excepción, está en este documento.
