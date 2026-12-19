// App icon files (V2-M19 S1, STO-008, STO-009): the one list of files that scripts/build-icons.mjs generates from the two sources
// docs/branding/app-icon-free.svg and app-icon-paid.svg, and that scripts/check-app-icons.mjs checks. Pure logic, no file access.

export const EDITIONS = ['free', 'paid'];
export const SOURCES = { free: 'docs/branding/app-icon-free.svg', paid: 'docs/branding/app-icon-paid.svg' };
const IOS_ASSETS = 'ios/App/App/Assets.xcassets';
const ANDROID_RES = (edition) => `android/app/src/${edition}/res`;

/** The numbers of `appIcon` in src/config/tunables.ts (undefined entries when something is missing). */
export function parseAppIconTunables(tunables) {
  const block = tunables.match(/\n {2}appIcon:\s*\{([\s\S]*?)\n {2}\},/)?.[1] ?? '';
  const number = (key) => Number(block.match(new RegExp(`\\b${key}:\\s*([0-9.]+)`))?.[1]);
  const list = (key) => (block.match(new RegExp(`\\b${key}:\\s*\\[([^\\]]*)\\]`))?.[1] ?? '').split(',').map(Number).filter(Number.isFinite);
  const densities = Object.fromEntries(
    [...(block.match(/\bdensities:\s*\{([^}]*)\}/)?.[1] ?? '').matchAll(/(\w+):\s*([0-9.]+)/g)].map((m) => [m[1], Number(m[2])]),
  );
  return {
    minPixels: number('minPixels'),
    iosPixels: number('iosPixels'),
    playStorePixels: number('playStorePixels'),
    pwaPixels: list('pwaPixels'),
    maskableRatio: number('maskableRatio'),
    touchIconPixels: number('touchIconPixels'),
    faviconPixels: list('faviconPixels'),
    sidenavPixels: number('sidenavPixels'),
    launcherDp: number('launcherDp'),
    adaptiveDp: number('adaptiveDp'),
    adaptiveVisibleDp: number('adaptiveVisibleDp'),
    densities,
  };
}

/** Problems in the parsed tunables (an empty list when all are usable). */
export function tunableProblems(spec) {
  const problems = [];
  for (const [key, value] of Object.entries(spec)) {
    const bad = Array.isArray(value) ? value.length === 0 : typeof value === 'object' ? Object.keys(value).length === 0 : !Number.isFinite(value);
    if (bad) problems.push(`tunables.ts: appIcon.${key} not found`);
  }
  return problems;
}

/**
 * Every generated file of an edition. `variant` tells how the generator draws it from the source:
 * tile (rounded tile, transparent corners), bleed (square to the edge), maskable (bleed with the artwork inside the safe zone),
 * round (bleed in a circle), foreground (artwork without tile, inside the visible part of an adaptive layer).
 * `alpha`: 'none' = no alpha channel, 'channel' = has one, 'any' = not checked.
 */
export function requiredIcons(spec, edition) {
  const files = [];
  const png = (path, size, variant, alpha = 'any') => files.push({ path, kind: 'png', size, variant, alpha });
  if (edition === 'free') {
    files.push({ path: 'public/favicon.ico', kind: 'ico', sizes: spec.faviconPixels, variant: 'tile' });
    png('public/apple-touch-icon.png', spec.touchIconPixels, 'bleed', 'none');
    for (const size of spec.pwaPixels) {
      png(`public/icons/icon-${size}.png`, size, 'tile');
      png(`public/icons/icon-maskable-${size}.png`, size, 'maskable', 'none');
    }
  }
  png(edition === 'free' ? 'src/config/app-icon.png' : 'src/config/app-icon-paid.png', spec.sidenavPixels, 'tile');
  png(`android/app/src/${edition}/ic_launcher-playstore.png`, spec.playStorePixels, 'bleed', 'none');
  for (const [density, scale] of Object.entries(spec.densities)) {
    const dir = `${ANDROID_RES(edition)}/mipmap-${density}`;
    png(`${dir}/ic_launcher.png`, Math.round(spec.launcherDp * scale), 'tile');
    png(`${dir}/ic_launcher_round.png`, Math.round(spec.launcherDp * scale), 'round');
    png(`${dir}/ic_launcher_foreground.png`, Math.round(spec.adaptiveDp * scale), 'foreground', 'channel');
  }
  const set = edition === 'free' ? 'AppIcon' : 'AppIconPaid';
  png(`${IOS_ASSETS}/${set}.appiconset/${set}-${spec.iosPixels}.png`, spec.iosPixels, 'bleed', 'none');
  return files;
}

/** The text files of an edition that carry no pixels: path -> content. `tileColor` is the tile color of the source, `#RRGGBB`. */
export function textFiles(edition, tileColor, spec) {
  const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
  const set = edition === 'free' ? 'AppIcon' : 'AppIconPaid';
  const res = ANDROID_RES(edition);
  return {
    [`${res}/mipmap-anydpi-v26/ic_launcher.xml`]: adaptive,
    [`${res}/mipmap-anydpi-v26/ic_launcher_round.xml`]: adaptive,
    [`${res}/values/ic_launcher_background.xml`]: `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${tileColor}</color>\n</resources>\n`,
    [`${IOS_ASSETS}/${set}.appiconset/Contents.json`]: `${JSON.stringify(
      {
        images: [{ filename: `${set}-${spec.iosPixels}.png`, idiom: 'universal', platform: 'ios', size: `${spec.iosPixels}x${spec.iosPixels}` }],
        info: { author: 'xcode', version: 1 },
      },
      null,
      2,
    )}\n`,
  };
}

/** UIX-073: `android/app/src/main/res/values/colors.xml`, the colors of the Android theme, from the colors of src/config/tunables.ts. */
export function themeColorsXml(tunables) {
  const color = (key) => tunables.match(new RegExp(`\\b${key}:\\s*'(#[0-9A-Fa-f]{6})'`))?.[1].toUpperCase();
  const [accent, navy] = [color('accent'), color('brandNavy')];
  if (!accent || !navy) return undefined;
  return `<?xml version="1.0" encoding="utf-8"?>\n<!-- Generated by scripts/build-app-icons.mjs from T:colors; do not edit. -->\n<resources>\n    <color name="colorPrimary">${accent}</color>\n    <color name="colorPrimaryDark">${navy}</color>\n    <color name="colorAccent">${accent}</color>\n</resources>\n`;
}

/** `{ width, height, colorType }` of a PNG buffer, or undefined when it is not one. */
export function pngInfo(buffer) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!buffer || buffer.length < 26 || signature.some((byte, at) => buffer[at] !== byte)) return undefined;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), colorType: buffer[25] };
}

/** The edges (width = height) stored in an ICO buffer, or undefined when it is not one. */
export function icoSizes(buffer) {
  if (!buffer || buffer.length < 6 || buffer.readUInt16LE(0) !== 0 || buffer.readUInt16LE(2) !== 1) return undefined;
  const count = buffer.readUInt16LE(4);
  const sizes = [];
  for (let at = 0; at < count; at++) {
    const width = buffer[6 + at * 16] || 256;
    const height = buffer[7 + at * 16] || 256;
    sizes.push(width === height ? width : -1);
  }
  return sizes;
}

/** Colour type 4 and 6 carry an alpha channel; a palette (3) is checked by the transparency of the generator and not here. */
const hasAlphaChannel = (colorType) => colorType === 4 || colorType === 6;

/** The first `<rect … fill="#RRGGBB"/>` of an SVG source, the tile; undefined when there is none. */
export function tileColorOf(svg) {
  return svg.match(/<rect\b[^>]*\bfill="(#[0-9A-Fa-f]{6})"/)?.[1].toUpperCase();
}

/** The edge of a square `viewBox` of an SVG source, or undefined when it is missing or not square. */
export function viewBoxEdge(svg) {
  const box = svg.match(/<svg\b[^>]*\bviewBox="([^"]+)"/)?.[1]?.trim().split(/\s+/).map(Number);
  return box?.length === 4 && box[2] === box[3] && box[2] > 0 ? box[2] : undefined;
}

/**
 * Problems of the icon files. `read(path)` returns the content of a repository file (Buffer for pictures, string for text) or
 * undefined when it does not exist; `list(dir)` returns the names in a directory (empty when it does not exist).
 */
export function findIconProblems({ spec, read, list, tunables = '' }) {
  const problems = [...tunableProblems(spec)];
  if (problems.length > 0) return problems;
  if (spec.iosPixels < spec.minPixels) problems.push(`tunables.ts: appIcon.iosPixels ${spec.iosPixels} is below minPixels ${spec.minPixels}`);
  for (const edition of EDITIONS) {
    const source = read(SOURCES[edition]);
    const text = source?.toString('utf8');
    const color = text === undefined ? undefined : tileColorOf(text);
    if (text === undefined) problems.push(`${SOURCES[edition]}: the source is missing`);
    else if (viewBoxEdge(text) === undefined) problems.push(`${SOURCES[edition]}: the source needs a square viewBox`);
    else if (!color) problems.push(`${SOURCES[edition]}: the source has no tile rect with a color`);
    for (const file of requiredIcons(spec, edition)) {
      const buffer = read(file.path);
      if (buffer === undefined) {
        problems.push(`${file.path}: missing (run npm run build:icons)`);
        continue;
      }
      if (file.kind === 'ico') {
        const sizes = icoSizes(buffer);
        if (!sizes || sizes.join() !== file.sizes.join()) problems.push(`${file.path}: must be an ICO with the sizes ${file.sizes.join(', ')}`);
        continue;
      }
      const info = pngInfo(buffer);
      if (!info) problems.push(`${file.path}: not a PNG`);
      else if (info.width !== file.size || info.height !== file.size) problems.push(`${file.path}: is ${info.width}x${info.height}, needs ${file.size}x${file.size}`);
      else if (file.alpha === 'none' && hasAlphaChannel(info.colorType)) problems.push(`${file.path}: must not have an alpha channel`);
      else if (file.alpha === 'channel' && !hasAlphaChannel(info.colorType)) problems.push(`${file.path}: needs an alpha channel (transparent surround)`);
    }
    for (const [path, expected] of Object.entries(textFiles(edition, color ?? '#000000', spec))) {
      const found = read(path)?.toString('utf8');
      if (found === undefined) problems.push(`${path}: missing (run npm run build:icons)`);
      else if (path.endsWith('ic_launcher_background.xml') && color && found !== expected) problems.push(`${path}: the background color is not the tile color ${color} of the source`);
    }
  }
  const colorsPath = 'android/app/src/main/res/values/colors.xml';
  const colors = themeColorsXml(tunables);
  if (colors === undefined) problems.push('tunables.ts: colors.accent and colors.brandNavy are required');
  else if (read(colorsPath)?.toString('utf8') !== colors) problems.push(`${colorsPath}: does not match the theme colors (run npm run build:app-icons)`);
  // A launcher resource left in main/res would collide with the edition's one (Gradle: duplicate resources).
  for (const dir of list('android/app/src/main/res').filter((name) => name.startsWith('mipmap'))) {
    problems.push(`android/app/src/main/res/${dir}: launcher icons belong to android/app/src/<edition>/res`);
  }
  return problems;
}
