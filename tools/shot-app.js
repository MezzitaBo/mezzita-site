// Real app captures for the site (redesign lane L1): one session of the PUBLIC demo (mezzita.com/demo, «Pizzería La
// Esquina», «Datos de ejemplo»), cropped to the app (never the demo page's bars), saved as WebP in assets/app/.
// Public demo only. Never app.mezzita.com, never a client org, never staging.
// The demo rate-limits new sessions (about 6 per hour per address) and every agent shares one lock, so run it under it:
//   sh <mezzita-content>/scripts/with-demo-lock.sh node tools/shot-app.js [--only name,name] [--cdp http://127.0.0.1:9333]
// Without --cdp it opens its own browser and a demo session (or reuses SESSION_FILE, a saved sandbox key, if given).
// With --cdp it drives a browser that already has the demo open (dsf 2, es-BO).
// Steps: raw PNGs (device scale 2) → raw/, then `node tools/shot-app.js --process` crops nothing more, resizes to the
// plan widths (phone 780, tablet 1600, desktop 2000) and writes WebP ≤ 120 KB with `cwebp` into assets/app/.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const OUT = path.resolve(__dirname, "..", "assets", "app");
const RAW = path.resolve(opt("raw", path.join(require("os").tmpdir(), "mezzita-shot-app-raw")));
const ONLY = (opt("only", "") || "").split(",").filter(Boolean);
const want = (n) => !ONLY.length || ONLY.includes(n);
const WIDTH = { phone: 780, tablet: 1600, desktop: 2000 };
const MAX_KB = 120;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const PHONE = { width: 390, height: 1010 };
const TABLET = { width: 1180, height: 820 };
const DESKTOP = { width: 1440, height: 900 };
const HEADER = 62; // the app's own top bar (venue + the seat's person), cropped off the team shots

// What each file is (name → kind). Written into SOURCES.md by hand; the build reads sizes from the files.
const KIND = { "whatsapp-tablero": "desktop", "en-vivo-desktop": "desktop", cocina: "tablet" };
const kindOf = (n) => KIND[n] || "phone";

// ---------- processing: raw PNG → WebP -------------------------------------------------------------------------
function processAll() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(RAW).filter((x) => x.endsWith(".png"))) {
    const name = f.replace(/\.png$/, "");
    const src = path.join(RAW, f);
    const dst = path.join(OUT, name + ".webp");
    const srcW = fs.readFileSync(src).readUInt32BE(16); // PNG width; never upscale
    const w = Math.min(WIDTH[kindOf(name)], srcW);
    let q = 82;
    for (;;) {
      execFileSync("cwebp", ["-quiet", "-q", String(q), "-m", "6", "-resize", String(w), "0", src, "-o", dst]);
      const kb = fs.statSync(dst).size / 1024;
      if (kb <= MAX_KB || q <= 40) { log(name, kindOf(name), `${kb.toFixed(0)} KB`, `q${q}`); break; }
      q -= 6;
    }
  }
}
if (args.includes("--process")) { processAll(); process.exit(0); }

const STAGES = [
  // ----- Guest: the menu web, WhatsApp chat, table link -----
  async ({ guestItem, page, RAW, log, wait, view, side, item, go, shot, step, tap, frame, click, PHONE }) => {
  await step("whatsapp-chat", async () => {
    await side("guest");
    await guestItem("whatsapp", 9000);
    const sel = await page.locator("select:visible").first().boundingBox();
    const g = await page.locator("button[data-act=guide]:visible, button[data-act=sheet]:visible").first().boundingBox({ timeout: 2000 }).catch(() => ({ y: 938 }));
    const y = Math.round(sel.y + sel.height + 6);
    await page.screenshot({ path: RAW + "/whatsapp-chat.png", clip: { x: 0, y, width: PHONE.width, height: Math.round(g.y - 4 - y) } });
    log("shot whatsapp-chat");
  });
  // ----- guest site, no table: the public menu web -----
  let g;
  await step("menu-web", async () => {
    await side("guest");
    g = await guestItem("menu", 5000);
    if (/mesa=/.test(g.url())) global.__mesaUrl = g.url();
    g = await go(g, g.url().replace(/&mesa=[^&]*/, ""), 5000);
    await tap(g.getByRole("button", { name: "Ver la carta" }).first(), 2500);
    await g.evaluate(() => { const h = [...document.querySelectorAll("h2")].find((x) => /^La carta/.test(x.innerText)); (h || document.querySelector("#carta"))?.scrollIntoView({ block: "start" }); });
    await wait(1200);
    await shot("menu-web", g);
  });
  await step("menu-web-articulo", async () => {
    g = await frame();
    await tap(g.getByRole("button", { name: "Margarita", exact: true }).first(), 1800);
    await shot("menu-web-articulo", g);
  });
  await step("menu-web-checkout", async () => {
    g = await frame();
    await tap(g.getByRole("button", { name: /^Agregar · Bs/ }), 1500);
    await tap(g.getByRole("button", { name: /^Tu pedido/ }), 1800);
    await tap(g.getByRole("button", { name: "Revisar y pedir" }), 1800);
    await g.getByLabel("Tu nombre").fill("Cliente de ejemplo");
    await wait(600);
    await shot("menu-web-checkout", g);
  });
  await step("pedido-estado", async () => {
    g = await frame();
    await tap(g.getByRole("button", { name: /^Enviar pedido/ }), 4500);
    await tap(g.getByRole("button", { name: /Ya pagué/ }).first(), 2500);
    await g.evaluate(() => window.scrollTo(0, 0));
    await wait(600);
    await shot("pedido-estado", g);
  });
  await step("mesa-menu", async () => {
    if (!global.__mesaUrl) throw new Error("no table url");
    let g = await frame();
    g = await go(g, global.__mesaUrl, 5500);
    await shot("mesa-menu", g);
  });
},
  // ----- Cashier: payments to check, charging, closing and opening the cash register -----
  async ({ page, wait, view, team, go, shot, step, tap, noModal, closeDialog, frame, HEADER }) => {
  let f;
  await step("pagos-por-verificar", async () => {
    f = await team("cashier");
    f = await go(f, "/pagos");
    await noModal(f); await wait(1000);
    await shot("pagos-por-verificar", f, { top: HEADER });
    for (let i = 0; i < 4; i++) { const b = f.getByRole("button", { name: "Confirmar pago" }).first(); if (!(await b.isVisible().catch(() => false))) break; await tap(b, 1800); }
  });
  await step("cobrar-formas", async () => {
    f = await go(f, "/pos?vista=lista");
    await noModal(f);
    await tap(f.locator("main a, main button").filter({ hasText: /#1618/ }).first(), 2500);
    await tap(f.getByText("Ver pedido", { exact: true }), 1500);
    await f.evaluate(() => [...document.querySelectorAll("[role=dialog] a")].find((e) => /^Cobrar/.test(e.innerText.trim()))?.click());
    await wait(3500);
    f = await frame();
    await shot("cobrar-formas", f, { top: HEADER });
    await tap(f.locator("button").filter({ hasText: "QR verificado" }), 900);
    await shot("cobrar-qr", f, { top: HEADER });
  });
  await step("caja-cierre", async () => {
    f = await team("cashier");
    f = await go(f, "/shift");
    await noModal(f);
    await tap(f.getByRole("button", { name: "Cerrar caja" }).first(), 1500);
    const d = f.locator("[role=dialog]");
    const exp = await d.evaluate((el) => (el.innerText.match(/Efectivo\s+Bs\s*([\d.]+,\d+)/) || [])[1] || "");
    if (exp) await d.locator("input").first().fill(exp.replace(/\./g, "").replace(",", ".")).catch(() => {});
    await wait(900);
    await shot("caja-cierre", f);
    await d.evaluate((el) => el.scrollTo?.(0, 0)).catch(() => {});
    await tap(d.getByRole("button", { name: "Cerrar caja" }).last(), 1500);
    const c = f.getByText("¿Cerrar la caja?").locator("xpath=ancestor::*[self::div or self::section][.//button][1]");
    await tap(c.getByRole("button", { name: "Cerrar caja" }), 3500);
  });
  await step("caja-abrir", async () => {
    f = await frame();
    await tap(f.getByRole("button", { name: /Igual que la última apertura/ }), 900);
    await f.evaluate(() => { window.scrollTo(0, 0); document.querySelector("main")?.scrollTo?.(0, 0); }); await wait(600);
    await shot("caja-abrir", f, { top: HEADER });
    await tap(f.getByRole("button", { name: "Abrir caja" }).last(), 2500); // leave the demo as we found it: caja open
  });
},
  // ----- Owner: carta, inventory, finances, staff, reports, WhatsApp panel, tables -----
  async ({ page, wait, team, go, shot, step, tap, noModal, closeDialog, frame, HEADER }) => {
  let f;
  const page_ = async (name, route, prep, opts = { top: HEADER }) => step(name, async () => {
    f = await go(f, route); await noModal(f); await wait(700);
    if (prep) await prep();
    await wait(600);
    await shot(name, f, opts);
  });
  await step("owner", async () => { f = await team("owner"); });
  await page_("articulos", "/catalog");
  await step("articulo-editar", async () => {
    f = await go(f, "/catalog"); await noModal(f);
    await tap(f.getByRole("button", { name: "Editar Margarita" }), 1800);
    await shot("articulo-editar", f);
    await closeDialog();
  });
  const ghost = () => f.evaluate(() => document.querySelectorAll("main *").forEach((e) => { if (!e.children.length && (e.textContent || "").trim() === "Planilla") e.style.visibility = "hidden"; }));
  await page_("stock", "/inventory", async () => { await tap(f.getByRole("tab", { name: "Stock" }), 1200).catch(() => {}); await ghost(); });
  await page_("compra", "/inventory", async () => { await tap(f.getByRole("tab", { name: "Compras" }), 1500); await ghost(); });
  await page_("conteo", "/inventory", async () => { await tap(f.getByRole("tab", { name: "Conteo" }), 1500); await ghost(); });
  await page_("finanzas", "/finanzas");
  await page_("empleados", "/staff");
  await page_("reporte-descuentos", "/reports", async () => {
    await tap(f.getByRole("tab", { name: "Descuentos" }), 1800);
    await f.evaluate(() => { const t = [...document.querySelectorAll('[role=tab]')].find((e) => e.innerText.trim() === "Artículos"); t?.scrollIntoView({ block: "start" }); });
  });
  await page_("en-vivo", "/dashboard");
  await step("whatsapp-quien-responde", async () => {
    f = await go(f, "/whatsapp"); await noModal(f);
    await tap(f.getByText("Conversaciones", { exact: true }).first(), 2000);
    await tap(f.getByText("Elena P.").first(), 2500);
    await shot("whatsapp-quien-responde", f, { top: HEADER });
  });
  await step("mesas-plano", async () => {
    f = await go(f, "/pos"); await noModal(f);
    await tap(f.getByRole("button", { name: "Plano" }).first(), 1500);
    await f.evaluate(() => { const h = [...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "Editar plano"); h?.scrollIntoView({ block: "start" }); });
    await wait(900);
    await shot("mesas-plano", f, { top: HEADER });
  });
},
  // ----- Waiter: new order and item options -----
  async ({ page, wait, team, go, shot, step, tap, closeDialog, frame, HEADER }) => {
  let f;
  const add = async (n, ms = 900) => {
    const ok = await f.evaluate((n) => {
      const btns = [...document.querySelectorAll("button")].filter((b) => b.offsetParent && b.innerText.trim() === "Agregar" && !b.closest("[role=dialog]"));
      document.querySelectorAll("[data-rec]").forEach((x) => x.removeAttribute("data-rec"));
      for (const b of btns) { let c = b; for (let k = 0; k < 5 && c; k++) { c = c.parentElement; if (c && c.innerText.includes(n) && c.innerText.length < 200) { b.setAttribute("data-rec", "add"); return true; } } }
      return false;
    }, n);
    if (!ok) throw new Error("no Agregar for " + n);
    await tap(f.locator("[data-rec=add]"), ms);
  };
  await step("pedido-nuevo", async () => {
    f = await team("waiter");
    f = await go(f, "/pos");
    await tap(f.locator("a,button").filter({ hasText: /^\s*Nuevo pedido\s*$/ }).first(), 2500);
    await add("Combo familiar"); await add("Lasaña de carne"); await add("Alitas BBQ");
    await f.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll("*").forEach((e) => { if (e.scrollTop > 0) e.scrollTop = 0; }); }); await wait(700);
    await shot("pedido-nuevo", f, { top: 0 });
  });
  await step("pedido-opciones", async () => {
    await add("Margarita", 1800);
    await shot("pedido-opciones", f, { top: 0 });
    await closeDialog();
  });
},
  // ----- Wide layouts: desktop and tablet -----
  async ({ page, wait, view, side, item, click, team, go, shot, step, tap, noModal, closeDialog, frame, DESKTOP, TABLET, PHONE, HEADER }) => {
  let f;
  const isFull = () => page.evaluate(() => /Ver los dos/.test(document.querySelector("button[data-act=full][data-pane=team]")?.innerText || ""));
  const full = async () => { if (!(await isFull())) { await click("button[data-act=full][data-pane=team]"); await wait(3000); } return frame(/demo\.mezzita\.com/); };
  const unfull = async () => { if (await isFull()) { await click("button[data-act=full][data-pane=team]"); await wait(1500); } };
  await step("whatsapp-tablero", async () => {
    await unfull();
    await view(DESKTOP);
    f = await team("owner"); await noModal(f);
    f = await full(); await wait(1500);
    await f.evaluate(() => [...document.querySelectorAll('a[href="/whatsapp"]')].find((e) => e.offsetParent)?.click()); await wait(3500);
    if (!/whatsapp/.test(await f.evaluate(() => location.pathname))) throw new Error("not on /whatsapp");
    await shot("whatsapp-tablero", f, { full: true });
  });
  await step("en-vivo-desktop", async () => {
    f = await go(f, "/dashboard"); await noModal(f); await wait(1000);
    await shot("en-vivo-desktop", f, { full: true });
    await unfull();
  });
  await step("cocina", async () => {
    await view(TABLET);
    f = await team("kitchen"); await noModal(f);
    f = await full();
    await shot("cocina", f, { full: true });
    await unfull();
  });
},
];

(async () => {
  fs.mkdirSync(RAW, { recursive: true });
  let browser, ctx, page;
  const cdpUrl = opt("cdp", "");
  if (cdpUrl) {
    browser = await chromium.connectOverCDP(cdpUrl);
    ctx = browser.contexts()[0]; page = ctx.pages()[0];
  } else {
    browser = await chromium.launch({ args: ["--force-device-scale-factor=2"] });
    ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2, colorScheme: "light", locale: "es-BO", timezoneId: "America/La_Paz" });
    page = await ctx.newPage();
    const sf = process.env.SESSION_FILE;
    if (sf && fs.existsSync(sf)) {
      const v = fs.readFileSync(sf, "utf8");
      await ctx.addInitScript((s) => { if (location.hostname === "mezzita.com") try { sessionStorage.setItem("mezzita.demo", s); } catch {} }, v);
      await page.goto("https://mezzita.com/demo/", { waitUntil: "networkidle" });
    } else await page.goto("https://mezzita.com/demo/?rubro=pizzeria&abrir=1", { waitUntil: "networkidle" });
    if (await page.getByText("Se abrieron muchas demos").isVisible().catch(() => false)) { console.error("RATE LIMITED: wait about an hour."); process.exit(2); }
    await page.waitForSelector('iframe[src*="demo.mezzita.com"]', { state: "attached", timeout: 120000 });
    await wait(4000);
    await page.evaluate(() => document.querySelector("button[data-act=explore]")?.click());
    await wait(1500);
  }
  ctx.setDefaultTimeout(8000);
  // The demo page narrates its simulated customers with toasts; they are not Mezzita screens.
  await page.addStyleTag({ content: ".mzd-toast{display:none!important}" }).catch(() => {});
  const failed = [];

  // ---------- helpers ----------
  const lit = new WeakSet();
  const keepLight = async (f) => {
    if (lit.has(f)) return; lit.add(f);
    const s = await ctx.newCDPSession(f).catch(() => null);
    if (s) await s.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] }).catch(() => {});
  };
  const frame = async (only = /demo\.mezzita\.com|sitios\.mezzita\.com/) => {
    const fr = page.frames().filter((f) => f !== page.mainFrame() && only.test(f.url()));
    for (const f of fr.reverse()) {
      const el = await f.frameElement().catch(() => null); const bb = el && (await el.boundingBox().catch(() => null));
      if (bb && bb.width > 50 && bb.height > 50) { await keepLight(f); return f; }
    }
    throw new Error("no visible frame");
  };
  const view = async (size) => { await page.setViewportSize(size); await wait(2500); };
  const click = (sel) => page.evaluate((s) => { const b = [...document.querySelectorAll(s)].find((x) => x.offsetParent) || document.querySelector(s); b?.click(); return !!b; }, sel);
  const side = async (s) => { await click(`button[data-side=${s}]`); await wait(900); };
  const item = async (i, ms = 3500) => { await click(`button[data-item=${i}]`); await wait(ms); return frame().catch(() => null); };
  // The guest side's items (WhatsApp, Página web, Menú y pedido, Pedir desde la mesa…) are only clickable in the wide
  // layout: switch there, pick, come back to phone width.
  const guestItem = async (i, ms = 5000) => {
    await view(DESKTOP);
    await page.evaluate((x) => [...document.querySelectorAll(`button[data-item=${x}]`)].find((b) => b.offsetParent)?.click(), i);
    await wait(1500);
    await view(PHONE);
    await side("guest");
    await wait(ms);
    return frame().catch(() => null);
  };
  const team = async (seat) => { await side("team"); return item(seat); };
  const go = async (f, href, ms = 3500) => { await f.evaluate((h) => location.assign(h), href).catch(() => {}); await wait(ms); return frame().catch(() => null); };
  const shot = async (name, f, { top = 0, full = false } = {}) => {
    const el = await f.frameElement(); const bb = await el.boundingBox();
    const vp = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    let bottom = Math.min(bb.y + bb.height, vp.h);
    if (!full) { const g = await page.locator("button[data-act=guide]:visible, button[data-act=sheet]:visible").first().boundingBox({ timeout: 1500 }).catch(() => null); if (g && g.y > bb.y) bottom = Math.min(bottom, g.y - 4); }
    await page.screenshot({ path: path.join(RAW, name + ".png"), clip: { x: bb.x, y: bb.y + top, width: bb.width, height: bottom - bb.y - top } });
    log("shot", name);
  };
  const step = async (name, fn) => {
    if (!want(name)) return;
    try { await fn(); } catch (e) { failed.push(name); log("FAILED", name, String(e.message).split("\n").slice(0, 4).join(" | ").slice(0, 300)); }
  };
  const tap = async (loc, ms = 900) => {
    await loc.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
    try { await loc.click({ timeout: 4000 }); } catch {
      await loc.evaluate((el) => { for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) el.dispatchEvent(new (t.startsWith("pointer") ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true, view: window })); });
    }
    await wait(ms);
  };
  const noModal = async (f) => { // the «Pago por verificar» alert pops up over every owner and cashier route
    for (const n of ["Ver luego"]) await f.getByRole("button", { name: n }).first().click({ timeout: 1500 }).catch(() => {});
  };
  const closeDialog = async () => { await page.keyboard.press("Escape").catch(() => {}); await wait(500); };
  const api = { guestItem, page, ctx, wait, log, view, side, item, team, go, shot, step, tap, noModal, closeDialog, click, frame, PHONE, TABLET, DESKTOP, HEADER, RAW, failed };

  await page.setViewportSize(PHONE);
  await wait(1500);
  for (const stage of STAGES) await stage(api);
  log(failed.length ? "FAILED: " + failed.join(", ") : "all steps done");
  await browser.close().catch(() => {});
})();
