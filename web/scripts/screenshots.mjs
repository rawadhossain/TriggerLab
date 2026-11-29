// Full-page captures use reduced motion: reveal animations and pinned showpieces need scrolling to show.
// Visual self-review only (not a test): serve the static export and capture full-page
// screenshots at 390 px and 1440 px, light and dark, into web/screenshots/.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "@playwright/test";

const OUT = new URL("../out/", import.meta.url).pathname;
const SHOTS = new URL("../screenshots/", import.meta.url).pathname;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".txt": "text/plain" };

const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (p.endsWith("/")) p += "index.html";
  try {
    const body = await readFile(join(OUT, p));
    res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;

await mkdir(SHOTS, { recursive: true });
const browser = await chromium.launch();
const widths = (process.argv[2] ?? "390,1440").split(",").map(Number);
const PAGES = { home: "", precision: "precision/", speed: "speed/", robustness: "robustness/", sweep: "sweep/", engines: "engines/" };
for (const [name, path] of Object.entries(PAGES)) for (const width of widths) {
  for (const scheme of ["light", "dark"]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: "reduce" });
    await page.goto(base + path, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    if (width < 500 && scheme === "light") {
      // Layout checks for phones: horizontal overflow and touch targets under 44 px.
      const report = await page.evaluate(() => {
        const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const small = [...document.querySelectorAll("a, button, input, select, summary")]
          .filter((el) => el.offsetParent !== null && !el.closest(".sr-only"))
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ el, r }) => r.height < 44 && !(el.tagName === "A" && el.closest("p, li, figcaption, td")))
          .map(({ el, r }) => `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
        return { over, small };
      });
      console.log(`${name} @${width}: horizontal overflow ${report.over}px; small targets: ${report.small.length ? report.small.join("; ") : "none"}`);
    }
    const file = join(SHOTS, `${name}-${width}-${scheme}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(file);
    if (process.argv.includes("--segments")) {
      // Viewport-height slices for close review of the full-page capture.
      const total = await page.evaluate(() => document.documentElement.scrollHeight);
      const h = 900;
      for (let y = 0, k = 0; y < total; y += h, k++) {
        await page.screenshot({ path: join(SHOTS, `seg-${name}-${width}-${scheme}-${String(k).padStart(2, "0")}.png`), fullPage: true, clip: { x: 0, y, width, height: Math.min(h, total - y) } });
      }
    }
    await page.close();
  }
}
await browser.close();
server.close();
