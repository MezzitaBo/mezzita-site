/* Mezzita · demo en vivo: respuestas del asistente → plantilla, plan, locales y el porqué.
   Función pura (sin DOM). Reglas de docs/demo-vivo.md §2, en orden; gana la primera que aplica:
   1. discoteca, eventos, o «Eventos con entrada» → nightlife (2 locales si tiene varios).
   2. «Dos o tres» o «Más de tres» locales → escala, 2 locales (los que incluye desde 2026-12-15).
   3. mesas o reservas, o lleva inventario → crece.
   4. si no → arranca.
   Un plan elegido a mano (chip o ?plan=) reemplaza al recomendado. */
(function (root) {
  'use strict';

  var TEMPLATES = ['cafe', 'restaurante', 'pizzeria', 'foodtruck', 'heladeria', 'bar', 'discoteca', 'eventos'];
  var PLANS = ['arranca', 'crece', 'escala', 'nightlife'];
  var LOCALES = ['uno', 'dos-tres', 'mas'];
  var ATIENDE = ['mostrador', 'mesas', 'reservas', 'delivery', 'eventos'];
  var INVENTARIO = ['no', 'cuaderno', 'receta'];
  var NIGHT = { discoteca: 1, eventos: 1 };
  /* Interruptor de la oferta nocturna: build.py pone window.MZ_EVENTOS desde src/_data/precios.json (eventos_publico).
     Apagado (por defecto) el demo es solo de comida: sin discoteca, eventos, «Eventos con entrada» ni plan Noche. */
  function eventosOn() {
    var g = typeof globalThis !== 'undefined' ? globalThis : null;
    return !!g && g.MZ_EVENTOS === true;
  }
  // «Eventos con entrada» solo se ofrece a bares y restaurantes con salón.
  var EVENTS_OPTION = { bar: 1, restaurante: 1 };

  var PLAN_LINE = {
    arranca: 'Menú web, pedidos, caja y WhatsApp para vender desde el primer día.',
    crece: 'Suma mesas con QR, plano de mesas, reservas e inventario por receta.',
    escala: '2 locales incluidos en un solo panel, con su caja y su inventario cada uno. Cada local extra suma 450 Bs al mes.',
    nightlife: 'Entradas, puerta, manillas con saldo y mesas VIP en el mismo panel que tu barra.'
  };

  function has(list, v) { return list.indexOf(v) !== -1; }

  /** Una lista legible: «a», «a y b», «a, b y c». */
  function joinEs(parts) {
    if (parts.length < 2) return parts.join('');
    return parts.slice(0, -1).join(', ') + ' y ' + parts[parts.length - 1];
  }

  /** Respuestas limpias: lo desconocido se descarta, «Eventos con entrada» solo donde se ofrece. */
  function normalize(a) {
    a = a || {};
    var on = eventosOn();
    var rubro = has(TEMPLATES, a.rubro) && (on || !NIGHT[a.rubro]) ? a.rubro : null;
    var atiende = (Array.isArray(a.atiende) ? a.atiende : []).filter(function (x, i, arr) {
      return has(ATIENDE, x) && arr.indexOf(x) === i && (x !== 'eventos' || (on && EVENTS_OPTION[rubro]));
    });
    if (rubro && NIGHT[rubro]) atiende = [];
    return {
      rubro: rubro,
      locales: has(LOCALES, a.locales) ? a.locales : null,
      atiende: atiende,
      inventario: has(INVENTARIO, a.inventario) ? a.inventario : null,
      plan: has(PLANS, a.plan) && (on || a.plan !== 'nightlife') ? a.plan : null
    };
  }

  function venuesFor(plan, multi) {
    if (plan === 'escala') return 2;
    if (plan === 'nightlife') return multi ? 2 : 1;
    return 1;
  }

  function recommend(a) {
    var multi = a.locales === 'dos-tres' || a.locales === 'mas';
    var truck = a.rubro === 'foodtruck';
    if ((a.rubro && NIGHT[a.rubro]) || has(a.atiende, 'eventos')) {
      var why = a.rubro === 'discoteca' ? 'vendes entradas, controlas la puerta y cobras con manillas'
        : a.rubro === 'eventos' ? 'vendes entradas y controlas el ingreso en cada evento'
        : 'haces eventos con entrada';
      if (multi) why += ', en más de un local';
      return { plan: 'nightlife', reason: 'Porque ' + why + '.' };
    }
    if (multi) {
      var what = truck ? (a.locales === 'mas' ? 'más de tres trucks' : 'varios trucks')
        : (a.locales === 'mas' ? 'más de tres locales' : 'dos o tres locales');
      return { plan: 'escala', reason: 'Porque tienes ' + what + ': ' + (truck ? 'cada truck es un local' : 'cada local') + ' con su caja y su inventario, en un solo panel.' };
    }
    var inv = a.inventario && a.inventario !== 'no';
    if (has(a.atiende, 'mesas') || has(a.atiende, 'reservas') || inv) {
      var c = [];
      if (has(a.atiende, 'mesas')) c.push('atiendes en mesas');
      if (has(a.atiende, 'reservas')) c.push('tomas reservas');
      if (a.inventario === 'receta') c.push('quieres inventario por receta');
      if (a.inventario === 'cuaderno') c.push('llevas tu inventario en cuaderno o Excel');
      return { plan: 'crece', reason: 'Porque ' + joinEs(c) + '.' };
    }
    var d = [];
    if (truck) d.push('vendes desde tu truck con pedidos por nombre');
    else if (has(a.atiende, 'mostrador')) d.push('atiendes en el mostrador o para llevar');
    if (has(a.atiende, 'delivery')) d.push('tienes delivery propio');
    if (!d.length) d.push('empiezas con lo esencial');
    return { plan: 'arranca', reason: 'Porque ' + joinEs(d) + ': pedidos, caja y menú web, sin pagar por lo que no usas.' };
  }

  /**
   * answers: {rubro, locales, atiende: [...], inventario, plan?}
   * → {template, plan, venues, reason, recommended}
   *   template: la plantilla del rubro (restaurante si falta).
   *   recommended: el plan que dicen las reglas (o ?plan= si vino en el enlace).
   *   plan: el que se abre (el recomendado salvo que se elija otro con `chosen`).
   */
  function mapAnswers(answers, chosen) {
    var a = normalize(answers);
    var multi = a.locales === 'dos-tres' || a.locales === 'mas';
    var rec = recommend(a);
    var recommended = a.plan || rec.plan;
    var reason = a.plan && a.plan !== rec.plan ? PLAN_LINE[a.plan] : rec.reason;
    var plan = has(PLANS, chosen) && (eventosOn() || chosen !== 'nightlife') ? chosen : recommended;
    return {
      template: a.rubro || 'restaurante',
      plan: plan,
      venues: venuesFor(plan, multi),
      reason: reason,
      recommended: recommended
    };
  }

  /** Paso 3 no aplica a discotecas ni productoras. */
  function stepsFor(rubro) {
    return NIGHT[rubro] ? [1, 2, 4] : [1, 2, 3, 4];
  }

  /* Apertura directa (?rubro=…&abrir=1, el enlace que manda Sofía): el plan de cada rubro y cómo se nombra.
     Discoteca y eventos no la tienen: siguen por los pasos. */
  var QUICK = {
    restaurante: { plan: 'crece', en: 'un restaurante' },
    pizzeria: { plan: 'crece', en: 'una pizzería' },
    bar: { plan: 'crece', en: 'un bar' },
    cafe: { plan: 'arranca', en: 'un café' },
    foodtruck: { plan: 'arranca', en: 'un food truck' },
    heladeria: { plan: 'arranca', en: 'una heladería' }
  };

  /** «un restaurante», «una pizzería»…, o null si el rubro no tiene apertura directa. */
  function rubroEn(rubro) { return Object.prototype.hasOwnProperty.call(QUICK, rubro) ? QUICK[rubro].en : null; }

  /**
   * El demo de un rubro sin pasos: {template, plan, venues, locales, intro}, o null si el rubro no tiene apertura
   * directa. Plan: el del enlace (?plan=) si vino; si no Escala con varios locales; si no el del rubro.
   */
  function quickOpen(answers) {
    var a = normalize(answers);
    var en = rubroEn(a.rubro);
    if (!en) return null;
    var multi = a.locales === 'dos-tres' || a.locales === 'mas';
    var plan = a.plan || (multi ? 'escala' : QUICK[a.rubro].plan);
    return {
      template: a.rubro,
      plan: plan,
      venues: venuesFor(plan, multi),
      locales: a.locales || 'uno',
      intro: 'Así se ve Mezzita en ' + en + ': pedidos por WhatsApp, carta web, caja y cocina.'
    };
  }

  /** ?abrir=1: abrir el demo sin pasos (q: URLSearchParams). */
  function wantsOpen(q) {
    return !!q && q.get('abrir') === '1';
  }

  var api = {
    mapAnswers: mapAnswers,
    normalize: normalize,
    stepsFor: stepsFor,
    quickOpen: quickOpen,
    rubroEn: rubroEn,
    wantsOpen: wantsOpen,
    QUICK: QUICK,
    TEMPLATES: TEMPLATES, PLANS: PLANS, LOCALES: LOCALES, ATIENDE: ATIENDE, INVENTARIO: INVENTARIO,
    EVENTS_OPTION: EVENTS_OPTION, PLAN_LINE: PLAN_LINE, eventosOn: eventosOn
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MezzitaMapping = api;
})(typeof self !== 'undefined' ? self : this);
