// Recorre el sitemap a 1440 y 390 px: estado HTTP, errores de consola, desborde horizontal, imágenes rotas.
// Después, en cada página fuera del blog, busca palabras que el sitio no dice (falla) y las que hay que releer (no falla).
// Uso: python3 -m http.server 8765 --directory dist  &&  cd tools && node check.js [http://localhost:8765]
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8765";

// Palabras completas que hacen fallar el chequeo (plan del rediseño, 2026-12-17): el producto de referencia, la app de
// delivery, la marca blanca, la oferta nocturna apagada (Plan Noche, manillas, NFC), nombres de personas del equipo o
// del asistente, y el socio retirado.
const word = (w) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${w})(?![\\p{L}\\p{N}])`, "giu");
const PROHIBIDAS = ["fudo", "pedidosya", "marca blanca", "plan noche", "manillas?", "nfc", "sof[ií]a", "ricardo", "cucu"].map((w) => [w, word(w)]);
// Inicios de palabra que no fallan pero se imprimen para leerlos uno por uno contra la lista de lo que no se promete
// (nada «automático», nada de impresión ni repartidores de Mezzita, la factura electrónica no se emite sola, «agotado» lo marca el equipo).
const REVISAR = ["automátic", "imprim", "impres", "repartidor", "factura electrónica", "agotado"].map((w) => [w, new RegExp(`(?<![\\p{L}\\p{N}])${w}`, "giu")]);
// Excepciones con su motivo: frases exactas que pueden quedarse.
const PERMITIDAS = {
  "/diagnostico/": [/placa NFC/g], // consejo de la radiografía (una placa para pedir reseñas en Google), no la oferta nocturna
};
function leer(url, text, problems, review) {
  const path = new URL(url).pathname;
  for (const re of PERMITIDAS[path] || []) text = text.replace(re, " ");
  const near = (m) => "…" + text.slice(Math.max(0, m.index - 50), m.index + m[0].length + 50).trim() + "…";
  for (const [w, re] of PROHIBIDAS) for (const m of text.matchAll(re)) problems.push(`${path}: palabra prohibida «${m[0]}»: ${near(m)}`);
  for (const [w, re] of REVISAR) for (const m of text.matchAll(re)) review.push(`${path} «${m[0]}»: ${near(m)}`);
}

(async () => {
  const xml = await (await fetch(BASE + "/sitemap.xml")).text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => BASE + new URL(m[1]).pathname);
  const b = await chromium.launch();
  const problems = [];
  const review = [];
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 900 } });
    for (const url of urls) {
      const p = await ctx.newPage();
      const errs = [];
      p.on("pageerror", (e) => errs.push(e.message));
      p.on("console", (m) => m.type() === "error" && !/fonts\.g|favicon/.test(m.text()) && errs.push(m.text()));
      const r = await p.goto(url, { waitUntil: "load" });
      await p.waitForTimeout(150);
      const res = await p.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.loading !== "lazy").map((i) => i.src),
        brand: /outperform/i.test(document.documentElement.outerHTML),
      }));
      const bad = [];
      if (!r || r.status() !== 200) bad.push("status " + (r && r.status()));
      if (errs.length) bad.push("console: " + errs.join(" | "));
      if (res.overflow > 1) bad.push("overflow " + res.overflow + "px");
      if (res.broken.length) bad.push("broken img " + res.broken.join(", "));
      if (res.brand) bad.push("menciona Outperform");
      if (bad.length) problems.push(`${width} ${url}: ${bad.join("; ")}`);
      if (width === 1440 && !new URL(url).pathname.startsWith("/blog/")) {
        // título, descripción, todo el texto del body (también lo oculto; sin scripts ni estilos) y los textos alternativos
        const text = await p.evaluate(() => {
          const b = document.body.cloneNode(true);
          b.querySelectorAll("script,style,svg,template,noscript").forEach((n) => n.remove());
          const attrs = [...document.querySelectorAll("[alt],[aria-label],[title],[placeholder]")]
            .map((e) => ["alt", "aria-label", "title", "placeholder"].map((a) => e.getAttribute(a) || "").join(" "));
          const desc = document.querySelector('meta[name="description"]');
          return [document.title, desc ? desc.content : "", b.textContent, ...attrs].join("\n").replace(/\s+/g, " ");
        });
        leer(url, text, problems, review);
      }
      await p.close();
    }
    await ctx.close();
  }
  await b.close();
  console.log(`${urls.length} URLs x 2 viewports, ${problems.length} problemas`);
  problems.forEach((x) => console.log(" - " + x));
  console.log(`Para releer (no falla): ${review.length} menciones en páginas fuera del blog`);
  review.forEach((x) => console.log(" · " + x));
  process.exit(problems.length ? 1 : 0);
})();
