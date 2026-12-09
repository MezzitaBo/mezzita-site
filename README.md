# mezzita.com

Sitio estático de Mezzita. Se construye con `python3 build.py` (Python 3.12, sin dependencias) y se despliega solo al hacer push a `main`: Cloudflare Pages (proyecto `mezzita-site`, conectado a este repo) corre `python3 build.py` y publica `dist/` en mezzita.com. Variable en Cloudflare: `PYTHON_VERSION=3.12`. `SITE_URL` por defecto es `https://mezzita.com`.

Herramientas en `tools/` (`cd tools && npm install` una vez):

- `node gen/gen.js`: regenera iconos, `og.jpg`/`og.png`, portadas de LinkedIn y los PDF de `assets/docs/` desde la marca (`assets/favicon.svg`, `tools/gen/brand.css`).
- `node check.js`: con `dist/` servido en `localhost:8765`, recorre el sitemap a 1440 y 390 px (estado, consola, desborde, imágenes, menciones de la marca anterior).
- `node --test 'tools/test/*.test.js'` (desde la raíz, sin dependencias): pruebas de la tabla de respuestas → plan del demo en vivo (`assets/demo-vivo/mapping.js`).

- `src/*.html`: páginas (comentario JSON de metadatos + contenido del `<main>`).
- `src/blog/<rubro>/<slug>.html`: posts del blog (ver `research/BRIEF_REDACCION.md`).
- `src/_partials/`: fragmentos reutilizables (`{{include:nombre}}`).
- `assets/`: CSS, JS e imágenes.
- `dist/`: salida para producción (generada, no se versiona).
- `research/`: investigación por rubro y brief de redacción.
- `AUDIT.md`: notas de cada versión.

## `agente.json` (datos para el asistente de WhatsApp)

`build.py` escribe `dist/agente.json` junto a `llms.txt` (`agente_json()`). Es público: el asistente de ventas lo descarga y lo usa como fuente de los datos públicos. No hay archivo de datos nuevo; todo sale de `src/_data/precios.json`, las páginas y los metadatos del blog. Si cambias un precio, una página o un post, el archivo cambia solo al reconstruir.

Forma: `generado` (fecha del build), `precios` (los valores de `precios.json`, sin `_nota` ni `eventos_publico`; `plan_nightlife` solo con eventos públicos), `paginas` (inicio, planes, funciones, garantías, empezar, calculadora y la radiografía de la ficha de Google, `/diagnostico/`: `url`, `titulo`, `descripcion`, `texto` sin etiquetas, scripts ni iconos; la home se corta a 1.500 caracteres, la radiografía a 320 (solo su presentación; las 10 preguntas son para quien la hace) y las demás a 12.500), `demo` (rubro → URL del demo, leídos de las tarjetas de `/demo/`; llevan `&abrir=1`, que arma el demo del rubro apenas abre la página, sin las preguntas del asistente: Crece para restaurante, pizzería y bar, Arranca para café, food truck y heladería; discoteca y eventos van sin él), `guias` (cada post del blog: `rubro`, `titulo`, `url`, `descripcion`) y `promociones` (solo las vigentes hoy; ver abajo, `[]` si no hay ninguna).

El build falla (salida distinta de 0 y un mensaje) si: el texto de una página clave queda vacío; aparece «PedidosYa», «marca blanca» o, con `eventos_publico` en false, «Plan Noche»; aparece el nombre de un banco o billetera (BCP, BNB, Banco Unión, Banco Mercantil, Banco Bisa, Banco Económico, Banco Ganadero, Banco FIE, Yape, Zaz, Altoke, Tigo Money; palabra completa, sin importar mayúsculas), también en cualquier página, `llms.txt` o JSON de `dist/`; una promoción no tiene `desde` y `hasta` o tiene `desde` posterior a `hasta`; una URL del archivo no es una página construida; las páginas, los precios y los demos juntos pesan más de 55 KB; o con el tope algún rubro del blog se queda sin guías. El tope del archivo es 55 KB (`AGENTE_MAX_BYTES`): si las guías lo pasan, el build no falla; entran por turnos, una de cada rubro por vuelta (dentro de cada rubro, la más nueva primero; restaurantes abre cada vuelta) hasta llenar el tope, e imprime «AVISO … entran N de M guías, por turnos: restaurantes 12/15, …». Así publicar posts nuevos nunca rompe el deploy y ningún rubro se queda sin guías porque sus posts son más viejos. Hoy caben 57 de 76 guías (54,7 KB): 12 de restaurantes, 11 de cada otro rubro y la general.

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
