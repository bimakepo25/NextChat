// Jembatan Google Flow untuk NextChat pribadi.
// Jalankan di PC yang browsernya login akun Google berpaket Flow.
// Endpoint: POST /generate {prompt} -> {image: base64png}
// Auth: Authorization: Bearer $FLOW_BRIDGE_TOKEN
import http from "http";
import { chromium } from "playwright";

const PORT = process.env.PORT || 8791;
const TOKEN = process.env.FLOW_BRIDGE_TOKEN || "";
const FLOW_URL = process.env.FLOW_URL || "https://labs.google/fx/tools/flow";
let queue = Promise.resolve();
let context;

async function getPage() {
  if (!context) {
    context = await chromium.launchPersistentContext("./flow-profile", {
      headless: false,
      channel: process.env.BROWSER_CHANNEL || undefined,
      viewport: { width: 1280, height: 900 },
    });
  }
  const page = context.pages()[0] || (await context.newPage());
  if (!page.url().includes("labs.google")) await page.goto(FLOW_URL, { waitUntil: "domcontentloaded" });
  return page;
}

async function generate(prompt) {
  const page = await getPage();
  await page.waitForTimeout(2000);
  const box = page.locator('textarea, [contenteditable="true"]').last();
  await box.click();
  await box.fill(prompt).catch(async () => { await page.keyboard.type(prompt); });
  await page.waitForTimeout(500);
  const before = await page.locator("img").count();
  await page.keyboard.press("Enter");
  // Tunggu gambar baru muncul (maks 3 menit)
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    await page.waitForTimeout(3000);
    const imgs = page.locator("img");
    const count = await imgs.count();
    if (count > before) {
      const src = await imgs.nth(count - 1).getAttribute("src");
      if (src?.startsWith("data:image")) return src.split(",")[1];
      if (src?.startsWith("http")) {
        const res = await fetch(src);
        return Buffer.from(await res.arrayBuffer()).toString("base64");
      }
    }
  }
  throw new Error("Flow tidak mengembalikan gambar dalam 3 menit (cek jendela Flow: mungkin perlu login/klik manual)");
}

const server = http.createServer((req, res) => {
  if (req.method !== "POST" || req.url !== "/generate") { res.writeHead(404); return res.end(); }
  if (TOKEN && req.headers.authorization !== `Bearer ${TOKEN}`) { res.writeHead(401); return res.end("unauthorized"); }
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const { prompt } = JSON.parse(body || "{}");
    if (!prompt) { res.writeHead(400); return res.end("prompt kosong"); }
    queue = queue.then(async () => {
      try {
        const image = await generate(prompt);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ image }));
      } catch (e) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: String(e.message || e) }));
      }
      await new Promise((r) => setTimeout(r, 15000)); // jeda antar-generate
    });
  });
});
server.listen(PORT, () => console.log(`Flow bridge jalan di http://localhost:${PORT}`));
