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

test('plan prices (owner, 2026-11-30; Crece 600 on 2026-12-09): Arranca 450, Crece 600, Escala 900 (Noche 1.500 queda guardado, apagado)', () => {
  assert.equal(precios.plan_arranca, '450');
  assert.equal(precios.plan_crece, '600');
  assert.equal(precios.plan_escala, '900');
  assert.equal(precios.plan_nightlife, '1.500');
  assert.equal(precios.install, '3.500');
});

test('the night offer is switched off (precios.json eventos_publico) until 2027-01-05', () => {
  assert.equal(precios.eventos_publico, false);
});

test('the wizard has chips for arranca, crece and escala only, priced from precios.json; Noche sits behind the switch', () => {
  const html = read('src/04-demo.html');
  const names = { arranca: 'Arranca', crece: 'Crece', escala: 'Escala' };
  for (const plan of Object.keys(names)) {
    const chip = new RegExp(`data-plan="${plan}" data-name="${names[plan]}" data-price="\\{\\{precio:plan_${plan}\\}\\}"`);
    assert.match(html, chip, plan);
    assert.ok(precios['plan_' + plan], 'precios.json has plan_' + plan);
  }
  assert.doesNotMatch(html, />Nightlife</, 'visitors read «Noche», not «Nightlife»');
  // Noche chip, discoteca/eventos cards and «Eventos con entrada» exist only inside <!--eventos-->…<!--/eventos-->.
  const rest = html.replace(/<!--eventos-->[\s\S]*?<!--\/eventos-->/g, '');
  assert.doesNotMatch(rest, /data-plan="nightlife"|data-val="discoteca"|data-val="eventos"/);
  assert.match(html, /<!--eventos-->[^\n]*data-plan="nightlife"/);
});

// Lo que se publica (dist/ ya construido): fuera del blog, nadie nombra el Plan Noche ni su precio.
const walkDist = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => {
  const p = d + '/' + e.name;
  if (e.isDirectory()) return e.name === 'blog' ? [] : walkDist(p);
  return /\.(html|txt|xml)$/.test(e.name) ? [p] : [];
});
test('the built site (blog excluded) says nothing about the Plan Noche or its price', { skip: !fs.existsSync(path.join(ROOT, 'dist')) && 'run build.py first' }, () => {
  const files = walkDist('dist');
  assert.ok(files.length > 5);
  for (const f of files) {
    assert.doesNotMatch(read(f), /Plan Noche|1\.500 Bs|Discoteca o boliche|Eventos y productoras|manillas con saldo/i, f);
  }
});

test('source pages (blog excluded) do not quote the Noche plan outside the switch', () => {
  for (const f of ['src/02-planes.html', 'src/10-funciones.html', 'src/_partials/planes-cards.html', 'src/11-terminos.html', 'src/15-calculadora.html']) {
    if (!fs.existsSync(path.join(ROOT, f))) continue;
    assert.doesNotMatch(read(f), /Plan Noche|plan_nightlife/, f);
  }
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

test('Escala includes 2 branches; each extra branch adds 450 Bs a month (owner, 2026-12-15)', () => {
  assert.equal(precios.escala_locales, '2');
  assert.equal(precios.escala_extra, '450');
  assert.equal(precios.escala_extra_num, 450);
  const C = require('../../assets/calculadora.js');
  assert.equal(C.PLANS.cadena.mes, Number(precios.plan_escala));
  assert.equal(C.PLANS.cadena.incl, Number(precios.escala_locales));
  assert.equal(C.PLANS.cadena.extra, precios.escala_extra_num);
  assert.equal(C.cost('cadena', { ped: 900, ticket: 55, suc: 1 }).mensual, 900);
  assert.equal(C.cost('cadena', { ped: 900, ticket: 55, suc: 2 }).mensual, 900);
  assert.equal(C.cost('cadena', { ped: 900, ticket: 55, suc: 3 }).mensual, 1350);
  assert.equal(C.cost('cadena', { ped: 900, ticket: 55, suc: 5 }).mensual, 2250);
  for (const f of ['src/02-planes.html', 'src/10-funciones.html', 'src/_partials/planes-cards.html', 'src/11-terminos.html', 'src/04-demo.html', 'assets/calculadora.js', 'assets/demo-vivo/mapping.js', 'tools/gen/gen.js', 'build.py']) {
    assert.doesNotMatch(read(f), /hasta 3 sucursales|Hasta <b>3 sucursales|hasta 3 en la misma|Hasta 3 locales|incluye hasta 3/i, f);
  }
});
