// Los precios de los planes salen de src/_data/precios.json y el asistente del demo los usa todos.
// Uso: node --test 'tools/test/*.test.js'
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../../assets/demo-vivo/mapping.js');

const ROOT = path.resolve(__dirname, '../..');
const precios = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/_data/precios.json'), 'utf8'));
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('plan prices (owner, 2026-11-30): Arranca 450, Crece 700, Escala 900, Noche 1.500', () => {
  assert.equal(precios.plan_arranca, '450');
  assert.equal(precios.plan_crece, '700');
  assert.equal(precios.plan_escala, '900');
  assert.equal(precios.plan_nightlife, '1.500');
  assert.equal(precios.install, '3.500');
});

test('the wizard has one chip per plan, named for visitors and priced from precios.json', () => {
  const html = read('src/04-demo.html');
  const names = { arranca: 'Arranca', crece: 'Crece', escala: 'Escala', nightlife: 'Noche' };
  for (const plan of M.PLANS) {
    const chip = new RegExp(`data-plan="${plan}" data-name="${names[plan]}" data-price="\\{\\{precio:plan_${plan}\\}\\}"`);
    assert.match(html, chip, plan);
    assert.ok(precios['plan_' + plan], 'precios.json has plan_' + plan);
  }
  assert.doesNotMatch(html, />Nightlife</, 'visitors read «Noche», not «Nightlife»');
});

test('no page says the night plan is quoted', () => {
  for (const f of ['src/02-planes.html', 'src/10-funciones.html', 'build.py']) {
    assert.doesNotMatch(read(f), /Plan Noche[^.<"]{0,12}se cotiza/i, f);
  }
  assert.match(read('src/02-planes.html'), /Plan Noche: \{\{precio:plan_nightlife\}\} Bs al mes/);
});

test('each extra branch pays a fixed installation (owner, 2026-11-29): 3.500 Bs + 1.000 Bs per extra branch', () => {
  assert.equal(precios.install_extra, '1.000');
  assert.equal(precios.install_extra_num, 1000);
  const C = require('../../assets/calculadora.js');
  C.setSetup(precios.install_num, precios.install_extra_num);
  assert.equal(C.calc({ ped: 900, ticket: 55, com: 25, suc: 1 }).setup, 3500);
  assert.equal(C.calc({ ped: 900, ticket: 55, com: 25, suc: 3 }).setup, 5500);
  for (const f of ['src/02-planes.html', 'src/_partials/planes-cards.html', 'src/11-terminos.html', 'assets/calculadora.js', 'tools/gen/gen.js']) {
    assert.doesNotMatch(read(f), /50 % de la instalaci|paga la mitad/, f);
  }
});

test('no page under src/ (blog excluded) keeps the old Arranca/Crece prices', () => {
  const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => {
    const p = d + '/' + e.name;
    if (e.isDirectory()) return e.name === 'blog' ? [] : walk(p);
    return /\.(html|json)$/.test(e.name) ? [p] : [];
  });
  for (const f of walk('src')) {
    assert.doesNotMatch(read(f), /Arranca 400|Crece 600|desde 400 Bs/i, f);
  }
});
