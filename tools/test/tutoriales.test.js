// Tutoriales y piezas del rediseño (2026-12-17): el manifiesto, y lo que el build arma cuando las páginas existen.
// La última prueba copia el sitio a una carpeta temporal, le agrega páginas de capa de prueba y tres tutoriales
// publicados, y construye ahí: así se prueba hoy lo que las otras ramas van a encender.
// Uso: node --test 'tools/test/*.test.js'   (MZ_KEEP_FIXTURE=1 deja la carpeta temporal para mirarla)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '../..');
const MANIFEST = path.join(ROOT, 'src/_data/tutoriales.json');
const tutoriales = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).tutoriales;
const CAPAS = ['whatsapp', 'menu-web', 'caja'];
const ROLES = ['owner', 'admin', 'cashier', 'waiter', 'kitchen', 'bar'];
const DIST = path.join(ROOT, 'dist');
const noDist = !fs.existsSync(path.join(DIST, 'agente.json')) && 'run build.py first';

// build.py necesita Python 3.12 (f-strings anidados)
function python() {
  for (const p of [process.env.PYTHON, 'python3.12', '/opt/homebrew/bin/python3.12', 'python3'].filter(Boolean)) {
    const r = spawnSync(p, ['-c', 'import sys; print(sys.version_info >= (3, 12))'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim() === 'True') return p;
  }
  return null;
}
const PY = python();

test('manifest: the eight tutorials of batch 1, in order, with every field the pages and the app read', () => {
  assert.deepEqual(tutoriales.map((t) => t.slug), [
    'tomar-un-pedido', 'cobrar-con-qr', 'cerrar-la-caja', 'registrar-una-compra',
    'contar-el-stock', 'pedido-por-whatsapp', 'pedir-desde-el-menu-web', 'editar-la-carta']);
  for (const t of tutoriales) {
    assert.match(t.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    for (const k of ['titulo', 'pregunta', 'despues']) assert.ok(typeof t[k] === 'string' && t[k].trim(), `${t.slug}.${k}`);
    assert.ok(t.pregunta.startsWith('¿') && t.pregunta.endsWith('?'), `${t.slug}: la pregunta va entre ¿?`);
    assert.ok(CAPAS.includes(t.capa), `${t.slug}.capa`);
    assert.ok(t.roles.length && t.roles.every((r) => ROLES.includes(r)), `${t.slug}.roles`);
    assert.match(t.pantalla, /^\/[a-z]/, `${t.slug}.pantalla`);
    assert.ok(t.palabras.length >= 5 && t.pasos.length >= 4, `${t.slug}: palabras y pasos`);
    assert.equal(typeof t.publicado, 'boolean');
    for (const p of t.pasos) assert.doesNotMatch(p, /autom[aá]tic|imprim|Sof[ií]a|Ricardo/i, `${t.slug}: «${p}»`);
    if (t.publicado) {
      // §5.1: 60 a 120 s; póster ≤ 60 KB; subtítulos al lado
      assert.ok(Number.isInteger(t.duracion_s) && t.duracion_s >= 60 && t.duracion_s <= 120, `${t.slug}.duracion_s`);
      assert.match(t.fecha, /^\d{4}-\d{2}-\d{2}$/);
      assert.match(t.video, /^(https:\/\/[a-z0-9.-]+|\/assets\/tutoriales)\/\S+\.mp4$/);
      const poster = path.join(ROOT, 'assets/tutoriales', t.slug + '.webp');
      assert.ok(fs.existsSync(poster) && fs.statSync(poster).size <= 60 * 1024, `${t.slug}: póster ≤ 60 KB`);
      assert.match(fs.readFileSync(path.join(ROOT, 'assets/tutoriales', t.slug + '.vtt'), 'utf8'), /^WEBVTT/);
    }
  }
});

test('dist: tutoriales.json lists exactly the published tutorials; no hub, no «Tutoriales» link and no alias while there are none', { skip: noDist }, () => {
  const pub = tutoriales.filter((t) => t.publicado);
  const out = JSON.parse(fs.readFileSync(path.join(DIST, 'tutoriales.json'), 'utf8'));
  assert.deepEqual(out.tutoriales.map((t) => t.slug), pub.map((t) => t.slug));
  const hub = fs.existsSync(path.join(DIST, 'tutoriales/index.html'));
  assert.equal(hub, pub.length > 0);
  const redirects = fs.readFileSync(path.join(DIST, '_redirects'), 'utf8');
  assert.equal(/^\/ayuda /m.test(redirects), pub.length > 0);
  const home = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  assert.equal(/<a [^>]*href="\/tutoriales\/"/.test(home), pub.length > 0);
  assert.match(fs.readFileSync(path.join(DIST, 'version.txt'), 'utf8'), /^(local|[0-9a-f]{7,40})\n$/);
});

// --- fixture: el sitio con las tres páginas de capa y tres tutoriales publicados ---
const WEBP_720x1280 = 'UklGRk4AAABXRUJQVlA4TEEAAAAvz8I/AQdQikoUo/8BBW3bMOUPvzuO6H+G//znP//5z3/+85///Oc///nPf/7zn//85z//+c9//vOf//znP/+rAQA=';
const PUBLICADOS = ['tomar-un-pedido', 'cobrar-con-qr', 'pedido-por-whatsapp']; // dos capas; «menú web» queda sin ninguno
const relleno = (n) => Array.from({ length: n }, (_, i) => `Frase de prueba número ${i + 1} para llenar el texto de la página.`).join(' ');
const stub = (file, meta, body) => [file, `<!--${JSON.stringify(meta)}-->\n${body}\n`];
const STUBS = [
  stub('20-whatsapp.html', { title: 'Tu asistente de WhatsApp con IA · Mezzita', desc: 'Página de prueba de la capa 1.', path: '/whatsapp/', nav: '', css: ['capas.css'] },
    '<section class="page-head"><div class="wrap capa-hero"><div class="hero-copy"><p class="eyebrow">Capa 1 · Tu asistente de WhatsApp</p><h1>Prueba</h1>'
    + '<p class="lede">Lede de prueba.</p>{{tutorial:pedido-por-whatsapp}}{{tutorial:editar-la-carta}}{{include:riesgos}}</div>'
    + '<div class="capa-hero-visual">{{captura:prueba-chat|Chat de ejemplo|phone}}</div></div></section>'
    + `<section class="sec"><div class="wrap"><p>${relleno(80)}</p><div class="tuto-grid">{{tutorial-card:pedido-por-whatsapp}}{{tutorial-card:editar-la-carta}}</div>{{tutoriales-link}}</div></section>`),
  stub('21-menu-web.html', { title: 'Tu menú web con pedidos y QR de mesa · Mezzita', desc: 'Página de prueba de la capa 2.', path: '/menu-web/', nav: '', css: ['capas.css'] },
    `<section class="page-head"><div class="wrap"><h1>Prueba</h1><p>${relleno(80)}</p>{{tutoriales-link|Ver los tutoriales}}</div></section>`),
  stub('22-caja.html', { title: 'Tu caja e inventario · Mezzita', desc: 'Página de prueba de la capa 3.', path: '/caja/', nav: '', css: ['capas.css'] },
    `<section class="page-head"><div class="wrap"><h1>Prueba</h1><p>${relleno(80)}</p>{{captura:prueba-chat|Plano|tablet}}</div></section>`),
];

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mz-l0-'));
  fs.copyFileSync(path.join(ROOT, 'build.py'), path.join(dir, 'build.py'));
  fs.cpSync(path.join(ROOT, 'src'), path.join(dir, 'src'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'assets'), path.join(dir, 'assets'), { recursive: true });
  for (const [f, raw] of STUBS) fs.writeFileSync(path.join(dir, 'src', f), raw);
  const webp = Buffer.from(WEBP_720x1280, 'base64');
  fs.mkdirSync(path.join(dir, 'assets/app'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'assets/app/prueba-chat.webp'), webp);
  fs.mkdirSync(path.join(dir, 'assets/tutoriales'), { recursive: true });
  const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  for (const t of m.tutoriales) {
    // the fixture decides what is published, whatever the real manifest says today
    if (!PUBLICADOS.includes(t.slug)) { Object.assign(t, { publicado: false, video: null, duracion_s: null, fecha: null }); continue; }
    // one video is a file of the site itself (/assets/tutoriales/…), the others live elsewhere (https://…)
    const video = t.slug === 'tomar-un-pedido' ? `/assets/tutoriales/${t.slug}.mp4` : `https://videos.example.com/${t.slug}.mp4`;
    Object.assign(t, { publicado: true, video, duracion_s: 75, fecha: '2026-12-20' });
    fs.writeFileSync(path.join(dir, 'assets/tutoriales', t.slug + '.webp'), webp);
    fs.writeFileSync(path.join(dir, 'assets/tutoriales', t.slug + '.vtt'), 'WEBVTT\n\n00:00.000 --> 00:02.000\nPrueba\n');
  }
  fs.writeFileSync(path.join(dir, 'src/_data/tutoriales.json'), JSON.stringify(m, null, 1));
  return dir;
}
function build(dir, env = {}) {
  return spawnSync(PY, ['build.py'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CF_PAGES_COMMIT_SHA: '', CAPTURAS_PENDIENTES: '', ...env } });
}

test('fixture: with the three layer pages and three published tutorials, everything L0 guards turns on', { skip: !PY && 'needs python 3.12' }, (t) => {
  const dir = fixture();
  if (process.env.MZ_KEEP_FIXTURE) console.log('fixture:', dir);
  else t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = build(dir, { CF_PAGES_COMMIT_SHA: 'abc1234def' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const d = (f) => fs.readFileSync(path.join(dir, 'dist', f), 'utf8');

  // header y footer nuevos, con «Tutoriales»
  const planes = d('planes/index.html');
  assert.match(planes, /<div class="nav-dd" data-dd><a class="pill nav-dd-btn" href="\/whatsapp\/" data-dd-btn>Producto/);
  assert.match(planes, /<a class="pill" href="\/planes\/" aria-current="page">Precios<\/a>/);
  assert.match(planes, /<a class="pill" href="\/tutoriales\/">Tutoriales<\/a>/);
  assert.match(planes, /<h4>Producto<\/h4><a href="\/whatsapp\/">Tu asistente de WhatsApp<\/a><a href="\/menu-web\/">Tu menú web<\/a><a href="\/caja\/">Tu caja e inventario<\/a>/);
  assert.match(planes, /<h4>Aprende<\/h4><a href="\/tutoriales\/">Tutoriales<\/a>/);
  assert.match(d('blog/index.html'), /class="pill nav-dd-btn is-current" href="\/diagnostico\/"/, 'blog marca «Recursos»');

  // macros
  const wa = d('whatsapp/index.html');
  assert.match(wa, /<link rel="stylesheet" href="\/assets\/site.css"><link rel="stylesheet" href="\/assets\/capas.css">/);
  assert.match(wa, /<a class="tuto-chip" href="\/tutoriales\/pedido-por-whatsapp\/">.*Mira cómo se hace · 1:15<\/a>/);
  assert.doesNotMatch(wa, /editar-la-carta/, 'unpublished chip and card print nothing');
  assert.match(wa, /<figure class="shot shot-phone"><img src="\/assets\/app\/prueba-chat.webp" width="720" height="1280" loading="lazy" alt="Chat de ejemplo"><\/figure>/);
  assert.match(wa, /<a class="tuto-card" href="\/tutoriales\/pedido-por-whatsapp\/">/);
  assert.match(wa, /<a class="link" href="\/tutoriales\/">Ver todos los tutoriales →<\/a>/);
  assert.match(wa, /<ul class="riesgos"/);
  assert.match(d('menu-web/index.html'), /<a class="link" href="\/tutoriales\/">Ver los tutoriales<\/a>/);
  assert.match(d('caja/index.html'), /<figure class="shot shot-tablet">/);

  // hub: solo publicados, por capa en el orden del dueño; una capa sin tutoriales no sale
  const hub = d('tutoriales/index.html');
  const order = [...hub.matchAll(/href="\/tutoriales\/([a-z-]+)\/"/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(order)], ['pedido-por-whatsapp', 'tomar-un-pedido', 'cobrar-con-qr']);
  assert.match(hub, /id="whatsapp"/); assert.match(hub, /id="caja"/); assert.doesNotMatch(hub, /id="menu-web"/);
  assert.match(hub, /Quiero ver un tutorial de: ___/);
  assert.match(hub, /data-wa="Hola, vengo de mezzita.com \(tutoriales\). Quiero mi web gratis, sin compromiso. Mi local: ___"/);

  // página de un tutorial: video sin autoplay, preload none, JSON-LD VideoObject; el .vtt va apagado (el video ya trae sus subtítulos)
  const tp = d('tutoriales/cobrar-con-qr/index.html');
  assert.match(tp, /<video controls playsinline preload="none" width="720" height="1280" poster="\/assets\/tutoriales\/cobrar-con-qr.webp">/);
  assert.doesNotMatch(tp, /autoplay/);
  assert.match(tp, /<track kind="captions" src="\/assets\/tutoriales\/cobrar-con-qr.vtt" srclang="es" label="Español">/);
  assert.doesNotMatch(tp, /<track[^>]* default/, 'captions are burned in: the track stays off');
  assert.match(tp, /"@type": "VideoObject".*"duration": "PT1M15S".*"contentUrl": "https:\/\/videos.example.com\/cobrar-con-qr.mp4"/);
  const paso1 = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).tutoriales.find((x) => x.slug === 'cobrar-con-qr').pasos[0]; // the manifest's own words
  assert.ok(tp.includes(`<ol class="steps-n"><li>${paso1.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</li>`), 'first step of cobrar-con-qr');
  assert.match(tp, /Grabado en nuestro local de ejemplo, con datos de ejemplo./);
  assert.match(tp, /class="tuto-prev" href="\/tutoriales\/tomar-un-pedido\/"/);
  assert.match(tp, /vengo de mezzita.com \(tutoriales\)/);
  // a video of the site itself plays from the page's own build (a Pages preview too); JSON-LD keeps the absolute URL
  const tp1 = d('tutoriales/tomar-un-pedido/index.html');
  assert.match(tp1, /<source src="\/assets\/tutoriales\/tomar-un-pedido.mp4" type="video\/mp4">/);
  assert.match(tp1, /"contentUrl": "https:\/\/mezzita.com\/assets\/tutoriales\/tomar-un-pedido.mp4"/);

  // tutoriales.json (§5.6)
  const tj = JSON.parse(d('tutoriales.json'));
  assert.deepEqual(tj.tutoriales.map((x) => x.slug), PUBLICADOS);
  assert.deepEqual(Object.keys(tj.tutoriales[0]),
    ['slug', 'titulo', 'pregunta', 'capa', 'roles', 'pantalla', 'palabras', 'pasos', 'url', 'video', 'poster', 'duracion_s']);
  assert.equal(tj.tutoriales[0].url, 'https://mezzita.com/tutoriales/tomar-un-pedido/');
  assert.equal(tj.tutoriales[0].poster, 'https://mezzita.com/assets/tutoriales/tomar-un-pedido.webp');
  assert.equal(tj.tutoriales[0].video, 'https://mezzita.com/assets/tutoriales/tomar-un-pedido.mp4');

  // alias, sitemap, version.txt, llms.txt
  const red = d('_redirects');
  for (const [a, b] of [['/ayuda', '/tutoriales/'], ['/videos', '/tutoriales/'], ['/tutorial', '/tutoriales/'], ['/asistente', '/whatsapp/'],
    ['/menu', '/menu-web/'], ['/inventario', '/caja/'], ['/pos', '/caja/']]) {
    assert.ok(red.includes(`${a} ${b} 301\n${a}/ ${b} 301\n`), a);
  }
  for (const p of ['/whatsapp/', '/menu-web/', '/caja/', '/tutoriales/', '/tutoriales/cobrar-con-qr/']) assert.ok(d('sitemap.xml').includes(`https://mezzita.com${p}<`), p);
  assert.equal(d('version.txt'), 'abc1234def\n');
  const snap = fs.readFileSync(path.join(__dirname, 'llms.snapshot.txt'), 'utf8');
  assert.equal(d('llms.txt').split('## Páginas')[0], snap);

  // agente.json: las cuatro páginas entran después de las siete, con su tope; los tutoriales sueltos no entran
  const raw = fs.readFileSync(path.join(dir, 'dist/agente.json'));
  assert.ok(raw.length <= 55000, `agente.json pesa ${raw.length} bytes`);
  const ag = JSON.parse(raw.toString('utf8'));
  const urls = ag.paginas.map((p) => new URL(p.url).pathname);
  assert.deepEqual(urls, ['/', '/planes/', '/funciones/', '/garantias/', '/empezar/', '/calculadora/', '/diagnostico/',
    '/whatsapp/', '/menu-web/', '/caja/', '/tutoriales/']);
  const tope = { '/': 1500, '/calculadora/': 700, '/diagnostico/': 320, '/whatsapp/': 1400, '/menu-web/': 1200, '/caja/': 1600, '/tutoriales/': 600, '/funciones/': 5500 };
  for (const p of ag.paginas) {
    const max = tope[new URL(p.url).pathname] || 12500;
    assert.ok(p.texto.length <= max + 4, `${p.url}: ${p.texto.length} > ${max}`);
  }
  assert.doesNotMatch(JSON.stringify(ag.paginas), /Mira cómo se hace/, 'chips are not page text');
  const guias = ag.guias.length, count = {};
  for (const g of ag.guias) count[g.rubro] = (count[g.rubro] || 0) + 1;
  assert.ok(guias >= 48, `${guias} guías`);
  const blog = path.join(ROOT, 'src/blog');
  for (const r of fs.readdirSync(blog).filter((x) => fs.statSync(path.join(blog, x)).isDirectory())) {
    const posts = fs.readdirSync(path.join(blog, r)).filter((f) => f.endsWith('.html')).length;
    assert.ok((count[r] || 0) >= Math.min(9, posts), `${r}: ${count[r]} de ${posts} guías`);
  }
});

test('fixture: a typo in a macro, a missing capture or a published tutorial without its files fails the build', { skip: !PY && 'needs python 3.12' }, (t) => {
  const dir = fixture();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const page = path.join(dir, 'src/20-whatsapp.html');
  const ok = fs.readFileSync(page, 'utf8');
  const fails = (body, re, env) => {
    fs.writeFileSync(page, ok.replace('<h1>Prueba</h1>', `<h1>Prueba</h1>${body}`));
    const r = build(dir, env);
    assert.notEqual(r.status, 0, body);
    assert.match(r.stderr + r.stdout, re, body);
  };
  fails('{{tutorial:no-existe}}', /no hay un tutorial con ese slug/);
  fails('{{tutorial-card:Tomar}}', /no hay un tutorial con ese slug/);
  fails('{{captura:no-existe|Alt|phone}}', /falta assets\/app\/no-existe.webp/);
  fails('{{captura:prueba-chat|Alt|reloj}}', /marco = phone, tablet, desktop/);
  fails('{{captura:prueba-chat}}', /texto alternativo/);
  // con CAPTURAS_PENDIENTES=1 una captura que falta es una caja neutra (solo en local)
  fs.writeFileSync(page, ok.replace('<h1>Prueba</h1>', '<h1>Prueba</h1>{{captura:no-existe|Alt|desktop}}'));
  const r = build(dir, { CAPTURAS_PENDIENTES: '1' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(fs.readFileSync(path.join(dir, 'dist/whatsapp/index.html'), 'utf8'), /<figure class="shot shot-desktop shot-pendiente">/);
  fs.writeFileSync(page, ok);
  // descripción de una página de capa: tope de 200 caracteres
  fs.writeFileSync(page, ok.replace('Página de prueba de la capa 1.', 'x'.repeat(201)));
  const long = build(dir);
  assert.notEqual(long.status, 0);
  assert.match(long.stderr, /descripción de \/whatsapp\/ tiene 201 caracteres/);
  fs.writeFileSync(page, ok);
  // un tutorial publicado sin su póster
  fs.rmSync(path.join(dir, 'assets/tutoriales/cobrar-con-qr.webp'));
  const nop = build(dir);
  assert.notEqual(nop.status, 0);
  assert.match(nop.stderr, /publicado sin assets\/tutoriales\/cobrar-con-qr.webp/);
});
