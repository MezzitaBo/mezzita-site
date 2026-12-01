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

Forma: `generado` (fecha del build), `precios` (los valores de `precios.json`, sin `_nota` ni `eventos_publico`; `plan_nightlife` solo con eventos públicos), `paginas` (inicio, planes, funciones, garantías, empezar y calculadora: `url`, `titulo`, `descripcion`, `texto` sin etiquetas, scripts ni iconos; la home se corta a 1.500 caracteres y las demás a 12.500), `demo` (rubro → URL del demo, leídos de las tarjetas de `/demo/`) y `guias` (cada post del blog: `rubro`, `titulo`, `url`, `descripcion`).

El build falla (salida distinta de 0 y un mensaje) si: el texto de una página clave queda vacío; aparece «PedidosYa», «marca blanca», «Black Friday» o, con `eventos_publico` en false, «Plan Noche»; una URL del archivo no es una página construida; o las páginas, los precios y los demos juntos pesan más de 55 KB. El tope del archivo es 55 KB (`AGENTE_MAX_BYTES`): si las guías lo pasan, el build no falla; quita las guías más viejas (por fecha del post) hasta que quepa e imprime «AVISO … se quitaron N guías». Así publicar posts nuevos nunca rompe el deploy. Hoy caben 67 de 76 guías (54,7 KB).
