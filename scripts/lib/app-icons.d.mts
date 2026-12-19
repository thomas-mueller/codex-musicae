export const EDITIONS: readonly ('free' | 'paid')[];
export const SOURCES: Readonly<Record<'free' | 'paid', string>>;
export interface AppIconTunables {
  minPixels: number;
  iosPixels: number;
  playStorePixels: number;
  pwaPixels: number[];
  maskableRatio: number;
  touchIconPixels: number;
  faviconPixels: number[];
  sidenavPixels: number;
  launcherDp: number;
  adaptiveDp: number;
  adaptiveVisibleDp: number;
  densities: Record<string, number>;
}
export interface IconFile {
  path: string;
  kind: 'png' | 'ico';
  size?: number;
  sizes?: number[];
  variant: 'tile' | 'bleed' | 'maskable' | 'round' | 'foreground';
  alpha?: 'none' | 'channel' | 'any';
}
export function parseAppIconTunables(tunables: string): AppIconTunables;
export function requiredIcons(spec: AppIconTunables, edition: 'free' | 'paid'): IconFile[];
export function textFiles(edition: 'free' | 'paid', tileColor: string, spec: AppIconTunables): Record<string, string>;
export function pngInfo(buffer: Buffer | undefined): { width: number; height: number; colorType: number } | undefined;
export function icoSizes(buffer: Buffer | undefined): number[] | undefined;
export function tileColorOf(svg: string): string | undefined;
export function viewBoxEdge(svg: string): number | undefined;
export function themeColorsXml(tunables: string): string | undefined;
export function findIconProblems(input: {
  spec: AppIconTunables;
  tunables?: string;
  read: (path: string) => Buffer | string | undefined;
  list: (dir: string) => string[];
}): string[];
