// Genera los iconos PNG a partir del logotipo (dos varillas de soroban).
// Uso: npm run icons. Requiere Playwright con Chromium; sólo hace falta si cambia el dibujo.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const art = `<path d="M20 9v46M44 9v46" stroke="#e9d9bd" stroke-width="3"/><path d="M8 25h48" stroke="#e9d9bd" stroke-width="4"/><path d="M8 17.5 15 11h10l7 6.5-7 6H15zM32 35l7-6.5h10L56 35l-7 6.500H39zM32 49l7-6.500h10L56 49l-7 6.500H39z" fill="#e9b355"/>`;
const svg = (radius, scale) => {
  const o = (64 - 64 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${radius}" fill="#0f4a3a"/><g transform="translate(${o} ${o}) scale(${scale})">${art}</g></svg>`;
};
mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon.svg', svg(15, 1));
const b = await chromium.launch();
const p = await b.newPage();
// iOS y Android recortan la esquina por su cuenta: esos iconos llevan fondo completo.
for (const [name, size, radius, scale] of [['icon-192', 192, 15, 1], ['icon-512', 512, 15, 1], ['icon-maskable-512', 512, 0, 0.74], ['apple-touch-icon', 180, 0, 0.88]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg(radius, scale)}`);
  await p.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
}
await b.close();
