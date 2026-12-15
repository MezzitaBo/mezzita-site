// Tabla de respuestas → plan del asistente del demo (docs/demo-vivo.md §2).
// Uso: node --test 'tools/test/*.test.js'
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../../assets/demo-vivo/mapping.js');

// Interruptor de la oferta nocturna (precios.json «eventos_publico» → window.MZ_EVENTOS). Apagado por defecto;
// `night(name, fn)` corre una prueba con el interruptor encendido, para comprobar que el comportamiento viejo vuelve.
const night = (name, fn) => test(name + " [interruptor encendido]", async (t) => {
  globalThis.MZ_EVENTOS = true;
  try { await fn(t); } finally { delete globalThis.MZ_EVENTOS; }
});
const map = (answers, chosen) => M.mapAnswers(answers, chosen);
const pick = (r) => ({ template: r.template, plan: r.plan, venues: r.venues });

test('the owner\'s examples', () => {
  // Restaurante pequeño, solo mostrador → Arranca Bs 450.
  assert.deepEqual(pick(map({ rubro: 'cafe', locales: 'uno', atiende: ['mostrador'], inventario: 'no' })),
    { template: 'cafe', plan: 'arranca', venues: 1 });
  // Un food truck → Arranca.
  assert.deepEqual(pick(map({ rubro: 'foodtruck', locales: 'uno', atiende: ['mostrador'], inventario: 'no' })),
    { template: 'foodtruck', plan: 'arranca', venues: 1 });
  // Varios trucks → Escala, cada truck un local.
  assert.deepEqual(pick(map({ rubro: 'foodtruck', locales: 'dos-tres', atiende: ['mostrador'], inventario: 'no' })),
    { template: 'foodtruck', plan: 'escala', venues: 2 });
  assert.deepEqual(pick(map({ rubro: 'foodtruck', locales: 'mas', atiende: ['mostrador'], inventario: 'no' })),
    { template: 'foodtruck', plan: 'escala', venues: 2 });
});

night('rule 1: discoteca, eventos or «Eventos con entrada» → nightlife', () => {
  for (const rubro of ['discoteca', 'eventos']) {
    assert.deepEqual(pick(map({ rubro, locales: 'uno', inventario: 'no' })), { template: rubro, plan: 'nightlife', venues: 1 });
    // Varios locales: sigue en nightlife, con 2 locales (no escala).
    assert.deepEqual(pick(map({ rubro, locales: 'dos-tres', inventario: 'receta' })), { template: rubro, plan: 'nightlife', venues: 2 });
    assert.deepEqual(pick(map({ rubro, locales: 'mas', inventario: 'no' })), { template: rubro, plan: 'nightlife', venues: 2 });
  }
  for (const rubro of ['bar', 'restaurante']) {
    assert.equal(map({ rubro, locales: 'uno', atiende: ['eventos'], inventario: 'no' }).plan, 'nightlife');
    assert.equal(map({ rubro, locales: 'uno', atiende: ['mesas', 'eventos'], inventario: 'receta' }).plan, 'nightlife');
    assert.deepEqual(pick(map({ rubro, locales: 'dos-tres', atiende: ['eventos'], inventario: 'no' })), { template: rubro, plan: 'nightlife', venues: 2 });
  }
});

test('«Eventos con entrada» only counts where it is offered (bar, restaurante)', () => {
  for (const rubro of ['cafe', 'pizzeria', 'foodtruck', 'heladeria']) {
    assert.equal(map({ rubro, locales: 'uno', atiende: ['mostrador', 'eventos'], inventario: 'no' }).plan, 'arranca', rubro);
  }
});

test('rule 2: two or more locations → escala with its 2 venues (owner, 2026-12-15)', () => {
  for (const rubro of ['cafe', 'restaurante', 'pizzeria', 'heladeria', 'bar']) {
    for (const locales of ['dos-tres', 'mas']) {
      assert.deepEqual(pick(map({ rubro, locales, atiende: ['mostrador'], inventario: 'no' })), { template: rubro, plan: 'escala', venues: 2 });
      assert.deepEqual(pick(map({ rubro, locales, atiende: ['mesas', 'reservas'], inventario: 'receta' })), { template: rubro, plan: 'escala', venues: 2 });
    }
  }
});

test('rule 3: mesas, reservas or any inventory → crece', () => {
  const base = { rubro: 'pizzeria', locales: 'uno' };
  assert.equal(map({ ...base, atiende: ['mesas'], inventario: 'no' }).plan, 'crece');
  assert.equal(map({ ...base, atiende: ['reservas'], inventario: 'no' }).plan, 'crece');
  assert.equal(map({ ...base, atiende: ['mostrador'], inventario: 'cuaderno' }).plan, 'crece');
  assert.equal(map({ ...base, atiende: ['delivery'], inventario: 'receta' }).plan, 'crece');
  assert.deepEqual(pick(map({ rubro: 'restaurante', locales: 'uno', atiende: ['mesas'], inventario: 'receta' })),
    { template: 'restaurante', plan: 'crece', venues: 1 });
});

test('rule 4: otherwise → arranca', () => {
  assert.equal(map({ rubro: 'heladeria', locales: 'uno', atiende: ['mostrador', 'delivery'], inventario: 'no' }).plan, 'arranca');
  assert.equal(map({ rubro: 'pizzeria', locales: 'uno', atiende: ['delivery'], inventario: 'no' }).plan, 'arranca');
  assert.equal(map({ rubro: 'bar', locales: 'uno', atiende: ['mostrador'], inventario: 'no' }).plan, 'arranca');
});

night('first matching rule wins', () => {
  // Eventos + varios locales + mesas + receta: nightlife antes que escala y crece.
  assert.equal(map({ rubro: 'bar', locales: 'mas', atiende: ['mesas', 'eventos'], inventario: 'receta' }).plan, 'nightlife');
  // Varios locales + mesas + receta: escala antes que crece.
  assert.equal(map({ rubro: 'restaurante', locales: 'dos-tres', atiende: ['mesas'], inventario: 'receta' }).plan, 'escala');
});

night('the reason line explains the pick', () => {
  assert.equal(map({ rubro: 'restaurante', locales: 'uno', atiende: ['mesas'], inventario: 'receta' }).reason,
    'Porque atiendes en mesas y quieres inventario por receta.');
  assert.equal(map({ rubro: 'restaurante', locales: 'uno', atiende: ['mesas', 'reservas'], inventario: 'cuaderno' }).reason,
    'Porque atiendes en mesas, tomas reservas y llevas tu inventario en cuaderno o Excel.');
  assert.match(map({ rubro: 'foodtruck', locales: 'dos-tres', atiende: ['mostrador'], inventario: 'no' }).reason, /varios trucks/);
  assert.match(map({ rubro: 'pizzeria', locales: 'mas', atiende: ['mostrador'], inventario: 'no' }).reason, /más de tres locales/);
  assert.match(map({ rubro: 'discoteca', locales: 'uno', inventario: 'no' }).reason, /entradas/);
  assert.match(map({ rubro: 'cafe', locales: 'uno', atiende: ['mostrador'], inventario: 'no' }).reason, /mostrador/);
  for (const rubro of M.TEMPLATES) {
    const r = map({ rubro, locales: 'uno', atiende: [], inventario: 'no' });
    assert.match(r.reason, /^Porque .+\.$/, rubro);
  }
});

night('a plan chosen on a chip changes the plan and venues, not the recommendation', () => {
  const a = { rubro: 'restaurante', locales: 'uno', atiende: ['mesas'], inventario: 'receta' };
  const r = map(a, 'arranca');
  assert.equal(r.recommended, 'crece');
  assert.equal(r.plan, 'arranca');
  assert.equal(r.venues, 1);
  assert.equal(map(a, 'escala').venues, 2);
  assert.equal(map(a, 'nightlife').venues, 1);
  assert.equal(map({ ...a, locales: 'dos-tres' }, 'nightlife').venues, 2);
  assert.equal(map({ ...a, locales: 'dos-tres' }, 'crece').venues, 1);
  assert.equal(map(a, 'gratis').plan, 'crece', 'unknown chip is ignored');
});

test('?plan= in a sales link is the recommendation', () => {
  const r = map({ rubro: 'pizzeria', locales: 'uno', plan: 'crece' });
  assert.deepEqual(pick(r), { template: 'pizzeria', plan: 'crece', venues: 1 });
  assert.equal(r.recommended, 'crece');
  // Si el enlace manda un plan distinto al que dirían las respuestas, el porqué describe ese plan.
  const e = map({ rubro: 'cafe', locales: 'uno', atiende: ['mostrador'], inventario: 'no', plan: 'escala' });
  assert.equal(e.recommended, 'escala');
  assert.equal(e.reason, M.PLAN_LINE.escala);
});

night('missing or unknown answers fall back safely', () => {
  assert.deepEqual(pick(map({})), { template: 'restaurante', plan: 'arranca', venues: 1 });
  assert.deepEqual(pick(map(null)), { template: 'restaurante', plan: 'arranca', venues: 1 });
  assert.deepEqual(pick(map({ rubro: 'franquicia', locales: 'siete', atiende: 'mesas', inventario: 'mucho', plan: 'oro' })),
    { template: 'restaurante', plan: 'arranca', venues: 1 });
  // Duplicados y opciones desconocidas no cuentan.
  assert.deepEqual(M.normalize({ rubro: 'bar', atiende: ['mesas', 'mesas', 'karaoke'] }).atiende, ['mesas']);
  // Discotecas y productoras no tienen paso 3: lo que llegue ahí se ignora.
  assert.deepEqual(M.normalize({ rubro: 'discoteca', atiende: ['mesas'] }).atiende, []);
});

test('steps per business type', () => {
  assert.deepEqual(M.stepsFor('discoteca'), [1, 2, 4]);
  assert.deepEqual(M.stepsFor('eventos'), [1, 2, 4]);
  for (const rubro of ['cafe', 'restaurante', 'pizzeria', 'foodtruck', 'heladeria', 'bar', null]) {
    assert.deepEqual(M.stepsFor(rubro), [1, 2, 3, 4]);
  }
});

night('every path lands on a real template, plan and 1–3 venues', () => {
  const atiendes = [[], ['mostrador'], ['mesas'], ['reservas'], ['delivery'], ['eventos'], ['mostrador', 'mesas', 'reservas', 'delivery', 'eventos']];
  for (const rubro of M.TEMPLATES) for (const locales of M.LOCALES) for (const atiende of atiendes) for (const inventario of M.INVENTARIO) {
    for (const chosen of [undefined, ...M.PLANS]) {
      const r = map({ rubro, locales, atiende, inventario }, chosen);
      assert.ok(M.TEMPLATES.includes(r.template));
      assert.ok(M.PLANS.includes(r.plan));
      assert.ok(M.PLANS.includes(r.recommended));
      assert.ok(r.venues >= 1 && r.venues <= 3);
      assert.equal(r.template, rubro);
    }
  }
});

// ------------------------------------------------------------------------------- interruptor apagado (hoy) --

test('switch off: discoteca, eventos, «Eventos con entrada» and the Noche plan are ignored', () => {
  for (const rubro of ['discoteca', 'eventos']) {
    assert.equal(M.normalize({ rubro }).rubro, null);
    assert.deepEqual(pick(map({ rubro, locales: 'uno', inventario: 'no' })), { template: 'restaurante', plan: 'arranca', venues: 1 });
  }
  assert.deepEqual(M.normalize({ rubro: 'bar', atiende: ['mesas', 'eventos'] }).atiende, ['mesas']);
  assert.equal(map({ rubro: 'bar', locales: 'uno', atiende: ['mesas', 'eventos'], inventario: 'no' }).plan, 'crece');
  assert.equal(M.normalize({ plan: 'nightlife' }).plan, null);
  assert.equal(map({ rubro: 'cafe', locales: 'uno', atiende: ['mostrador'], inventario: 'no' }, 'nightlife').plan, 'arranca', 'a Noche chip is ignored');
});

test('switch off: every path lands on a food template and on arranca, crece or escala', () => {
  const foods = ['cafe', 'restaurante', 'pizzeria', 'foodtruck', 'heladeria', 'bar'];
  const atiendes = [[], ['mostrador'], ['mesas'], ['reservas'], ['delivery'], ['eventos'], ['mostrador', 'mesas', 'reservas', 'delivery', 'eventos']];
  for (const rubro of M.TEMPLATES) for (const locales of M.LOCALES) for (const atiende of atiendes) for (const inventario of M.INVENTARIO) {
    for (const chosen of [undefined, ...M.PLANS]) {
      const r = map({ rubro, locales, atiende, inventario }, chosen);
      assert.ok(foods.includes(r.template), rubro);
      assert.ok(['arranca', 'crece', 'escala'].includes(r.plan) && ['arranca', 'crece', 'escala'].includes(r.recommended));
    }
  }
});

// ---------------------------------------------------------- apertura directa: ?rubro=…&abrir=1 (enlace de Sofía) --

test('direct opening: each food rubro opens on its plan (Crece: restaurante, pizzería, bar; Arranca: café, food truck, heladería)', () => {
  const want = { restaurante: 'crece', pizzeria: 'crece', bar: 'crece', cafe: 'arranca', foodtruck: 'arranca', heladeria: 'arranca' };
  for (const [rubro, plan] of Object.entries(want)) {
    assert.deepEqual(M.quickOpen({ rubro }), {
      template: rubro, plan, venues: 1, locales: 'uno',
      intro: 'Así se ve Mezzita en ' + M.rubroEn(rubro) + ': pedidos por WhatsApp, carta web, caja y cocina.',
    }, rubro);
  }
  assert.deepEqual(Object.keys(M.QUICK).sort(), Object.keys(want).sort());
});

test('direct opening: the line names each rubro with its article', () => {
  assert.deepEqual(Object.fromEntries(Object.keys(M.QUICK).map((r) => [r, M.rubroEn(r)])), {
    restaurante: 'un restaurante', pizzeria: 'una pizzería', bar: 'un bar', cafe: 'un café', foodtruck: 'un food truck', heladeria: 'una heladería',
  });
  assert.equal(M.quickOpen({ rubro: 'pizzeria' }).intro, 'Así se ve Mezzita en una pizzería: pedidos por WhatsApp, carta web, caja y cocina.');
  assert.equal(M.rubroEn('discoteca'), null);
  assert.equal(M.rubroEn('constructor'), null, 'no prototype keys');
});

test('direct opening: ?plan= wins, several locations open Escala with 3 venues, unknown or missing rubro → none', () => {
  assert.deepEqual(pick(M.quickOpen({ rubro: 'cafe', plan: 'escala' })), { template: 'cafe', plan: 'escala', venues: 2 });
  assert.deepEqual(pick(M.quickOpen({ rubro: 'pizzeria', locales: 'dos-tres' })), { template: 'pizzeria', plan: 'escala', venues: 2 });
  assert.equal(M.quickOpen({ rubro: 'pizzeria', locales: 'mas' }).locales, 'mas');
  assert.equal(M.quickOpen({ rubro: 'pizzeria', plan: 'nightlife' }).plan, 'crece', 'Noche is off: the rubro plan');
  for (const rubro of [null, '', 'franquicia', 'xx', 'discoteca', 'eventos']) assert.equal(M.quickOpen({ rubro }), null, String(rubro));
});

night('direct opening: discoteca and eventos keep the wizard even with the switch on', () => {
  assert.equal(M.quickOpen({ rubro: 'discoteca' }), null);
  assert.equal(M.quickOpen({ rubro: 'eventos' }), null);
  assert.equal(M.quickOpen({ rubro: 'bar', plan: 'nightlife' }).plan, 'nightlife');
});

test('direct opening: only abrir=1 asks for it', () => {
  const q = (s) => new URLSearchParams(s);
  assert.equal(M.wantsOpen(q('?rubro=pizzeria&abrir=1')), true);
  for (const s of ['?rubro=pizzeria', '?abrir=0', '?abrir=', '?abrir=si', '?abrir=11']) assert.equal(M.wantsOpen(q(s)), false, s);
  assert.equal(M.wantsOpen(null), false);
});

// agente.json (dist/, ya construido): Sofía solo puede mandar estas URLs; cada rubro con apertura directa lleva abrir=1.
const fs = require('node:fs');
const path = require('node:path');
const AGENTE = path.resolve(__dirname, '../../dist/agente.json');
test('agente.json demo links open the demo at once for every food rubro', { skip: !fs.existsSync(AGENTE) && 'run build.py first' }, () => {
  const demo = JSON.parse(fs.readFileSync(AGENTE, 'utf8')).demo;
  assert.ok(Object.keys(demo).length >= 6);
  for (const [rubro, u] of Object.entries(demo)) {
    const url = new URL(u);
    assert.equal(url.pathname, '/demo/', rubro);
    assert.equal(url.searchParams.get('rubro'), rubro);
    assert.equal(M.wantsOpen(url.searchParams), Boolean(M.QUICK[rubro]), rubro);
  }
});
