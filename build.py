#!/usr/bin/env python3
"""Arma el sitio de Mezzita.

Cada archivo en src/ empieza con un comentario JSON de metadatos y contiene solo el <main>.
Salidas:
  dist/     URLs limpias (/planes/) para subir a cualquier hosting estático.
  preview/  enlaces relativos a .../index.html para la vista previa.
"""
import datetime, html as htmllib, json, os, re, shutil, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC, ASSETS = os.path.join(ROOT, "src"), os.path.join(ROOT, "assets")
# Precios en un solo archivo: las páginas usan {{precio:clave}}; tools/gen/gen.js lee el mismo JSON.
PRECIOS = json.load(open(os.path.join(SRC, "_data", "precios.json"), encoding="utf8"))
# Interruptor de la oferta nocturna (Plan Noche / Módulo Eventos): src/_data/precios.json → "eventos_publico".
# false: no se vende ni se muestra (planes, JSON-LD, llms.txt, demo). true: vuelve todo. Ver eventos() y el demo.
EVENTOS = PRECIOS.get("eventos_publico") is True
SITE = os.environ.get("SITE_URL", "https://mezzita.com").rstrip("/")
BASE = os.environ.get("SITE_BASE", "").rstrip("/")  # solo para servir en un subdirectorio


def num(precio):
    """«1.500» → «1500» (precios.json guarda el precio como se lee)."""
    return str(precio).replace(".", "")


HOY_BO = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=4)).date()  # fecha de hoy en Bolivia (UTC-4)
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]


def fecha_larga(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d.day} de {MESES[d.month - 1]} de {d.year}"


PLANES = ["arranca", "crece", "escala"]  # planes públicos válidos para «planes» en una promoción


def leer_promociones():
    """precios.json → «promociones»: valida y devuelve (vigentes hoy, futuras) (hora de Bolivia, `hasta` inclusive).
    Falla el build si una promoción no tiene `desde` y `hasta` válidos o si desde > hasta."""
    lista = PRECIOS.get("promociones", [])
    if not isinstance(lista, list):
        sys.exit("precios.json: «promociones» debe ser una lista")
    vigentes, proximas = [], []
    for i, p in enumerate(lista, 1):
        nombre = p.get("nombre") if isinstance(p, dict) else None
        ref = f"precios.json: promoción {i}" + (f" «{nombre}»" if nombre else "")
        if not isinstance(p, dict) or not nombre or not p.get("detalle"):
            sys.exit(f"{ref}: necesita «nombre» y «detalle»")
        fechas = {}
        for k in ("desde", "hasta"):
            v = p.get(k)
            if not v:
                sys.exit(f"{ref}: falta «{k}»; toda promoción lleva «desde» y «hasta» (Ley 453)")
            try:
                fechas[k] = datetime.date.fromisoformat(v)
            except (TypeError, ValueError):
                sys.exit(f"{ref}: «{k}» debe ser una fecha AAAA-MM-DD, no {v!r}")
        if fechas["desde"] > fechas["hasta"]:
            sys.exit(f"{ref}: «desde» ({p['desde']}) es posterior a «hasta» ({p['hasta']})")
        if "planes" in p:
            pl = p["planes"]
            if not isinstance(pl, list) or not pl or any(x not in PLANES for x in pl) or len(set(pl)) != len(pl):
                sys.exit(f"{ref}: «planes» debe ser una lista sin repetir con valores de {PLANES}, no {pl!r}")
        if ("instalacion" in p) != ("instalacion_num" in p):
            sys.exit(f"{ref}: «instalacion» e «instalacion_num» van juntas")
        if "instalacion" in p and num(p["instalacion"]) != str(p["instalacion_num"]):
            sys.exit(f"{ref}: «instalacion» ({p['instalacion']}) y «instalacion_num» ({p['instalacion_num']}) no coinciden")
        if fechas["desde"] <= HOY_BO <= fechas["hasta"]:
            vigentes.append(p)
        elif fechas["desde"] > HOY_BO:
            proximas.append(p)  # futura: sale en /planes/ oculta y un script la muestra el día que empieza
    return vigentes, proximas


PROMO_JS = ("(function(){try{var h=new Intl.DateTimeFormat('en-CA',{timeZone:'America/La_Paz'}).format(new Date()),"
            "b=document.querySelector('.promo-now');if(!b)return;var n=0;"
            "b.querySelectorAll('li[data-desde]').forEach(function(l){var v=l.dataset.desde<=h&&h<=l.dataset.hasta;l.hidden=!v;if(v)n++});"
            "b.hidden=!n}catch(e){}})();")


def promociones_html(vigentes, proximas=()):
    """Bloque de /planes/ con cada promoción vigente y sus dos fechas (más las futuras, ocultas); vacío si no hay ninguna.
    Cada <li> lleva data-desde/data-hasta y un script mínimo la oculta o muestra según el día de hoy en La Paz."""
    if not vigentes and not proximas:
        return ""
    items = []
    for oculta, p in [(False, p) for p in vigentes] + [(True, p) for p in proximas]:
        inst = f' Instalación: <b>{htmllib.escape(str(p["instalacion"]))} Bs</b> en lugar de {PRECIOS["install"]} Bs.' if "instalacion" in p else ""
        solo = ""
        if "planes" in p:
            n = [x.capitalize() for x in p["planes"]]
            solo = f' <b>Solo para {n[0] if len(n) == 1 else ", ".join(n[:-1]) + " y " + n[-1]}.</b>'
        items.append(f'<li data-desde="{p["desde"]}" data-hasta="{p["hasta"]}"{" hidden" if oculta else ""}><b>{htmllib.escape(p["nombre"])}</b>: {htmllib.escape(p["detalle"])}{inst}{solo} '
                     f'<span class="fine">Vale del {fecha_larga(p["desde"])} al {fecha_larga(p["hasta"])}, inclusive.</span></li>')
    return ('<div class="promo-now" style="margin-top:1rem;padding:1rem 1.25rem;border:1px solid var(--line-2);border-radius:.75rem"'
            f'{"" if vigentes else " hidden"}>'
            f'<p class="plan-sub">Promoción vigente</p>'
            f'<ul style="margin:.4rem 0 0 1.1rem">{"".join(items)}</ul></div><script>{PROMO_JS}</script>')


FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com">'
         '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
         '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,500..800'
         '&family=Instrument+Sans:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap">')

LOGO = '<img src="/assets/logo.svg" alt="Mezzita" width="1478" height="462">'
MARK = '<img src="/assets/logo-mark.svg" alt="" width="518" height="417">'

NAV = [("funciones", "/funciones/", "Funciones"), ("planes", "/planes/", "Precios"),
       ("demo", "/demo/", "Demo"), ("diagnostico", "/diagnostico/", "Radiografía gratis")]

# --- Rediseño 2026-12-17: las tres capas (contrato para las páginas en README, «Contrato del rediseño») ---
# clave, página, nombre, subtítulo del menú. Orden del dueño: WhatsApp, menú web, caja.
CAPAS = [("whatsapp", "/whatsapp/", "Tu asistente de WhatsApp", "Contesta y arma pedidos en tu mismo número"),
         ("menu-web", "/menu-web/", "Tu menú web", "Tu carta, pedidos y QR de mesa"),
         ("caja", "/caja/", "Tu caja e inventario", "Pedidos, cobros, cierre y stock")]
CAPA = {k: (href, nombre) for k, href, nombre, _ in CAPAS}
NAV_PRODUCTO = [(href, nombre, sub) for _, href, nombre, sub in CAPAS] + [("/funciones/", "Todas las funciones", "La lista completa")]
NAV_RECURSOS = [("/diagnostico/", "Radiografía gratis", "Revisa tu ficha de Google en 2 minutos"),
                ("/calculadora/", "Calculadora", "Cuánto se queda la app de delivery"),
                ("/empezar/", "Qué necesitas mandar", "Tres cosas por WhatsApp"),
                ("/blog/", "Blog", "Guías por tipo de negocio")]
CHEVRON = '<svg class="nav-dd-ic" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
# Rutas del build (las llena build() antes de escribir las páginas). Las guardas leen de aquí: el header nuevo sale solo
# con las tres páginas de capa, «Tutoriales» solo con el hub, y el footer no enlaza páginas que no existen.
BUILT = set()


def capas_listas():
    return all(href in BUILT for _, href, _, _ in CAPAS)


def es_actual(href, path):
    return path == href or (href in ("/blog/", "/tutoriales/") and path.startswith(href))


def header_nav(path):
    """Header nuevo (§2): «Producto ▾», Precios, Demo, Tutoriales (con hub), «Recursos ▾». Sin JavaScript, el botón de
    cada menú es un enlace a su primera opción y el menú se abre con :hover y :focus-within."""
    cur = lambda href: ' aria-current="page"' if es_actual(href, path) else ""

    def menu(key, label, items, extra=""):
        hijos = "".join(f'<a href="{h}"{cur(h)}><b>{n}</b><span>{s}</span></a>' for h, n, s in items)
        actual = " is-current" if any(es_actual(h, path) for h, _, _ in items) else ""
        return (f'<div class="nav-dd{extra}" data-dd><a class="pill nav-dd-btn{actual}" href="{items[0][0]}" data-dd-btn>{label}{CHEVRON}</a>'
                f'<div class="nav-dd-menu" id="dd-{key}">{hijos}</div></div>')
    pills = [menu("producto", "Producto", NAV_PRODUCTO),
             f'<a class="pill" href="/planes/"{cur("/planes/")}>Precios</a>', f'<a class="pill" href="/demo/"{cur("/demo/")}>Demo</a>']
    if "/tutoriales/" in BUILT:
        pills.append(f'<a class="pill" href="/tutoriales/"{cur("/tutoriales/")}>Tutoriales</a>')
    pills.append(menu("recursos", "Recursos", NAV_RECURSOS, " nav-dd-end"))
    nav = "".join(pills)
    a = lambda h, n: f'<a href="{h}"{cur(h)}>{n}</a>'
    grupo = lambda key, titulo, items: (f'<div class="mnav-g" role="group" aria-labelledby="mnav-{key}"><p class="mnav-h" id="mnav-{key}">{titulo}</p>'
                                        + "".join(a(h, n) for h, n, _ in items) + "</div>")
    medio = a("/planes/", "Precios") + a("/demo/", "Demo") + (a("/tutoriales/", "Tutoriales") if "/tutoriales/" in BUILT else "")
    mnav = grupo("producto", "Producto", NAV_PRODUCTO) + f'<div class="mnav-g">{medio}</div>' + grupo("recursos", "Recursos", NAV_RECURSOS)
    return nav, mnav


def footer_cols():
    """Columnas «Producto» y «Aprende» del footer (§2). Un enlace a una página del sitio sale solo si esa página está en el build."""
    ok = lambda items: "".join(f'<a href="{h}">{n}</a>' for h, n in items if h in BUILT)
    producto = ok([(h, n) for _, h, n, _ in CAPAS] + [("/funciones/", "Todas las funciones"), ("/planes/", "Precios"), ("/demo/", "Demo")])
    aprende = ok([("/tutoriales/", "Tutoriales"), ("/blog/", "Blog"), ("/diagnostico/", "Radiografía de tu ficha"),
                  ("/calculadora/", "Calculadora de pérdida"), ("/empezar/", "Qué necesitas mandar")])
    return (f'<div><h4>Producto</h4>{producto}</div>'
            f'<div><h4>Aprende</h4>{aprende}<a href="https://app.mezzita.com/login">Ingresar a mi panel</a></div>')

WA_ICON = ('<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.8 0-1.3.7-2 1-2.3.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.3.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.3z"/></svg>')

# Oferta del 2026-12-09: el botón principal y el primer mensaje de WhatsApp. El mensaje dice de qué página viene el
# lead, para que el asistente de ventas lo sepa sin preguntar. Las páginas escriben el suyo a mano con el mismo molde.
CTA_OFERTA = "Tu menú gratis"
CTA_CONFIANZA = "Te respondemos al momento, de día o de noche · Sin compromiso"
CTA_CONFIANZA_BARRA = "Gratis por 12 meses · Antes de las 18:00, lo ves hoy"  # una línea a 360 px
FUENTES = {"/": "inicio", "/planes/": "precios", "/empezar/": "empezar", "/demo/": "demo", "/garantias/": "garantías",
           "/calculadora/": "calculadora", "/diagnostico/": "diagnóstico", "/funciones/": "funciones",
           "/whatsapp/": "whatsapp", "/menu-web/": "menú web", "/caja/": "caja", "/tutoriales/": "tutoriales"}


def wa_oferta(path, resto="Mi local: ___"):
    """Primer mensaje del botón principal: «Hola, vengo de mezzita.com (precios). Quiero mi web gratis…».
    Blog y tutoriales van por prefijo: toda página bajo /blog/ es «blog» y toda página bajo /tutoriales/ es «tutoriales»."""
    fuente = ("blog" if path.startswith("/blog/") else "tutoriales" if path.startswith("/tutoriales/")
              else FUENTES.get(path, "web"))
    return f"Hola, vengo de mezzita.com ({fuente}). Quiero mi web gratis, sin compromiso. {resto}".strip()



ORG = {"@context": "https://schema.org", "@type": "Organization", "@id": SITE + "/#org", "name": "Mezzita", "url": SITE + "/",
       "logo": SITE + "/assets/icon-512.png", "image": SITE + "/assets/og.jpg",
       "description": "Menú web propio con QR por mesa, delivery y recojo, cobro por QR bancario en el navegador y Panel de pedidos y caja para negocios de comida en Bolivia. Del equipo detrás de Levisoft.",
       "areaServed": {"@type": "Country", "name": "Bolivia"},
       "address": {"@type": "PostalAddress", "addressLocality": "La Paz", "addressCountry": "BO"},
       "email": "hola@mezzita.com",
       "contactPoint": {"@type": "ContactPoint", "telephone": "+59162506518", "email": "hola@mezzita.com", "contactType": "sales", "availableLanguage": "es"},
       "sameAs": ["https://www.instagram.com/mezzita.bolivia/", "https://www.tiktok.com/@mezzita.bo"]}
WEBSITE = {"@context": "https://schema.org", "@type": "WebSite", "@id": SITE + "/#web", "url": SITE + "/", "name": "Mezzita",
           "inLanguage": "es-BO", "publisher": {"@id": SITE + "/#org"}}
SERVICE = {"@context": "https://schema.org", "@type": "Service", "name": "Pedidos con QR",
           "serviceType": "Menú web con pedidos y cobro por QR para restaurantes",
           "provider": {"@id": SITE + "/#org"}, "areaServed": {"@type": "Country", "name": "Bolivia"},
           "audience": {"@type": "BusinessAudience", "audienceType": "Pizzerías, heladerías, restaurantes, bares, cafés y franquicias"},
           "offers": [
               *[{"@type": "Offer", "name": "Plan " + name, "price": num(PRECIOS[key]), "priceCurrency": "BOB",
                  "priceSpecification": {"@type": "UnitPriceSpecification", "price": num(PRECIOS[key]), "priceCurrency": "BOB", "unitCode": "MON"}}
                 for name, key in (("Arranca", "plan_arranca"), ("Crece", "plan_crece"), ("Escala", "plan_escala"))
                 + ((("Noche", "plan_nightlife"),) if EVENTOS else ())],
               {"@type": "Offer", "name": "Instalación", "price": str(PRECIOS["install_num"]), "priceCurrency": "BOB"}]}


def site_ld(meta):
    """Datos estructurados comunes: la organización en todas las páginas; sitio y servicio en inicio y planes."""
    blocks = [ORG]
    if meta["path"] == "/":
        blocks += [WEBSITE, SERVICE]
    elif meta["path"] == "/planes/":
        blocks.append(SERVICE)
    return "".join(jsonld(b) for b in blocks)


def css_links(meta):
    """Metadato "css": ["capas.css", "pages/home.css"] → un <link> por archivo de assets/, después de site.css."""
    out = []
    for c in meta.get("css", []):
        if not re.fullmatch(r"[a-z0-9-]+(/[a-z0-9-]+)*\.css", c) or not os.path.isfile(os.path.join(ASSETS, c)):
            sys.exit(f'{meta["path"]}: "css" pide assets/{c}, que no existe (rutas relativas a assets/, en minúsculas)')
        out.append(f'<link rel="stylesheet" href="/assets/{c}">')
    return "".join(out)


def layout(meta, body):
    if capas_listas():
        nav, mnav = header_nav(meta["path"])
    else:  # header de siempre, hasta que existan las tres páginas de capa
        nav = "".join(
            '<a class="pill" href="%s"%s>%s</a>' % (href, ' aria-current="page"' if meta.get("nav") == key else "", label)
            for key, href, label in NAV)
        mnav = "".join(
            '<a href="%s"%s>%s</a>' % (href, ' aria-current="page"' if meta.get("nav") == key else "", label)
            for key, href, label in NAV) + '<a href="/blog/">Blog</a>'
    scripts = "".join('<script src="/assets/%s" defer></script>' % s for s in meta.get("scripts", []))
    if any(x.startswith("demo-vivo/") for x in meta.get("scripts", [])):  # el demo lee el mismo interruptor
        scripts = '<script>window.MZ_EVENTOS=%s</script>' % ("true" if EVENTOS else "false") + scripts
    canonical = SITE + BASE + meta["path"]
    robots = '<meta name="robots" content="noindex">' if meta.get("noindex") else ""
    theme = "#F4F3EE"
    wa = esc(wa_oferta(meta["path"]))
    wa_hola = esc(wa_oferta(meta["path"]).split(". Quiero")[0] + ". Quiero hablar con alguien del equipo.")
    return f"""<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{meta["title"]}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="description" content="{meta["desc"]}">
<link rel="canonical" href="{canonical}">
<meta name="msvalidate.01" content="02372BA47AB25FBF785C16B7ADBE0692">
{robots}
<meta property="og:title" content="{meta["title"]}">
<meta property="og:description" content="{meta["desc"]}">
<meta property="og:locale" content="es_BO">
<meta property="og:type" content="{meta.get("og_type","website")}">
<meta property="og:url" content="{canonical}">
<meta name="theme-color" content="{theme}">
<meta property="og:site_name" content="Mezzita">
<meta property="og:image" content="{SITE}{BASE}/assets/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Mezzita: tu carta en un QR. Tu cliente pide y paga solo desde su celular.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{meta["title"]}">
<meta name="twitter:description" content="{meta["desc"]}">
<meta name="twitter:image" content="{SITE}{BASE}/assets/og.jpg">
<link rel="icon" href="/assets/favicon.ico" sizes="48x48">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="manifest" href="/assets/site.webmanifest">
{FONTS}
<link rel="stylesheet" href="/assets/site.css">{css_links(meta)}
{site_ld(meta)}
{meta.get("head","")}
</head>
<body>
<div class="progress" aria-hidden="true"><i id="progress"></i></div>
<div id="backdrop" aria-hidden="true"><canvas></canvas></div>
<header class="hd" id="hd"><div class="wrap hd-row">
<a class="logo" href="/" aria-label="Mezzita, inicio">{LOGO}</a>
<div class="capsule" data-nav-capsule><div class="glass-layer" aria-hidden="true"></div>
<nav class="nav" aria-label="Principal"><span class="nav-lens" data-nav-lens aria-hidden="true"></span>{nav}</nav></div>
<a class="btn btn-ghost hd-login" href="https://app.mezzita.com/login" aria-label="Ingresar a tu panel de Mezzita">Ingresar</a>
<a class="btn btn-primary hd-cta" data-wa="{wa}" href="https://wa.me/59162506518">Tu menú gratis</a>
<button class="burger" type="button" aria-expanded="false" aria-controls="mnav" aria-label="Abrir menú"><svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true"><path d="M1 1h18M1 7h18M1 13h18" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
</div>
<nav class="mnav" id="mnav" aria-label="Menú móvil" hidden>{mnav}<a class="btn btn-ghost" href="https://app.mezzita.com/login">Ingresar a mi panel</a><a class="btn btn-primary" data-wa="{wa}" href="https://wa.me/59162506518">{CTA_OFERTA}</a></nav>
</header>
<main id="main">
{body}
</main>
<footer class="ft"><div class="wrap">
<div><a class="logo" href="/" aria-label="Mezzita, inicio">{LOGO}</a>
<p style="margin-top:.8rem;max-width:22rem">Un asistente con IA en tu WhatsApp, tu menú web y tu caja con inventario, para restaurantes, pizzerías, bares, cafés y heladerías de Bolivia. 0 % de comisión. Del equipo detrás de Levisoft.</p></div>
{footer_cols()}
<div><h4>Legal</h4><a href="/terminos/">Términos del servicio</a><a href="/privacidad/">Privacidad</a><a href="/cookies/">Cookies</a><a href="/garantias/">Garantías</a><a href="/assets/docs/contrato-modelo-mezzita.pdf" target="_blank" rel="noopener">Contrato modelo (PDF)</a></div>
<div><h4>Hablemos</h4><a data-wa="{wa_hola}" href="https://wa.me/59162506518">WhatsApp +591 62506518</a><a href="mailto:hola@mezzita.com">hola@mezzita.com</a><h4 class="ft-sub">Síguenos</h4><a href="https://www.instagram.com/mezzita.bolivia/" target="_blank" rel="noopener">Instagram @mezzita.bolivia</a><a href="https://www.tiktok.com/@mezzita.bo" target="_blank" rel="noopener">TikTok @mezzita.bo</a></div>
<div><h4>Socios</h4><a class="ft-levi" href="https://levisoft.pro" target="_blank" rel="noopener"><span class="muted">Ingeniería de</span><img src="/assets/logos/levisoft-logo-light.webp" alt="Levisoft" width="1825" height="393" loading="lazy"></a></div>
<p class="legal">© <span data-year>2026</span> Mezzita · NIT 6734852019 · La Paz, Bolivia. Los resultados dependen de cada negocio, su rubro y su ciudad. Las garantías aplican según las condiciones escritas en tu contrato.</p>
</div></footer>
<a class="wa-float" data-wa="{wa}" href="https://wa.me/59162506518" aria-label="Escribir por WhatsApp">{WA_ICON}<span>Escríbenos por WhatsApp</span></a>
<div class="mbar"><a class="btn" data-wa="{wa}" href="https://wa.me/59162506518">{CTA_OFERTA}</a><span class="mbar-sub">{CTA_CONFIANZA_BARRA}</span></div>
<script src="/assets/site.js" defer></script>
<script src="/assets/backdrop.js" defer></script>
{scripts}
</body>
</html>
"""


PROMOS, PROMOS_PROXIMAS = leer_promociones()  # solo las vigentes hoy; las vencidas o futuras no salen en ningún lado
PARTIALS = os.path.join(SRC, "_partials")


def eventos(text):
    """<!--eventos-->…<!--/eventos--> solo sale con eventos_publico true; si no, el bloque se quita entero."""
    return re.sub(r"<!--eventos-->(.*?)<!--/eventos-->", (lambda m: m.group(1)) if EVENTOS else "", text, flags=re.S)


def precios(text):
    """Sustituye {{precio:clave}} por el valor de src/_data/precios.json."""
    return re.sub(r"\{\{precio:([a-z_]+)\}\}", lambda m: str(PRECIOS[m.group(1)]), text)


def webp_size(path):
    """Ancho y alto de un .webp (VP8, VP8L o VP8X) leyendo su cabecera, sin dependencias."""
    with open(path, "rb") as f:
        h = f.read(30)
    if len(h) < 30 or h[:4] != b"RIFF" or h[8:12] != b"WEBP":
        sys.exit(f"{os.path.relpath(path, ROOT)}: no es un WebP válido")
    kind = h[12:16]
    if kind == b"VP8X":
        return 1 + int.from_bytes(h[24:27], "little"), 1 + int.from_bytes(h[27:30], "little")
    if kind == b"VP8L":
        b = int.from_bytes(h[21:25], "little")
        return 1 + (b & 0x3FFF), 1 + ((b >> 14) & 0x3FFF)
    if kind == b"VP8 ":
        return int.from_bytes(h[26:28], "little") & 0x3FFF, int.from_bytes(h[28:30], "little") & 0x3FFF
    sys.exit(f"{os.path.relpath(path, ROOT)}: WebP de tipo desconocido {kind!r}")


# --- Tutoriales: src/_data/tutoriales.json (forma en README, «Manifiesto de tutoriales») ---
ROLES = ["owner", "admin", "cashier", "waiter", "kitchen", "bar"]  # los roles del panel
TUTO_ASSETS = os.path.join(ASSETS, "tutoriales")  # <slug>.webp (póster) y <slug>.vtt (subtítulos)


def leer_tutoriales():
    """Valida el manifiesto y devuelve la lista en su orden. Falla el build con un mensaje si algo no cuadra.
    Un tutorial publicado necesita video, duracion_s, fecha, y su póster y sus subtítulos en assets/tutoriales/."""
    f = os.path.join(SRC, "_data", "tutoriales.json")
    if not os.path.exists(f):
        return []
    lista = json.load(open(f, encoding="utf8")).get("tutoriales")
    if not isinstance(lista, list):
        sys.exit("tutoriales.json: «tutoriales» debe ser una lista")
    vistos = set()
    for i, t in enumerate(lista, 1):
        ref = f"tutoriales.json: tutorial {i}" + (f" «{t.get('slug')}»" if isinstance(t, dict) and t.get("slug") else "")
        if not isinstance(t, dict):
            sys.exit(f"{ref}: debe ser un objeto")
        slug = t.get("slug")
        if not isinstance(slug, str) or not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug) or slug in vistos:
            sys.exit(f"{ref}: «slug» falta, tiene otro formato (minúsculas y guiones) o está repetido")
        vistos.add(slug)
        for k in ("titulo", "pregunta", "despues"):
            if not isinstance(t.get(k), str) or not t[k].strip():
                sys.exit(f"{ref}: falta «{k}»")
            if re.search(r'["<>]', t[k]):  # van a <title> y a atributos: comillas «», nunca " ni etiquetas
                sys.exit(f"{ref}: «{k}» no puede llevar \" ni < >; usa «»")
        if t.get("capa") not in CAPA:
            sys.exit(f"{ref}: «capa» debe ser una de {list(CAPA)}")
        if not isinstance(t.get("roles"), list) or not t["roles"] or any(r not in ROLES for r in t["roles"]) or len(set(t["roles"])) != len(t["roles"]):
            sys.exit(f"{ref}: «roles» debe ser una lista sin repetir con valores de {ROLES}")
        if not isinstance(t.get("pantalla"), str) or not t["pantalla"].startswith("/"):
            sys.exit(f"{ref}: «pantalla» es la ruta del panel que enseña, por ejemplo «/shift»")
        for k in ("palabras", "pasos"):
            if not isinstance(t.get(k), list) or not t[k] or not all(isinstance(x, str) and x.strip() for x in t[k]):
                sys.exit(f"{ref}: «{k}» debe ser una lista de textos")
        if not isinstance(t.get("publicado"), bool):
            sys.exit(f"{ref}: «publicado» debe ser true o false")
        if t["publicado"]:
            v = t.get("video")
            if not isinstance(v, str) or not re.fullmatch(r"(https://[a-z0-9.-]+|/assets/tutoriales)/[^\s\"'<>]+\.mp4", v):
                sys.exit(f"{ref}: publicado sin «video» (URL https://… o /assets/tutoriales/….mp4)")
            if not isinstance(t.get("duracion_s"), int) or isinstance(t["duracion_s"], bool) or t["duracion_s"] <= 0:
                sys.exit(f"{ref}: publicado sin «duracion_s» (segundos, entero)")
            try:
                datetime.date.fromisoformat(t.get("fecha") or "")
            except ValueError:
                sys.exit(f"{ref}: publicado sin «fecha» AAAA-MM-DD (el día que se publicó)")
            for ext in ("webp", "vtt"):
                if not os.path.isfile(os.path.join(TUTO_ASSETS, f"{slug}.{ext}")):
                    sys.exit(f"{ref}: publicado sin assets/tutoriales/{slug}.{ext}")
    return lista


TUTORIALES = leer_tutoriales()
TUTO = {t["slug"]: t for t in TUTORIALES}
TUTO_PUB = [t for t in TUTORIALES if t["publicado"]]  # con al menos uno, el build arma /tutoriales/ (el hub)
PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7.5-4.5z" fill="currentColor"/></svg>'


def duracion(s):
    return f"{s // 60}:{s % 60:02d}"


def tutorial(slug):
    if slug not in TUTO:
        sys.exit(f"{{{{tutorial:{slug}}}}}: no hay un tutorial con ese slug en src/_data/tutoriales.json")
    return TUTO[slug]


def tuto_chip(slug):
    """{{tutorial:slug}} → «▶ Mira cómo se hace · 1:20», solo si el video está publicado (si no, nada)."""
    t = tutorial(slug)
    if not t["publicado"]:
        return ""
    return f'<a class="tuto-chip" href="/tutoriales/{slug}/">{PLAY}Mira cómo se hace · {duracion(t["duracion_s"])}</a>'


def tuto_card(slug, con_capa=True):
    """{{tutorial-card:slug}} → tarjeta con póster, capa, título, pregunta y duración, solo si está publicado."""
    t = tutorial(slug)
    if not t["publicado"]:
        return ""
    w, h = webp_size(os.path.join(TUTO_ASSETS, f"{slug}.webp"))
    capa = f'<span class="tuto-capa">{esc(CAPA[t["capa"]][1])}</span>' if con_capa else ""
    return (f'<a class="tuto-card" href="/tutoriales/{slug}/"><span class="tuto-poster">'
            f'<img src="/assets/tutoriales/{slug}.webp" width="{w}" height="{h}" loading="lazy" alt="">'
            f'<span class="tuto-dur">{PLAY}{duracion(t["duracion_s"])}</span></span>{capa}'
            f'<span class="tuto-title">{esc(t["titulo"])}</span><span class="tuto-q">{esc(t["pregunta"])}</span></a>')


def tutoriales_link(label):
    """{{tutoriales-link}} o {{tutoriales-link|Texto}} → enlace al hub, solo si el hub existe."""
    if not TUTO_PUB:
        return ""
    return f'<a class="link" href="/tutoriales/">{esc(label or "Ver todos los tutoriales →")}</a>'


MARCOS = ("phone", "tablet", "desktop")
CAPTURAS = os.path.join(ASSETS, "app")


def captura(arg):
    """{{captura:nombre|alt|marco}} → <figure class="shot shot-<marco>"> con assets/app/<nombre>.webp, con su ancho y alto.
    marco: phone (por defecto), tablet o desktop. Si falta el archivo el build falla; con CAPTURAS_PENDIENTES=1 dibuja
    una caja neutra (solo para trabajar en local, nunca en un deploy)."""
    partes = arg.split("|")
    nombre, alt = partes[0].strip(), (partes[1].strip() if len(partes) > 1 else "")
    marco = partes[2].strip() if len(partes) > 2 and partes[2].strip() else "phone"
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", nombre) or not alt or marco not in MARCOS or len(partes) > 3:
        sys.exit(f"{{{{captura:{arg}}}}}: se escribe {{{{captura:nombre|texto alternativo|marco}}}}, marco = {', '.join(MARCOS)}")
    f = os.path.join(CAPTURAS, nombre + ".webp")
    if not os.path.isfile(f):
        if os.environ.get("CAPTURAS_PENDIENTES") == "1":
            print(f"AVISO captura pendiente: assets/app/{nombre}.webp (caja neutra; no hagas deploy así)")
            return f'<figure class="shot shot-{marco} shot-pendiente"><span class="shot-ph" role="img" aria-label="{esc(alt)}"></span></figure>'
        sys.exit(f"{{{{captura:{arg}}}}}: falta assets/app/{nombre}.webp (para trabajar sin ella: CAPTURAS_PENDIENTES=1)")
    w, h = webp_size(f)
    return f'<figure class="shot shot-{marco}"><img src="/assets/app/{nombre}.webp" width="{w}" height="{h}" loading="lazy" alt="{esc(alt)}"></figure>'


def macros(html):
    """{{tutorial:…}}, {{tutorial-card:…}}, {{tutoriales-link}} y {{captura:…}}. Un macro mal escrito hace fallar el build."""
    html = re.sub(r"\{\{tutorial:([^{}]*)\}\}", lambda m: tuto_chip(m.group(1)), html)
    html = re.sub(r"\{\{tutorial-card:([^{}]*)\}\}", lambda m: tuto_card(m.group(1)), html)
    html = re.sub(r"\{\{tutoriales-link(?:\|([^{}|]+))?\}\}", lambda m: tutoriales_link(m.group(1)), html)
    html = re.sub(r"\{\{captura:([^{}]*)\}\}", lambda m: captura(m.group(1)), html)
    resto = re.search(r"\{\{(tutorial|captura)[^{}]*\}\}", html)
    if resto:
        sys.exit(f"macro mal escrito: {resto.group(0)}")
    return html


def include(html):
    """Sustituye {{include:nombre}} por src/_partials/nombre.html (una pasada basta)."""
    def rep(m):
        f = os.path.join(PARTIALS, m.group(1) + ".html")
        if not os.path.exists(f):
            sys.exit(f"partial no encontrado: {m.group(1)}")
        return open(f, encoding="utf8").read()
    html = re.sub(r"\{\{include:([a-z0-9_-]+)\}\}", rep, html)
    html = precios(eventos(html))
    html = html.replace("{{promociones}}", promociones_html(PROMOS, PROMOS_PROXIMAS))
    html = macros(html)
    return re.sub(r"\{\{icon:([a-z]+)\}\}", lambda m: icon_svg(m.group(1)), html)


BLOG = os.path.join(SRC, "blog")
RUBROS = {
    "restaurantes": ("Restaurantes", "restaurante", "Pedidos en mesa y delivery, cobrados por QR", "/demo/?rubro=restaurante"),
    "pizzerias": ("Pizzerías", "pizzeria", "Pedidos de noche sin app y sin comisión", "/demo/?rubro=pizzeria"),
    "heladerias": ("Heladerías", "heladeria", "Cola corta y pedidos para recoger pagados", "/demo/?rubro=heladeria"),
    "bares": ("Bares y cafés", "bar", "Rondas desde la mesa, cuentas que no se escapan", "/demo/?rubro=bar"),
    "franquicias": ("Franquicias y sucursales", "franquicia", "Un menú, una caja, todas las sucursales", "/demo/?rubro=franquicia"),
    "general": ("Para todo negocio de comida", "", "Tu ficha de Google, revisada gratis", "/diagnostico/"),
}
RUBRO_ICON = {
    "pizzerias": '<path d="M12 3l9 16H3z"/><path d="M5.6 15.5c4-2.4 8.8-2.4 12.8 0"/><circle cx="12" cy="10" r="1.2"/><circle cx="9.5" cy="14" r="1.2"/><circle cx="14.5" cy="14" r="1.2"/>',
    "heladerias": '<path d="M7.5 10a4.5 4.5 0 1 1 9 0"/><path d="M6.5 10h11l-5.5 11z"/><path d="M9 13l3 6M15 13l-3 6"/>',
    "bares": '<path d="M8 3h8l-1 7a3 3 0 0 1-6 0z"/><path d="M12 13v7M8 21h8"/><path d="M8.3 6h7.4"/>',
    "franquicias": '<path d="M3 21h18"/><path d="M4 21V9l4-4h8l4 4v12"/><path d="M9 21v-5h6v5"/><path d="M8 12h2M14 12h2"/>',
    "restaurantes": '<path d="M7 3v8a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M9 3v18"/><path d="M17 3c-2 2-2 6-2 8h4V3z"/><path d="M17 11v10"/>',
    "general": '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.3"/>',
}
# iconos de comida para {{icon:nombre}} (trazo, 24x24)
ICONS = {
    "pizza": '<path d="M12 3l9 16H3z"/><path d="M5.6 15.5c4-2.4 8.8-2.4 12.8 0"/><circle cx="12" cy="10" r="1.2"/><circle cx="9.5" cy="14" r="1.2"/><circle cx="14.5" cy="14" r="1.2"/>',
    "helado": '<path d="M7.5 10a4.5 4.5 0 1 1 9 0"/><path d="M6.5 10h11l-5.5 11z"/><path d="M9 13l3 6M15 13l-3 6"/>',
    "plato": '<path d="M3 17h18"/><path d="M5 17a7 7 0 0 1 14 0"/><path d="M12 8V6"/><path d="M4 20h16"/>',
    "copa": '<path d="M8 3h8l-1 7a3 3 0 0 1-6 0z"/><path d="M12 13v7M8 21h8"/><path d="M8.3 6h7.4"/>',
    "burger": '<path d="M4 10h16a8 8 0 0 0-16 0z"/><path d="M3 13h18"/><path d="M4 16h16l-1.5 4h-13z"/><path d="M8 7h.01M12 6h.01M16 7h.01"/>',
    "cafe": '<path d="M4 8h12v6a5 5 0 0 1-10 0z"/><path d="M16 9h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M4 21h14"/><path d="M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3"/>',
    "qr": '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3z"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14h1"/>',
    "mesa": '<path d="M3 8h18"/><path d="M5 8l-1 11M19 8l1 11"/><path d="M12 8v11"/><path d="M8 19h8"/><path d="M9 5h6"/>',
    "cocina": '<path d="M4 7h16v3H4z"/><path d="M6 10v10h12V10"/><path d="M9 14h6"/><path d="M8 4c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3M16 4c0 1.5 1 1.5 1 3"/>',
    "moto": '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17h6l3-7h3"/><path d="M12 17l-2-6H7"/><path d="M14 10h4l2 4"/>',
    "campana": '<path d="M4 17h16"/><path d="M5 17a7 7 0 0 1 14 0"/><path d="M12 10V8"/><path d="M11 8h2"/>',
    "tenedor": '<path d="M7 3v8a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M9 3v18"/><path d="M17 3c-2 2-2 6-2 8h4V3z"/><path d="M17 11v10"/>',
    "estrella": '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 2.8 1.1-6.1L3.2 9.4l6.1-.8z"/>',
    "whatsapp": '<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.5-1.5-2-1-1 1a4 4 0 0 1-2.5-2.5l1-1-1-2z"/>',
    "bolsa": '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    "tienda": '<path d="M4 10v10h16V10"/><path d="M3 10l2-6h14l2 6"/><path d="M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M10 20v-5h4v5"/>',
    "escudo": '<path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    "calendario": '<path d="M4 6h16v14H4z"/><path d="M4 10h16"/><path d="M8 3v4M16 3v4"/><path d="M8 14h3v3H8z"/>',
    "megafono": '<path d="M3 10v4h4l7 4V6l-7 4z"/><path d="M17 9a4 4 0 0 1 0 6"/><path d="M7 14l1 5h3l-1-5"/>',
    "lapiz": '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
    "grafico": '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
    "factura": '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    "persona": '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    "sello": '<circle cx="12" cy="12" r="8"/><path d="M12 7l1.5 3 3.3.5-2.4 2.3.6 3.2-3-1.6-3 1.6.6-3.2-2.4-2.3 3.3-.5z"/>',
    "sucursales": '<path d="M3 21h18"/><path d="M4 21V9l4-4h8l4 4v12"/><path d="M9 21v-5h6v5"/><path d="M8 12h2M14 12h2"/>',
}


def icon_svg(name):
    return f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[name]}</svg>'


MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]


def icon(rubro):
    return ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
            + RUBRO_ICON.get(rubro, RUBRO_ICON["general"]) + "</svg>")


def fecha(iso):
    y, m, d = iso.split("-")
    return f"{int(d)} de {MONTHS[int(m) - 1]} de {y}"


def esc(t):
    return (t or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def jsonld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False) + "</script>"


def read_posts():
    posts = []
    if not os.path.isdir(BLOG):
        return posts
    for rubro in sorted(os.listdir(BLOG)):
        d = os.path.join(BLOG, rubro)
        if not os.path.isdir(d):
            continue
        for name in sorted(os.listdir(d)):
            if not name.endswith(".html"):
                continue
            raw = open(os.path.join(d, name), encoding="utf8").read()
            m = re.match(r"\s*<!--(\{.*?\})-->\s*", raw, re.S)
            if not m:
                sys.exit(f"blog/{rubro}/{name}: falta el comentario de metadatos")
            try:
                meta = json.loads(precios(m.group(1)))
            except json.JSONDecodeError as e:
                sys.exit(f"blog/{rubro}/{name}: metadatos inválidos ({e})")
            slug = name[:-5]
            meta.setdefault("rubro", rubro)
            meta.setdefault("path", f"/blog/{rubro}/{slug}/")
            meta.setdefault("nav", "blog")
            meta.setdefault("date", "2026-10-20")
            body = m.end() and raw[m.end():]
            if re.search(r"(^|[\s(>])#[A-Za-z]", re.sub(r"<[^>]+>", " ", body)):
                sys.exit(f"blog/{rubro}/{name}: hay un '#' suelto en el texto")
            words = len(re.sub(r"<[^>]+>", " ", body).split())
            meta.setdefault("read", max(3, round(words / 220)))
            meta["_words"] = words
            posts.append((meta, body))
    posts.sort(key=lambda p: p[0]["date"], reverse=True)
    return posts


def post_card(meta):
    r = meta["rubro"]
    return (f'<a class="pcardb" href="{meta["path"]}"><span class="cover r-{r}" aria-hidden="true">{icon(r)}</span>'
            f'<span class="eyebrow">{fecha(meta["date"])} · {esc(RUBROS[r][0])} · {meta["read"]} min</span>'
            f'<h3>{esc(meta.get("h1") or meta["title"].split(" | ")[0])}</h3><p>{esc(meta["desc"])}</p></a>')


def render_post(meta, body, all_posts):
    r = meta["rubro"]
    label, demo_key, cta_label, cta_href = RUBROS[r]
    h1 = meta.get("h1") or meta["title"].split(" | ")[0]
    faq = meta.get("faq") or []
    sources = meta.get("sources") or []
    related = [p for p in all_posts if p["rubro"] == r and p["path"] != meta["path"]][:3]
    if len(related) < 3:
        related += [p for p in all_posts if p["rubro"] != r and p["path"] != meta["path"]][:3 - len(related)]
    faq_html = ""
    if faq:
        faq_html = '<section class="faq-block"><h2>Preguntas frecuentes</h2>' + "".join(
            f'<details><summary>{esc(q["q"])}</summary><p>{esc(q["a"])}</p></details>' for q in faq) + "</section>"
    src_html = ""
    if sources:
        src_html = '<section class="sources"><h2>Fuentes</h2><ol>' + "".join(
            f'<li><a href="{esc(s["u"])}" target="_blank" rel="noopener nofollow">{esc(s["t"])}</a></li>' for s in sources) + "</ol></section>"
    rel_html = '<section class="related"><p class="eyebrow">Sigue leyendo</p><div class="pgrid">' + "".join(post_card(p) for p in related) + "</div></section>"
    cta_msg = wa_oferta("/blog/", f"Leí «{h1}». Rubro: ___ Ciudad: ___")
    cta_html = (f'<aside class="post-cta night-card"><div><p class="eyebrow">{esc(cta_label)}</p>'
                f'<h2>Tu menú digital, gratis por 12 meses.</h2>'
                f'<p>Nuestro equipo lo arma con tu carta y te lo muestra: hoy, si nos mandas todo antes de las 18:00, cualquier día de la semana. Queda gratis por 12 meses desde que lo activas. Si quieres los pedidos directo a tu caja y cocina, hay planes desde {PRECIOS["plan_arranca"]} Bs al mes y 0 % de comisión: nosotros lo configuramos, listo en 7 días hábiles, normalmente en 72 horas hábiles o menos.</p></div>'
                f'<div class="cta-row"><a class="btn btn-sun" data-wa="{esc(cta_msg)}" href="https://wa.me/59162506518">{CTA_OFERTA}</a>'
                f'<a class="link-dark" href="{cta_href}">{"Probar la demo" if demo_key else "Revisar mi ficha gratis"}</a></div></aside>')
    toc = re.findall(r"<h2(?: id=\"([^\"]*)\")?>(.*?)</h2>", body)
    # ids a los h2 para el índice
    def add_id(m):
        txt = re.sub(r"<[^>]+>", "", m.group(2))
        slug = re.sub(r"[^a-z0-9]+", "-", txt.lower().translate(str.maketrans("áéíóúüñ", "aeiouun"))).strip("-")[:60]
        return f'<h2 id="{slug}">{m.group(2)}</h2>'
    body = re.sub(r"<h2(?: id=\"[^\"]*\")?>(.*?)</h2>", lambda m: add_id(type("M", (), {"group": lambda self, i: (None, None, m.group(1))[i]})()), body)
    heads = re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', body)
    toc_html = ""
    if len(heads) >= 4:
        toc_html = '<nav class="toc" aria-label="Contenido"><p class="eyebrow">En esta guía</p><ol>' + "".join(
            f'<li><a href="#{i}">{re.sub(r"<[^>]+>", "", t)}</a></li>' for i, t in heads) + "</ol></nav>"
    ld = [
        {"@context": "https://schema.org", "@type": "Article", "headline": h1, "description": meta["desc"],
         "datePublished": meta["date"], "dateModified": meta.get("updated", meta["date"]), "inLanguage": "es-BO",
         "mainEntityOfPage": SITE + meta["path"], "wordCount": meta.get("_words", 0),
         "author": {"@type": "Organization", "name": "Mezzita", "url": SITE},
         "publisher": {"@type": "Organization", "name": "Mezzita", "url": SITE,
                       "logo": {"@type": "ImageObject", "url": SITE + "/assets/icon-512.png"}},
         "about": label, "keywords": ", ".join(meta.get("tags", []))},
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Blog", "item": SITE + "/blog/"},
            {"@type": "ListItem", "position": 2, "name": label, "item": SITE + f"/blog/{r}/"},
            {"@type": "ListItem", "position": 3, "name": h1, "item": SITE + meta["path"]}]},
    ]
    if faq:
        ld.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q["q"], "acceptedAnswer": {"@type": "Answer", "text": q["a"]}} for q in faq]})
    meta["head"] = "".join(jsonld(o) for o in ld)
    meta["og_type"] = "article"
    tags = "".join(f'<span class="pill">{esc(t)}</span>' for t in meta.get("tags", []))
    html = (f'<article class="article"><div class="wrap narrow">'
            f'<p class="meta"><a href="/blog/">Blog</a> · <a href="/blog/{r}/">{esc(label)}</a> · {fecha(meta["date"])} · {meta["read"]} min de lectura</p>'
            f'<h1>{esc(h1)}</h1><p class="lede" style="margin-bottom:1.6rem">{esc(meta.get("lede") or meta["desc"])}</p>'
            f'<div class="tags">{tags}</div>{toc_html}<div class="prose">{body}</div>{faq_html}{src_html}'
            f'<p class="author"><span class="av-org">{MARK}</span><span><b>Equipo Mezzita</b><br>Ingeniería de Levisoft, más de diez años construyendo sitios y sistemas para empresas de México, Estados Unidos y Latinoamérica. Ahora, para negocios de Bolivia.</span></p>'
            f'{cta_html}{rel_html}</div></article>')
    return html


def render_blog_index(posts):
    tabs = '<a class="pill" href="/blog/" aria-current="page">Todo</a>' + "".join(
        f'<a class="pill" href="/blog/{k}/">{esc(v[0])}</a>' for k, v in RUBROS.items() if any(p["rubro"] == k for p in posts))
    cards = "".join(post_card(p) for p in posts)
    body = (f'<section class="page-head" style="padding-bottom:1rem"><div class="wrap"><div class="hero-copy" style="max-width:52rem">'
            f'<p class="eyebrow">Blog · {len(posts)} guías</p><h1>Guías para que te encuentren y te <span class="sticker">compren.</span></h1>'
            f'<p class="lede">Lo que hacemos para nuestros clientes en Bolivia, explicado paso a paso para que puedas hacerlo tú. Por rubro, con datos locales y fuentes.</p></div>'
            f'<nav class="rubro-tabs" aria-label="Rubros">{tabs}</nav></div></section>'
            f'<section class="sec" style="padding-top:1.5rem"><div class="wrap"><div class="pgrid">{cards}</div>'
            f'<aside class="post-cta"><p class="eyebrow">Herramienta gratis</p><h2 style="font-size:var(--step-2)">¿Cómo está tu ficha de Google hoy? Revísala en 2 minutos.</h2>'
            f'<div class="cta-row"><a class="btn btn-primary" href="/diagnostico/">Hacer mi radiografía</a></div></aside></div></section>')
    meta = {"title": "Blog · Guías para negocios en Bolivia | Mezzita", "desc": "Guías prácticas para que tu restaurante, pizzería, heladería o bar en Bolivia aparezca en Google Maps, cobre por QR y venda por WhatsApp sin comisión de apps. Para restaurantes, pizzerías, heladerías, bares y cafés.", "path": "/blog/", "nav": "blog"}
    return meta, body


def render_rubro_index(rubro, posts):
    label, demo_key, cta_label, cta_href = RUBROS[rubro]
    mine = [p for p in posts if p["rubro"] == rubro]
    tabs = '<a class="pill" href="/blog/">Todo</a>' + "".join(
        f'<a class="pill" href="/blog/{k}/"{" aria-current=\"page\"" if k == rubro else ""}>{esc(v[0])}</a>' for k, v in RUBROS.items() if any(p["rubro"] == k for p in posts))
    body = (f'<section class="page-head" style="padding-bottom:1rem"><div class="wrap"><div class="hero-copy" style="max-width:52rem">'
            f'<p class="eyebrow">Blog · {label}</p><h1>{esc(label)}: guías para Bolivia.</h1>'
            f'<p class="lede">{len(mine)} guías escritas para dueños de {label.lower()} en Bolivia: cómo aparecer en Google, qué debe tener tu web y cómo vender por WhatsApp sin perder margen.</p></div>'
            f'<nav class="rubro-tabs" aria-label="Rubros">{tabs}</nav></div></section>'
            f'<section class="sec" style="padding-top:1.5rem"><div class="wrap"><div class="pgrid">{"".join(post_card(p) for p in mine)}</div>'
            f'<aside class="post-cta night-card"><div><p class="eyebrow">{esc(cta_label)}</p><h2>Esto, hecho para tu negocio, en 7 días hábiles.</h2></div>'
            f'<div class="cta-row"><a class="btn btn-sun" href="{cta_href}">{"Probar la demo" if demo_key else "Revisar mi ficha gratis"}</a><a class="link-dark" href="/planes/">Ver precios</a></div></aside></div></section>')
    meta = {"title": f"Guías para {label.lower()} en Bolivia | Blog Mezzita", "desc": f"Guías prácticas para {label.lower()} en Bolivia: Google Maps, página web, WhatsApp, cobros por QR y reseñas. Con datos locales y fuentes.", "path": f"/blog/{rubro}/", "nav": "blog",
            "head": jsonld({"@context": "https://schema.org", "@type": "CollectionPage", "name": f"Guías para {label.lower()} en Bolivia", "url": SITE + f"/blog/{rubro}/", "inLanguage": "es-BO"})}
    return meta, body


def cta_final(path):
    """Tarjeta de cierre de las páginas generadas: el botón principal (mensaje con la fuente de la página) y la línea de «hoy»."""
    return (f'<section class="sec"><div class="wrap"><div class="cta-card">'
            f'<span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>'
            f'<div style="display:grid;gap:1rem"><p class="eyebrow">0 % de comisión · Nosotros lo configuramos</p>'
            f'<h2>Todo esto, listo en tu local con <span class="sticker">nuestro equipo.</span></h2>'
            f'<p class="lede">Mándanos tu carta, tus redes y los datos de tu local. Nuestro equipo de expertos te arma tu menú y te lo muestra, gratis por 12 meses desde que lo activas. '
            f'Si quieres un plan, lo configuramos: listo en 7 días hábiles, normalmente en 72 horas hábiles o menos. Desde {PRECIOS["plan_arranca"]} Bs al mes y 0 % de comisión.</p></div>'
            f'<div class="cta-row" style="justify-content:flex-end"><a class="btn btn-primary btn-lg" data-wa="{esc(wa_oferta(path))}" href="https://wa.me/59162506518">{CTA_OFERTA}</a>'
            f'<a class="link" href="/demo/">o prueba la demo primero</a></div>'
            f'<p class="cta-sub"><span class="ok">✓</span>{CTA_CONFIANZA}</p>{{{{include:hoy}}}}</div></div></section>')


def render_tutoriales_hub():
    """/tutoriales/ (§3.6): los tutoriales publicados, por capa en el orden del dueño. Una capa sin ninguno no sale."""
    grupos = []
    for key, href, nombre, _ in CAPAS:
        mios = [t for t in TUTO_PUB if t["capa"] == key]
        if not mios:
            continue
        ver = f'<a class="link" href="{href}">Ver la capa completa →</a>' if href in BUILT else ""
        cards = "".join(f"<li>{tuto_card(t['slug'], con_capa=False)}</li>" for t in mios)
        grupos.append(f'<section class="sec-tight" id="{key}"><div class="wrap"><div class="sec-head row"><h2>{esc(nombre)}</h2>{ver}</div>'
                      f'<ul class="tuto-grid">{cards}</ul></div></section>')
    pedir = esc("Hola, vengo de mezzita.com (tutoriales). Quiero ver un tutorial de: ___")
    body = (f'<section class="page-head" style="padding-bottom:0"><div class="wrap"><div class="hero-copy" style="max-width:52rem">'
            f'<p class="eyebrow">Tutoriales</p><h1>Cómo se usa Mezzita, en videos de un <span class="sticker">minuto.</span></h1>'
            f'<p class="lede">Para ti y para tu equipo. Cada video responde una pregunta: qué tocas y qué pasa después. Grabados en nuestro local de ejemplo.</p>'
            f'</div></div></section>{"".join(grupos)}'
            f'<section class="sec-tight"><div class="wrap"><div class="tuto-band"><p><b>¿Falta un tutorial?</b> Escríbenos y lo grabamos.</p>'
            f'<a class="link" data-wa="{pedir}" href="https://wa.me/59162506518">Pedir un tutorial por WhatsApp</a></div></div></section>'
            + cta_final("/tutoriales/"))
    todos = len(TUTO_PUB) == len(TUTORIALES)  # la lista de temas solo cuando están todos (nada se anuncia antes de existir)
    desc = ("Videos cortos para tu equipo: cómo tomar un pedido, cobrar con QR, cerrar la caja, registrar una compra, contar el stock, atender pedidos de WhatsApp y cambiar tu carta."
            if todos else "Videos cortos para ti y tu equipo: qué tocas en tu panel de Mezzita y qué pasa después. Grabados en nuestro local de ejemplo.")
    meta = {"title": "Tutoriales de Mezzita: cómo usar tu panel, paso a paso", "desc": desc, "path": "/tutoriales/", "nav": "tutoriales",
            "css": ["capas.css"], "head": jsonld({"@context": "https://schema.org", "@type": "CollectionPage", "name": "Tutoriales de Mezzita",
                                                  "url": SITE + "/tutoriales/", "inLanguage": "es-BO"})}
    return meta, body


def render_tutorial(t, prev, sig):
    """/tutoriales/<slug>/ (§3.6): video vertical (sin autoplay, preload none), pasos, qué pasa después.
    Los subtítulos ya vienen dentro del video; el .vtt queda para el botón CC, apagado, para no mostrarlos dos veces."""
    slug, (capa_href, capa_nombre) = t["slug"], CAPA[t["capa"]]
    w, h = webp_size(os.path.join(TUTO_ASSETS, f"{slug}.webp"))
    video = t["video"] if t["video"].startswith("https://") else SITE + BASE + t["video"]
    src = t["video"]  # el <source> va relativo a la raíz: un preview de Pages reproduce su propio build; absoluto solo en el JSON-LD
    capa_link = f'<a href="{capa_href}">{esc(capa_nombre)}</a>' if capa_href in BUILT else esc(capa_nombre)
    ver = f'<a class="link" href="{capa_href}">Ver {esc(capa_nombre[0].lower() + capa_nombre[1:])} →</a>' if capa_href in BUILT else ""
    pasos = "".join(f"<li>{esc(p)}</li>" for p in t["pasos"])
    nav = "".join(f'<a class="tuto-{k}" href="/tutoriales/{x["slug"]}/"><span class="eyebrow">{lab}</span>{esc(x["titulo"])}</a>'
                  for k, lab, x in (("prev", "← Anterior", prev), ("next", "Siguiente →", sig)) if x)
    prevnext = f'<nav class="tuto-prevnext" aria-label="Más tutoriales">{nav}</nav>' if nav else ""
    body = (f'<section class="page-head"><div class="wrap">'
            f'<nav class="crumbs" aria-label="Ruta"><a href="/tutoriales/">Tutoriales</a> · {capa_link}</nav>'
            f'<div class="tuto-layout"><div class="tuto-head hero-copy"><h1>{esc(t["titulo"])}</h1><p class="lede">{esc(t["pregunta"])}</p></div>'
            f'<figure class="tuto-player"><video controls playsinline preload="none" width="{w}" height="{h}" poster="/assets/tutoriales/{slug}.webp">'
            f'<source src="{esc(src)}" type="video/mp4"><track kind="captions" src="/assets/tutoriales/{slug}.vtt" srclang="es" label="Español">'
            f'</video></figure>'
            f'<div class="tuto-body"><h2>Paso a paso</h2><ol class="steps-n">{pasos}</ol>'
            f'<h2>Lo que pasa después</h2><p>{esc(t["despues"])}</p>'
            f'<p class="fine">Grabado en nuestro local de ejemplo, con datos de ejemplo.</p>{ver}</div></div>'
            f'{prevnext}</div></section>'
            + cta_final(f"/tutoriales/{slug}/"))
    desc = f'{t["pregunta"]} {t["despues"]}'
    ld = {"@context": "https://schema.org", "@type": "VideoObject", "name": t["titulo"], "description": desc,
          "thumbnailUrl": f"{SITE}{BASE}/assets/tutoriales/{slug}.webp", "uploadDate": t["fecha"],
          "duration": f"PT{t['duracion_s'] // 60}M{t['duracion_s'] % 60}S", "contentUrl": video, "inLanguage": "es-BO",
          "publisher": {"@id": SITE + "/#org"}}
    meta = {"title": f"{t['titulo']} · Tutoriales de Mezzita", "desc": desc, "path": f"/tutoriales/{slug}/", "nav": "tutoriales",
            "css": ["capas.css"], "date": t["fecha"], "head": jsonld(ld)}
    return meta, body


ALIAS = [("/ayuda", "/tutoriales/"), ("/videos", "/tutoriales/"), ("/tutorial", "/tutoriales/"), ("/asistente", "/whatsapp/"),
         ("/menu", "/menu-web/"), ("/inventario", "/caja/"), ("/pos", "/caja/")]


def tutoriales_json():
    """dist/tutoriales.json (§5.6): los publicados, para la ayuda del panel y el asistente del equipo. Lista vacía si no hay."""
    out = []
    for t in TUTO_PUB:
        video = t["video"] if t["video"].startswith("https://") else SITE + BASE + t["video"]
        out.append({"slug": t["slug"], "titulo": t["titulo"], "pregunta": t["pregunta"], "capa": t["capa"], "roles": t["roles"],
                    "pantalla": t["pantalla"], "palabras": t["palabras"], "pasos": t["pasos"], "url": f"{SITE}{BASE}/tutoriales/{t['slug']}/",
                    "video": video, "poster": f"{SITE}{BASE}/assets/tutoriales/{t['slug']}.webp", "duracion_s": t["duracion_s"]})
    return json.dumps({"generado": datetime.date.today().isoformat(), "tutoriales": out}, ensure_ascii=False, indent=1) + "\n"


def read_pages():
    pages = []
    for name in sorted(os.listdir(SRC)):
        if not name.endswith(".html"):
            continue
        raw = open(os.path.join(SRC, name), encoding="utf8").read()
        m = re.match(r"\s*<!--(\{.*?\})-->\s*", raw, re.S)
        if not m:
            sys.exit(f"{name}: falta el comentario de metadatos")
        meta = json.loads(precios(m.group(1)))
        pages.append((meta, include(raw[m.end():])))
    return pages


def out_file(path):
    return "404.html" if path == "/404.html" else path.strip("/") + ("/" if path != "/" else "") + "index.html"


def relativize(html, page_path):
    """Convierte enlaces /x/ en rutas relativas a archivos para la vista previa."""
    depth = 0 if page_path in ("/", "/404.html") else page_path.strip("/").count("/") + 1
    up = "../" * depth

    def fix(m):
        attr, url = m.group(1), m.group(2)
        if url.startswith("//") or not url.startswith("/"):
            return m.group(0)
        path, _, rest = url.partition("?")
        path, _, frag = path.partition("#")
        target = path.lstrip("/")
        if target == "" or target.endswith("/"):
            target += "index.html"
        new = up + target + (("?" + rest) if rest else "") + (("#" + frag) if frag else "")
        return f'{attr}="{new}"'
    return re.sub(r'(href|src)="([^"]*)"', fix, html)


def build():
    pages = read_pages()
    raw_posts = read_posts()
    if raw_posts:
        metas = [m for m, _ in raw_posts]
        pages = [p for p in pages if p[0]["path"] != "/blog/"]
        pages.append(render_blog_index(metas))
        for r in RUBROS:
            if any(m["rubro"] == r for m in metas):
                pages.append(render_rubro_index(r, metas))
        for m, b in raw_posts:
            pages.append((m, include(render_post(m, b, metas))))
    BUILT.update(m["path"] for m, _ in pages)
    if TUTO_PUB:  # el hub y una página por tutorial publicado; con cero publicados no se arma nada
        gen = [render_tutoriales_hub()] + [render_tutorial(t, TUTO_PUB[i - 1] if i else None, TUTO_PUB[i + 1] if i + 1 < len(TUTO_PUB) else None)
                                           for i, t in enumerate(TUTO_PUB)]
        pages += [(m, include(b)) for m, b in gen]
        BUILT.update(m["path"] for m, _ in gen)
    rutas = [m["path"] for m, _ in pages]
    if len(rutas) != len(set(rutas)):
        sys.exit("dos páginas con la misma ruta: " + ", ".join(sorted({r for r in rutas if rutas.count(r) > 1})))
    for target in ("dist", "preview"):
        d = os.path.join(ROOT, target)
        shutil.rmtree(d, ignore_errors=True)
        shutil.copytree(ASSETS, os.path.join(d, "assets"))
        if target == "dist" and BASE:
            mf = os.path.join(d, "assets", "site.webmanifest")
            txt = open(mf, encoding="utf8").read()
            open(mf, "w", encoding="utf8").write(txt.replace('"/assets/', f'"{BASE}/assets/').replace('"start_url":"/"', f'"start_url":"{BASE}/"'))
        for meta, body in pages:
            body = re.sub(r"<table(?![^>]*class=\"nowrap\")", '<div class="tscroll"><table', body).replace("</table>", "</table></div>")
            html = layout(meta, body)
            if target == "dist" and BASE:
                html = re.sub(r'(href|src|content)="/(?!/)', lambda m: f'{m.group(1)}="{BASE}/', html)
                html = re.sub(r'url\(/(?!/)', f'url({BASE}/', html)
                html = html.replace(f'{SITE}{BASE}{BASE}/', f'{SITE}{BASE}/')
            if target == "preview":
                html = relativize(html, meta["path"])
                if meta["path"] == "/":
                    # la página principal de la vista previa se publica sin esqueleto propio
                    html = re.sub(r'<!doctype html>|</?html[^>]*>|</?head>|</?body>|<meta charset="utf-8">|<meta name="viewport"[^>]*>', "", html)
            f = os.path.join(d, out_file(meta["path"]))
            os.makedirs(os.path.dirname(f), exist_ok=True)
            open(f, "w", encoding="utf8").write(html)
    today = datetime.date.today().isoformat()
    lastmod = lambda m: min(m.get("updated", m.get("date", today)), today)  # nunca una fecha futura
    urls = "".join(f"<url><loc>{SITE}{BASE}{m['path']}</loc><lastmod>{lastmod(m)}</lastmod></url>" for m, _ in pages if not m.get("noindex"))
    open(os.path.join(ROOT, "dist", "sitemap.xml"), "w").write(
        f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>')
    # alias del rediseño: cada uno sale solo cuando su página existe (guarda)
    alias = "".join(f"{a} {b} 301\n{a}/ {b} 301\n" for a, b in ALIAS if b in BUILT)
    open(os.path.join(ROOT, "dist", "_redirects"), "w").write("/experiencia / 301\n/experiencia/ / 301\n/casos / 301\n/casos/ / 301\n/servicios /funciones/ 301\n/servicios/ /funciones/ 301\n/blog/restaurantes/comision-pedidosya-yango-bolivia-cuanto-pagas /blog/restaurantes/comision-apps-delivery-bolivia-cuanto-pagas/ 301\n/blog/restaurantes/comision-pedidosya-yango-bolivia-cuanto-pagas/ /blog/restaurantes/comision-apps-delivery-bolivia-cuanto-pagas/ 301\n" + alias)  # Cloudflare Pages
    open(os.path.join(ROOT, "dist", "robots.txt"), "w").write(f"User-agent: *\nAllow: /\nSitemap: {SITE}{BASE}/sitemap.xml\n")
    open(os.path.join(ROOT, "dist", "llms.txt"), "w", encoding="utf8").write(llms_txt(pages))
    open(os.path.join(ROOT, "dist", "agente.json"), "w", encoding="utf8").write(agente_json(pages, [m for m, _ in raw_posts]))
    open(os.path.join(ROOT, "dist", "tutoriales.json"), "w", encoding="utf8").write(tutoriales_json())
    # el commit que está en vivo: Cloudflare Pages define CF_PAGES_COMMIT_SHA; en local, «local»
    open(os.path.join(ROOT, "dist", "version.txt"), "w").write((os.environ.get("CF_PAGES_COMMIT_SHA") or "local") + "\n")
    revisar_sitio()
    print("ok:", ", ".join(m["path"] for m, _ in pages))


def llms_txt(pages):
    """Resumen para buscadores y asistentes de IA (formato llmstxt.org)."""
    main = [m for m, _ in pages if not m.get("noindex") and not m["path"].startswith("/blog/") and m["path"] != "/404.html"]
    posts = [m for m, _ in pages if m["path"].startswith("/blog/") and m.get("rubro")]
    line = lambda m: f"- [{m['title'].split(' · ')[0].split(' | ')[0]}]({SITE}{m['path']}): {m['desc']}"
    out = ["# Mezzita", "",
           "> Mezzita instala en negocios de comida de Bolivia un menú web propio donde el cliente pide y paga desde su celular: QR por mesa, delivery y recojo, cobro con el QR del banco del propio local, 0 % de comisión, y Panel de pedidos y caja. Es el equipo detrás de Levisoft, con diez años construyendo sitios y sistemas.", "",
           "## Producto y precio", "",
           f"- Producto: Pedidos con QR, para pizzerías, heladerías, restaurantes, bares, cafés y franquicias en Bolivia. Tres planes al mes: Arranca {PRECIOS['plan_arranca']} Bs, Crece {PRECIOS['plan_crece']} Bs (QR por mesa, plano de mesas, reservas e inventario por receta) y Escala {PRECIOS['plan_escala']} Bs ({PRECIOS['escala_locales']} sucursales incluidas y {PRECIOS['escala_extra']} Bs al mes por cada sucursal extra, factura electrónica al costo, gerente de cuenta)." + (f" Para discotecas y eventos, Plan Noche: {PRECIOS['plan_nightlife']} Bs al mes (eventos y entradas, relacionadores, puerta con carnet y lista de veto, manillas con saldo; las manillas físicas se cobran aparte, por unidad)." if EVENTOS else ""),
           "- Menú digital gratis por 12 meses desde que el local lo activa, sin instalación ni mensualidad: el menú en su propia dirección (tulocal.mezzita.com), pedidos que llegan al WhatsApp del propio local, pantalla «Estoy en el local» para mostrar el pedido al mesero, tarjeta QR para las mesas (PDF), un cambio de carta al mes hecho por el equipo y una mención pequeña de Mezzita al pie. Después de los 12 meses el menú sigue en línea y se puede leer; los pedidos por WhatsApp y «Estoy en el local» se pausan, y vuelve el aviso de vista previa, hasta que el local elige un plan, con aviso 30 y 7 días antes. Los planes pagados suman pedidos directo a caja y pantalla de cocina, revisión del pago con QR en caja, asistente con IA en WhatsApp, inventario por receta (desde Crece), cambios de precios desde el panel y dominio .com propio (con el contrato de 12 meses).",
           f"- Instalación: {PRECIOS['install']} Bs, igual en todos los planes. Precios con IVA incluido.",
           "- Comisión: 0 % siempre, en la mesa, en el mostrador, para llevar y a domicilio. El cliente paga con el QR del banco del local o en efectivo; el dinero va directo a la cuenta del local y la caja confirma el pago en el panel.",
           f"- WhatsApp: tablero de chats y asistente con IA opcional que responde y arma pedidos; avisos de estado del pedido incluidos; saldo inicial de promociones de {PRECIOS['promo_arranca']} o {PRECIOS['promo_crece']} Bs (vence a los {PRECIOS['promo_days']} días) y recargas a {PRECIOS['wa_msg']} Bs por mensaje, solo a clientes que dieron permiso.",
           "- Permanencia: mes a mes con 30 días de aviso, o contrato de 12 meses con dominio .com e Instalación de vuelta (desde el mes 13, hasta 200 Bs por mes de descuento hasta cubrir la instalación).",
           "- Garantía: menú, QR y panel activos en 7 días hábiles o el primer mes es gratis.",
           "- No incluye: gestión de la ficha de Google Maps del negocio, repartidores ni impresora térmica.",
           "- Contacto: WhatsApp +591 62506518 y hola@mezzita.com. Redes: Instagram https://www.instagram.com/mezzita.bolivia/ y TikTok https://www.tiktok.com/@mezzita.bo.", "",
           "## Páginas", ""] + [line(m) for m in main] + ["", "## Guías para negocios de comida en Bolivia", ""] + [line(m) for m in posts]
    return "\n".join(out) + "\n"

# --- agente.json: datos públicos para el asistente de WhatsApp (ver README, «agente.json») ---
AGENTE_PAGINAS = ["/", "/planes/", "/funciones/", "/garantias/", "/empezar/", "/calculadora/", "/diagnostico/"]
# Páginas del rediseño (2026-12-17): cada una entra, en este orden, solo cuando está en el build (guarda), así cada
# merge intermedio deja un archivo válido. Las páginas de cada tutorial no entran: Sofía manda el hub.
AGENTE_PAGINAS_SI_EXISTEN = ["/whatsapp/", "/menu-web/", "/caja/", "/tutoriales/"]
# tope de caracteres por página; las demás van completas (la home es sobre todo gancho; de la radiografía basta la
# presentación, las 10 preguntas son para quien la hace; de la calculadora, su presentación)
AGENTE_TEXTO_MAX = {"/": 1500, "/diagnostico/": 320, "/calculadora/": 700, "/whatsapp/": 1400, "/menu-web/": 1200,
                    "/caja/": 1600, "/tutoriales/": 600}
AGENTE_TEXTO_DEFAULT = 12500
# /funciones/ pasa a 5.500 solo con /caja/ en el build (su versión de catálogo llega con /caja/; antes no se corta)
AGENTE_FUNCIONES_CON_CAJA = 5500
AGENTE_DESC_MAX = 200  # descripción de cada página del rediseño (la cuenta de bytes del plan supone este tope)
# tope del archivo; si lo pasan las guías, entran por turnos entre rubros hasta llenarlo (el límite de entrega es 60 KB)
AGENTE_MAX_BYTES = 55_000
# Términos que nunca pueden salir en este archivo público (minúsculas). «plan noche» solo con eventos_publico true.
PROHIBIDOS = ["pedidosya", "marca blanca"] + ([] if EVENTOS else ["plan noche"])
# Bancos y billeteras: nunca nombrados en el sitio ni en agente.json (el QR es el del banco del propio local). Palabras completas.
BANCOS = ["BCP", "BNB", "Banco Unión", "Banco Mercantil", "Banco Bisa", "Banco Económico", "Banco Ganadero", "Banco FIE",
          "Yape", "Zaz", "Altoke", "Tigo Money"]

def _re(terminos):
    return re.compile(r"(?<!\w)(?:" + "|".join(re.escape(t) for t in terminos) + r")(?!\w)", re.I)


RE_AGENTE, RE_SITIO = _re(PROHIBIDOS + BANCOS), _re(BANCOS)


def revisar_prohibidos(nombre, texto, rx=RE_AGENTE):
    m = rx.search(texto)
    if m:
        sys.exit(f"{nombre}: contiene el término prohibido «{m.group(0)}»: …{texto[max(0, m.start() - 60):m.end() + 60]!r}…")


def revisar_sitio():
    """Ninguna página, llms.txt ni agente.json de dist/ nombra un banco o billetera (los demás términos solo se vigilan en agente.json)."""
    base = os.path.join(ROOT, "dist")
    for dp, dn, fs in os.walk(base):
        if dp == base:
            dn[:] = [d for d in dn if d != "assets"]  # código y estilos del sitio, no contenido
        for f in fs:
            if f.endswith((".html", ".txt", ".json", ".xml")):
                path = os.path.join(dp, f)
                revisar_prohibidos(os.path.relpath(path, base), open(path, encoding="utf8", errors="ignore").read(), RE_SITIO)


def texto_plano(html):
    """HTML de una página → texto: sin scripts, estilos, iconos ni etiquetas; un bloque por línea."""
    html = re.sub(r"<(script|style|svg|template|noscript)\b.*?</\1>", " ", html, flags=re.S | re.I)
    html = re.sub(r"<!--.*?-->", " ", html, flags=re.S)
    # Las promociones viajan en «promociones» (con fechas); el bloque de /planes/ no entra al texto: se quedaría viejo hasta el próximo build.
    html = re.sub(r'<div class="promo-now"[^>]*>.*?</ul></div>', " ", html, flags=re.S)
    # «▶ Mira cómo se hace · 1:20» es un botón, no texto de la página: no gasta los caracteres que lee el asistente.
    html = re.sub(r'<a class="tuto-chip"[^>]*>.*?</a>', " ", html, flags=re.S)
    html = re.sub(r"<br\s*/?>|</(p|li|h[1-6]|div|section|summary|details|tr|ul|ol|table|figure|article)>", "\n", html, flags=re.I)
    lines = (re.sub(r"[ \t\r\f\v]+", " ", htmllib.unescape(l)).strip() for l in re.sub(r"<[^>]+>", " ", html).split("\n"))
    return "\n".join(l for l in lines if l)


def agente_json(pages, posts):
    """dist/agente.json: precios, textos de las páginas clave, demos por rubro y guías del blog; todo sale de las fuentes
    del sitio (precios.json, páginas, metadatos del blog). El build falla si algo no cuadra."""
    url = lambda path: f"{SITE}{BASE}{path}"
    built = {m["path"] for m, _ in pages}
    por_path = {m["path"]: (m, b) for m, b in pages}
    paginas = []
    for path in AGENTE_PAGINAS + [p for p in AGENTE_PAGINAS_SI_EXISTEN if p in por_path]:
        if path not in por_path:
            sys.exit(f"agente.json: la página clave {path} no está en el build")
        meta, body = por_path[path]
        txt = texto_plano(body)
        if not txt:
            sys.exit(f"agente.json: el texto de la página clave {path} quedó vacío")
        if path in AGENTE_PAGINAS_SI_EXISTEN and len(meta["desc"]) > AGENTE_DESC_MAX:
            sys.exit(f"agente.json: la descripción de {path} tiene {len(meta['desc'])} caracteres; el tope es {AGENTE_DESC_MAX}")
        tope = AGENTE_TEXTO_MAX.get(path, AGENTE_TEXTO_DEFAULT)
        if path == "/funciones/" and "/caja/" in por_path:
            tope = AGENTE_FUNCIONES_CON_CAJA
        if len(txt) > tope:
            txt = txt[:tope].rsplit(None, 1)[0] + " […]"  # corta en el último espacio o salto de línea
        paginas.append({"url": url(path), "titulo": meta["title"].split(" · ")[0].split(" | ")[0], "descripcion": meta["desc"], "texto": txt})
    # Demos: los rubros que ofrece la página /demo/ (con eventos_publico false no sale discoteca ni eventos).
    # &abrir=1 arma el demo del rubro al toque, sin pasos (mapping.js quickOpen); discoteca y eventos siguen por los pasos.
    rubros = re.findall(r'data-key="rubro" data-val="([a-z]+)"', por_path["/demo/"][1])
    demo = {r: url(f"/demo/?rubro={r}" + ("" if r in ("discoteca", "eventos") else "&abrir=1")) for r in rubros}
    guias = [{"rubro": m["rubro"], "titulo": m["title"].split(" · ")[0].split(" | ")[0], "url": url(m["path"]), "descripcion": m["desc"]}
             for m in posts if m.get("rubro")]
    PROMOS_AGENTE = [{k: v for k, v in p.items()} for p in PROMOS]  # solo las vigentes hoy
    publicos = {k: v for k, v in PRECIOS.items() if k not in ("_nota", "eventos_publico", "promociones") and (EVENTOS or k != "plan_nightlife")}
    data = {"generado": datetime.date.today().isoformat(), "precios": publicos, "paginas": paginas, "demo": demo, "guias": [], "promociones": PROMOS_AGENTE}
    dump = lambda: json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
    base = len(dump().encode("utf8"))
    if base > AGENTE_MAX_BYTES:
        sys.exit(f"agente.json: sin guías ya pesa {base} bytes y el tope es {AGENTE_MAX_BYTES}; recorta el texto de las páginas")
    # Guías por turnos: una de cada rubro por vuelta (dentro de cada rubro, la más nueva primero) hasta llenar el tope,
    # restaurantes primero en cada vuelta. Así ningún rubro se queda sin guías porque sus posts son más viejos (con «las
    # más nuevas primero» en general, restaurantes quedó en 0 de 15). En el archivo van de la más nueva a la más vieja.
    por_rubro = {}
    for g in guias:  # posts ya vienen del más nuevo al más viejo (read_posts)
        por_rubro.setdefault(g["rubro"], []).append(g)
    orden, lleno = sorted(por_rubro, key=lambda r: (r != "restaurantes", r)), False
    for i in range(max((len(v) for v in por_rubro.values()), default=0)):
        for r in orden:
            if i < len(por_rubro[r]):
                data["guias"].append(por_rubro[r][i])
                if len(dump().encode("utf8")) > AGENTE_MAX_BYTES:
                    data["guias"].pop()
                    lleno = True
                    break
        if lleno:
            break
    puestas = {id(g) for g in data["guias"]}
    data["guias"] = [g for g in guias if id(g) in puestas]
    cuenta = {r: sum(g["rubro"] == r for g in data["guias"]) for r in orden}
    if any(n == 0 for n in cuenta.values()):
        sys.exit(f"agente.json: con el tope de {AGENTE_MAX_BYTES} bytes algún rubro se queda sin guías ({cuenta}); recorta el texto de las páginas")
    if len(data["guias"]) < len(guias):
        print(f"AVISO agente.json: tope de {AGENTE_MAX_BYTES} bytes; entran {len(data['guias'])} de {len(guias)} guías, por turnos: "
              + ", ".join(f"{r} {cuenta[r]}/{len(por_rubro[r])}" for r in orden) + ".")
    out = dump()
    revisar_prohibidos("agente.json", out)
    prefijo = SITE + BASE
    for u in set(re.findall(r"https?://(?:www\.)?mezzita\.com[^\s\"'<>)\]]*", out)) | {x["url"] for x in paginas + guias} | set(demo.values()):
        path = re.split(r"[?#]", u[len(prefijo):] if u.startswith(prefijo) else re.sub(r"^https?://(?:www\.)?mezzita\.com", "", u))[0] or "/"
        if path not in built:
            sys.exit(f"agente.json: la URL {u} no es una página del build")
    return out


if __name__ == "__main__":
    build()
