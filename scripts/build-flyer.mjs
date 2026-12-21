// The flyer (V2-M19 S5, STO-013): one A4 page per store language as PDF and JPG, public/codex-musicae-<lang>.pdf and .jpg, served by the web app next to privacy.html.
// The text comes from docs/store/google-play/<lang>.md, taken by position (language-neutral), the picture from
// docs/store/flyer-organization.png and flyer-full-screen.png (npm run build:flyer-screenshot), each in a drawn tablet frame, the band and the screenshots strip from the pro icon (docs/branding/app-icon-pro.svg), each edition box in the tile color of its own icon (app-icon-free.svg, app-icon-pro.svg).
// Run: npm run build:flyer. No video, no web address.
import { Buffer } from 'node:buffer';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { tileColorOf } from './lib/app-icons.mjs';
import { STORE_LANGUAGES, parseStoreText } from './lib/store-texts.mjs';

const APP_NAME = 'Codex Musicae';
const INDIGO = '#49487D'; // the indigo of the icon (UIX-073, tunables.ts)
const MM_PER_INCH = 25.4;
const CSS_DPI = 96;
const JPG_DPI = 150;
const JPG_QUALITY = 92;
const PAGE_MM = { width: 210, height: 297 };
const cssPx = (mm) => Math.round((mm / MM_PER_INCH) * CSS_DPI);
const BAND_PX = 132; // the height of the bar at the top and of the one at the bottom
const PAGE_PX = { width: cssPx(PAGE_MM.width), height: cssPx(PAGE_MM.height) };

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The blocks of a full description, by position: pitch paragraphs, the bullet list, the paragraph about the edition. */
function blocks(full) {
  const parts = full.split(/\n\s*\n/).map((part) => part.trim());
  const list = parts.find((part) => part.startsWith('•'));
  const items = list.split('\n').map((line) => line.replace(/^•\s*/, ''));
  const pitch = parts.slice(0, parts.indexOf(list));
  const edition = parts[parts.length - 1];
  return { pitch, items, edition };
}

function html(language, text, icon, freeIcon, screenshots, color, freeColor) {
  const free = blocks(text.free['full description']);
  const pro = blocks(text.pro['full description']);
  return `<!doctype html><html lang="${language}"><meta charset="utf-8"><style>
@page { size: A4; margin: 0 }
* { box-sizing: border-box }
html, body { margin: 0 }
body { width: ${PAGE_PX.width}px; height: ${PAGE_PX.height}px; overflow: hidden; font: 13px/1.38 "Noto Sans", "DejaVu Sans", sans-serif; color: #1c1b22; background: #fff }
.band { background: ${INDIGO}; color: #fff; height: ${BAND_PX}px; padding: 0 40px; display: flex; gap: 22px; align-items: center }
.foot { position: absolute; left: 0; right: 0; bottom: 0; height: ${BAND_PX}px; background: ${color}; color: ${freeColor}; padding: 0 40px; display: flex; gap: 22px; align-items: center }
.foot img { width: 84px; height: 84px; flex: none }
.foot h1 { margin: 0; font-size: 34px; line-height: 1.1 }
.foot p { margin: 6px 0 0; font-size: 15px }
.band svg { width: 84px; height: 84px; flex: none }
.band h1 { margin: 0; font-size: 34px; line-height: 1.1 }
.band p { margin: 6px 0 0; font-size: 15px; opacity: .92 }
.main { --gap: 0px; height: ${PAGE_PX.height - 2 * BAND_PX}px }
/* --gap is set below: the free height divided equally, so that the screenshots sit in the middle of their area and the gaps above the text, between text and boxes and below the boxes are as large */
.shots { display: flex; gap: 24px; justify-content: center; padding: var(--gap) 40px; background: #DFDEEE; border-bottom: 4px solid ${color} }
.tablet { flex: 1; background: #1B1A3D; border-radius: 22px; padding: 11px; box-shadow: 0 4px 14px rgba(27, 26, 61, .35) }
.tablet img { display: block; width: 100%; border-radius: 8px }
.body { padding: 0 40px; margin-top: var(--gap) }
.body p { margin: 0 0 8px }
ul { margin: 8px 0 0; padding-left: 20px; columns: 2; column-gap: 28px }
li { margin: 0 0 3px; break-inside: avoid }
.editions { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: var(--gap) 40px 0 }
.edition { border: 2px solid var(--edition); border-radius: 10px; padding: 10px 14px }
.edition h2 { margin: 0 0 4px; font-size: 16px; color: ${INDIGO} }
.edition.free { --edition: ${freeColor} }
.edition.pro { --edition: ${color} }
.edition p { margin: 0; font-size: 12px }
</style><body>
<div class="band">${icon}<div><h1>${escape(APP_NAME)}</h1><p>${escape(text.pro['short description'])}</p></div></div>
<div class="main">
<div class="shots">${screenshots.map((src) => `<div class="tablet"><img src="${src}" alt=""></div>`).join('')}</div>
<div class="body">${free.pitch.map((part) => `<p>${escape(part)}</p>`).join('')}
<ul>${free.items.map((item) => `<li>${escape(item)}</li>`).join('')}</ul></div>
<div class="editions">
<div class="edition free"><h2>${escape(text.free.name)}</h2><p>${escape(free.edition)}</p></div>
<div class="edition pro"><h2>${escape(text.pro.name)}</h2><p>${escape(pro.edition)}</p></div>
</div></div>
<div class="foot"><img src="${freeIcon}" alt=""><div><h1>${escape(APP_NAME)}</h1><p>${escape(text.pro['short description'])}</p></div></div></body></html>`;
}

const iconSvg = await readFile('docs/branding/app-icon-pro.svg', 'utf8');
const freeIconSvg = await readFile('docs/branding/app-icon-free.svg', 'utf8');
const freeIcon = `data:image/svg+xml;base64,${Buffer.from(freeIconSvg).toString('base64')}`;
const color = tileColorOf(iconSvg);
const freeColor = tileColorOf(freeIconSvg);
const screenshots = await Promise.all(
  ['organization', 'full-screen'].map(async (name) => `data:image/png;base64,${(await readFile(`docs/store/flyer-${name}.png`)).toString('base64')}`),
);
const browser = await chromium.launch();
try {
  const tab = await browser.newPage({ viewport: PAGE_PX, deviceScaleFactor: JPG_DPI / CSS_DPI });
  for (const language of STORE_LANGUAGES) {
    const text = parseStoreText(await readFile(`docs/store/google-play/${language}.md`, 'utf8'));
    await tab.setContent(html(language, text, iconSvg, freeIcon, screenshots, color, freeColor));
    await tab.evaluate(() => {
      const main = document.querySelector('.main');
      const heights = ['.shots', '.body', '.editions'].map((selector) => main.querySelector(selector).getBoundingClientRect().height);
      main.style.setProperty('--gap', `${Math.max(0, (main.clientHeight - heights.reduce((sum, height) => sum + height, 0)) / 5)}px`);
    });
    // everything must be inside the page: the body is cut off at the page height, so its content must not be taller
    const overflow = await tab.evaluate(() => document.body.scrollHeight - document.body.clientHeight);
    // the content must end above the bar at the bottom
    const clash = await tab.evaluate((limit) => document.querySelector('.editions').getBoundingClientRect().bottom - limit, PAGE_PX.height - BAND_PX);
    if (clash > 0) throw new Error(`flyer ${language}: ${Math.ceil(clash)}px reach into the bottom bar`);
    if (overflow > 0) throw new Error(`flyer ${language}: ${overflow}px too much for one page`);
    await tab.pdf({ path: `public/codex-musicae-${language}.pdf`, format: 'A4', printBackground: true, pageRanges: '1' });
    await writeFile(`public/codex-musicae-${language}.jpg`, await tab.screenshot({ type: 'jpeg', quality: JPG_QUALITY }));
    console.log(`flyer ${language}`);
  }
} finally {
  await browser.close();
}
