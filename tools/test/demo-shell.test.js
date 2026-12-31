// Unit tests for the demo shell (assets/demo-vivo): menu builder, frame pool, tour runner, the WhatsApp timeline
// (12 scripted conversations, owner decision D2), the active clock, the ambient timeline, the backend allow-list,
// the error codes of L2/L3 and the mock. Node's own runner, no dependency: node --test 'tools/test/*.test.js'
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

const dir = path.resolve(__dirname, "../../assets/demo-vivo");
const api = require(path.join(dir, "api.js"));
const tours = require(path.join(dir, "tours.js"));
const phone = require(path.join(dir, "phone.js"));
const shell = require(path.join(dir, "shell.js"));

// Interruptor de la oferta nocturna (precios.json «eventos_publico» → window.MZ_EVENTOS). Apagado por defecto;
// `night(name, fn)` corre una prueba con el interruptor encendido, para comprobar que el comportamiento viejo vuelve.
const night = (name, fn) => test(name + " [interruptor encendido]", async (t) => {
  globalThis.MZ_EVENTOS = true;
  try { await fn(t); } finally { delete globalThis.MZ_EVENTOS; }
});
const build = (template, plan, venues = 1) => api.mock({ delay: 0 }).start({ template, plan, venues });
const items = (menu) => Object.fromEntries(menu.flatMap((g) => g.items).map((i) => [i.key, i]));

// --------------------------------------------------------------------------------------------- menu builder --

test("menu: café on Arranca shows what the plan has and dims tables with its cheapest plan", async () => {
  const sb = await build("cafe", "arranca");
  const menu = shell.buildMenu(sb);
  assert.deepEqual(menu.map((g) => g.title), ["Lo que ve tu cliente", "Lo que tu cliente puede hacer", "Tu equipo y tu sistema"]);
  const it = items(menu);
  assert.equal(it.whatsapp.state, "on");
  assert.equal(it.site.state, "on");
  assert.equal(it.menu.state, "on");
  assert.equal(it.table.state, "locked");
  assert.equal(it.table.plan.key, "crece");
  assert.equal(it.table.plan.name, "Crece");
  assert.equal(it.table.plan.price_cents, 60000);
  assert.equal(it.reserve, undefined, "the café template does not use reservations: hidden, not locked");
  assert.equal(it.tickets, undefined);
  assert.equal(it.entry, undefined);
  assert.deepEqual(["owner", "admin", "cashier", "waiter", "kitchen"].map((r) => it[r] && it[r].state), ["on", "on", "on", "on", "on"]);
  assert.equal(it.bar, undefined, "no bar in a café");
  assert.equal(it.door, undefined);
  assert.equal(it.cashier.line, "Cobra, abre y cierra caja, confirma pedidos y pagos. No cambia precios ni configuración.");
});

night("menu: discoteca on Noche opens entries, the door and the bar; entry carries both guest pages", async () => {
  const it = items(shell.buildMenu(await build("discoteca", "nightlife")));
  assert.equal(it.tickets.state, "on");
  assert.equal(it.entry.state, "on");
  assert.deepEqual(it.entry.subs, ["entry", "wristband"]);
  assert.equal(it.door.state, "on");
  assert.equal(it.bar.state, "on");
  assert.equal(it.table.state, "on");
});

night("menu: a bar on Crece dims the door and entries with the backend's name for nightlife, «Noche»", async () => {
  const it = items(shell.buildMenu(await build("bar", "crece")));
  assert.equal(it.door.state, "locked");
  assert.equal(it.door.plan.key, "nightlife");
  assert.equal(it.tickets.state, "locked");
  assert.equal(it.tickets.plan.name, "Noche");
  assert.equal(it.tickets.plan.price_cents, 150000);
  assert.equal(it.reserve.state, "on");
});

night("menu: absent module hides, on without a link hides, a role without a member hides", () => {
  const sb = {
    plans: api.PLANS,
    modules: { menu: { on: true, plan: "arranca" }, tables: { on: true, plan: "crece" }, door: { on: false, plan: "nightlife" }, wristbands: { on: false, plan: "nightlife" } },
    links: { menu: "/m/a/b" },
    seats: [{ role: "owner" }, { role: "cashier" }],
    has_bar: false,
  };
  const it = items(shell.buildMenu(sb));
  assert.equal(it.whatsapp, undefined, "no whatsapp module → hidden");
  assert.equal(it.menu.state, "on");
  assert.equal(it.table, undefined, "tables on but no table link was built → hidden");
  assert.equal(it.entry.state, "locked", "door and wristbands both off → locked");
  assert.equal(it.entry.plan.key, "nightlife");
  assert.equal(it.admin, undefined, "no admin member");
  assert.equal(it.owner.state, "on");
  assert.equal(it.door.state, "locked", "a locked role needs no member");
});

night("menu: the cheapest plan follows the backend's plan order; a module no plan has gets no chip", () => {
  const sb = {
    plans: [{ key: "crece", name: "Crece", price_cents: 70000 }, { key: "nightlife", name: "Noche", price_cents: 150000 }],
    modules: { door: { on: false, plan: "nightlife" }, wristbands: { on: false, plan: "crece" }, events: { on: false, plan: null } },
    links: {},
    seats: [],
  };
  const it = items(shell.buildMenu(sb));
  assert.equal(it.entry.plan.key, "crece");
  assert.equal(it.tickets.state, "locked");
  assert.equal(it.tickets.plan, null);
});

test("menu: top bar plan label and the sales message", () => {
  assert.equal(shell.planLabel({ name: "Crece", price_cents: 70000 }), "Plan Crece · Bs 700 al mes");
  assert.equal(shell.planLabel({ name: "Noche", price_cents: 150000 }), "Plan Noche · Bs 1.500 al mes");
  assert.equal(shell.bs(350000), "Bs 3.500");
  const href = shell.waLink("Restaurante con salón", "Crece", "restaurante");
  assert.ok(href.startsWith("https://wa.me/59162506518?text="));
  const msg = decodeURIComponent(href.split("text=")[1]);
  assert.equal(msg, "Hola, vengo de mezzita.com (demo). Quiero mi web gratis, sin compromiso. Probé la demo de restaurante con salón, plan Crece. Mi local: ___");
  // same opening as the /demo/ page's own CTA (wa_oferta pattern), so the sales chat reads both the same way
  const page = require("fs").readFileSync(path.join(__dirname, "..", "..", "src", "04-demo.html"), "utf8");
  const pageMsg = (page.match(/data-wa="([^"]*Probé la demo[^"]*)"/) || [])[1];
  assert.ok(pageMsg, "the /demo/ page CTA carries a data-wa message");
  const opening = "Hola, vengo de mezzita.com (demo). Quiero mi web gratis, sin compromiso. Probé la demo";
  assert.ok(pageMsg.startsWith(opening) && msg.startsWith(opening));
});

test("menu: «Quiero esto en mi negocio» goes through site.js so it keeps the «Código socio»", () => {
  globalThis.OP = { waHref: (t) => "https://wa.me/59162506518?text=" + encodeURIComponent(t + "\n\nCódigo socio: ABC1") };
  try {
    const msg = decodeURIComponent(shell.waLink("Pizzería", "Arranca", "pizzeria").split("text=")[1]);
    assert.equal(msg, "Hola, vengo de mezzita.com (demo). Quiero mi web gratis, sin compromiso. Probé la demo de pizzería, plan Arranca. Mi local: ___\n\nCódigo socio: ABC1");
    const night = decodeURIComponent(shell.waLink("Discoteca o boliche", "Crece", "discoteca").split("text=")[1]);
    assert.equal(night, "Hola, vengo de mezzita.com (demo). Probé la demo de discoteca o boliche. Mi local: ___\n\nCódigo socio: ABC1");
  } finally { delete globalThis.OP; }
});

test("menu: nightlife types ask without the free-web line or a plan (no plan on sale yet)", () => {
  const msg = (label, plan, tpl) => decodeURIComponent(shell.waLink(label, plan, tpl).split("text=")[1]);
  assert.equal(msg("Discoteca o boliche", "Crece", "discoteca"), "Hola, vengo de mezzita.com (demo). Probé la demo de discoteca o boliche. Mi local: ___");
  assert.equal(msg("Eventos y productoras", "Crece", "eventos"), "Hola, vengo de mezzita.com (demo). Probé la demo de eventos y productoras. Mi local: ___");
  // the wizard's green WhatsApp button: the same nightlife message once discoteca or eventos is picked, null otherwise
  const night = (tpl) => { const h = shell.nightWaLink(tpl); return h && decodeURIComponent(h.split("text=")[1]); };
  assert.equal(night("discoteca"), "Hola, vengo de mezzita.com (demo). Probé la demo de discoteca o boliche. Mi local: ___");
  assert.equal(night("eventos"), "Hola, vengo de mezzita.com (demo). Probé la demo de eventos y productoras. Mi local: ___");
  for (const tpl of ["pizzeria", "cafe", "bar", "", null, undefined, "toString"]) assert.equal(shell.nightWaLink(tpl), null, String(tpl));
  // the other six types and the fallback keep the offer line and the plan
  for (const [tpl, label] of [["cafe", "Restaurante pequeño o café"], ["pizzeria", "Pizzería"], ["foodtruck", "Food truck"],
    ["heladeria", "Heladería"], ["bar", "Bar o pub"], ["restaurante", "Restaurante con salón"], ["", ""]]) {
    const m = msg(label, "Crece", tpl);
    assert.ok(m.includes("Quiero mi web gratis, sin compromiso.") && m.includes(", plan Crece."), tpl + ": " + m);
  }
});

test("plan switch: Escala shows 3 venues, Noche keeps 2 when it had several, the rest 1", () => {
  assert.equal(shell.venuesFor("escala", 1), 2);
  assert.equal(shell.venuesFor("nightlife", 3), 2);
  assert.equal(shell.venuesFor("nightlife", 1), 1);
  assert.equal(shell.venuesFor("crece", 3), 1);
  assert.equal(shell.venuesFor("arranca", 1), 1);
});

test("open params are normalised: unknown plan → crece, venues 1..3, name letters and .'&- only, 40 max", () => {
  const p = shell.normalize({ template: "pizzeria", plan: "gratis", venues: 9, name: "  Doña <b>Pepa</b> & Hijos!!  " });
  assert.equal(p.template, "pizzeria");
  assert.equal(p.plan, "crece");
  assert.equal(p.venues, 3);
  assert.equal(p.name, "Doña bPepab & Hijos");
  assert.equal(shell.normalize({ name: "x".repeat(60) }).name.length, 40);
  assert.equal(shell.normalize({ template: "../x" }).template, "restaurante");
  assert.equal(shell.normalize({ name: null }).name, "", "the wizard sends null when there is no name");
});

test("open params keep the direct opening's line (?abrir=1) as plain text, 160 max; nothing else becomes one", () => {
  const line = "Así se ve Mezzita en una pizzería: pedidos por WhatsApp, carta web, caja y cocina.";
  assert.equal(shell.normalize({ template: "pizzeria", intro: line }).intro, line);
  assert.equal(shell.normalize({ intro: "x".repeat(200) }).intro.length, 160);
  for (const intro of [undefined, null, "", "   ", 42, {}]) assert.equal("intro" in shell.normalize({ intro }), false, String(intro));
});

test("guest layers frame the venue site (design §6): hero, #carta, mesa, reservar, evento; app pages as fallback", async () => {
  const sb = await build("discoteca", "nightlife");
  const origin = "https://sitios.mezzita.com";
  const u = (k) => new URL(shell.siteUrl(sb, origin, k));
  assert.equal(u("site").origin, origin);
  assert.equal(u("site").searchParams.get("tpl"), "discoteca");
  assert.equal(u("site").searchParams.get("org"), sb.org.slug);
  assert.equal(u("site").searchParams.get("venue"), "centro");
  assert.equal(u("site").hash, "");
  assert.equal(u("menu").hash, "#carta");
  assert.equal(u("table").searchParams.get("mesa"), sb.links.table.split("/").pop());
  assert.equal(u("reserve").searchParams.get("reservar"), "1");
  assert.equal(u("tickets").searchParams.get("evento"), "esta-noche");
  assert.equal(shell.siteUrl(sb, "", "menu"), "", "no site for this backend yet: fallback to the app's pages");
  const cafe = await build("cafe", "arranca");
  assert.equal(shell.siteUrl(cafe, origin, "tickets"), "", "no event: nothing to open");
  const given = new URL(shell.siteUrl(sb, "https://sitios.mezzita.com/?tpl=bar&org=x&venue=y", "site"));
  assert.equal(given.searchParams.get("tpl"), "bar", "a links.site from demo-start keeps its own parameters");
  assert.equal(shell.address({ org: { name: "Casa Brasa" } }, "menu"), "casabrasa.bo/carta");
  assert.equal(shell.address({ org: { name: "Club Órbita" } }, "site"), "cluborbita.bo");
});

// ---------------------------------------------------------------------------------------------- frame pool --

test("frame pool: keeps three, drops the least recently shown, names stay stable", () => {
  const made = [];
  const dropped = [];
  const pool = new shell.FramePool({
    max: 3,
    make: (k) => { const el = { name: shell.frameName("team", k) }; made.push(el); return el; },
    drop: (el, k) => dropped.push(k),
  });
  assert.equal(pool.show("owner").created, true);
  pool.show("cashier");
  pool.show("kitchen");
  assert.equal(pool.show("owner").created, false, "already mounted: instant switch");
  assert.deepEqual(pool.keys(), ["cashier", "kitchen", "owner"]);
  pool.show("waiter");
  assert.deepEqual(dropped, ["cashier"], "the least recently shown goes");
  assert.deepEqual(pool.keys(), ["kitchen", "owner", "waiter"]);
  const again = pool.show("cashier");
  assert.equal(again.created, true);
  assert.equal(again.el.name, "mz-demo:cashier", "a re-created seat has the same frame name, so the same storage");
  assert.equal(made.filter((e) => e.name === "mz-demo:cashier").length, 2);
  assert.equal(pool.keys().length, 3);
  pool.clear();
  assert.deepEqual(pool.keys(), []);
  assert.equal(dropped.length, 5);
});

test("frame names: seats are mz-demo:<role>, guest pages are not seats", () => {
  assert.equal(shell.frameName("team", "cashier"), "mz-demo:cashier");
  assert.equal(shell.frameName("guest", "menu"), "mz-guest:menu");
  assert.ok(!shell.frameName("guest", "menu").startsWith("mz-demo:"));
});

// --------------------------------------------------------------------------------------------- tour runner --

const tour = {
  key: "t",
  steps: [
    { text: "uno", until: tours.reach("f_rank", 1) },
    { text: "dos", until: tours.rose("pending") },
    { text: "tres", until: tours.any(tours.fell("pending"), tours.rose("in_kitchen")) },
    { text: "cuatro" },
  ],
};
const snap = (o) => Object.assign({ pending: 1, in_kitchen: 3, ready: 0, to_verify: 1, paid_today_cents: 1000, open_tables: 4, chats: 0, max_rank: 0, f_rank: 0, f_appr: 0 }, o);

test("tour runner: advances on pulse when the expected change shows, not before", () => {
  const shown = [];
  let ended = null;
  const r = new tours.TourRunner(tour, { show: (s, i, n) => shown.push([s.text, i, n]), end: (c) => (ended = c) });
  r.start(snap());
  assert.deepEqual(shown, [["uno", 0, 4]]);
  assert.equal(r.kicker(), "Recorrido · paso 1 de 4");
  assert.equal(r.observe(snap()), false, "nothing changed");
  assert.equal(r.observe(snap({ pending: 2 })), false, "pending is not what step 1 waits for");
  assert.equal(r.observe(snap({ pending: 2, f_rank: 1 })), true, "the followed chat reached «Nuevo lead»");
  assert.equal(r.i, 1);
  assert.equal(r.observe(snap({ pending: 2, f_rank: 1 })), false, "the base moved with the step: the same pending does not count twice");
  assert.equal(r.observe(snap({ pending: 3, f_rank: 2 })), true);
  assert.equal(r.observe(snap({ pending: 2, f_rank: 2 })), true, "accepting it (pending fell) moves on");
  assert.equal(r.kicker(), "Recorrido · paso 4 de 4");
  assert.equal(r.observe(snap({ pending: 9 })), false, "a step without until waits for the button");
  r.next();
  assert.equal(ended, true);
  assert.equal(r.active, false);
  assert.equal(r.observe(snap({ f_rank: 9 })), false, "a finished tour ignores pulses");
});

test("tour runner: a tour started before the first pulse takes its base from the first snapshot", () => {
  const t = { key: "x", steps: [{ text: "a", until: tours.rose("chats") }, { text: "b" }] };
  const r = new tours.TourRunner(t, {});
  r.start(null);
  assert.equal(r.observe(snap({ chats: 5 })), false, "first snapshot is only the base");
  assert.equal(r.observe(snap({ chats: 6 })), true);
});

test("tour runner: exit ends without completing; back stays inside the tour", () => {
  let ended = null;
  const r = new tours.TourRunner(tour, { end: (c) => (ended = c) });
  r.start(snap());
  r.next();
  r.back();
  assert.equal(r.i, 0);
  r.back();
  assert.equal(r.i, 0);
  r.exit();
  assert.equal(ended, false);
});

night("recorridos: «Mira tu WhatsApp trabajar solo» first when WhatsApp is on; roles only with a seat", () => {
  const on = (keys) => (k) => keys.includes(k);
  const cafe = tours.toursFor({ on: on(["whatsapp", "menu", "site", "customers", "owner", "admin", "cashier", "waiter", "kitchen"]), guest: "Carla M.", venues: 1 });
  assert.deepEqual(cafe.map((t) => t.title), ["Mira tu WhatsApp trabajar solo", "Un pedido por WhatsApp", "Quién ve qué", "Tus clientes vuelven"]);
  const order = cafe[1];
  assert.equal(order.steps.length, 7);
  assert.equal(order.follow, true);
  assert.match(order.steps[0].text, /^Carla M\. escribe/);
  assert.deepEqual(order.steps.map((s) => s.team), ["owner", "owner", "owner", "cashier", "kitchen", "owner", "owner"]);
  assert.deepEqual(cafe[2].steps.map((s) => s.team), ["owner", "admin", "cashier", "waiter", "kitchen"]);
  const all = ["whatsapp", "table", "customers", "inventory", "tickets", "entry", "wristbands", "owner", "admin", "cashier", "waiter", "kitchen", "bar", "door"];
  const night = tours.toursFor({ on: on(all), venues: 2 });
  assert.deepEqual(night.map((t) => t.key), ["wa-solo", "whatsapp", "mesa", "roles", "clientes", "inventario", "noche", "sucursales"]);
  const noche = night.find((t) => t.key === "noche");
  assert.deepEqual(noche.steps.map((s) => s.play).filter(Boolean), [{ script: "door_checkin" }, { script: "wristband", step: 0 }, { script: "wristband", step: 1 }]);
  assert.deepEqual(night.find((t) => t.key === "mesa").steps[3].team, ["kitchen", "bar"], "cashier and kitchen side by side at 1440 px");
  assert.equal(tours.toursFor({ on: on(["owner"]) })[0].key, "roles", "no WhatsApp: no WhatsApp recorridos");
});

const inventario = (template, off = []) => tours.toursFor({ on: (k) => !off.includes(k), template }).find((t) => t.key === "inventario");

test("inventario: the sale step lists every tap in order, with the labels of that demo type", () => {
  const taps = (template, off) => inventario(template, off).steps[1].taps.map((t) => t.text + (t.narrow ? "*" : ""));
  assert.deepEqual(taps("restaurante"), ["Chuflay", "Ver pedido*", "Enviar a barra", "Sin mesa (pedido en barra)", "Ver pedido*", "Cobrar", "Cobrar Bs …"]);
  assert.deepEqual(taps("foodtruck", ["table"]), ["Churros (6)", "Ver pedido*", "Enviar", "Comer aquí", "Ver pedido*", "Cobrar", "Cobrar Bs …"], "no tables: the app asks how the order is served");
  assert.deepEqual(inventario("restaurante").steps[1].taps.filter((t) => t.note).map((t) => [t.text, t.note]), [["Ver pedido", "si no se abrió solo"]], "only the one after sending may already be open");
  for (const template of ["cafe", "restaurante", "pizzeria", "foodtruck", "heladeria", "bar", "discoteca", "eventos"]) {
    const [look, sell, back] = inventario(template).steps;
    const supply = /<b>(.+)<\/b>/.exec(look.text)[1];
    assert.ok(back.text.includes(` de ${supply}</b>`) && back.skipped.includes(supply), `${template}: steps 1 and 3 name the same supply`);
    assert.equal(look.warm, sell.team, "the cashier signs in while the visitor looks at the stock");
    assert.equal(sell.fresh[0], back.team, "the stock seat loads again during the sale, so step 3 asks for the figures");
    assert.match(sell.go(), /^\/pos\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\?nuevo=1&desde=pedidos$/);
  }
  const other = inventario("panaderia").steps;
  assert.match(other[0].text, /Fíjate en un insumo/, "a type the map does not know yet keeps the general words");
  assert.ok(other[1].taps.some((t) => t.text === "Enviar"));
});

test("inventario: the ✓ comes with the visitor's order, step 3 with their payment", () => {
  let sent = 0;
  const r = new tours.TourRunner(inventario("restaurante"), { sent: () => sent++ });
  r.start(snap());
  r.next();
  assert.equal(r.auto, false);
  assert.equal(r.base, null, "a sale is counted from a snapshot taken after its step began");
  assert.equal(r.observe(snap({ paid_today_cents: 9000 })), false, "money from before the step is only the base");
  r.observe(snap({ paid_today_cents: 9000, pending: 2, in_kitchen: 5 }));
  assert.equal(sent, 0, "a guest's new order is not the visitor's");
  r.observe(snap({ paid_today_cents: 9000, pending: 2, in_kitchen: 6 }));
  r.observe(snap({ paid_today_cents: 9000, pending: 2, in_kitchen: 7 }));
  assert.equal(sent, 1);
  assert.equal(r.i, 1, "sent is not paid");
  assert.equal(r.observe(snap({ paid_today_cents: 12800, pending: 2, in_kitchen: 7 })), true);
  assert.equal(r.i, 2);
  assert.equal(r.auto, true, "step 3 may say «con tu venta»");
});

test("recorrido «Un pedido por WhatsApp» follows conversation 1, or the next order chat that has not started", () => {
  const tl = [{ conv: 1, kind: "order_pickup" }, { conv: 2, kind: "question" }, { conv: 3, kind: "order_delivery" }, { conv: 5, kind: "order_qr" }, { conv: 7, kind: "order_here" }];
  assert.equal(tours.pickFollow(tl, {}), 1);
  assert.equal(tours.pickFollow(tl, { 1: "nuevo" }), 1, "still in Nuevo lead: follow it");
  assert.equal(tours.pickFollow(tl, { 1: "conversando", 2: "nuevo" }), 3, "conversation 1 is past it; questions are skipped");
  assert.equal(tours.pickFollow(tl, { 1: "conversando", 3: "pedido" }), 7, "a QR order skips the cashier: not followed");
  assert.equal(tours.pickFollow(tl, { 1: "entregado", 3: "pedido", 7: "listo" }), 1, "all past: back to 1");
  assert.equal(tours.rank("en_camino"), 5);
  assert.equal(tours.rank("no_relevante"), 7);
  assert.equal(tours.rank(undefined), 0);
});

// ---------------------------------------------------------------------------------- WhatsApp timeline (D2) --

function fakeNow() { let t = 0; return { now: () => t, set: (v) => (t = v), add: (v) => (t += v) }; }
const flush = () => new Promise((r) => setImmediate(r));
const conv = (n, start, beats) => ({ conv: n, kind: "order_pickup", guest_name: "G" + n, start_s: start, beats });

test("timeline: beat 0 at start_s, then each beat after_s (+hold_s) after the previous one finished", async () => {
  const clock = fakeNow();
  const played = [];
  const tl = new tours.WaTimeline([conv(1, 8, [{ after_s: 0, type: "guest" }, { after_s: 3, type: "assistant" }, { after_s: 0, hold_s: 40, type: "staff" }])], {
    now: clock.now,
    play: (c, b) => { played.push([c, b, clock.now()]); return Promise.resolve({ ok: true, next: b + 1 < 3 ? b + 1 : null, done: b === 2 }); },
  });
  clock.set(7999); tl.tick(); await flush();
  assert.deepEqual(played, []);
  clock.set(8000); tl.tick(); await flush();
  assert.deepEqual(played.map((p) => p[1]), [0]);
  clock.set(10999); tl.tick(); await flush();
  assert.equal(played.length, 1, "3 s after the first beat finished, not before");
  clock.set(11000); tl.tick(); await flush();
  assert.equal(played.length, 2);
  clock.set(50999); tl.tick(); await flush();
  assert.equal(played.length, 2, "the hold gives the visitor 40 s to do it by hand");
  clock.set(51000); tl.tick(); await flush();
  assert.equal(played.length, 3);
  assert.equal(tl.over(), true);
  clock.set(1e9); tl.tick(); await flush();
  assert.equal(played.length, 3, "a finished conversation plays nothing more");
});

test("timeline: `wait` keeps a due staff beat for later; quiet() tells when none is on its way or just landed", async () => {
  let ms = 0, waiting = true, settle;
  const played = [];
  const tl = [{ conv: 1, start_s: 0, beats: [{ after_s: 0, type: "guest" }, { after_s: 1, type: "staff", action: "pay" }] }];
  const t = new tours.WaTimeline(tl, {
    now: () => ms,
    wait: (b) => waiting && b.type === "staff",
    play: (c, b) => { played.push(b); return new Promise((res) => (settle = () => res({}))); },
  });
  const turn = () => new Promise((r) => setImmediate(r));
  const done = async () => { await turn(); settle(); await turn(); };
  t.tick(); await done();
  ms = 5000;
  t.tick();
  assert.deepEqual(played, [0], "the guest writes, the scripted payment waits");
  assert.equal(t.quiet(ms), true);
  waiting = false;
  t.tick();
  await turn();
  assert.equal(t.quiet(ms), false, "on its way");
  ms = 6000;
  await done();
  assert.deepEqual(played, [0, 1]);
  assert.equal(t.quiet(5500), false, "it landed after a pulse asked at 5.5 s");
  assert.equal(t.quiet(6000), true);
});

test("timeline: one request in flight per conversation; conversations run side by side", async () => {
  const clock = fakeNow();
  const pending = [];
  const tl = new tours.WaTimeline([conv(1, 0, [{ after_s: 0, type: "guest" }, { after_s: 0, type: "guest" }]), conv(2, 0, [{ after_s: 0, type: "guest" }])], {
    now: clock.now,
    play: (c, b) => new Promise((res) => pending.push({ c, b, res })),
  });
  clock.set(1);
  assert.deepEqual(tl.tick(), [1, 2]);
  await flush();
  assert.deepEqual(tl.tick(), [], "both busy: nothing fired twice");
  pending[0].res({ ok: true, next: 1 });
  await flush();
  clock.add(1);
  assert.deepEqual(tl.tick(), [1]);
  await flush();
  assert.deepEqual(pending.map((p) => [p.c, p.b]), [[1, 0], [2, 0], [1, 1]]);
});

test("timeline: stopped (by the reply or by a 409) ends that conversation only", async () => {
  const clock = fakeNow();
  const played = [];
  const tl = new tours.WaTimeline([conv(1, 0, [{ after_s: 0 }, { after_s: 0 }, { after_s: 0 }]), conv(2, 0, [{ after_s: 0 }, { after_s: 0 }])], {
    now: clock.now,
    play: (c, b) => {
      played.push([c, b]);
      if (c === 1) return Promise.resolve({ ok: true, stopped: true, next: 1 });
      return Promise.reject(api.DemoError("conversation_stopped", 409));
    },
  });
  for (let i = 1; i < 6; i++) { clock.set(i * 1000); tl.tick(); await flush(); }
  assert.deepEqual(played, [[1, 0], [2, 0]]);
  assert.equal(tl.over(), true);
});

test("timeline: module_off pauses everything and retries the same beat; expiry ends it", async () => {
  const clock = fakeNow();
  let off = true;
  const played = [];
  const tl = new tours.WaTimeline([conv(1, 0, [{ after_s: 0 }, { after_s: 0 }]), conv(2, 5, [{ after_s: 0 }])], {
    now: clock.now,
    offMs: 20000,
    play: (c, b) => { played.push([c, b]); return off ? Promise.reject(api.DemoError("module_off", 409)) : Promise.resolve({ ok: true, next: b + 1 }); },
  });
  clock.set(1); tl.tick(); await flush();
  clock.set(10000); assert.deepEqual(tl.tick(), [], "paused while WhatsApp is off");
  off = false;
  clock.set(20001); tl.tick(); await flush();
  assert.deepEqual(played, [[1, 0], [1, 0], [2, 0]], "the same beat again, then the rest");
  const t2 = new tours.WaTimeline([conv(1, 0, [{ after_s: 0 }, { after_s: 0 }])], { now: clock.now, play: () => Promise.reject(api.DemoError("demo_expired", 410)) });
  t2.tick(); await flush();
  clock.add(60000);
  assert.deepEqual(t2.tick(), [], "an expired sandbox ends the timeline");
});

test("timeline: sync adopts the stored progress after a reload and never moves back", async () => {
  const clock = fakeNow();
  const played = [];
  const beats = [{ after_s: 0 }, { after_s: 3 }, { after_s: 3 }, { after_s: 3 }];
  const tl = new tours.WaTimeline([conv(1, 8, beats), conv(2, 35, beats)], { now: clock.now, play: (c, b) => { played.push([c, b]); return Promise.resolve({ ok: true, next: b + 1 }); } });
  clock.set(100000); // a resumed clock: both conversations are long due
  tl.sync({ 1: 2 }, [2]);
  tl.tick(); await flush();
  assert.deepEqual(played, [], "beat 3 of conversation 1 keeps its 3 s; conversation 2 was stopped");
  clock.add(3000); tl.tick(); await flush();
  assert.deepEqual(played, [[1, 3]]);
  tl.sync({ 1: 0 }, []);
  assert.equal(tl.get(1).finished, true, "an older pulse does not move it back");
});

test("timeline: progress() is what sync() takes back after a reload", async () => {
  const clock = fakeNow();
  const beats = [{ after_s: 0 }, { after_s: 0 }, { after_s: 0 }];
  const play = (c, b) => Promise.resolve(c === 2 ? { ok: true, stopped: true, next: 1 } : { ok: true, next: b + 1 });
  const a = new tours.WaTimeline([conv(1, 0, beats), conv(2, 0, beats)], { now: clock.now, play });
  clock.set(1); a.tick(); await flush();
  clock.add(1); a.tick(); await flush();
  assert.deepEqual(a.progress(), { done: { 1: 1, 2: 0 }, stopped: [2] });
  const played = [];
  const b = new tours.WaTimeline([conv(1, 0, beats), conv(2, 0, beats)], { now: clock.now, play: (c, n) => { played.push([c, n]); return play(c, n); } });
  b.sync(a.progress().done, a.progress().stopped);
  clock.add(1); b.tick(); await flush();
  assert.deepEqual(played, [[1, 2]], "no beat played twice, the stopped one stays stopped");
});

test("active clock: counts only while running, from a stored value, at the test speed", () => {
  let t = 0;
  const c = new tours.ActiveClock({ perf: () => t, from: 5000 });
  assert.equal(c.now(), 5000);
  c.start(); t = 1000;
  assert.equal(c.now(), 6000);
  c.pause(); t = 60000;
  assert.equal(c.now(), 6000, "hidden tab: the clock stands still");
  c.start(); t = 61000;
  assert.equal(c.now(), 7000);
  const fast = new tours.ActiveClock({ perf: () => t, speed: 10 });
  fast.start(); t = 62000;
  assert.equal(fast.now(), 10000);
});

// ----------------------------------------------------------------------------------------- ambient timeline --

function clock() {
  let now = 0;
  const timers = [];
  return {
    setTimeout: (f, ms) => { const t = { at: now + ms, f }; timers.push(t); return t; },
    clearTimeout: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        if (!timers.length || timers[0].at > end) break;
        const t = timers.shift();
        now = t.at;
        t.f();
      }
      now = end;
    },
  };
}

test("ambient: first event at 20 s, then every 45 to 90 s, each once, at most 6", () => {
  const c = clock();
  const played = [];
  const events = Array.from({ length: 10 }, () => ({ kind: "order" })); // no after_s: the default pacing
  const a = new tours.Ambient(events, (i) => played.push(i), { random: () => 0, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout });
  a.start();
  c.tick(19999);
  assert.deepEqual(played, []);
  c.tick(1);
  assert.deepEqual(played, [0]);
  c.tick(44999);
  assert.deepEqual(played, [0]);
  c.tick(1);
  assert.deepEqual(played, [0, 1]);
  c.tick(3600e3);
  assert.deepEqual(played, [0, 1, 2, 3, 4, 5], "capped at 6");
});

test("ambient: holds while the tab is hidden and fires once when it comes back; resumes from a saved index", () => {
  const c = clock();
  const played = [];
  const a = new tours.Ambient([{}, {}, {}], (i) => played.push(i), { random: () => 1, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout });
  a.start();
  a.hold();
  c.tick(600e3);
  assert.deepEqual(played, []);
  a.release();
  assert.deepEqual(played, [0]);
  c.tick(89999);
  assert.deepEqual(played, [0]);
  c.tick(1);
  assert.deepEqual(played, [0, 1]);
  a.stop();
  c.tick(600e3);
  assert.deepEqual(played, [0, 1]);
  const b = new tours.Ambient([{}, {}, {}], (i) => played.push(i), { from: 2, random: () => 0, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout });
  b.start();
  c.tick(45000);
  assert.deepEqual(played, [0, 1, 2], "a resumed demo does not replay the first events");
});

test("ambient: with demo-start's ambient_timeline each event plays at its after_s", () => {
  const c = clock();
  const played = [];
  const a = new tours.Ambient([{ event: 0, after_s: 20 }, { event: 1, after_s: 90 }, { event: 4, after_s: 160 }], (i, ev) => played.push(ev.event), { setTimeout: c.setTimeout, clearTimeout: c.clearTimeout });
  a.start();
  c.tick(19999); assert.deepEqual(played, []);
  c.tick(1); assert.deepEqual(played, [0]);
  c.tick(69999); assert.deepEqual(played, [0]);
  c.tick(1); assert.deepEqual(played, [0, 1]);
  c.tick(70000); assert.deepEqual(played, [0, 1, 4]);
});

test("timeline: step_error retries once after 5 s, then stops that conversation; beat_unknown stops it at once", async () => {
  const clock = fakeNow();
  const played = [];
  const tl = new tours.WaTimeline([conv(1, 0, [{ after_s: 0 }, { after_s: 0 }]), conv(2, 0, [{ after_s: 0 }, { after_s: 0 }]), conv(3, 0, [{ after_s: 0 }, { after_s: 0 }])], {
    now: clock.now,
    play: (c, b) => {
      played.push([c, b]);
      if (c === 1) return Promise.reject(api.DemoError("step_error", 500));
      if (c === 2) return Promise.reject(api.DemoError("beat_unknown", 404));
      return Promise.resolve({ ok: true, next: b + 1 });
    },
  });
  clock.set(1); tl.tick(); await flush();
  clock.set(4000); tl.tick(); await flush();
  assert.deepEqual(played.filter((p) => p[0] === 1), [[1, 0]], "not before 5 s");
  clock.set(5001); tl.tick(); await flush();
  clock.set(60000); tl.tick(); await flush();
  assert.deepEqual(played.filter((p) => p[0] === 1), [[1, 0], [1, 0]], "one retry, then stopped");
  assert.deepEqual(played.filter((p) => p[0] === 2), [[2, 0]], "beat_unknown: no retry");
  assert.deepEqual(played.filter((p) => p[0] === 3), [[3, 0], [3, 1]], "the others go on");
  assert.equal(tl.over(), true);
});

// ------------------------------------------------------------------------------------------- backend, mock --

test("backend: mezzita.com runs the mezzita-demo project; ?backend= overrides it from an allow-list", () => {
  assert.equal(api.DEFAULT_BACKEND, "demo");
  assert.equal(api.usable("demo"), true);
  assert.equal(api.pickBackend(""), "demo");
  assert.equal(api.pickBackend("?backend=demo"), "demo");
  assert.equal(api.pickBackend("?backend=mock"), "mock");
  assert.equal(api.pickBackend("?rubro=bar&backend=staging"), "staging");
  assert.equal(api.pickBackend("?backend=evil"), "demo");
  assert.equal(api.pickBackend("?backend=__proto__"), "demo");
});

test("backend: L2/L3 error codes map to the Spanish lines; play refusals stay internal", () => {
  assert.equal(api.codeFor(410, { error: "demo_expired" }), "demo_expired");
  assert.equal(api.codeFor(410, {}), "demo_expired");
  assert.equal(api.codeFor(403, { error: "bad_key" }), "bad_key");
  assert.equal(api.codeFor(503, { error: "demo_full" }), "demo_full");
  assert.equal(api.codeFor(404, { error: "template_not_found" }), "template_not_found");
  assert.equal(api.codeFor(409, { error: "module_off" }), "module_off");
  assert.equal(api.codeFor(500, { error: "<script>" }), "unknown");
  for (const c of ["demo_key", "bad_key", "demo_expired", "sandbox_expired", "sandbox_not_found"]) {
    const e = api.DemoError(c, 410);
    assert.equal(e.message, "Tu demo se cerró por inactividad.");
    assert.equal(e.expired, true, c);
  }
  assert.equal(api.DemoError("demo_full", 503).message, "Hay muchas demos abiertas. Prueba en un minuto.");
  assert.equal(api.DemoError("demo_disabled", 404).message, "La demo no está disponible en este momento.");
  assert.equal(api.DemoError("rate_limited", 429).message, "Se abrieron muchas demos desde tu conexión en poco tiempo. Prueba de nuevo en unos minutos.");
  assert.equal(api.DemoError("conversation_stopped", 409).expired, false);
  assert.equal(api.planKey({ plan: { key: "crece", name: "Crece" } }), "crece");
  assert.equal(api.planKey({ plan: "escala" }), "escala");
});

test("mock: the start shape matches L2's demo-start, with a 12-conversation timeline without texts", async () => {
  const sb = await build("foodtruck", "escala", 3);
  for (const k of ["sandbox", "key", "expires_at", "template", "label", "plan", "plans", "org", "venues", "modules", "has_bar", "seats", "links", "wa_timeline", "ambient_timeline"]) {
    assert.ok(k in sb, "missing " + k);
  }
  assert.equal(sb.key.length, 43);
  assert.equal(sb.venues.length, 3);
  assert.deepEqual(Object.keys(sb.org).sort(), ["id", "name", "slug"]);
  assert.equal(sb.modules.tables, undefined, "a food truck has no tables");
  assert.equal(sb.links.app, null, "links.app may be null: the client falls back to the backend's app");
  assert.equal(sb.wa_timeline.length, 12);
  assert.deepEqual(sb.wa_timeline.map((c) => c.start_s), [8, 35, 60, 85, 110, 140, 170, 200, 230, 260, 290, 320]);
  assert.equal(sb.wa_timeline[0].guest_name, "Carla M.");
  for (const c of sb.wa_timeline) for (const b of c.beats) assert.equal(b.text, undefined, "no texts in the timeline");
  assert.ok(!sb.wa_timeline.some((c) => c.kind === "order_delivery"), "no delivery zones: no delivery chats");
  assert.equal(sb.wa_timeline.filter((c) => c.kind === "handoff").length, 1);
  assert.equal(sb.wa, undefined, "no wa block after D2 (no scripts, no free text)");
  assert.deepEqual(Object.keys(sb.ambient_timeline[0]).sort(), ["after_s", "event", "kind"]);
  const staff = sb.wa_timeline[0].beats.filter((b) => b.type === "staff");
  assert.ok(staff.length && staff.every((b) => typeof b.action === "string"), "staff beats carry their action");
});

test("mock: playing conversation 1 moves its card across the board; replays and gaps are refused or stored", async () => {
  const m = api.mock({ delay: 0 });
  const sb = await m.start({ template: "pizzeria", plan: "crece", venues: 1 });
  const c1 = sb.wa_timeline[0];
  const stageAfter = [];
  const toasts = [];
  await assert.rejects(m.play(sb, { conv: 1, beat: 1 }), (e) => e.code === "beat_out_of_order");
  for (let b = 0; b < c1.beats.length; b++) {
    const r = await m.play(sb, { conv: 1, beat: b });
    toasts.push(...r.did.map((d) => d.actor + ":" + d.action));
    const p = await m.pulse(sb, { conv: 1 });
    stageAfter.push(p.wa.chats.find((c) => c.conv === 1).stage);
  }
  assert.deepEqual([...new Set(stageAfter)], ["nuevo", "conversando", "pedido", "listo", "entregado"]);
  assert.ok(toasts.includes("guest:new_chat") && toasts.includes("assistant:order") && toasts.includes("cashier:approve"));
  const again = await m.play(sb, { conv: 1, beat: 0 });
  assert.equal(again.beat, 0, "a replay answers its stored body");
  const p = await m.pulse(sb, { conv: 1 });
  assert.equal(p.wa.done["1"], c1.beats.length - 1);
  assert.ok(p.wa.messages.some((x) => /está listo/.test(x.text)), "the «listo» notice reached the guest");
  assert.equal(p.state.pending, 0);
});

test("mock: the visitor accepting by hand makes the script's approve a skip; module_off and expiry", async () => {
  const m = api.mock({ delay: 0 });
  const sb = await m.start({ template: "cafe", plan: "arranca", venues: 1 });
  const c1 = sb.wa_timeline[0];
  const approve = c1.beats.findIndex((b) => b.type === "staff" && b.hold_s === 40);
  for (let b = 0; b < approve; b++) await m.play(sb, { conv: 1, beat: b });
  m.act(sb, "accept");
  const r = await m.play(sb, { conv: 1, beat: approve });
  assert.deepEqual(r.did, [], "already approved by the visitor");
  m.act(sb, "wa_off");
  await assert.rejects(m.play(sb, { conv: 1, beat: approve + 1 }), (e) => e.code === "module_off");
  m.act(sb, "wa_on");
  assert.equal((await m.play(sb, { conv: 1, beat: approve + 1 })).ok, true);
  await assert.rejects(m.pulse({ sandbox: sb.sandbox, key: "x" }), (e) => e.code === "demo_key" && e.expired);
  m.act(sb, "expire");
  await assert.rejects(m.pulse(sb, {}), (e) => e.code === "demo_expired" && e.status === 410);
  await assert.rejects(m.start({ template: "nope", plan: "crece" }), (e) => e.code === "template_not_found");
});

test("mock: on Arranca the reservation chats play their no_module beats", async () => {
  const m = api.mock({ delay: 0 });
  const sb = await m.start({ template: "restaurante", plan: "arranca", venues: 1 });
  const res = sb.wa_timeline.filter((c) => c.kind === "reservation");
  assert.equal(res.length, 2);
  assert.ok(res.every((c) => c.no_module === true));
  const c = res[0];
  const did = [];
  for (let b = 0; b < c.beats.length; b++) did.push(...(await m.play(sb, { conv: c.conv, beat: b })).did.map((d) => d.action));
  assert.ok(!did.includes("reservation"), "no reservation made by this channel");
  assert.ok(did.includes("close_chat"));
});

// ------------------------------------------------------------------------------------------------ the phone --

test("phone: links in the venue's messages are clickable, text is escaped", () => {
  assert.equal(phone.linkify("Paga aquí: https://demo.mezzita.com/pedido/12?t=a."), 'Paga aquí: <a href="https://demo.mezzita.com/pedido/12?t=a" data-link target="_blank" rel="noopener">https://demo.mezzita.com/pedido/12?t=a</a>.');
  assert.equal(phone.linkify("<b>hola</b>\nchau"), "&lt;b&gt;hola&lt;/b&gt;<br>chau");
  assert.equal(phone.linkify("javascript:alert(1)"), "javascript:alert(1)", "only http(s) becomes a link");
});

test("phone: the dot marks chats with news other than the one on screen", () => {
  const chats = [{ conv: 1, last_at: "2026-11-25T10:00:05Z" }, { conv: 2, last_at: "2026-11-25T10:00:09Z" }, { conv: 3, last_at: null }];
  assert.deepEqual(phone.unread(chats, { 2: "2026-11-25T10:00:01Z" }, 1), { 1: false, 2: true, 3: false });
  assert.deepEqual(phone.unread(chats, { 2: "2026-11-25T10:00:09Z" }, 1), { 1: false, 2: false, 3: false });
});

// Staging (check G4): demo-play answers each message with its WhatsApp message id, demo-pulse with its database row
// id, so the same message has two ids. Rows are numbered in the order they are written.
function stagingChats() {
  const rows = {};
  let n = 0;
  return {
    play(conv, beat) {
      n += 1;
      const row = { id: `row-${n}`, from: beat % 2 ? "assistant" : "guest", text: `chat ${conv}, beat ${beat}`, at: `2026-11-26T12:00:${String(n).padStart(2, "0")}Z` };
      (rows[conv] = rows[conv] || []).push(row);
      return { ok: true, conv, beat, messages: [{ ...row, id: `demo.sb.${conv}.${beat}` }], did: [] };
    },
    pulse(conv, cursor) {
      const list = rows[conv] || [];
      return { wa: { conv, messages: list.slice(Number(cursor) || 0), cursor: String(list.length) } };
    },
  };
}
// phone.js's contract: show() starts the chat over with the given list; add() appends each message once per id.
function fakePhone() {
  return {
    shown: [],
    ids: {},
    show(conv, list) { this.shown = []; this.ids = {}; this.add(list); },
    add(list) {
      (list || []).forEach((m) => {
        const id = m.id || `${m.from}:${m.text}:${m.at}`;
        if (this.ids[id]) return;
        this.ids[id] = true;
        this.shown.push(m.text);
      });
    },
  };
}

test("whatsapp: switching chats back and forth many times never shows a message twice", () => {
  const backend = stagingChats();
  const screen = fakePhone();
  const convs = new shell.WaChats(screen);
  let view = 1;
  // the shell's own steps: pulse(), viewChat() and onBeat()
  const pulse = () => {
    const wa = backend.pulse(view, convs.chat(view).cursor).wa;
    convs.pulsed(wa.conv || view, wa.messages, wa.cursor, view);
  };
  const viewChat = (conv) => { view = conv; convs.show(conv); pulse(); };
  const beat = (conv, b) => { if (convs.played(conv, backend.play(conv, b), view)) pulse(); };

  viewChat(1);
  for (let b = 0; b < 5; b++) {
    beat(1, b); // on screen
    beat(2, b); // off screen: shown later, from the pulse
    beat(3, b);
    viewChat(2); viewChat(3); viewChat(1); pulse(); viewChat(2); viewChat(1);
  }
  for (const conv of [3, 1, 2, 1, 3]) {
    viewChat(conv);
    pulse();
    assert.equal(screen.shown.length, 5, `chat ${conv} shows its 5 messages`);
    assert.equal(new Set(screen.shown).size, 5, `chat ${conv}: none twice`);
    assert.ok(screen.shown.every((t) => t.startsWith(`chat ${conv},`)), `chat ${conv}: only its own`);
    assert.equal(convs.chat(conv).list.length, 5);
  }
});

// ------------------------------------------------------------------------------- interruptor apagado (hoy) --

test("switch off: a bar on Crece hides the door and entries instead of dimming them with the Noche plan", async () => {
  const it = items(shell.buildMenu(await build("bar", "crece")));
  assert.equal(it.door, undefined);
  assert.equal(it.tickets, undefined);
  assert.equal(it.entry, undefined);
  assert.equal(it.reserve.state, "on");
  const sb = await build("restaurante", "arranca");
  for (const g of shell.buildMenu(sb)) for (const i of g.items) assert.ok(!i.plan || i.plan.key !== "nightlife", i.key);
});

test("switch off: ?plan=nightlife opens Crece and the recorridos have no night", () => {
  assert.equal(shell.normalize({ template: "bar", plan: "nightlife" }).plan, "crece");
  const on = (keys) => (k) => keys.includes(k);
  const all = ["whatsapp", "table", "customers", "inventory", "tickets", "entry", "wristbands", "owner", "admin", "cashier", "waiter", "kitchen", "bar", "door"];
  assert.ok(!tours.toursFor({ on: on(all), venues: 2 }).some((t) => t.key === "noche"));
});

// ------------------------------------------------------------------- mz-demo:reopen (mezzita-app PR 444) --
// A seat that cannot sign back in posts {type: 'mz-demo:reopen', seat} to the shell. No DOM here: frames are plain
// objects in the shell's own FramePool, the client a fake with the real one's shape.

// A frame with the load events reloadSeat listens for; fire("load") is the browser finishing a navigation.
function fakeFrame(name, src = "") {
  const on = {};
  return {
    contentWindow: { name }, src,
    addEventListener: (t, fn) => { (on[t] = on[t] || []).push(fn); },
    removeEventListener: (t, fn) => { on[t] = (on[t] || []).filter((g) => g !== fn); },
    fire: (t) => (on[t] || []).slice().forEach((fn) => fn()),
    listeners: (t) => (on[t] || []).length,
  };
}

function reopenFixture(pulse) {
  const owner = fakeFrame("mz-demo:owner");
  const cashier = fakeFrame("mz-demo:cashier");
  const frames = { owner, cashier };
  const tpool = new shell.FramePool({ max: 3, make: (k) => ({ querySelector: (sel) => (sel === "iframe" ? frames[k] : null) }) });
  tpool.show("owner");
  tpool.show("cashier");
  const APP = "https://demo.mezzita.com";
  const pulses = [];
  const s = {
    sb: { sandbox: "sb-1", key: "k-1" }, view: 1, convs: { chat: () => ({ cursor: 7 }) }, tpool,
    client: {
      mock: false,
      appOrigin: () => APP,
      seatUrl: (sb, role) => `${APP}/demo/entrar#s=${sb.sandbox}&k=${sb.key}&rol=${role}`,
      pulse: (sb, o) => { pulses.push(o); return pulse(); },
    },
  };
  const msg = (over = {}) => ({ origin: APP, data: { type: "mz-demo:reopen", seat: "owner" }, source: owner.contentWindow, ...over });
  return { s, owner, cashier, msg, pulses };
}

test("mz-demo:reopen counts only from that seat's own frame, at the app's origin", () => {
  const { s, owner, cashier, msg } = reopenFixture(() => Promise.resolve({}));
  assert.deepEqual(shell.reopenSeat(msg(), s), { seat: "owner", frame: owner });
  const ignored = {
    "another origin": msg({ origin: "https://evil.example" }),
    "the page's own origin": msg({ origin: "https://mezzita.com" }),
    "another type": msg({ data: { type: "mz-demo:go", seat: "owner" } }),
    "a string": msg({ data: "mz-demo:reopen" }),
    "no data": msg({ data: null }),
    "a seat that is not a string": msg({ data: { type: "mz-demo:reopen", seat: 1 } }),
    "a seat not in the pool": msg({ data: { type: "mz-demo:reopen", seat: "door" } }),
    "a seat name off the prototype": msg({ data: { type: "mz-demo:reopen", seat: "constructor" } }),
    "another seat's frame": msg({ source: cashier.contentWindow }),
    "no source (the page itself)": msg({ source: null }),
  };
  for (const [why, e] of Object.entries(ignored)) assert.equal(shell.reopenSeat(e, s), null, why);
  assert.equal(shell.reopenSeat(msg(), { ...s, sb: null }), null, "no demo open");
  assert.equal(shell.reopenSeat(msg(), null), null);
  assert.equal(shell.reopen(msg({ origin: "https://evil.example" }), s), null, "ignored: no status call");
});

test("mz-demo:reopen on a live sandbox: one status call, then only that seat gets a fresh /demo/entrar", async () => {
  const { s, owner, cashier, msg, pulses } = reopenFixture(() => Promise.resolve({ state: {} }));
  const run = shell.reopen(msg(), s);
  assert.equal(shell.reopen(msg(), s), null, "a second message while the first is checked is ignored");
  await run;
  assert.deepEqual(pulses, [{ conv: 1, cursor: 7 }]);
  assert.equal(owner.src, "about:blank", "a full load: through about:blank first");
  owner.fire("load");
  assert.equal(owner.src, "https://demo.mezzita.com/demo/entrar#s=sb-1&k=k-1&rol=owner");
  assert.equal(owner.listeners("load"), 0, "the listener is removed after use");
  assert.equal(cashier.src, "", "the other seat is left alone");
  assert.equal(s.reopening, false);
});

test("mz-demo:reopen from a seat already on /demo/entrar reloads the page, not just its hash", async () => {
  // demo lane, live on f0f6371: the seat sat on /demo/entrar after a failed replay; setting the same path with a new
  // hash was a same-document navigation and the sign-in never ran again
  const { s, owner, msg } = reopenFixture(() => Promise.resolve({ state: {} }));
  owner.src = "https://demo.mezzita.com/demo/entrar#s=sb-1&k=k-1&rol=owner";
  await shell.reopen(msg(), s);
  assert.equal(owner.src, "about:blank", "leaves /demo/entrar for a blank page first");
  owner.fire("load");
  assert.equal(owner.src, "https://demo.mezzita.com/demo/entrar#s=sb-1&k=k-1&rol=owner", "then a fresh full load");
  assert.doesNotMatch(owner.src, /\?/, "no query string on /demo/entrar");
  owner.fire("load");
  assert.equal(owner.src, "https://demo.mezzita.com/demo/entrar#s=sb-1&k=k-1&rol=owner", "the seat's own load does not loop");
});

test("mz-demo:reopen: if about:blank never reports its load, the seat still gets its address", async () => {
  const { s, owner, msg } = reopenFixture(() => Promise.resolve({ state: {} }));
  await shell.reopen(msg(), s);
  assert.equal(owner.src, "about:blank");
  await new Promise((r) => setTimeout(r, 1600));
  assert.match(owner.src, /\/demo\/entrar#.*rol=owner$/);
});

test("mz-demo:reopen on a gone sandbox (410, or 403 after the sweep) leaves the frame for the rebuild", async () => {
  for (const [code, status] of [["demo_expired", 410], ["demo_key", 403]]) {
    const { s, owner, msg } = reopenFixture(() => Promise.reject(api.DemoError(code, status)));
    await shell.reopen(msg(), s);
    assert.equal(owner.src, "", code);
    assert.equal(s.reopening, false);
  }
  // already known closed: no status call at all
  const k = reopenFixture(() => { throw new Error("no call expected"); });
  k.s.expired = true;
  await shell.reopen(k.msg(), k.s);
  assert.deepEqual(k.pulses, []);
  // a network blip is not a closed demo: the seat tries again
  const n = reopenFixture(() => Promise.reject(api.DemoError("network", 0)));
  await shell.reopen(n.msg(), n.s);
  assert.equal(n.owner.src, "about:blank");
  n.owner.fire("load");
  assert.match(n.owner.src, /rol=owner$/);
});
