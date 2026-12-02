// Fabrique les icônes et l'image d'aperçu de lien à partir du logo (src/lib/brandMark.ts).
//   npx vite-node scripts/generate-icons.ts
// Variable facultative CHROME_EXE : un navigateur Chromium déjà installé.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { brandMarkSvg } from '../src/lib/brandMark';

const BG = '#111114';
const page = (width: number, height: number, body: string) =>
  `<!doctype html><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&display=block" rel="stylesheet"><style>*{margin:0;padding:0}body{width:${width}px;height:${height}px;overflow:hidden;font-family:'Space Grotesk',sans-serif}svg{display:block}</style>${body}`;
const sized = (svg: string, size: number) => svg.replace('<svg ', `<svg width="${size}" height="${size}" `);

const prodIcon = (size: number) => `<div style="width:${size}px;height:${size}px;background:${BG}">${sized(brandMarkSvg(), size)}</div>`;
// Version d'essai : fond ambre et mention DEV, reconnaissable d'un coup d'œil.
const devIcon = (size: number) =>
  `<div style="position:relative;width:${size}px;height:${size}px;background:#f59f0b"><div style="padding:${size * 0.02}px ${size * 0.13}px 0">${sized(brandMarkSvg(BG), size * 0.74)}</div><div style="position:absolute;left:0;right:0;bottom:0;background:${BG};color:#f59f0b;font-weight:700;text-align:center;font-size:${size * 0.2}px;line-height:${size * 0.27}px">DEV</div></div>`;
const preview = `<div style="width:1200px;height:630px;background:${BG};display:flex;align-items:center;justify-content:center;gap:48px;color:#f5f5f5">${sized(brandMarkSvg(), 380)}<div style="font-size:110px;line-height:1"><div style="color:#9a9aa6;font-weight:500">muscu</div><div style="font-weight:700">lisa</div></div></div>`;

// Un fichier .ico peut contenir directement une image PNG.
function toIco(png: Buffer, size: number): Buffer {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.writeUInt8(size, 6);
  header.writeUInt8(size, 7);
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(22, 18);
  return Buffer.concat([header, png]);
}

const browser = await chromium.launch(process.env.CHROME_EXE ? { executablePath: process.env.CHROME_EXE } : {});
const tab = await browser.newPage();
const render = async (width: number, height: number, body: string) => {
  await tab.setViewportSize({ width, height });
  await tab.setContent(page(width, height, body), { waitUntil: 'networkidle' });
  await tab.evaluate(() => document.fonts.ready);
  return tab.screenshot();
};

mkdirSync('public/dev', { recursive: true });
for (const [dir, icon] of [['public', prodIcon], ['public/dev', devIcon]] as const) {
  for (const [file, size] of [['pwa-192x192.png', 192], ['pwa-512x512.png', 512], ['apple-touch-icon.png', 180]] as const) {
    writeFileSync(`${dir}/${file}`, await render(size, size, icon(size)));
  }
}
writeFileSync('public/favicon.ico', toIco(await render(48, 48, prodIcon(48)), 48));
writeFileSync('public/og-image.png', await render(1200, 630, preview));
writeFileSync('public/logo.svg', `${brandMarkSvg()}\n`);
await browser.close();
console.log('Icônes écrites dans public/');
