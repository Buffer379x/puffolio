// Renders the PNG icons and favicon.ico from the SVGs in assets/brand, then copies the whole
// set to web/public/brand. Run from the repository root:  node assets/brand/source/raster.mjs
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '../../..');
const brand = resolve(root, 'assets/brand');
const { chromium } = createRequire(resolve(root, 'web/package.json'))('@playwright/test');
// The 0.4 file names stay: icon-16/32/48 are the browser tab sizes, icon-256 is Unraid's.
const sizes = {
  'favicon.svg': [16, 32, 48],
  'icon.svg': [128, 180, 192, 256, 512],
  'icon-maskable.svg': [512],
};
const browser = await chromium.launch();
const page = await browser.newPage();
const ico = [];
for (const [svg, list] of Object.entries(sizes)) {
  const src = readFileSync(resolve(brand, svg), 'utf8');
  for (const px of list) {
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block;width:${px}px;height:${px}px}</style>${src}`,
    );
    const buf = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: px, height: px } });
    const name = svg === 'favicon.svg' ? `icon-${px}.png` : svg.replace('.svg', '') + '-' + px + '.png';
    writeFileSync(resolve(brand, name), buf);
    if (svg === 'favicon.svg') ico.push([px, buf]);
  }
}
await browser.close();
// ICO container with PNG entries.
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(ico.length, 4);
let offset = 6 + 16 * ico.length;
const dirs = ico.map(([px, buf]) => {
  const d = Buffer.alloc(16);
  d[0] = px;
  d[1] = px;
  d.writeUInt16LE(1, 4);
  d.writeUInt16LE(32, 6);
  d.writeUInt32LE(buf.length, 8);
  d.writeUInt32LE(offset, 12);
  offset += buf.length;
  return d;
});
writeFileSync(resolve(brand, 'favicon.ico'), Buffer.concat([header, ...dirs, ...ico.map(([, b]) => b)]));
for (const f of readdirSync(brand)) if (/\.(svg|png|ico)$/.test(f)) copyFileSync(resolve(brand, f), resolve(root, 'web/public/brand', f));
console.log('rendered', Object.values(sizes).flat().length, 'PNGs and favicon.ico; copied to web/public/brand');
