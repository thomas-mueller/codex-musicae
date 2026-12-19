import { readFileSync, readdirSync } from 'node:fs';

import { TUNABLES } from '../config/tunables';
import {
  EDITIONS,
  SOURCES,
  findIconProblems,
  icoSizes,
  parseAppIconTunables,
  pngInfo,
  requiredIcons,
  textFiles,
  themeColorsXml,
  tileColorOf,
  viewBoxEdge,
} from '../../scripts/lib/app-icons.mjs';

const tunables = readFileSync('src/config/tunables.ts', 'utf8');
const spec = parseAppIconTunables(tunables);

/** A PNG header (IHDR only) with a size and colour type; enough for the checks. */
function png(size: number, colorType: number): Buffer {
  const head = Buffer.alloc(26);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head);
  head.writeUInt32BE(size, 16);
  head.writeUInt32BE(size, 20);
  head[25] = colorType;
  return head;
}

function ico(sizes: readonly number[]): Buffer {
  const head = Buffer.alloc(6 + sizes.length * 16);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  sizes.forEach((size, at) => {
    head[6 + at * 16] = size;
    head[7 + at * 16] = size;
  });
  return head;
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#14213D"/></svg>';

/** A repository that holds every icon of the spec in the right form, as a map from path to content. */
function goodRepository(): Map<string, Buffer | string> {
  const files = new Map<string, Buffer | string>();
  for (const edition of EDITIONS) {
    files.set(SOURCES[edition], SVG);
    for (const file of requiredIcons(spec, edition)) {
      files.set(file.path, file.kind === 'ico' ? ico(file.sizes ?? []) : png(file.size ?? 0, file.alpha === 'none' ? 2 : 6));
    }
  }
  for (const edition of EDITIONS) {
    for (const [path, text] of Object.entries(textFiles(edition, '#14213D', spec))) files.set(path, text);
  }
  files.set('android/app/src/main/res/values/colors.xml', themeColorsXml(tunables) ?? '');
  return files;
}

const problemsOf = (files: Map<string, Buffer | string>, main: string[] = []) =>
  findIconProblems({ spec, tunables, read: (path: string) => files.get(path), list: () => main });

describe('app icons', () => {
  it('STO-008 the sizes come from the tunables and the largest icon reaches the minimum', () => {
    expect(spec.minPixels).toBe(TUNABLES.appIcon.minPixels);
    expect(spec.iosPixels).toBeGreaterThanOrEqual(TUNABLES.appIcon.minPixels);
    const ios = requiredIcons(spec, 'free').find((file) => file.path.includes('.appiconset'));
    expect(ios?.size).toBe(TUNABLES.appIcon.iosPixels);
  });

  it('STO-008 both sources exist as square vectors with a tile color, and the paid one differs from the free one', () => {
    const [free, paid] = EDITIONS.map((edition) => readFileSync(SOURCES[edition], 'utf8'));
    expect(viewBoxEdge(free ?? '')).toBeDefined();
    expect(viewBoxEdge(paid ?? '')).toBeDefined();
    expect(tileColorOf(free ?? '')).toMatch(/^#[0-9A-F]{6}$/);
    expect(tileColorOf(free ?? '')).not.toBe(tileColorOf(paid ?? ''));
  });

  it('STO-008 the Android sizes follow the density factors, the adaptive layer is larger than the launcher icon', () => {
    const files = requiredIcons(spec, 'free');
    for (const [density, scale] of Object.entries(TUNABLES.appIcon.densities)) {
      const launcher = files.find((file) => file.path.endsWith(`mipmap-${density}/ic_launcher.png`));
      const foreground = files.find((file) => file.path.endsWith(`mipmap-${density}/ic_launcher_foreground.png`));
      expect(launcher?.size).toBe(Math.round(TUNABLES.appIcon.launcherDp * scale));
      expect(foreground?.size).toBe(Math.round(TUNABLES.appIcon.adaptiveDp * scale));
    }
  });

  it('STO-009 the real repository passes the icon check', () => {
    const read = (path: string) => {
      try {
        return readFileSync(path);
      } catch {
        return undefined;
      }
    };
    const list = (dir: string) => {
      try {
        return readdirSync(dir);
      } catch {
        return [];
      }
    };
    expect(findIconProblems({ spec, tunables, read, list })).toEqual([]);
  });

  it('STO-009 the real favicon holds every size of the tunables and the iOS icon has no alpha', () => {
    expect(icoSizes(readFileSync('public/favicon.ico'))).toEqual(TUNABLES.appIcon.faviconPixels);
    const info = pngInfo(readFileSync('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png'));
    expect(info?.colorType).toBe(2);
  });

  it('STO-009 a complete set of files gives no problem', () => {
    expect(problemsOf(goodRepository())).toEqual([]);
  });

  it('STO-009 a missing file, a wrong size and a wrong favicon are named', () => {
    const files = goodRepository();
    files.delete('public/icons/icon-512.png');
    files.set('public/apple-touch-icon.png', png(TUNABLES.appIcon.touchIconPixels + 1, 2));
    files.set('public/favicon.ico', ico([TUNABLES.appIcon.faviconPixels[0] ?? 1]));
    const problems = problemsOf(files);
    expect(problems).toHaveLength(3);
    expect(problems.join('\n')).toContain('public/icons/icon-512.png: missing');
    expect(problems.join('\n')).toContain('public/apple-touch-icon.png: is');
    expect(problems.join('\n')).toContain('public/favicon.ico');
  });

  it('STO-009 alpha rules: the iOS and store icons must have none, the adaptive foreground must have one', () => {
    const files = goodRepository();
    files.set('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png', png(TUNABLES.appIcon.iosPixels, 6));
    const density = Object.keys(TUNABLES.appIcon.densities)[0];
    const foreground = requiredIcons(spec, 'paid').find((file) => file.path.endsWith(`mipmap-${density}/ic_launcher_foreground.png`));
    files.set(foreground?.path ?? '', png(foreground?.size ?? 0, 2));
    const problems = problemsOf(files);
    expect(problems).toEqual([
      'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png: must not have an alpha channel',
      `${foreground?.path}: needs an alpha channel (transparent surround)`,
    ]);
  });

  it('STO-009 the Android background must be the tile color of the source; a launcher icon left in main/res is refused', () => {
    const files = goodRepository();
    files.set('android/app/src/paid/res/values/ic_launcher_background.xml', textFiles('paid', '#FFFFFF', spec)['android/app/src/paid/res/values/ic_launcher_background.xml'] ?? '');
    const problems = problemsOf(files, ['mipmap-hdpi', 'values']);
    expect(problems.join('\n')).toContain('background color is not the tile color');
    expect(problems.join('\n')).toContain('android/app/src/main/res/mipmap-hdpi');
    expect(problems.join('\n')).not.toContain('main/res/values');
  });

  it('UIX-073 the Android theme colors follow the tunables: a changed accent is refused', () => {
    const files = goodRepository();
    files.set('android/app/src/main/res/values/colors.xml', (themeColorsXml(tunables) ?? '').replace(TUNABLES.colors.accent.toUpperCase(), '#000000'));
    expect(problemsOf(files)).toEqual(['android/app/src/main/res/values/colors.xml: does not match the theme colors (run npm run build:app-icons)']);
  });

  it('STO-008 an unreadable tunables block is reported, not guessed', () => {
    expect(findIconProblems({ spec: parseAppIconTunables(''), read: () => undefined, list: () => [] }).length).toBeGreaterThan(0);
  });
});
