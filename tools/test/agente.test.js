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
