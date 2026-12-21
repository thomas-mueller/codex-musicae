import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const tunablesPath = join(repositoryRoot, 'src/config/tunables.ts');
const templatePath = join(repositoryRoot, 'src/index.template.html');
const outputPath = join(repositoryRoot, '.angular/generated/index.html');
const manifestPath = join(repositoryRoot, '.angular/generated/manifest.webmanifest');

const tunables = await readFile(tunablesPath, 'utf8');
const match = tunables.match(/appName:\s*'([^']+)'/);
if (!match?.[1]) {
  throw new Error('Unable to read TUNABLES.identity.appName');
}

const appName = match[1].replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
// UIX-073: the browser and the installed app take the color of the bars (status bar, title bar) and the tile color of the icon behind the splash.
const colorOf = (key) => {
  const found = tunables.match(new RegExp(`\\b${key}:\\s*'([^']+)'`))?.[1];
  if (!found) throw new Error(`Unable to read TUNABLES.colors.${key}`);
  return found;
};
const barColor = colorOf('barBackground');
const brandColor = colorOf('brandBlue');
const template = await readFile(templatePath, 'utf8');
if (!template.includes('__APP_NAME__')) {
  throw new Error('Index template is missing the __APP_NAME__ identity token');
}

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, template.replaceAll('__APP_NAME__', appName).replaceAll('__THEME_COLOR__', barColor), 'utf8');
await writeFile(manifestPath, `${JSON.stringify({
  name: match[1],
  short_name: match[1],
  display: 'standalone',
  background_color: brandColor,
  theme_color: barColor,
  start_url: './',
  // FIL-019: "Open with" in desktop Chromium; later files go to the running window.
  file_handlers: [{ action: './', accept: { 'application/pdf': ['.pdf'] } }],
  launch_handler: { client_mode: 'focus-existing' },
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2)}\n`, 'utf8');
