// App icons (V2-M19 S1, STO-008): renders docs/branding/app-icon-free.svg and app-icon-paid.svg in Chromium (Playwright, a dev
// dependency already) and writes every file of scripts/lib/app-icons.mjs: favicon, web app icons, sidenav icon, Android launcher
// icons per edition, iOS app icons per edition, and the theme colors of the Android app (UIX-073). Run: npm run build:app-icons. The files are committed; scripts/check-app-icons.mjs
// checks them. The iOS files are UNVERIFIED(ios): only the CI compile on macOS shows that Xcode accepts the asset sets.
import { Buffer } from 'node:buffer';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';
import { EDITIONS, SOURCES, parseAppIconTunables, requiredIcons, textFiles, themeColorsXml, tileColorOf, tunableProblems } from './lib/app-icons.mjs';

const tunables = await readFile('src/config/tunables.ts', 'utf8');
const spec = parseAppIconTunables(tunables);
const problems = tunableProblems(spec);
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}

/** The source in the form a variant needs: bleed has square corners, foreground has no tile either. */
const squareCorners = (svg) => svg.replace(/\brx="\d+(?:\.\d+)?"/g, 'rx="0"');
const withoutTile = (svg) => squareCorners(svg).replace(/<rect\b[^>]*\bfill="#[0-9A-Fa-f]{6}"[^>]*\/>/, '');

/** HTML for one picture: the artwork takes `ratio` of the edge, centred, on `background`; `round` cuts a circle. */
function page(svg, size, { ratio = 1, background = 'transparent', round = false } = {}) {
  const inner = Math.round(size * ratio);
  return `<style>html,body{margin:0;background:transparent}svg{display:block;width:${inner}px;height:${inner}px}
body>div{width:${size}px;height:${size}px;background:${background};display:grid;place-items:center;overflow:hidden;${round ? 'border-radius:50%' : ''}}</style><div>${svg}</div>`;
}

const browser = await chromium.launch();
const tab = await browser.newPage();
async function render(svg, size, options) {
  await tab.setViewportSize({ width: size, height: size });
  await tab.setContent(page(svg, size, options));
  return PNG.sync.read(await tab.screenshot({ omitBackground: true, type: 'png' }));
}

/** PNG bytes; `alpha: false` writes RGB without an alpha channel. */
const encode = (png, alpha) => (alpha ? PNG.sync.write(png, { colorType: 6 }) : PNG.sync.write(png, { colorType: 2, inputColorType: 6, inputHasAlpha: true }));

/** ICO with PNG pictures (supported by every browser that shows favicons). */
function ico(pictures) {
  const head = Buffer.alloc(6 + pictures.length * 16);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pictures.length, 4);
  let offset = head.length;
  pictures.forEach(({ size, bytes }, at) => {
    const entry = 6 + at * 16;
    head[entry] = size >= 256 ? 0 : size;
    head[entry + 1] = size >= 256 ? 0 : size;
    head.writeUInt16LE(1, entry + 4);
    head.writeUInt16LE(32, entry + 6);
    head.writeUInt32LE(bytes.length, entry + 8);
    head.writeUInt32LE(offset, entry + 12);
    offset += bytes.length;
  });
  return Buffer.concat([head, ...pictures.map((picture) => picture.bytes)]);
}

const write = async (path, content) => {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
  console.log(path);
};

try {
  for (const edition of EDITIONS) {
    const source = await readFile(SOURCES[edition], 'utf8');
    const color = tileColorOf(source);
    if (!color) throw new Error(`${SOURCES[edition]}: no tile color`);
    const bleed = squareCorners(source);
    const foreground = withoutTile(source);
    const adaptiveRatio = spec.adaptiveVisibleDp / spec.adaptiveDp;
    const draw = {
      tile: (size) => render(source, size),
      bleed: (size) => render(bleed, size),
      maskable: (size) => render(bleed, size, { ratio: spec.maskableRatio, background: color }),
      round: (size) => render(bleed, size, { round: true }),
      foreground: (size) => render(foreground, size, { ratio: adaptiveRatio }),
    };
    for (const file of requiredIcons(spec, edition)) {
      if (file.kind === 'ico') {
        const pictures = [];
        for (const size of file.sizes) pictures.push({ size, bytes: encode(await draw[file.variant](size), true) });
        await write(file.path, ico(pictures));
      } else {
        await write(file.path, encode(await draw[file.variant](file.size), file.alpha !== 'none'));
      }
    }
    for (const [path, text] of Object.entries(textFiles(edition, color, spec))) await write(path, text);
  }
  await write('android/app/src/main/res/values/colors.xml', themeColorsXml(tunables) ?? '');
} finally {
  await browser.close();
}
