import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// assets/brand feeds README, Docker and Unraid; web/public/brand ships with the app.
// Both come from assets/brand/source and must never drift apart.
const assets = resolve(__dirname, '../../assets/brand');
const shipped = resolve(__dirname, '../public/brand');
const files = (dir: string) => readdirSync(dir).filter((f) => /\.(svg|png|ico)$/.test(f)).sort();

it('ships exactly the brand files of assets/brand', () => {
  expect(files(shipped)).toEqual(files(assets));
  for (const f of files(assets)) expect(readFileSync(resolve(shipped, f)).equals(readFileSync(resolve(assets, f))), f).toBe(true);
});

it('keeps the icon paths that 0.4 installations and the Unraid template use', () => {
  for (const f of ['favicon.ico', 'icon.svg', 'icon-180.png', 'icon-256.png', 'logo.svg', 'logo-dark.svg', 'mark.svg'])
    expect(files(assets)).toContain(f);
});
