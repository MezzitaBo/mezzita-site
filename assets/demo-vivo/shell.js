/* Mezzita · demo vivo · shell.js
   The demo shell of docs/demo-vivo.md §4: top bar, hovering left menu built from the backend's module list, the
   two-pane stage (guest | team) and the phone layout, a pool of named frames (one signed-in seat per role), the
   guide and its recorridos, the ambient timeline, expiry and «Reiniciar».
   Entry point for the wizard (L5): window.MezzitaDemo.open({template, plan, venues, name}). Contract with the
   other lanes: side-session note demo-shell-api.md. */
(function (root, factory) {
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else {
    var ns = (root.MezzitaDemo = root.MezzitaDemo || {});
    ns.shell = mod;
    ['open', 'resume', 'saved', 'close', 'restart'].forEach(function (k) { ns[k] = mod[k]; });
  }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function dep(name, file) {
    if (root.MezzitaDemo && root.MezzitaDemo[name]) return root.MezzitaDemo[name];
    return typeof require === 'function' ? require(file) : null;
  }
  var api = dep('api', './api.js');
  var tours = dep('tours', './tours.js');
  var phoneMod = dep('phone', './phone.js');

  var WA_NUMBER = '59162506518';
  var WIDE = 1100; // two panes at and above this width
  var DUO = 1400; // two team seats side by side
  var STORE = 'mezzita.demo';
  var POOL_TEAM = 3;
  var POOL_GUEST = 2;
  var PLAN_KEYS = ['arranca', 'crece', 'escala', 'nightlife'];
  // Interruptor de la oferta nocturna (build.py: window.MZ_EVENTOS desde precios.json «eventos_publico»). Apagado, el
  // plan Noche y lo que solo él trae (entradas, puerta, manillas) no se ofrecen ni se muestran. El código sigue aquí.
  function eventosOn() { return typeof globalThis !== 'undefined' && globalThis.MZ_EVENTOS === true; }
  function publicPlans(plans) { return eventosOn() ? plans : (plans || []).filter(function (p) { return p.key !== 'nightlife'; }); }
  var LABELS = {
    cafe: 'Restaurante pequeño o café', restaurante: 'Restaurante con salón', pizzeria: 'Pizzería', foodtruck: 'Food truck',
    heladeria: 'Heladería', bar: 'Bar o pub', discoteca: 'Discoteca o boliche', eventos: 'Eventos y productoras',
  };
  var BUILDING = 'Armando tu demo: carta, mesas, ventas del mes, inventario y clientes de ejemplo…';
  // The first scripted chat starts this many active seconds after the shell shows (owner, 2026-12-17: the lead sees
  // the chat type itself right away, not an empty phone). Only a fresh demo is moved; a reload keeps its own clock.
  var FIRST_CHAT_S = 2;

  var I = {
    whatsapp: '<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path d="M8.8 9.2c.3 2.9 3 5.7 6 6l1.2-1.5-1.8-1-1 .9a4 4 0 0 1-2.6-2.6l.9-1-1-1.8z"/>',
    site: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>',
    menu: '<path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3z"/><path d="M21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z"/>',
    table: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3z"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14h1"/>',
    reserve: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 14h3"/>',
    tickets: '<path d="M3 7h18v3.5a1.5 1.5 0 0 0 0 3V17H3v-3.5a1.5 1.5 0 0 0 0-3z"/><path d="M15 7v2M15 11.5v1M15 15v2"/>',
    entry: '<rect x="3" y="8" width="18" height="8" rx="4"/><path d="M9 12h6"/><circle cx="7" cy="12" r=".8"/>',
    owner: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
    admin: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 13h18"/>',
    cashier: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3M15 15h2"/>',
    waiter: '<path d="M4 17h16"/><path d="M5 17a7 7 0 0 1 14 0"/><path d="M12 10V8M10.5 8h3"/><path d="M6 20h12"/>',
    kitchen: '<path d="M7 14.5a4 4 0 1 1 1.6-7.7 4 4 0 0 1 6.8 0A4 4 0 1 1 17 14.5V20H7z"/><path d="M7 17h10"/>',
    bar: '<path d="M8 3h8l-1 7a3 3 0 0 1-6 0z"/><path d="M12 13v7M8 21h8M8.3 6h7.4"/>',
    door: '<path d="M4 21h16"/><path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><circle cx="14.5" cy="12" r="1"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    grid: '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
  };
  function icon(k) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (I[k] || '') + '</svg>';
  }

  var GROUPS = [
    { key: 'see', title: 'Lo que ve tu cliente' },
    { key: 'do', title: 'Lo que tu cliente puede hacer' },
    { key: 'team', title: 'Tu equipo y tu sistema' },
  ];
  // guest items: module(s) that gate them and the links they open (docs/demo-vivo.md §4, left menu)
  var GUEST_ITEMS = [
    { key: 'whatsapp', group: 'see', label: 'WhatsApp', module: ['whatsapp'] },
    { key: 'site', group: 'see', label: 'Página web' },
    { key: 'menu', group: 'see', label: 'Menú y pedido', module: ['menu'], link: ['menu'] },
    { key: 'table', group: 'do', label: 'Pedir desde la mesa', module: ['tables'], link: ['table'] },
    { key: 'reserve', group: 'do', label: 'Reservar', module: ['reservations'], link: ['reserve'] },
    { key: 'tickets', group: 'do', label: 'Comprar entradas', module: ['events'], link: ['event'] },
    { key: 'entry', group: 'do', label: 'Mi entrada y mi manilla', module: ['door', 'wristbands'], link: ['entry', 'wristband'] },
  ];
  var TEAM_ITEMS = [
    { key: 'owner', label: 'Dueño' },
    { key: 'admin', label: 'Administrador' },
    { key: 'cashier', label: 'Cajero' },
    { key: 'waiter', label: 'Mesero' },
    { key: 'kitchen', label: 'Cocina' },
    { key: 'bar', label: 'Barra', needsBar: true },
    { key: 'door', label: 'Puerta', module: 'door' },
  ];
  var SUB_LABEL = { entry: 'Mi entrada', wristband: 'Mi manilla' };

  // ------------------------------------------------------------------------------------------- pure helpers --

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function thousands(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function bs(cents) { return cents == null ? '' : 'Bs ' + thousands(cents / 100); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  function planOf(sb, key) {
    var p = (sb.plans || []).filter(function (x) { return x.key === key; })[0];
    return p || { key: key, name: cap(key), price_cents: null };
  }
  /** «Plan Crece · Bs 700 al mes» */
  function planLabel(p) {
    return 'Plan ' + p.name + (p.price_cents != null ? ' · ' + bs(p.price_cents) + ' al mes' : '');
  }
  /** The same, with the separator spaced for the eye (the narrow font closes it up). */
  function planHtml(p) {
    return esc(planLabel(p)).replace(' · ', ' <span class="mzd-sep" aria-hidden="true">·</span> ');
  }

  /**
   * The left menu from demo-start: modules {key: {on, plan}} decide each item. Absent = the template does not use
   * it (hidden); on = usable; off = dimmed with the cheapest plan that has it. Returns [{key, title, items}].
   */
  function buildMenu(sb) {
    var mods = sb.modules || {}, links = sb.links || {}, plans = publicPlans(sb.plans || []);
    var seats = (sb.seats || []).map(function (s) { return s.role; });
    function rank(k) { for (var i = 0; i < plans.length; i++) if (plans[i].key === k) return i; return 99; }
    function stateOf(keys) {
      var present = keys.filter(function (k) { return mods[k]; });
      if (!present.length) return null;
      if (present.some(function (k) { return mods[k].on; })) return { state: 'on' };
      var best = present.map(function (k) { return mods[k].plan; }).filter(Boolean)
        .sort(function (a, b) { return rank(a) - rank(b); })[0];
      if (best === 'nightlife' && !eventosOn()) return null; // only the hidden plan has it: not offered, so not shown
      return { state: 'locked', plan: best ? planOf(sb, best) : null };
    }
    var items = [];
    GUEST_ITEMS.forEach(function (d) {
      var st = d.module ? stateOf(d.module) : { state: 'on' };
      if (!st) return;
      var subs = [];
      if (d.link) {
        d.link.forEach(function (l, i) {
          if (links[l] && (!d.module[i] || !mods[d.module[i]] || mods[d.module[i]].on)) subs.push(l);
        });
        if (st.state === 'on' && !subs.length) return; // nothing was built to open
      }
      items.push({ key: d.key, group: d.group, kind: 'guest', label: d.label, icon: d.key, state: st.state, plan: st.plan || null, subs: subs });
    });
    TEAM_ITEMS.forEach(function (d) {
      if (d.needsBar && !(sb.has_bar || seats.indexOf('bar') >= 0)) return;
      var st = d.module ? stateOf([d.module]) : { state: 'on' };
      if (!st) return;
      if (st.state === 'on' && seats.length && seats.indexOf(d.key) < 0) return; // no member for that role
      items.push({ key: d.key, group: 'team', kind: 'team', label: d.label, icon: d.key, state: st.state, plan: st.plan || null, line: tours.LINES[d.key] });
    });
    return GROUPS.map(function (g) {
      return { key: g.key, title: g.title, items: items.filter(function (i) { return i.group === g.key; }) };
    }).filter(function (g) { return g.items.length; });
  }

  function findItem(menu, key) {
    for (var g = 0; g < menu.length; g++) for (var i = 0; i < menu[g].items.length; i++) if (menu[g].items[i].key === key) return menu[g].items[i];
    return null;
  }

  /** Frame names: a seat is `mz-demo:<role>` (lib/demo.ts namespaces its storage by it); guest pages are not seats. */
  function frameName(kind, key) { return (kind === 'team' ? 'mz-demo:' : 'mz-guest:') + key; }

  /**
   * Keeps at most `max` frames mounted, least recently shown dropped first. make(key) builds the element (its
   * frame name is stable per key, so a dropped seat comes back to the same storage); drop(el, key) unmounts it.
   */
  function FramePool(opts) {
    this.max = opts.max || 3;
    this.make = opts.make;
    this.drop = opts.drop || function () {};
    this.list = [];
  }
  FramePool.prototype.get = function (key) {
    for (var i = 0; i < this.list.length; i++) if (this.list[i].key === key) return this.list[i].el;
    return null;
  };
  FramePool.prototype.has = function (key) { return this.get(key) !== null; };
  FramePool.prototype.keys = function () { return this.list.map(function (x) { return x.key; }); };
  /** Shows `key` (most recent), building it if needed. Returns {el, created}. */
  FramePool.prototype.show = function (key) {
    for (var i = 0; i < this.list.length; i++) {
      if (this.list[i].key === key) {
        var hit = this.list.splice(i, 1)[0];
        this.list.push(hit);
        return { el: hit.el, created: false };
      }
    }
    var entry = { key: key, el: this.make(key) };
    this.list.push(entry);
    while (this.list.length > this.max) {
      var old = this.list.shift();
      this.drop(old.el, old.key);
    }
    return { el: entry.el, created: true };
  };
  FramePool.prototype.clear = function () {
    var self = this;
    this.list.splice(0).forEach(function (x) { self.drop(x.el, x.key); });
  };

  /**
   * new WaChats(phone): the 12 chats' messages for the phone, as demo-pulse reports them. Each message is kept once, by
   * its database row id, with that chat's pulse cursor. demo-play's replies are never kept: they carry the WhatsApp
   * message id, not the row id, so the next pulse would bring the same message again under another id (staging check
   * G4: every message twice after switching chats). A reply only asks for a pulse.
   */
  function WaChats(phone) {
    this.phone = phone;
    this.by = {};
  }
  WaChats.prototype.chat = function (conv) {
    return this.by[conv] || (this.by[conv] = { list: [], ids: {}, cursor: null });
  };
  /** Puts chat `conv` on the phone with the messages known so far. */
  WaChats.prototype.show = function (conv) {
    this.phone.show(conv, this.chat(conv).list);
  };
  /** A demo-play reply for chat `conv` (its messages are not kept, see above): true when that chat is on the phone,
      so the shell pulses right away. */
  WaChats.prototype.played = function (conv, reply, view) {
    return conv === view;
  };
  /** A pulse's answer for chat `conv`: keeps each new message once and the cursor. The phone gets the new ones when
      `conv` is the chat on screen (`view`). Returns how many were new. */
  WaChats.prototype.pulsed = function (conv, messages, cursor, view) {
    var st = this.chat(conv), fresh = [];
    (messages || []).forEach(function (m) {
      if (!m || !m.id || st.ids[m.id]) return;
      st.ids[m.id] = true;
      st.list.push(m);
      fresh.push(m);
    });
    if (cursor != null) st.cursor = cursor;
    if (conv === view && fresh.length) this.phone.add(fresh);
    return fresh.length;
  };

  /** Venues when the visitor switches plan (§2 mapping: Escala shows its 2; Nightlife keeps 2 when it had several). */
  function venuesFor(plan, current) {
    if (plan === 'escala') return 2;
    if (plan === 'nightlife') return (current || 1) > 1 ? 2 : 1;
    return 1;
  }

  /** «Quiero esto en mi negocio»: the site's first message (wa_oferta in build.py, source «demo») plus the demo the
      visitor built. site.js's OP.waHref adds the «Código socio» when the visitor came from a partner's link.
      Nightlife types have no plan on sale yet, so their message has no free-web line and no plan (CMO, 2026-12-09). */
  var NIGHT_TYPES = { discoteca: true, eventos: true };
  function waLink(label, planName, template) {
    var what = String(label || 'un negocio').toLowerCase();
    var t = NIGHT_TYPES[template] === true
      ? 'Hola, vengo de mezzita.com (demo). Probé la demo de ' + what + '. Mi local: ___'
      : 'Hola, vengo de mezzita.com (demo). Quiero mi web gratis, sin compromiso. Probé la demo de ' + what +
        ', plan ' + planName + '. Mi local: ___';
    if (root.OP && typeof root.OP.waHref === 'function') return root.OP.waHref(t);
    return 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(t);
  }
  /** The wizard's green WhatsApp button (wizard.js) once the visitor picked a nightlife type; null for the others. */
  function nightWaLink(template) {
    return NIGHT_TYPES[template] === true ? waLink(LABELS[template], '', template) : null;
  }

  function normalize(p) {
    p = p || {};
    var template = /^[a-z][a-z0-9_]{0,39}$/.test(p.template || '') ? p.template : 'restaurante';
    var plan = PLAN_KEYS.indexOf(p.plan) >= 0 && (eventosOn() || p.plan !== 'nightlife') ? p.plan : 'crece';
    var venues = Math.max(1, Math.min(3, parseInt(p.venues, 10) || 1));
    var name = String(p.name || '').replace(/[^\p{L}\p{N} .'&-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    var out = { template: template, plan: plan, venues: venues, name: name };
    if (p.prices && typeof p.prices === 'object') out.prices = p.prices;
    // one line over the spinner while it builds (the wizard's direct opening, ?abrir=1): plain text, escaped on output
    if (typeof p.intro === 'string' && p.intro.trim()) out.intro = p.intro.trim().slice(0, 160);
    return out;
  }

  // ------------------------------------------------------------------------------------------------ storage --

  function store(v) {
    try {
      if (v) root.sessionStorage.setItem(STORE, JSON.stringify(v));
      else root.sessionStorage.removeItem(STORE);
    } catch (e) { /* private mode: the demo still works, it just does not survive a reload */ }
  }
  function load() {
    try {
      var v = JSON.parse(root.sessionStorage.getItem(STORE) || 'null');
      var live = v && v.sb && v.params && Date.parse(v.sb.expires_at) > Date.now();
      return live && v.backend === api.pickBackend(root.location.search) ? v : null;
    } catch (e) { return null; }
  }

  // ---------------------------------------------------------------------------------------------- the shell --

  var D = root.document;
  var S = null; // the open demo
  function noop() {}

  function $(sel, ctx) { return (ctx || S.root).querySelector(sel); }
  function $$(sel, ctx) { return [].slice.call((ctx || S.root).querySelectorAll(sel)); }
  function emit(name, detail) {
    try { D.dispatchEvent(new CustomEvent('mezzita-demo:' + name, { detail: detail || {} })); } catch (e) { /* old browsers */ }
  }
  function host() {
    var h = D.getElementById('demo-vivo');
    if (!h) {
      h = D.createElement('div');
      h.id = 'demo-vivo';
      (D.getElementById('main') || D.body).appendChild(h);
    }
    return h;
  }
  function isWide() { return root.innerWidth >= WIDE; }
  function vivo() { return /[?&]vivo=1\b/.test(root.location.search); }

  function saved() {
    var v = load();
    return v ? Object.assign({}, v.params) : null;
  }

  function open(params, opts) {
    opts = opts || {};
    params = normalize(params);
    teardown();
    var backend = api.pickBackend(root.location.search);
    S = {
      params: params, backend: backend, client: api.client(backend), sb: null, menu: [], state: null,
      guest: null, guestSub: null, team: ['owner'], mside: 'guest', full: '', tour: null, toastT: null, toastQ: [], pt: null,
      pulsing: false, expired: false, played: {}, welcomeSeen: false, ambientNext: 0, timers: [],
      // WhatsApp: messages per conversation (WaChats, made with the phone), the one on the phone, the board as last pulsed
      convs: null, view: 1, chats: [], stages: {}, follow: null, approved: {}, told: {}, clockMs: 0, synced: false,
    };
    var s = S;
    s.keep = opts.keep || null;
    s.fresh = !opts.saved;
    var h = host();
    h.hidden = false;
    D.documentElement.classList.add('mz-demo-open');
    D.documentElement.classList.toggle('mz-demo-phone', !isWide());
    if (vivo()) D.documentElement.classList.add('mz-vivo');
    h.innerHTML = '<div class="mzd" data-state="building" data-layout="' + (isWide() ? 'wide' : 'phone') + '">' +
      '<div class="mzd-building" role="status">' + (params.intro ? '<p class="mzd-intro">' + esc(params.intro) + '</p>' : '') +
      '<span class="mzd-spin" aria-hidden="true"></span><p>' + BUILDING + '</p>' +
      '<small>Datos de ejemplo. Nada de lo que hagas aquí llega a un negocio real ni envía mensajes.</small></div></div>';
    S.root = h.firstChild;
    try { root.scrollTo(0, 0); } catch (e) { /* jsdom */ }
    emit('open', { params: params });
    var start = opts.sb ? Promise.resolve(opts.sb) : s.client.start(params);
    return start.then(function (sb) {
      if (s !== S) return null;
      sb.plan = api.planKey(sb);
      s.sb = sb;
      if (opts.saved) {
        // cursors stay null: the first pulse brings the conversation on the phone back whole
        s.welcomeSeen = Boolean(opts.saved.welcomeSeen);
        s.ambientNext = opts.saved.ambientNext || 0;
        s.clockMs = opts.saved.clockMs || 0;
        s.view = opts.saved.view || 1;
        s.waSaved = opts.saved.wa || null;
        if (opts.saved.guest) s.guest = opts.saved.guest;
        if (opts.saved.team) s.team = opts.saved.team;
      }
      if (opts.keep) {
        // a new sandbox for the same demo (rebuild): the visitor stays on the seats and the side they had open
        s.welcomeSeen = true;
        if (opts.keep.guest) s.guest = opts.keep.guest;
        if (opts.keep.team) s.team = opts.keep.team;
        if (opts.keep.mside) s.mside = opts.keep.mside;
      }
      checkPrice(sb, params);
      mount();
      emit('ready', { sandbox: sb.sandbox, plan: sb.plan, template: sb.template });
      return { sandbox: sb.sandbox, plan: sb.plan, template: sb.template };
    }, function (err) {
      if (s !== S) return null;
      failed(err);
      emit('error', { message: err.message, code: err.code });
      throw err;
    });
  }

  function resume() {
    var v = load();
    if (!v) return Promise.resolve(null);
    return open(v.params, { sb: v.sb, saved: v });
  }

  function restart() { return S ? open(S.params) : Promise.resolve(null); }

  /**
   * Hides the shell and gives the page back (the wizard shows again on mezzita-demo:close). The sandbox stays in
   * sessionStorage, so saved()/resume() reopen it (browser Back from #demo); {forget: true} drops it.
   */
  function close(opts) {
    if (S && S.sb && !(opts && opts.forget)) save();
    teardown();
    if (opts && opts.forget) store(null);
    var h = D.getElementById('demo-vivo');
    if (h) { h.innerHTML = ''; h.hidden = true; }
    D.documentElement.classList.remove('mz-demo-open', 'mz-vivo', 'mz-demo-phone');
    emit('close');
  }

  function teardown() {
    if (!S) return;
    var s = S;
    S = null;
    clearTimeout(s.pt);
    clearTimeout(s.toastT);
    clearInterval(s.tickT);
    s.timers.forEach(clearTimeout);
    if (s.timeline) s.timeline.stop();
    if (s.clock) s.clock.pause();
    if (s.ambient) s.ambient.stop();
    if (s.tour) s.tour.active = false;
    if (s.ro) s.ro.disconnect();
    if (s.off) s.off.forEach(function (f) { f(); });
    if (s.tpool) s.tpool.clear();
    if (s.gpool) s.gpool.clear();
  }

  function save() {
    if (!S || !S.sb) return;
    store({
      backend: S.backend, params: S.params, sb: S.sb, welcomeSeen: S.welcomeSeen,
      ambientNext: S.ambient ? S.ambient.next : S.ambientNext, guest: S.guest, team: S.team,
      clockMs: S.clock ? Math.round(S.clock.now()) : S.clockMs, view: S.view,
      wa: S.timeline ? S.timeline.progress() : S.waSaved || null,
    });
  }

  function checkPrice(sb, params) {
    var p = planOf(sb, sb.plan);
    var want = params.prices && params.prices[sb.plan];
    if (want != null && p.price_cents != null && Number(want) * 100 !== p.price_cents && root.console) {
      root.console.warn('[demo] plan price differs: site Bs ' + want + ', backend ' + bs(p.price_cents));
    }
  }

  // ------------------------------------------------------------------------------------------------- markup --

  function menuHtml(menu, sheet) {
    return menu.map(function (g) {
      return '<div class="mzd-group" role="group" aria-label="' + esc(g.title) + '"><p class="mzd-gt" aria-hidden="true"><span>' + esc(g.title) + '</span></p>' +
        g.items.map(function (it) {
          var locked = it.state === 'locked';
          var chip = locked && it.plan ? '<span class="mzd-chip">' + icon('lock') + 'Plan ' + esc(it.plan.name) + '</span>' : '';
          var aria = it.label + (locked && it.plan ? ', viene en el plan ' + it.plan.name : '');
          return '<button type="button" class="mzd-item' + (locked ? ' is-locked' : '') + '" data-item="' + it.key + '" data-kind="' + it.kind +
            '" aria-label="' + esc(aria) + '"' + (sheet ? '' : ' title="' + esc(it.label) + '"') + '>' +
            '<span class="mzd-ic">' + icon(it.icon) + '</span><span class="mzd-tx"><b>' + esc(it.label) + '</b>' +
            (it.line ? '<small>' + esc(it.line) + '</small>' : '') + chip + '</span></button>';
        }).join('') + '</div>';
    }).join('');
  }

  function shellHtml(sb) {
    var p = planOf(sb, sb.plan);
    var label = sb.label || LABELS[sb.template] || '';
    var want = waLink(label, p.name, sb.template);
    var venue = (sb.org && sb.org.name) || '';
    return '' +
      '<header class="mzd-top">' +
        '<div class="mzd-id"><span class="mzd-dot" aria-hidden="true"></span><span class="mzd-note">Demo · datos de ejemplo</span>' +
          '<b class="mzd-venue" title="' + esc(venue) + '">' + esc(venue) + '</b></div>' +
        '<div class="mzd-plan"><span class="mzd-planchip">' + planHtml(p) + '</span>' +
          '<button type="button" class="mzd-link" data-act="plans">Cambiar</button></div>' +
        '<button type="button" class="mzd-planbtn" data-act="plans" aria-label="' + esc(planLabel(p)) + '. Cambiar de plan">Plan ' + esc(p.name) +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></button>' +
        '<div class="mzd-acts"><button type="button" class="mzd-ghost" data-act="guide">Guía</button>' +
          '<button type="button" class="mzd-ghost" data-act="restart">Reiniciar</button>' +
          '<a class="btn btn-primary mzd-want" href="' + esc(want) + '" target="_blank" rel="noopener">Quiero esto en mi negocio</a></div>' +
      '</header>' +
      '<div class="mzd-seg" role="group" aria-label="Qué lado ver"><button type="button" data-side="guest"><b>Cliente</b><small data-cur="guest"></small></button>' +
        '<button type="button" data-side="team"><b>Equipo</b><small data-cur="team"></small></button></div>' +
      '<div class="mzd-body">' +
        '<nav class="mzd-menu" aria-label="Qué ver en la demo">' + menuHtml(S.menu, false) + '</nav>' +
        '<div class="mzd-stage">' +
          '<section class="mzd-pane mzd-guest" aria-label="Lo que ve tu cliente">' +
            '<div class="mzd-pane-hd"><span class="mzd-pane-t" data-t="guest"></span><span class="mzd-subs" role="group" aria-label="Qué ver"></span>' +
              '<button type="button" class="mzd-link mzd-full" data-act="full" data-pane="guest">Ver en computadora</button></div>' +
            '<div class="mzd-pane-bd"><div class="mzd-device"><div class="mzd-screen"><div class="mzd-wa" hidden></div><div class="mzd-gframes"></div></div></div></div>' +
          '</section>' +
          '<section class="mzd-pane mzd-team" aria-label="Tu equipo y tu sistema">' +
            '<div class="mzd-pane-hd"><span class="mzd-pane-t" data-t="team"></span><small class="mzd-pane-l"></small>' +
              '<button type="button" class="mzd-link mzd-full" data-act="full" data-pane="team">Pantalla completa</button></div>' +
            '<div class="mzd-pane-bd mzd-seats"></div>' +
          '</section>' +
        '</div>' +
        '<div class="mzd-rail" hidden role="region" aria-label="Recorrido"><div class="mzd-rail-bar" aria-hidden="true"><i></i></div><div class="mzd-rail-in">' +
          '<div class="mzd-rail-tx"><div class="mzd-rail-hd"><p class="mzd-rail-k"></p>' +
            '<button type="button" class="mzd-link mzd-rail-more" data-act="tour-more" aria-expanded="false" hidden>Ver más</button>' +
            '<button type="button" class="mzd-x mzd-rail-x" data-act="tour-exit" aria-label="Explorar por mi cuenta">' + icon('close') + '</button></div>' +
            '<p class="mzd-rail-b" aria-live="polite"></p><ol class="mzd-taps" role="list" aria-label="Qué tocar, en orden" hidden></ol></div>' +
          '<div class="mzd-rail-acts"><button type="button" class="mzd-ghost mzd-rail-sheet" data-act="sheet" aria-haspopup="dialog">' + icon('grid') + '<span>Guía</span></button>' +
          '<a class="btn btn-primary mzd-mwant mzd-rail-want" href="' + esc(want) + '" target="_blank" rel="noopener">Quiero esto en mi negocio</a>' +
          '<button type="button" class="mzd-ghost mzd-rail-exit" data-act="tour-exit">Explorar por mi cuenta</button>' +
          '<button type="button" class="btn btn-primary mzd-rail-next" data-act="tour-next">Siguiente</button></div></div></div>' +
        '<div class="mzd-toast" role="status" aria-live="polite" hidden></div>' +
        '<div class="mzd-coach" hidden role="region" aria-label="Empieza aquí"></div>' +
      '</div>' +
      '<div class="mzd-mbar"><button type="button" class="mzd-mbtn" data-act="sheet" aria-haspopup="dialog">' + icon('grid') + '<span>Guía</span></button>' +
        '<a class="btn btn-primary mzd-mwant" href="' + esc(want) + '" target="_blank" rel="noopener">Quiero esto en mi negocio</a></div>' +
      '<div class="mzd-sheet" hidden role="dialog" aria-modal="true" aria-label="Guía">' +
        '<div class="mzd-sheet-card">' +
          '<div class="mzd-sheet-hd"><div><b>' + esc(venue) + '</b><small>' + planHtml(p) + ' <button type="button" class="mzd-link" data-act="plans">Cambiar</button></small></div>' +
            '<button type="button" class="mzd-x" data-act="sheet-close" aria-label="Cerrar">' + icon('close') + '</button></div>' +
          '<div class="mzd-sheet-acts"><button type="button" class="mzd-ghost" data-act="guide">Recorridos</button><button type="button" class="mzd-ghost" data-act="restart">Reiniciar</button>' +
            '<a class="btn btn-primary" href="' + esc(want) + '" target="_blank" rel="noopener">Quiero esto en mi negocio</a></div>' +
          '<nav class="mzd-sheet-menu" aria-label="Qué ver en la demo">' + menuHtml(S.menu, true) + '</nav>' +
          '<p class="mzd-sheet-ft"><button type="button" class="mzd-ghost" data-act="exit">Salir de la demo</button></p>' +
        '</div></div>' +
      '<div class="mzd-modal" hidden><div class="mzd-modal-card" role="dialog" aria-modal="true" tabindex="-1"></div></div>';
  }

  // ------------------------------------------------------------------------------------------------- mount --

  function mount() {
    var sb = S.sb;
    if (S.client.mock) {
      root.MezzitaDemo.__mock = S.client;
      root.MezzitaDemo.__sandbox = sb;
    }
    S.menu = buildMenu(sb);
    S.root.innerHTML = shellHtml(sb);
    S.root.setAttribute('data-state', 'ready');
    S.root.setAttribute('data-full', '');
    layout();

    var names = {};
    (sb.wa_timeline || []).forEach(function (c) { names[c.conv] = c.guest_name; });
    S.phone = new phoneMod.Phone($('.mzd-wa'), {
      venue: sb.org && sb.org.name,
      names: names,
      onPick: viewChat,
      onLink: openLink,
    });
    S.convs = new WaChats(S.phone);

    S.tpool = new FramePool({ max: POOL_TEAM, make: makeSeat, drop: dropEl });
    S.gpool = new FramePool({ max: POOL_GUEST, make: makeGuest, drop: dropEl });

    var first = findItem(S.menu, S.guest);
    if (!first || first.state !== 'on' || first.kind !== 'guest') {
      var wa = findItem(S.menu, 'whatsapp');
      S.guest = wa && wa.state === 'on' ? 'whatsapp' : 'site';
    }
    var team = (S.team || []).filter(function (r) { var it = findItem(S.menu, r); return it && it.state === 'on'; });
    showGuest(S.guest, null, true);
    showTeam(team.length ? team : ['owner'], true);
    side(S.mside);

    bind();
    S.ambient = new tours.Ambient(sb.ambient_timeline || (sb.wa && sb.wa.ambient) || [], function (i, ev) {
      var s = S;
      s.client.play(s.sb, { script: 'ambient', event: ev && ev.event != null ? ev.event : i }).then(function (r) {
        if (s !== S) return;
        tell(r, null);
        save();
        schedulePulse(600);
      }, function (err) { if (s === S && err && err.expired) expired(); });
    }, { from: S.ambientNext });
    S.ambient.start();
    if (D.hidden) S.ambient.hold();

    // The 12 WhatsApp conversations: the shell owns the clock (active seconds) and fires each beat when due. It
    // starts ticking after the first pulse has brought the stored progress, so a reload never replays a beat.
    if (S.fresh) S.clockMs = Math.max(S.clockMs || 0, firstChatLead(sb.wa_timeline));
    S.clock = new tours.ActiveClock({ from: S.clockMs, speed: speed() });
    if (!D.hidden) S.clock.start();
    S.timeline = new tours.WaTimeline(sb.wa_timeline || [], {
      now: function () { return S.clock.now(); },
      play: function (conv, beat) { return S.client.play(S.sb, { conv: conv, beat: beat }); },
      wait: function (b) { return selling() && b.type === 'staff'; },
      onResult: onBeat,
      onError: function (c, err) { if (err && err.expired) expired(); },
    });
    if (S.waSaved) S.timeline.sync(S.waSaved.done, S.waSaved.stopped); // the progress this tab had before a reload
    S.tickT = setInterval(function () { if (S && S.synced && !D.hidden) S.timeline.tick(); }, 500);

    S.convs.show(S.view);
    save();
    pulse();
    // Open on the product (owner, 2026-12-17): no tour picker in front of it, a small «Empieza aquí» card beside it
    if (!S.welcomeSeen) coach(true);
  }

  /** The recorrido is on a step where the visitor sells (tours.js `hold`). */
  function selling() {
    var st = S.tour && S.tour.step();
    return Boolean(st && st.hold);
  }

  /** Active ms to start the clock at, so the earliest scripted chat begins FIRST_CHAT_S seconds after the shell shows. */
  function firstChatLead(timeline) {
    var starts = (timeline || []).filter(function (c) { return c.beats && c.beats.length; })
      .map(function (c) { return Number(c.start_s) || 0; });
    if (!starts.length) return 0;
    return Math.max(0, (Math.min.apply(null, starts) - FIRST_CHAT_S) * 1000);
  }

  /** ?demo_speed=N (1–20) runs the clock faster, on the mock only: for the screenshot tool. */
  function speed() {
    var m = /[?&]demo_speed=(\d+)/.exec(root.location.search);
    return S.client.mock && m ? Math.max(1, Math.min(20, Number(m[1]))) : 1;
  }

  // ------------------------------------------------------------------------------------------ WhatsApp --

  function viewChat(conv) {
    S.view = conv;
    S.convs.show(conv);
    S.phone.setChats(S.chats);
    save();
    schedulePulse(0);
  }

  /** A beat came back from demo-play: its toasts, the order the recorrido follows. Its messages reach the phone
      through the pulse it asks for (WaChats). */
  function onBeat(c, r) {
    if (!S) return;
    var now = S.convs.played(c.conv, r, S.view);
    (r.did || []).forEach(function (d) {
      if (d.actor === 'cashier' && d.action === 'approve') S.approved[c.conv] = true;
    });
    // a replayed beat answers its stored body (did included): tell it once
    var k = c.conv + ':' + r.beat;
    if (!S.told[k]) { S.told[k] = true; tell(r, c); }
    observe(null);
    schedulePulse(now ? 150 : 800);
  }

  /**
   * Toasts for what the demo did by itself (addendum §6), one at a time. Not while a recorrido runs: its rail
   * already says what is happening.
   */
  function tell(r, c) {
    if (S.tour && S.tour.active) return;
    var who = c ? String(c.guest_name || '') : '';
    (r.did || []).forEach(function (d) {
      var n = d.ticket_number ? ' #' + d.ticket_number : '';
      var a = d.actor + ':' + d.action;
      if (a === 'guest:new_chat') toast('Nuevo chat de WhatsApp: ' + who, 'board');
      else if (a === 'assistant:order') toast('Pedido' + n + ' por WhatsApp: está en «Pedidos por confirmar».');
      else if (a === 'assistant:reservation') toast('Nueva reserva por WhatsApp: ' + who);
      else if (a === 'assistant:handoff') toast(who + ' pide hablar con una persona. Respóndele desde el tablero.', 'board');
      else if (a === 'cashier:approve') toast('Caja aceptó el pedido' + n + ' (automático en la demo)');
      else if (d.action === 'ready') toast((d.actor === 'bar' ? 'Barra marcó' : d.actor === 'kitchen_bar' ? 'Cocina y barra marcaron' : 'Cocina marcó') + ' listo el pedido' + n + ' (automático en la demo)');
      else if (a === 'cashier:dispatch') toast('El pedido' + n + ' salió en camino (automático en la demo)');
      else if (a === 'guest:web_order') toast('Nuevo pedido desde el menú web.');
      else if (a === 'guest:web_reservation') toast('Nueva reserva desde el menú web.');
    });
  }

  /** Sends a seat with a WhatsApp board (owner, admin or cashier) to it. */
  function toBoard() {
    var seat = ['owner', 'admin', 'cashier'].filter(function (r) { return (S.shown || []).indexOf(r) >= 0; })[0] || 'owner';
    showTeam([seat]);
    side('team');
    goTo(seat, '/whatsapp');
  }

  /** A link in a chat: app and site pages open in the phone; anything else in a new tab. */
  function openLink(url, e) {
    var target;
    try { target = new URL(url, root.location.href); } catch (x) { return; }
    var app = S.client.appOrigin(S.sb);
    var inPhone = S.client.mock || target.origin === app || target.origin === root.location.origin;
    if (!inPhone) return;
    if (e) e.preventDefault();
    S.linkUrl = target.href;
    var w = S.gpool.get('link');
    var f = w && w.querySelector('iframe');
    if (f && !S.client.mock) f.src = S.linkUrl;
    showGuest('link');
    side('guest');
  }

  function bind() {
    var s = S;
    s.off = [];
    function on(t, ev, f, o) { t.addEventListener(ev, f, o); s.off.push(function () { t.removeEventListener(ev, f, o); }); }
    on(s.root, 'click', onClick);
    on(D, 'keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('.mzd-modal').hidden && $('.mzd-modal').getAttribute('data-sticky') !== '1') modal(null);
      else if (!$('.mzd-sheet').hidden) sheet(false);
    });
    on(D, 'visibilitychange', function () {
      if (D.hidden) { clearTimeout(s.pt); s.clock.pause(); s.ambient && s.ambient.hold(); save(); }
      else { s.clock.start(); s.ambient && s.ambient.release(); pulse(); }
    });
    on(root, 'resize', layout);
    // The menu opens on hover and on keyboard focus, and folds as soon as an item is chosen (it covers the guest's
    // phone while open). A plain :focus-within would keep it open after every click.
    var menu = $('.mzd-menu');
    var kb = false;
    on(D, 'keydown', function (e) { if (e.key === 'Tab') kb = true; }, true);
    on(D, 'pointerdown', function () { kb = false; }, true);
    on(menu, 'mouseenter', function () { if (!menu.hasAttribute('data-folded')) menu.classList.add('is-open'); });
    on(menu, 'mouseleave', function () {
      menu.removeAttribute('data-folded');
      if (!(kb && menu.contains(D.activeElement))) menu.classList.remove('is-open');
    });
    on(menu, 'focusin', function () { if (kb) menu.classList.add('is-open'); });
    on(menu, 'focusout', function (e) { if (!menu.contains(e.relatedTarget)) menu.classList.remove('is-open'); });
    if (typeof ResizeObserver === 'function') {
      s.ro = new ResizeObserver(function () { scale(); });
      s.ro.observe($('.mzd-stage'));
    }
  }

  function onClick(e) {
    var t = e.target.closest('[data-item],[data-act],[data-side],[data-sub],[data-tour],[data-plan]');
    if (!t || !S.root.contains(t)) return;
    if (t.hasAttribute('data-item')) {
      var m = t.closest('.mzd-menu');
      if (m) { m.classList.remove('is-open'); m.setAttribute('data-folded', ''); }
      choose(t.getAttribute('data-item'));
      if (t.closest('.mzd-sheet')) sheet(false);
      return;
    }
    if (t.hasAttribute('data-side')) return side(t.getAttribute('data-side'));
    if (t.hasAttribute('data-sub')) return showGuest('entry', t.getAttribute('data-sub'));
    if (t.hasAttribute('data-tour')) { modal(null); return startTour(t.getAttribute('data-tour')); }
    if (t.hasAttribute('data-plan')) { modal(null); return switchPlan(t.getAttribute('data-plan')); }
    var act = t.getAttribute('data-act');
    if (act === 'plans') { sheet(false); plansModal(); }
    else if (act === 'guide') { sheet(false); coach(false); welcome(); }
    else if (act === 'restart') { sheet(false); confirmRestart(); }
    else if (act === 'do-restart') { modal(null); open(S.params).catch(noop); }
    else if (act === 'reopen') rebuild();
    else if (act === 'exit') { sheet(false); if ($('.mzd-modal')) closing(null, 'exit'); else close(); }
    else if (act === 'exit-now') close();
    else if (act === 'exit-new') close({ forget: true });
    else if (act === 'board') toBoard();
    else if (act === 'back-chat') showGuest('whatsapp');
    else if (act === 'explore') { modal(null); coach(false); S.welcomeSeen = true; save(); }
    else if (act === 'modal-close') modal(null);
    else if (act === 'sheet') sheet(true);
    else if (act === 'sheet-close') sheet(false);
    else if (act === 'full') full(t.getAttribute('data-pane'));
    else if (act === 'tour-next' && S.tour) S.tour.next();
    else if (act === 'tour-exit' && S.tour) S.tour.exit();
    else if (act === 'tour-more') more(!$('.mzd-rail').classList.contains('is-more'));
  }

  function choose(key) {
    var it = findItem(S.menu, key);
    if (!it) return;
    if (it.state === 'locked') return lockedModal(it);
    if (it.kind === 'guest') { showGuest(key); side('guest'); }
    else { showTeam([key]); side('team'); }
    save();
  }

  // ---------------------------------------------------------------------------------------------- frames --

  function iframe(name, title) {
    var f = D.createElement('iframe');
    f.name = name;
    f.title = title;
    f.setAttribute('allow', 'camera; clipboard-write');
    f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    return f;
  }

  function makeSeat(role) {
    var it = findItem(S.menu, role) || { label: role };
    var wrap = D.createElement('div');
    wrap.className = 'mzd-seat';
    wrap.setAttribute('data-role', role);
    wrap.born = Date.now();
    var f = iframe(frameName('team', role), it.label + ' · demo');
    f.addEventListener('load', function () { wrap.loaded = true; });
    seatSrc(S, f, role);
    var tag = '<span class="mzd-seat-t">' + esc(it.label) + '</span>';
    if (role === 'waiter') {
      wrap.setAttribute('data-device', 'phone');
      wrap.innerHTML = tag + '<div class="mzd-device"><div class="mzd-screen"></div></div>';
      wrap.querySelector('.mzd-screen').appendChild(f);
    } else {
      wrap.innerHTML = tag;
      wrap.appendChild(f);
    }
    $('.mzd-seats').appendChild(wrap);
    return wrap;
  }

  function lastSegment(path) { return path ? String(path).split(/[?#]/)[0].split('/').filter(Boolean).pop() || '' : ''; }

  /**
   * The demo venue's own website, with its cart and checkout (demo-sites-design.md §6):
   * <site>/?tpl&org&venue, plus #carta (menu), mesa=<token> (table), reservar=1, evento=<slug>. Empty when this
   * backend has no site yet: the guest layer then falls back to the app's own guest page.
   */
  function siteUrl(sb, origin, key) {
    if (!origin) return '';
    var u;
    try { u = new URL(origin, 'https://mezzita.com'); } catch (e) { return ''; }
    var links = sb.links || {};
    var v = (sb.venues && sb.venues[0]) || {};
    var set = function (k, val) { if (val && !u.searchParams.has(k)) u.searchParams.set(k, val); };
    set('tpl', sb.template);
    set('org', sb.org && sb.org.slug);
    set('venue', v.slug);
    if (key === 'table') { if (!links.table) return ''; u.searchParams.set('mesa', lastSegment(links.table)); }
    if (key === 'reserve') u.searchParams.set('reservar', '1');
    if (key === 'tickets') { if (!links.event) return ''; u.searchParams.set('evento', lastSegment(links.event)); }
    if (key === 'menu') u.hash = 'carta';
    return u.href;
  }

  function guestPath(key) {
    var sb = S.sb, links = sb.links || {};
    if (key === 'link') return S.linkUrl || '';
    var site = siteUrl(sb, S.client.siteOrigin(sb), key);
    if (site && key !== 'entry' && key !== 'wristband') return site;
    // fallback: the app's own guest pages (the venue's web menu stands in for its website)
    var map = { site: 'menu', menu: 'menu', table: 'table', reserve: 'reserve', tickets: 'event', entry: 'entry', wristband: 'wristband' };
    return links[map[key]] ? S.client.guestUrl(sb, links[map[key]]) : '';
  }

  /** «casabrasa.bo/carta»: the address the browser bar shows; never the real host. */
  var BAR_PATH = { site: '', menu: '/carta', table: '/mesa', reserve: '/reservar', tickets: '/entradas', entry: '/mi-entrada', wristband: '/mi-manilla', link: '/pedido' };
  function address(sb, key) {
    var host = String((sb.org && sb.org.name) || 'mi-local').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '') || 'milocal';
    return host + '.bo' + (BAR_PATH[key] || '');
  }

  function makeGuest(key) {
    var it = findItem(S.menu, key === 'wristband' ? 'entry' : key) || { label: key };
    var f = iframe(frameName('guest', key), (SUB_LABEL[key] || it.label) + ' · demo');
    if (S.client.mock) f.srcdoc = S.client.page(key, S.sb); // the mock has stand-ins for every guest page
    else f.src = guestPath(key);
    var wrap = D.createElement('div');
    wrap.className = 'mzd-gframe';
    wrap.setAttribute('data-key', key);
    wrap.innerHTML = '<div class="mzd-urlbar" aria-hidden="true"><i></i><i></i><i></i><span>' + icon('lock') + '<b>' +
      esc(address(S.sb, key)) + '</b></span></div>';
    wrap.appendChild(f);
    $('.mzd-gframes').appendChild(wrap);
    return wrap;
  }

  function dropEl(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }

  /** A seat frame's address: a fresh /demo/entrar for the role (the mock's stand-in page on the mock). */
  function seatSrc(s, f, role) {
    if (s.client.mock) f.srcdoc = s.client.page(role, s.sb);
    else f.src = s.client.seatUrl(s.sb, role);
  }

  /**
   * The same, with a full page load. A seat already on /demo/entrar (after a failed replay) that gets the same path
   * with only a new hash does a same-document navigation: the app's sign-in does not run again and the seat stays on
   * «Tu demo se cerró» (demo lane, live on f0f6371). So the frame goes through about:blank first and gets its address
   * once that page has loaded. No query string: the app's router does not expect one on /demo/entrar. The mock's
   * srcdoc always reloads.
   */
  function reloadSeat(s, f, role) {
    if (s.client.mock) return seatSrc(s, f, role);
    var done = false, t = null;
    function go() {
      if (done) return;
      done = true;
      clearTimeout(t);
      if (f.removeEventListener) f.removeEventListener('load', go);
      seatSrc(s, f, role);
    }
    if (f.addEventListener) f.addEventListener('load', go);
    f.src = 'about:blank';
    t = setTimeout(go, 1500); // a load event that never comes
  }

  // ----------------------------------------------------------------------------------- a seat asks to reopen --
  // mezzita-app PR 444: a seat that lost its session, or whose sandbox expired, and cannot sign back in by itself posts
  // {type: 'mz-demo:reopen', seat} to the shell when the visitor taps «Entrar» or «Volver a abrir».

  /** {seat, frame} when the message comes from that seat's own frame at the app's origin; null for anything else. */
  function reopenSeat(e, s) {
    if (!e || !s || !s.sb || !s.tpool) return null;
    // the mock's seats are srcdoc frames: they share the page's origin
    var origin = s.client.mock ? root.location && root.location.origin : s.client.appOrigin(s.sb);
    if (!origin || e.origin !== origin) return null;
    var d = e.data;
    if (!d || d.type !== 'mz-demo:reopen' || typeof d.seat !== 'string') return null;
    var w = s.tpool.get(d.seat), f = w && w.querySelector('iframe');
    if (!f || !e.source || f.contentWindow !== e.source) return null;
    return { seat: d.seat, frame: f };
  }

  /**
   * Opens the seat again. Whether the sandbox still lives is asked with the shell's own pulse (demo-pulse: the status
   * call it makes every few seconds anyway, outside demo-start's build limit; 410, or 403 demo_key after the sweep,
   * mean it is gone). Alive: that frame gets a fresh /demo/entrar. Gone: one rebuild of the same demo. One check at a
   * time, so a burst of messages builds at most once.
   */
  function reopen(e, s) {
    var hit = reopenSeat(e, s);
    if (!hit || s.reopening) return null;
    s.reopening = true;
    function stale() { return S && S !== s; } // the visitor restarted or left meanwhile
    var check = s.expired ? Promise.reject(api.DemoError('demo_expired', 410))
      : s.client.pulse(s.sb, { conv: s.view, cursor: s.convs ? s.convs.chat(s.view).cursor : null });
    return check.then(function () {
      s.reopening = false;
      if (!stale()) reloadSeat(s, hit.frame, hit.seat);
    }, function (err) {
      s.reopening = false;
      if (stale()) return;
      if (err && err.expired) rebuild();
      else reloadSeat(s, hit.frame, hit.seat); // a network blip: the seat tries its own sign-in again
    });
  }

  /**
   * A new sandbox for the same demo (template, plan, venues, name), with the seats and side the visitor had open:
   * «Abrir de nuevo» after the demo closed and a seat's «Volver a abrir». One build per call; a refusal (429 included)
   * shows its message on the shell's error screen.
   */
  function rebuild() {
    if (!S) return;
    open(S.params, { keep: { guest: S.guest, team: S.team, mside: S.mside } }).catch(noop);
  }

  // registered once, for every demo this page opens
  if (typeof root.addEventListener === 'function' && D) root.addEventListener('message', function (e) { if (S) reopen(e, S); });

  function showGuest(key, sub, quiet) {
    // 'link': a page opened from a chat (payment, menu, event), shown in the phone under WhatsApp
    var it = key === 'link' ? { key: 'link', label: 'WhatsApp', state: 'on', subs: [] } : findItem(S.menu, key);
    if (!it || it.state !== 'on') return;
    S.guest = key === 'link' ? 'whatsapp' : key;
    var wa = key === 'whatsapp';
    if (wa && S.full === 'guest') full('guest'); // the phone has no desktop view: back to both panes
    $('.mzd-wa').hidden = !wa;
    var fk = null;
    if (key === 'entry') {
      S.guestSub = sub && it.subs.indexOf(sub) >= 0 ? sub : S.guestSub && it.subs.indexOf(S.guestSub) >= 0 ? S.guestSub : it.subs[0];
      fk = S.guestSub;
    } else if (!wa) fk = key;
    if (fk) S.gpool.show(fk);
    $$('.mzd-gframe').forEach(function (f) { f.hidden = f.getAttribute('data-key') !== fk; });
    $('.mzd-guest').setAttribute('data-kind', wa ? 'wa' : 'frame');
    $('[data-t="guest"]').textContent = it.label;
    $('.mzd-subs').innerHTML = key === 'link' ? '<button type="button" data-act="back-chat">Volver al chat</button>' :
      key === 'entry' && it.subs.length > 1 ? it.subs.map(function (k) {
        return '<button type="button" data-sub="' + k + '" aria-pressed="' + (k === fk) + '">' + SUB_LABEL[k] + '</button>';
      }).join('') : '';
    current();
    if (!quiet) schedulePulse(400);
  }

  function showTeam(roles, quiet) {
    roles = [].concat(roles).filter(function (r) { var it = findItem(S.menu, r); return it && it.state === 'on'; });
    if (!roles.length) return;
    var duo = roles.length > 1 && S.root.getAttribute('data-layout') === 'wide' && root.innerWidth >= DUO && S.full !== 'guest';
    var shown = duo ? roles.slice(0, 2) : roles.slice(0, 1);
    S.team = roles;
    S.shown = shown;
    shown.forEach(function (r) { S.tpool.show(r); });
    $$('.mzd-seat').forEach(function (w) { w.hidden = shown.indexOf(w.getAttribute('data-role')) < 0; });
    var seats = $('.mzd-seats');
    seats.toggleAttribute('data-duo', duo);
    if (duo) shown.forEach(function (r, i) { var w = S.tpool.get(r); if (w) w.style.order = i; });
    var a = findItem(S.menu, shown[0]);
    $('[data-t="team"]').textContent = shown.map(function (r) { return findItem(S.menu, r).label; }).join(' y ');
    $('.mzd-pane-l').textContent = duo ? '' : (a.line || '');
    current();
    if (!quiet) schedulePulse(400);
    scale();
  }

  /** Guide shortcut into a seat (lib/demo.ts accepts it from the allowed parent origins only). */
  function goTo(role, path) {
    if (S.client.mock || !path) return;
    var w = S.tpool.get(role);
    var f = w && w.querySelector('iframe');
    var origin = S.client.appOrigin(S.sb);
    if (!f || !origin) return;
    function post() { try { f.contentWindow.postMessage({ type: 'mz-demo:go', to: path }, origin); } catch (e) { /* frame gone */ } }
    if (w.loaded) post();
    else f.addEventListener('load', post, { once: true });
    // A new seat signs in first (/demo/entrar), so repeat the shortcut until it has landed on its home.
    [1500, 4000].forEach(function (ms) {
      var left = w.born + ms - Date.now();
      if (left > 0) S.timers.push(setTimeout(post, left));
    });
  }

  function current() {
    var shown = S.shown || [];
    $$('[data-item]').forEach(function (b) {
      var k = b.getAttribute('data-item');
      var on = b.getAttribute('data-kind') === 'guest' ? k === S.guest : shown.indexOf(k) >= 0;
      b.setAttribute('aria-current', on ? 'true' : 'false');
    });
    // the phone's «Cliente | Equipo» switch says what each side is showing
    var g = findItem(S.menu, S.guest);
    var cg = $('[data-cur="guest"]');
    var ct = $('[data-cur="team"]');
    if (cg) cg.textContent = g ? g.label : '';
    if (ct) ct.textContent = shown.map(function (r) { var it = findItem(S.menu, r); return it ? it.label : r; }).join(' y ');
  }

  // ---------------------------------------------------------------------------------------------- layout --

  function layout() {
    if (!S || !S.root) return;
    var wide = isWide();
    var was = S.root.getAttribute('data-layout');
    S.root.setAttribute('data-layout', wide ? 'wide' : 'phone');
    D.documentElement.classList.toggle('mz-demo-phone', !wide);
    if (S.sb && was !== S.root.getAttribute('data-layout') && S.team) showTeam(S.team, true);
    if (S.tour && S.tour.active) more($('.mzd-rail').classList.contains('is-more')); // re-measure, keep it open or folded
    else railH();
    scale();
  }

  /** Phones are 390 × 800 of content in a 10 px bezel (410 × 820), scaled to the stage's free height. */
  function scale() {
    if (!S || !S.root || !S.sb) return;
    var st = $('.mzd-stage');
    if (!st) return;
    var cs = root.getComputedStyle(st);
    var h = st.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 40; // 40: the pane header
    var k = Math.max(0.45, Math.min(1, h / 820));
    S.root.style.setProperty('--k', k.toFixed(3));
    // the POS keeps the order in a drawer («Ver pedido») under 768 px, beside the menu from there on
    var f = $('.mzd-seat:not([hidden]) iframe');
    S.root.toggleAttribute('data-narrow', Boolean(f && f.clientWidth < 768));
    railH(); // one tap more or less in the list
  }

  function side(which) {
    S.mside = which === 'team' ? 'team' : 'guest';
    S.root.setAttribute('data-mside', S.mside);
    $$('.mzd-seg [data-side]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-side') === S.mside)); });
    current();
  }

  function full(pane) {
    S.full = S.full === pane ? '' : pane;
    S.root.setAttribute('data-full', S.full);
    // the guest side shows the venue site at desktop width (its side panels); the team side takes the whole stage
    $$('[data-act="full"]').forEach(function (b) {
      b.textContent = b.getAttribute('data-pane') === 'guest' ? (S.full === 'guest' ? 'Ver en celular' : 'Ver en computadora') :
        (S.full === 'team' ? 'Ver los dos' : 'Pantalla completa');
    });
    showTeam(S.team, true);
  }

  function sheet(show) {
    var sh = $('.mzd-sheet');
    if (!sh) return;
    sh.hidden = !show;
    if (show) { var b = sh.querySelector('[aria-current="true"]') || sh.querySelector('button'); if (b) b.focus(); }
    else { var m = $('.mzd-mbtn'); if (m && S.root.getAttribute('data-layout') === 'phone') m.focus(); }
  }

  // ---------------------------------------------------------------------------------------------- modals --

  function modal(html, opts) {
    opts = opts || {};
    var m = $('.mzd-modal');
    if (!m) return;
    if (html == null) {
      m.hidden = true;
      m.removeAttribute('data-sticky');
      if (S.lastFocus && S.lastFocus.focus) S.lastFocus.focus();
      return;
    }
    S.lastFocus = D.activeElement;
    var card = m.firstChild;
    card.innerHTML = html;
    card.setAttribute('aria-label', opts.label || '');
    m.toggleAttribute('data-sticky', Boolean(opts.sticky));
    if (opts.sticky) m.setAttribute('data-sticky', '1');
    m.hidden = false;
    card.focus(); // the dialog itself: announced, and no focus ring on a button the visitor did not pick
  }

  function welcome() {
    var list = availableTours();
    modal('<div class="mzd-mh"><div><b>¿Cómo quieres verlo?</b><span>Elige un recorrido guiado o explora por tu cuenta.</span></div>' +
      '<button type="button" class="mzd-x" data-act="explore" aria-label="Cerrar y explorar por mi cuenta">' + icon('close') + '</button></div>' +
      '<div class="mzd-tours">' + list.map(function (t) {
        return '<button type="button" class="mzd-tour" data-tour="' + t.key + '"><b>' + esc(t.title) + '</b><small>' + esc(t.line) +
          '</small><span class="mzd-tour-n">' + t.steps.length + ' pasos</span></button>';
      }).join('') + '</div>' +
      '<div class="mzd-mf"><button type="button" class="mzd-ghost" data-act="explore">Explorar por mi cuenta</button></div>', { label: '¿Cómo quieres verlo?' });
  }

  /**
   * «Empieza aquí»: the first thing a lead sees after the build, beside the product and never in front of it (owner,
   * 2026-12-17). On phones it sits in the page flow above the bottom bar, so the self-typing chat stays in view. Its ×
   * is the old card's «Explorar por mi cuenta» (data-act="explore": the tutorial recorders click it to clear the screen).
   */
  function coach(show) {
    var c = $('.mzd-coach');
    if (!c) return;
    if (show) {
      var list = availableTours();
      var t = list.filter(function (x) { return x.key === 'whatsapp'; })[0] || list[0];
      var conv = tours.pickFollow(S.sb.wa_timeline, S.stages);
      var first = (S.sb.wa_timeline || []).filter(function (x) { return x.conv === conv; })[0];
      var who = first && first.guest_name ? esc(first.guest_name) : 'Un cliente';
      var venue = esc((S.sb.org && S.sb.org.name) || 'tu local');
      var text = t && t.key === 'whatsapp'
        ? 'Mira el celular: ' + who + ' le escribe a ' + venue + ' por WhatsApp y el asistente le responde solo.'
        : 'Este es el sistema de ' + venue + ' con datos de ejemplo. Toca lo que quieras o sigue un recorrido guiado.';
      c.innerHTML = '<div class="mzd-coach-in"><p class="mzd-coach-k">Empieza aquí</p>' +
        '<button type="button" class="mzd-x mzd-coach-x" data-act="explore" aria-label="Cerrar y explorar por mi cuenta">' + icon('close') + '</button>' +
        '<p class="mzd-coach-b">' + text + '</p><div class="mzd-coach-acts">' +
        (t ? '<button type="button" class="btn btn-primary mzd-coach-go" data-tour="' + t.key + '">' +
          (t.key === 'whatsapp' ? 'Ver el pedido completo' : 'Ver un recorrido') + '</button>' : '') +
        (list.length > 1 ? '<button type="button" class="mzd-ghost" data-act="guide">Otros recorridos</button>' : '') +
        '</div></div>';
    }
    c.hidden = !show;
    S.root.setAttribute('data-coach', show ? 'on' : 'off');
    railH();
  }

  /**
   * The close (owner, 2026-12-17): when a recorrido ends and when the lead leaves, what they just saw, «esto, con tu
   * carta» in the team's voice, and the same WhatsApp button as the top bar (waLink: same message, rubro and plan).
   * why: 'tour' (t = the recorrido just finished) or 'exit' («Salir de la demo»: it has the real exit).
   */
  function closing(t, why) {
    var sb = S.sb, p = planOf(sb, sb.plan);
    var want = waLink(sb.label || LABELS[sb.template] || '', p.name, sb.template);
    var night = NIGHT_TYPES[sb.template] === true;
    var on = function (k) { var it = findItem(S.menu, k); return it ? it.state === 'on' : Boolean(sb.modules && sb.modules[k] && sb.modules[k].on); };
    var layers = [];
    if (on('whatsapp')) layers.push(['WhatsApp', 'el asistente responde, arma el pedido y lo manda a tu caja.']);
    if (on('menu') || on('site')) layers.push(['Menú web', 'tus clientes piden ' + (on('table') ? 'desde la mesa o desde su casa' : 'desde su celular') + ' y pagan con QR; tu caja confirma el pago.']);
    layers.push(['Caja y cocina', 'cada pedido llega solo a quien lo prepara' + (on('inventory') ? ', y descuenta sus insumos del inventario.' : '.')]);
    var title = why === 'exit' ? 'Antes de salir' : 'Lo que acabas de ver';
    var html = '<div class="mzd-end">' +
      '<div class="mzd-mh"><div><p class="mzd-end-k">' + esc(title) + '</p><b>Esto mismo, con tu carta.</b>' +
        (t ? '<span>Viste «' + esc(t.title) + '»: ' + esc(t.line.charAt(0).toLowerCase() + t.line.slice(1)) + '</span>' : '') + '</div>' +
        '<button type="button" class="mzd-x" data-act="modal-close" aria-label="Cerrar">' + icon('close') + '</button></div>' +
      '<ul class="mzd-end-list">' + layers.map(function (l) { return '<li><b>' + l[0] + ':</b> ' + l[1] + '</li>'; }).join('') + '</ul>' +
      '<p class="mzd-end-p">' + (night
        ? 'Nuestro equipo lo arma con tu carta y tus precios. Escríbenos y lo vemos juntos.'
        : 'Nuestro equipo arma lo mismo con tu carta, tus precios y tus fotos, y te muestra tu web gratis, sin compromiso.') + '</p>' +
      '<a class="btn btn-primary mzd-end-want" href="' + esc(want) + '" target="_blank" rel="noopener">Quiero esto en mi negocio</a>' +
      '<div class="mzd-mf">' + (why === 'exit'
        ? '<button type="button" class="mzd-ghost" data-act="exit-now">Salir de la demo</button><button type="button" class="mzd-ghost" data-act="modal-close">Volver a la demo</button>'
        : '<button type="button" class="mzd-ghost" data-act="guide">Ver otro recorrido</button><button type="button" class="mzd-ghost" data-act="modal-close">Seguir explorando</button>') +
      '</div></div>';
    modal(html, { label: title });
  }

  function lockedModal(it) {
    var p = it.plan || { name: '', price_cents: null, key: '' };
    modal('<div class="mzd-mh"><div><b>' + esc(it.label) + '</b><span>Esto viene en el plan ' + esc(p.name) +
      (p.price_cents != null ? ' (' + bs(p.price_cents) + ' al mes)' : '') + '.</span></div>' +
      '<button type="button" class="mzd-x" data-act="modal-close" aria-label="Cerrar">' + icon('close') + '</button></div>' +
      '<div class="mzd-mf"><button type="button" class="mzd-ghost" data-act="modal-close">Ahora no</button>' +
      (p.key ? '<button type="button" class="btn btn-primary" data-plan="' + esc(p.key) + '">Ver la demo con ' + esc(p.name) + '</button>' : '') + '</div>',
    { label: it.label });
  }

  function plansModal() {
    var cur = S.sb.plan;
    modal('<div class="mzd-mh"><div><b>Cambiar de plan</b><span>Vas a ver solo lo que incluye ese plan.</span></div>' +
      '<button type="button" class="mzd-x" data-act="modal-close" aria-label="Cerrar">' + icon('close') + '</button></div>' +
      '<div class="mzd-plans">' + publicPlans(S.sb.plans || []).map(function (p) {
        var me = p.key === cur;
        return '<button type="button" class="mzd-plancard"' + (me ? ' aria-current="true" disabled' : ' data-plan="' + esc(p.key) + '"') + '><b>' + esc(p.name) +
          '</b><span>' + (p.price_cents != null ? bs(p.price_cents) + ' al mes' : '') + '</span><small>' + (me ? 'El que estás viendo' : 'Abrir con este plan') + '</small></button>';
      }).join('') + '</div>' +
      '<p class="mzd-mnote">0 % de comisión en todos los planes.</p>' +
      '<div class="mzd-mf"><button type="button" class="mzd-link" data-act="exit-new">Ver otro tipo de negocio</button></div>', { label: 'Cambiar de plan' });
  }

  function confirmRestart() {
    modal('<div class="mzd-mh"><div><b>¿Reiniciar la demo?</b><span>Armamos una copia nueva con los datos de ejemplo. Lo que cambiaste aquí se borra.</span></div></div>' +
      '<div class="mzd-mf"><button type="button" class="mzd-ghost" data-act="modal-close">Cancelar</button>' +
      '<button type="button" class="btn btn-primary" data-act="do-restart">Reiniciar</button></div>', { label: '¿Reiniciar la demo?' });
  }

  function switchPlan(plan) {
    var p = Object.assign({}, S.params, { plan: plan, venues: venuesFor(plan, S.params.venues) });
    return open(p).catch(noop); // the shell shows the error
  }

  function failed(err) {
    var r = S.root;
    r.setAttribute('data-state', 'error');
    r.innerHTML = '<div class="mzd-building" role="alert"><p>' + esc(err.message) + '</p><div class="mzd-mf">' +
      '<button type="button" class="mzd-ghost" data-act="exit">Volver</button>' +
      '<button type="button" class="btn btn-primary" data-act="reopen">Probar de nuevo</button></div></div>';
    if (!S.off) {
      var s = S;
      var f = function (e) {
        var t = e.target.closest('[data-act]');
        if (!t) return;
        if (t.getAttribute('data-act') === 'exit') close();
        if (t.getAttribute('data-act') === 'reopen') open(s.params, { keep: s.keep }).catch(noop);
      };
      r.addEventListener('click', f);
    }
  }

  function expired() {
    if (!S || S.expired) return;
    S.expired = true;
    clearTimeout(S.pt);
    if (S.timeline) S.timeline.stop();
    if (S.ambient) S.ambient.stop();
    if (S.tour) { S.tour.active = false; rail(false); }
    store(null);
    modal('<div class="mzd-mh"><div><b>Tu demo se cerró por inactividad.</b><span>Abrimos otra igual, con los datos de ejemplo de nuevo.</span></div></div>' +
      '<div class="mzd-mf"><button type="button" class="btn btn-primary" data-act="reopen">Abrir de nuevo</button></div>', { sticky: true, label: 'Tu demo se cerró' });
  }

  // ------------------------------------------------------------------------------------------ pulse, toasts --

  /** 2 s while a recorrido runs or the phone is on screen with chats still going; 10 s once the 12 are done. */
  function interval() {
    var chatting = S.guest === 'whatsapp' && !(S.timeline && S.timeline.over());
    return chatting || (S.tour && S.tour.active) ? 2000 : 10000;
  }
  function schedulePulse(ms) {
    if (!S || !S.sb || S.expired) return;
    clearTimeout(S.pt);
    if (D.hidden) return;
    S.pt = setTimeout(pulse, ms == null ? interval() : ms);
  }
  function pulse() {
    var s = S;
    if (!s || !s.sb || s.expired || D.hidden) return;
    if (s.pulsing) return schedulePulse();
    s.pulsing = true;
    clearTimeout(s.pt);
    var conv = s.view;
    var asked = s.clock.now();
    s.client.pulse(s.sb, { conv: conv, cursor: s.convs.chat(conv).cursor }).then(function (r) {
      if (s !== S) return;
      s.pulsing = false;
      if (r.expires_at) s.sb.expires_at = r.expires_at;
      var wa = r.wa || {};
      // the cursor belongs to the conversation the pulse answered for (L2: wa.conv, wa.cursor, wa.messages)
      s.convs.pulsed(wa.conv || conv, wa.messages || r.messages, wa.cursor != null ? wa.cursor : r.cursor, s.view);
      if (wa.chats) {
        s.chats = wa.chats;
        wa.chats.forEach(function (c) { s.stages[c.conv] = c.stage; });
        s.phone.setChats(s.chats);
      }
      // the stored progress: a reload continues where it was, and nothing is played twice
      s.timeline.sync(wa.done || {}, wa.stopped || []);
      s.synced = true;
      observe(r.state || null, asked);
      save();
      schedulePulse();
    }, function (err) {
      if (s !== S) return;
      s.pulsing = false;
      if (err && err.expired) expired();
      else schedulePulse(15000);
    });
  }

  /** What the recorridos watch: the pulse counters plus the board (chats, furthest column, the followed order). */
  function snapshot() {
    if (!S.state) return null;
    var max = 0;
    Object.keys(S.stages).forEach(function (k) { max = Math.max(max, tours.rank(S.stages[k])); });
    var f = S.follow;
    return Object.assign({}, S.state, {
      chats: S.chats.length,
      max_rank: max,
      f_rank: f ? tours.rank(S.stages[f]) : 0,
      f_appr: f && S.approved[f] ? 1 : 0,
    });
  }

  /** asked: the active ms at which the pulse that brought `state` was asked for. */
  function observe(state, asked) {
    if (!S) return;
    if (state) S.state = state;
    // The sale counts from a pulse asked after its step began, with no scripted payment on its way: only the
    // visitor's own money moves the recorrido on.
    if (selling() && !S.tour.base && !(asked >= S.stepAt && S.timeline.quiet(asked))) return;
    var snap = snapshot();
    if (S.tour && snap && S.tour.observe(snap)) schedulePulse(300);
  }

  /** One toast at a time, 4 s each; a few wait their turn, older ones are dropped. action: 'board' → «Ver el tablero». */
  function toast(text, action) {
    if (!S) return;
    S.toastQ.push({ text: text, action: action });
    if (S.toastQ.length > 3) S.toastQ.splice(0, S.toastQ.length - 3);
    if (!S.toastT) nextToast();
  }
  function nextToast() {
    var t = $('.mzd-toast');
    var x = S.toastQ.shift();
    if (!t || !x) { if (t) t.hidden = true; S.toastT = null; return; }
    t.innerHTML = '<span>' + esc(x.text) + '</span>' +
      (x.action === 'board' ? '<button type="button" class="mzd-link" data-act="board">Ver el tablero</button>' : '');
    t.hidden = false;
    S.toastT = setTimeout(function () { if (S) nextToast(); }, 4000);
  }

  // ---------------------------------------------------------------------------------------------- guide --

  function availableTours(follow) {
    var mods = S.sb.modules || {};
    var c = (S.sb.wa_timeline || []).filter(function (x) { return x.conv === follow; })[0];
    return tours.toursFor({
      // a menu item (whatsapp, table, cashier…) or a module without an item of its own (customers, inventory)
      on: function (k) {
        var it = findItem(S.menu, k);
        return it ? it.state === 'on' : Boolean(mods[k] && mods[k].on);
      },
      template: S.sb.template,
      guest: c ? esc(c.guest_name) : '', // the text goes in as HTML: the name is escaped
      venues: (S.sb.venues || []).length,
    });
  }

  function startTour(key) {
    var follow = tours.pickFollow(S.sb.wa_timeline, S.stages);
    var t = availableTours(follow).filter(function (x) { return x.key === key; })[0];
    if (!t) return;
    S.welcomeSeen = true;
    coach(false);
    S.follow = t.follow ? follow : null;
    if (S.follow && S.view !== S.follow) viewChat(S.follow); // the phone shows the order the recorrido follows
    save();
    if (S.tour) S.tour.active = false;
    S.played = {};
    S.tour = new tours.TourRunner(t, { show: showStep, sent: orderOut, end: endTour });
    S.tour.start(snapshot());
    schedulePulse(300);
  }

  /** A step's taps, all in view: the numbers and the ✓ of the ones already done come from the CSS. */
  function tapsHtml(taps) {
    return (taps || []).map(function (t) {
      return '<li class="' + (t.narrow ? 'is-narrow' : '') + '"' + (t.order ? ' data-order' : '') + '><b>«' + esc(t.text) + '»</b>' +
        (t.low ? '<small> más abajo</small>' : '') + '</li>';
    }).join('');
  }

  /** The visitor's order went out: its taps get their ✓ and the text says what comes next. */
  function orderOut(step) {
    $$('.mzd-taps [data-order]').forEach(function (li) {
      li.classList.add('is-done');
      li.insertAdjacentHTML('beforeend', '<span class="mzd-sr">, hecho</span>');
    });
    $('.mzd-rail-b').innerHTML = step.sentText;
    railH();
  }

  function showStep(step, i, n) {
    S.stepAt = S.clock.now();
    rail(true);
    $('.mzd-rail-k').textContent = S.tour.kicker();
    // our own strings; the guest's name inside is escaped (availableTours)
    $('.mzd-rail-b').innerHTML = step.skipped && !S.tour.auto ? step.skipped : step.text;
    $('.mzd-taps').innerHTML = tapsHtml(step.taps);
    $('.mzd-taps').hidden = !step.taps;
    $('.mzd-rail-bar i').style.transform = 'scaleX(' + ((i + 1) / n) + ')';
    $('[data-act="tour-next"]').textContent = i === n - 1 ? 'Terminar' : 'Siguiente';
    more(false);
    if (step.guest) showGuest(step.guest === 'entry' ? 'entry' : step.guest, null, true);
    if (step.team) {
      showTeam(step.team, true);
      if (step.go) goTo([].concat(step.team)[0], typeof step.go === 'function' ? step.go() : step.go);
    }
    if (step.warm && !S.tpool.has(step.warm)) S.tpool.show(step.warm).el.hidden = true;
    if (step.pre) goTo(step.pre[0], step.pre[1]); // a hidden seat already in the pool; a missing one is skipped
    side(step.at === 'guest' || !step.team ? 'guest' : 'team');
    if (step.hold) schedulePulse(0); // the amount to count from, before the visitor can sell
    var k = S.tour.tour.key + ':' + i;
    if (step.play && !S.played[k]) {
      S.played[k] = true;
      var s = S;
      s.client.play(s.sb, step.play).then(function (r) {
        if (s !== S) return;
        tell(r, null);
        schedulePulse(300);
      }, function (err) {
        if (s !== S || !err) return;
        if (err.expired) expired();
        // the night steps need an entry bought, or checked in, first (L3: 404 no_entry / no_wristband): a hint
        else if (err.code === 'no_entry') { S.played[k] = false; toast('Primero compra una entrada en «Comprar entradas» y vuelve a este paso.'); }
        else if (err.code === 'no_wristband') { S.played[k] = false; toast('Primero valida una entrada en la puerta y vuelve a este paso.'); }
      });
    }
  }

  function endTour(completed) {
    var t = S.tour && S.tour.tour;
    rail(false);
    S.tour = null;
    S.follow = null;
    if (completed) closing(t, 'tour'); // a real ending, not a toast (owner, 2026-12-17)
    schedulePulse();
  }

  function rail(show) {
    var r = $('.mzd-rail');
    if (!r) return;
    r.hidden = !show;
    S.root.setAttribute('data-tour', show ? 'on' : 'off');
    railH();
  }
  // on phones the rail sits in the page flow: toasts stay above it
  function railH() {
    var r = $('.mzd-rail'), c = $('.mzd-coach');
    var h = r && !r.hidden ? r.offsetHeight : c && !c.hidden ? c.offsetHeight : 0;
    S.root.style.setProperty('--rail-h', h + 'px');
  }

  /** On phones a step's text shows two lines; «Ver más» opens the rest (only when there is more). */
  function more(open) {
    var r = $('.mzd-rail'), b = $('.mzd-rail-b'), m = $('.mzd-rail-more');
    if (!r || !m) return;
    r.classList.toggle('is-more', open);
    m.textContent = open ? 'Ver menos' : 'Ver más';
    m.setAttribute('aria-expanded', String(open));
    m.hidden = !open && !(S.root.getAttribute('data-layout') === 'phone' && b.scrollHeight > b.clientHeight + 1);
    railH();
  }

  return {
    open: open,
    resume: resume,
    saved: saved,
    close: close,
    restart: restart,
    // pure parts, for tests
    buildMenu: buildMenu,
    findItem: findItem,
    FramePool: FramePool,
    WaChats: WaChats,
    frameName: frameName,
    reopenSeat: reopenSeat,
    reopen: reopen,
    siteUrl: siteUrl,
    address: address,
    venuesFor: venuesFor,
    waLink: waLink,
    nightWaLink: nightWaLink,
    planLabel: planLabel,
    normalize: normalize,
    bs: bs,
    WIDE: WIDE,
    DUO: DUO,
  };
});
