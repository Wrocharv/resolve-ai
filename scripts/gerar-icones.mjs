// Gera os ícones PNG do PWA a partir da marca em SVG.
// Uso: node scripts/gerar-icones.mjs  (requer Playwright com Chromium)
import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";

const marca = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${pad ? 0 : 14}" fill="#1d4ed8"/>
  <g transform="${pad ? "translate(6.4 6.4) scale(0.8)" : ""}">
    <path d="M18 34l9 9 19-21" fill="none" stroke="#a3e635" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  </g></svg>`;

const alvos = [
  ["public/icons/icon-192.png", 192, false],
  ["public/icons/icon-512.png", 512, false],
  ["public/icons/icon-maskable-512.png", 512, true],
  ["src/app/apple-icon.png", 180, true],
  ["src/app/icon.png", 64, false],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [arquivo, tam, pad] of alvos) {
  await page.setViewportSize({ width: tam, height: tam });
  await page.setContent(`<html><body style="margin:0;background:transparent">${marca(pad).replace("<svg", `<svg width="${tam}" height="${tam}"`)}</body></html>`);
  await writeFile(arquivo, await page.screenshot({ omitBackground: true }));
  console.log("gerado", arquivo);
}
await browser.close();
