// agente.json (dist/, ya construido): lo que el asistente de ventas puede buscar y mandar.
// Uso: node --test 'tools/test/*.test.js'
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const AGENTE = path.join(ROOT, 'dist/agente.json');
const skip = !fs.existsSync(AGENTE) && 'run build.py first';
const MAX_BYTES = 55000; // AGENTE_MAX_BYTES en build.py

test('agente.json: every blog rubro keeps guides, in fair turns, under the cap', { skip }, () => {
  const raw = fs.readFileSync(AGENTE);
  assert.ok(raw.length <= MAX_BYTES, `agente.json pesa ${raw.length} bytes`);
  const guias = JSON.parse(raw.toString('utf8')).guias;
  const blog = path.join(ROOT, 'src/blog');
  const posts = {};
  for (const r of fs.readdirSync(blog)) {
    const d = path.join(blog, r);
    if (fs.statSync(d).isDirectory()) posts[r] = fs.readdirSync(d).filter((f) => f.endsWith('.html')).length;
  }
  const count = {};
  for (const g of guias) count[g.rubro] = (count[g.rubro] || 0) + 1;
  for (const [r, n] of Object.entries(posts)) {
    if (!n) continue;
    assert.ok(count[r] >= 1, `${r}: 0 de ${n} guías`);
    assert.ok(count[r] <= n, r);
  }
  // por turnos: los rubros que no entraron completos quedan a lo sumo a una guía de distancia
  const cut = Object.keys(posts).filter((r) => posts[r] && count[r] < posts[r]).map((r) => count[r]);
  if (cut.length) assert.ok(Math.max(...cut) - Math.min(...cut) <= 1, JSON.stringify(count));
  assert.equal(new Set(guias.map((g) => g.url)).size, guias.length, 'guías repetidas');
});

test('agente.json: the Google Maps check (/diagnostico/) is a page Sofía can send', { skip }, () => {
  const paginas = JSON.parse(fs.readFileSync(AGENTE, 'utf8')).paginas;
  const d = paginas.find((p) => new URL(p.url).pathname === '/diagnostico/');
  assert.ok(d, 'falta /diagnostico/ en paginas');
  assert.match(d.titulo, /Radiografía/);
  assert.ok(d.descripcion.length > 20 && d.texto.length > 20 && d.texto.length <= 330, JSON.stringify(d));
  assert.match(d.texto, /con esa lista\./, 'the intro is cut whole');
});

// --- rediseño 2026-12-17 (plan §4): lo que Sofía lee tiene que seguir cabiendo y diciendo lo mismo ---
const DIST = path.join(ROOT, 'dist');
const pathOf = (u) => new URL(u).pathname;

test('llms.txt: the header and the «Producto y precio» block are byte-identical to the snapshot', { skip }, () => {
  const llms = fs.readFileSync(path.join(DIST, 'llms.txt'), 'utf8');
  const snap = fs.readFileSync(path.join(__dirname, 'llms.snapshot.txt'), 'utf8');
  assert.ok(llms.includes('## Páginas'), 'llms.txt sin «## Páginas»');
  assert.equal(llms.split('## Páginas')[0], snap, 'si el cambio es a propósito (precio nuevo), actualiza tools/test/llms.snapshot.txt');
});

test('agente.json: at least 48 guides, every rubro at least 9 (or all it has)', { skip }, () => {
  const guias = JSON.parse(fs.readFileSync(AGENTE, 'utf8')).guias;
  assert.ok(guias.length >= 48, `${guias.length} guías`);
  const blog = path.join(ROOT, 'src/blog');
  for (const r of fs.readdirSync(blog).filter((x) => fs.statSync(path.join(blog, x)).isDirectory())) {
    const posts = fs.readdirSync(path.join(blog, r)).filter((f) => f.endsWith('.html')).length;
    const n = guias.filter((g) => g.rubro === r).length;
    assert.ok(n >= Math.min(9, posts), `${r}: ${n} de ${posts} guías`);
  }
});

test('agente.json: the seven key pages first; each new page enters only once it is built, with its cap and a description of 200 characters or less', { skip }, () => {
  const paginas = JSON.parse(fs.readFileSync(AGENTE, 'utf8')).paginas;
  const urls = paginas.map((p) => pathOf(p.url));
  assert.deepEqual(urls.slice(0, 7), ['/', '/planes/', '/funciones/', '/garantias/', '/empezar/', '/calculadora/', '/diagnostico/']);
  const built = (p) => fs.existsSync(path.join(DIST, p, 'index.html'));
  const opcionales = ['/whatsapp/', '/menu-web/', '/caja/', '/tutoriales/'];
  assert.deepEqual(urls.slice(7), opcionales.filter(built), 'optional pages: in order, and only when built');
  const tope = { '/': 1500, '/calculadora/': 700, '/diagnostico/': 320, '/whatsapp/': 1400, '/menu-web/': 1200, '/caja/': 1600, '/tutoriales/': 600 };
  if (built('/caja/')) tope['/funciones/'] = 5500;
  for (const p of paginas) {
    const u = pathOf(p.url), max = tope[u] || 12500;
    assert.ok(p.texto.length <= max + 4, `${u}: ${p.texto.length} caracteres, tope ${max}`);
    if (opcionales.includes(u)) assert.ok(p.descripcion.length <= 200, `${u}: descripción de ${p.descripcion.length}`);
  }
  assert.ok(!urls.some((u) => /^\/tutoriales\/.+/.test(u)), 'Sofía sends the hub, not single tutorials');
});

test('agente.json: once the home shows the three layers (L2), Sofía reads all three before character 1.450', { skip }, () => {
  const home = fs.readFileSync(path.join(ROOT, 'src/01-index.html'), 'utf8');
  if (!/class="layers"/.test(home)) return; // la home de hoy todavía no tiene las capas (llegan con L2)
  const texto = JSON.parse(fs.readFileSync(AGENTE, 'utf8')).paginas.find((p) => pathOf(p.url) === '/').texto.slice(0, 1450);
  for (const capa of ['Tu asistente de WhatsApp', 'Tu menú web', 'Tu caja e inventario']) assert.ok(texto.includes(capa), capa);
});
