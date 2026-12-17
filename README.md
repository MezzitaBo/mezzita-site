# mezzita.com

Sitio estático de Mezzita. Se construye con `python3 build.py` (Python 3.12, sin dependencias) y se despliega solo al hacer push a `main`: Cloudflare Pages (proyecto `mezzita-site`, conectado a este repo) corre `python3 build.py` y publica `dist/` en mezzita.com. Variable en Cloudflare: `PYTHON_VERSION=3.12`. `SITE_URL` por defecto es `https://mezzita.com`.

Herramientas en `tools/` (`cd tools && npm install` una vez):

- `node gen/gen.js`: regenera iconos, `og.jpg`/`og.png`, portadas de LinkedIn y los PDF de `assets/docs/` desde la marca (`assets/favicon.svg`, `tools/gen/brand.css`).
- `node check.js [url]`: con `dist/` servido en `localhost:8765` (u otra URL), recorre el sitemap a 1440 y 390 px (estado, consola, desborde, imágenes, menciones de la marca anterior). Después lee cada página fuera del blog (título, descripción, texto visible y oculto, textos alternativos): falla con una palabra prohibida (el producto de referencia, «pedidosya», «marca blanca», «plan noche», «manilla», «nfc», «sofía», «ricardo», «cucu», palabras completas) e imprime para releer, sin fallar, «automátic», «imprim», «impres», «repartidor», «factura electrónica» y «agotado». Las excepciones con motivo están en `PERMITIDAS` (hoy solo «placa NFC» de la radiografía, un consejo para pedir reseñas).
- `node --test 'tools/test/*.test.js'` (desde la raíz, sin dependencias; con `dist/` construido): pruebas del demo en vivo (`assets/demo-vivo/mapping.js`), de los precios, de `agente.json` (tope, guías, páginas del rediseño), de `llms.txt` contra `tools/test/llms.snapshot.txt` y de los tutoriales. `tutoriales.test.js` copia el sitio a una carpeta temporal, le agrega las tres páginas de capa y tres tutoriales publicados de prueba y construye ahí con Python 3.12 (`PYTHON=` para elegir cuál; `MZ_KEEP_FIXTURE=1` deja la carpeta).

- `src/*.html`: páginas (comentario JSON de metadatos + contenido del `<main>`).
- `src/blog/<rubro>/<slug>.html`: posts del blog (ver `research/BRIEF_REDACCION.md`).
- `src/_partials/`: fragmentos reutilizables (`{{include:nombre}}`).
- `assets/`: CSS, JS e imágenes.
- `dist/`: salida para producción (generada, no se versiona).
- `research/`: investigación por rubro y brief de redacción.
- `AUDIT.md`: notas de cada versión.

## `agente.json` (datos para el asistente de WhatsApp)

`build.py` escribe `dist/agente.json` junto a `llms.txt` (`agente_json()`). Es público: el asistente de ventas lo descarga y lo usa como fuente de los datos públicos. No hay archivo de datos nuevo; todo sale de `src/_data/precios.json`, las páginas y los metadatos del blog. Si cambias un precio, una página o un post, el archivo cambia solo al reconstruir.

Forma: `generado` (fecha del build), `precios` (los valores de `precios.json`, sin `_nota` ni `eventos_publico`; `plan_nightlife` solo con eventos públicos), `paginas` (inicio, planes, funciones, garantías, empezar, calculadora y la radiografía de la ficha de Google, `/diagnostico/`; después, cada una solo cuando está en el build, `/whatsapp/`, `/menu-web/`, `/caja/` y `/tutoriales/` (`AGENTE_PAGINAS_SI_EXISTEN`): `url`, `titulo`, `descripcion`, `texto` sin etiquetas, scripts, iconos ni botones de tutorial; la home se corta a 1.500 caracteres, la radiografía a 320 (solo su presentación; las 10 preguntas son para quien la hace), la calculadora a 700, `/whatsapp/` a 1.400, `/menu-web/` a 1.200, `/caja/` a 1.600, `/tutoriales/` a 600, `/funciones/` a 5.500 cuando `/caja/` existe y las demás a 12.500; la descripción de cada página del rediseño tiene 200 caracteres o menos), `demo` (rubro → URL del demo, leídos de las tarjetas de `/demo/`; llevan `&abrir=1`, que arma el demo del rubro apenas abre la página, sin las preguntas del asistente: Crece para restaurante, pizzería y bar, Arranca para café, food truck y heladería; discoteca y eventos van sin él), `guias` (cada post del blog: `rubro`, `titulo`, `url`, `descripcion`) y `promociones` (solo las vigentes hoy; ver abajo, `[]` si no hay ninguna).

El build falla (salida distinta de 0 y un mensaje) si: el texto de una página clave queda vacío; aparece «PedidosYa», «marca blanca» o, con `eventos_publico` en false, «Plan Noche»; aparece el nombre de un banco o billetera (BCP, BNB, Banco Unión, Banco Mercantil, Banco Bisa, Banco Económico, Banco Ganadero, Banco FIE, Yape, Zaz, Altoke, Tigo Money; palabra completa, sin importar mayúsculas), también en cualquier página, `llms.txt` o JSON de `dist/`; una promoción no tiene `desde` y `hasta` o tiene `desde` posterior a `hasta`; una URL del archivo no es una página construida; las páginas, los precios y los demos juntos pesan más de 55 KB; o con el tope algún rubro del blog se queda sin guías. El tope del archivo es 55 KB (`AGENTE_MAX_BYTES`): si las guías lo pasan, el build no falla; entran por turnos, una de cada rubro por vuelta (dentro de cada rubro, la más nueva primero; restaurantes abre cada vuelta) hasta llenar el tope, e imprime «AVISO … entran N de M guías, por turnos: restaurantes 12/15, …». Así publicar posts nuevos nunca rompe el deploy y ningún rubro se queda sin guías porque sus posts son más viejos. Hoy caben 61 de 76 guías (54,7 KB): 12 de cada rubro y la general. Con las tres páginas de capa y el hub en sus topes entran unas 50 (la cuenta está en el plan del rediseño, §4); la prueba pide al menos 48 y 9 por rubro.

### `promociones` (promociones públicas)

Las promociones salen solo de aquí: `src/_data/precios.json`, lista `promociones` (hoy vacía: no hay ninguna). Para publicar una, el dueño agrega un objeto y hace deploy:

```json
{"nombre": "Instalación de diciembre", "detalle": "La instalación baja a 2.900 Bs para quien empiece este mes.",
 "instalacion": "2.900", "instalacion_num": 2900, "desde": "2026-12-01", "hasta": "2026-12-06"}
```

- `nombre` y `detalle` (una frase corta en español) son obligatorios. `instalacion` (como se lee) e `instalacion_num` (número) solo si la promoción cambia la instalación; van juntas y deben coincidir.
- `desde` y `hasta` son obligatorias, `AAAA-MM-DD`, hora de Bolivia. `hasta` es inclusive (vale hasta las 23:59). La Ley 453 exige el periodo de validez de toda promoción pública. Con una fecha faltante, mal escrita o `desde` posterior a `hasta`, el build falla con un mensaje.
- Al construir: las vigentes (hoy en Bolivia entre `desde` y `hasta`) salen en `/planes/` y `agente.json`; las futuras salen en `/planes/` ocultas; las vencidas no salen en ningún lado (no hace falta borrarlas, pero conviene limpiarlas).
- `planes` (opcional): lista con `"arranca"`, `"crece"` y/o `"escala"`. Si está, la promoción vale solo para esos planes y `/planes/` dice «Solo para Crece y Escala»; el build falla con valores desconocidos, repetidos o una lista vacía. Sin `planes` vale para todos. Ejemplo: `"planes": ["crece", "escala"]`.
- En `/planes/` aparece un bloque «Promoción vigente» bajo las tarjetas de precios, con ambas fechas. Sin promociones vigentes no aparece nada.
- El asistente de WhatsApp ve las vigentes en `agente.json` → `promociones` (los mismos campos). Si la lista está vacía, no hay promoción y no ofrece ninguna.
- El sitio es estático, pero cada promoción de `/planes/` lleva `data-desde` y `data-hasta` y un script mínimo la oculta cuando hoy (America/La_Paz) está fuera de `desde`..`hasta` (inclusive todo el día) y la muestra cuando llega su día, sin reconstruir. Sin JavaScript queda como se construyó. Sin promociones el script no se emite. El bloque no entra al `texto` de ninguna página de `agente.json` (se quedaría viejo hasta el próximo build); el asistente lee las promociones solo de `promociones`. `agente.json` solo trae lo vigente al construir; el asistente debe filtrar por fecha al leerlo.

## Rediseño 2026-12-17: contrato para las páginas

Lo arma la rama de base (L0). Las ramas de páginas (capas, home, funciones, tutoriales) escriben contra esto y no tocan `build.py`, `site.css` ni `capas.css`; si algo falta aquí, se pide.

### Archivos y rutas

- Páginas nuevas: `src/20-whatsapp.html` (`/whatsapp/`), `src/21-menu-web.html` (`/menu-web/`), `src/22-caja.html` (`/caja/`). El hub `/tutoriales/` y cada `/tutoriales/<slug>/` los genera el build desde el manifiesto; no hay archivo en `src/`.
- CSS de cada página: `assets/pages/<página>.css` (`home.css`, `whatsapp.css`, `menu-web.css`, `caja.css`, `funciones.css`). Se cargan con el metadato `"css"` (abajo).
- Capturas del panel: `assets/app/<nombre>.webp` (lista de nombres en el plan, L1). Tutoriales: `assets/tutoriales/<slug>.webp` (póster 720x1280, 60 KB o menos) y `assets/tutoriales/<slug>.vtt` (subtítulos).
- Fuentes del mensaje de WhatsApp (`FUENTES`): `/whatsapp/` → «whatsapp», `/menu-web/` → «menú web», `/caja/` → «caja», `/tutoriales/` y todo lo que cuelga de él → «tutoriales». Todo botón principal: `data-wa="Hola, vengo de mezzita.com (<fuente>). Quiero mi web gratis, sin compromiso. Mi local: ___"`.
- Ids de sección de `/caja/`: `pedidos`, `mesas`, `cocina`, `cobrar`, `cierre`, `inventario`, `ganancia`, `control`, `avisos`.

### Metadato `"css"`

`<!--{"title": …, "path": "/whatsapp/", "css": ["capas.css", "pages/whatsapp.css"]}-->` → un `<link>` por archivo, en ese orden, después de `site.css`. Rutas relativas a `assets/`, en minúsculas; si el archivo no existe, el build falla. El metadato `"nav"` ya no hace falta en las páginas nuevas: el header nuevo marca la página actual por su ruta.

### Macros (sirven en páginas y partials)

| Macro | Sale | Si no hay |
|---|---|---|
| `{{tutorial:slug}}` | `<a class="tuto-chip" href="/tutoriales/<slug>/">▶ Mira cómo se hace · 1:20</a>` | nada, mientras el video no está publicado |
| `{{tutorial-card:slug}}` | `<a class="tuto-card" href="/tutoriales/<slug>/">` con póster, duración, capa, título (`.tuto-title`) y pregunta (`.tuto-q`) | nada, mientras no está publicado |
| `{{tutoriales-link}}`, `{{tutoriales-link\|Texto}}` | `<a class="link" href="/tutoriales/">Ver todos los tutoriales →</a>` (o con tu texto) | nada, mientras no hay hub |
| `{{captura:nombre\|texto alternativo\|marco}}` | `<figure class="shot shot-<marco>"><img src="/assets/app/<nombre>.webp" width="…" height="…" loading="lazy" alt="…"></figure>`; ancho y alto se leen del archivo | el build falla; con `CAPTURAS_PENDIENTES=1` dibuja una caja neutra (`.shot-pendiente`), solo en local, nunca en un deploy |
| `{{include:riesgos}}` | el trío que quita el riesgo: `<ul class="riesgos">` «Tu web gratis antes de pagar» · «Nosotros lo configuramos por ti» · «0 % de comisión, siempre» | |

`marco` = `phone` (por defecto), `tablet` o `desktop`. Un slug que no está en el manifiesto, un macro mal escrito o un marco desconocido hacen fallar el build. El texto del chip no entra al `texto` de `agente.json` (no gasta los caracteres de Sofía); las tarjetas sí.

### Clases (`assets/capas.css`; cárgalo con `"css": ["capas.css", …]`)

- `.layers` > `.layer-card` (con `<h3><a href="/whatsapp/">1 · Tu asistente de WhatsApp</a></h3>` y `<p>`): las tres capas; toda la tarjeta es clic.
- `.leaks` > un hijo por hueco (`<article>` con `<h3>`, `<p>` y `<p class="fix">` para «→ la pieza»); sirve en papel y dentro de `.night`.
- `ol.dayline` > `li.dayline-stop` (con `<p class="dayline-time"><b>11:30</b> · Caja</p>`, `<p>`, el chip y la captura): vertical en móvil, carrusel horizontal desde 1100 px.
- `.capa-hero` (dos columnas: `.hero-copy` y `.capa-hero-visual`).
- `ul.does` / `ul.doesnt`: lo que hace (✓) y lo que no hace (×).
- `ol.steps-n`: pasos numerados.
- `ul.connect`: «cómo se conecta», una línea con su enlace por `li`.
- `.incl` > un bloque por lista («Lo que necesitas», «Lo que incluye tu plan») con `<h3>` y `<ul>`.
- `.faq.faq-links`: el FAQ de siempre (`<details><summary>…</summary><p>…</p><a class="go" href="…">…</a></details>`), cada respuesta termina en un enlace `.go`.
- `.shot` + `.shot-phone` / `.shot-tablet` / `.shot-desktop` (los pone el macro); `.shots` para poner varias en fila.
- `.tuto-chip`, `.tuto-card` (en `<div class="tuto-grid">` o `<ul class="tuto-grid"><li>`), `.tuto-player` (lo usa el build).
- `.status` («Nuevo») y `.status.is-soon` («Próximamente»); `.plan-pill` («Crece y Escala», «Todos los planes») solo donde el sitio ya dice el plan.
- `.riesgos` (el partial).

### Manifiesto de tutoriales: `src/_data/tutoriales.json`

`{"_nota": …, "tutoriales": [ … ]}`, en el orden en que salen. Cada tutorial:

| Campo | Tipo | Qué es |
|---|---|---|
| `slug` | texto, minúsculas y guiones | nunca cambia; uno retirado lleva una redirección |
| `titulo`, `pregunta`, `despues` | texto | título; la pregunta que responde (`¿…?`); «lo que pasa después», una frase |
| `capa` | `whatsapp`, `menu-web` o `caja` | la capa a la que pertenece |
| `roles` | lista de `owner`, `admin`, `cashier`, `waiter`, `kitchen`, `bar` | a quién del equipo le sirve |
| `pantalla` | ruta del panel, por ejemplo `/shift` | la pantalla que enseña |
| `palabras` | lista de textos | palabras para buscarlo |
| `pasos` | lista de textos | los pasos, con las palabras de los subtítulos (la página se entiende sin el video) |
| `publicado` | `true` / `false` | solo `true` sale en el sitio |
| `video` | `https://…/<slug>.mp4` o `/assets/tutoriales/<slug>.mp4`, o `null` | obligatorio al publicar |
| `duracion_s` | entero (60 a 120) o `null` | obligatorio al publicar |
| `fecha` | `AAAA-MM-DD` o `null` | el día que se publicó (JSON-LD `uploadDate`); obligatorio al publicar |

Al publicar, además, `assets/tutoriales/<slug>.webp` y `.vtt` tienen que existir o el build falla.

Con al menos un tutorial publicado el build arma: `/tutoriales/` (por capa, en el orden del dueño; una capa sin publicados no sale), `/tutoriales/<slug>/` (video vertical sin autoplay, `preload="none"`, subtítulos encendidos, pasos, JSON-LD `VideoObject`, anterior y siguiente), el enlace «Tutoriales» del header y del footer, los alias `/ayuda`, `/videos` y `/tutorial` y la entrada `/tutoriales/` de `agente.json`. Siempre escribe `dist/tutoriales.json` (`{"generado", "tutoriales": [...]}`; lista vacía sin publicados): por tutorial publicado `slug`, `titulo`, `pregunta`, `capa`, `roles`, `pantalla`, `palabras`, `pasos`, `url`, `video`, `poster` (URLs completas) y `duracion_s`. Lo leen la ayuda del panel y el asistente del equipo.

### Guardas (cada merge deja un sitio que funciona)

- Header nuevo («Producto ▾», Precios, Demo, Tutoriales, «Recursos ▾») solo cuando `/whatsapp/`, `/menu-web/` y `/caja/` están las tres en el build; antes, el de siempre. Los menús se abren con clic, toque o teclado (flechas, Inicio, Fin, Esc); sin JavaScript el botón es un enlace a la primera opción. «Tutoriales» solo con hub.
- Footer: blurb de las tres piezas; columnas «Producto» y «Aprende». Un enlace a una página del sitio sale solo si esa página está en el build.
- Alias (301, con y sin barra final), cada uno solo si su página existe: `/asistente` → `/whatsapp/`, `/menu` → `/menu-web/`, `/inventario` y `/pos` → `/caja/`, `/ayuda`, `/videos` y `/tutorial` → `/tutoriales/`.
- `agente.json`: ver arriba (`AGENTE_PAGINAS_SI_EXISTEN`, topes). El build falla si la descripción de una de esas páginas pasa de 200 caracteres.
- `dist/version.txt`: el commit en vivo (`CF_PAGES_COMMIT_SHA` en Cloudflare Pages; «local» en tu máquina). Para saber si un merge ya está en vivo: `curl -s https://mezzita.com/version.txt`.
