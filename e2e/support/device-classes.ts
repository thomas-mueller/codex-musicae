/**
 * The device classes of the Playwright device projects (V2-M18 S2, TST-009, TST-018): what a phone or tablet of that kind looks like to the app.
 * `cpuSlowdown` (CDP `Emulation.setCPUThrottlingRate`) and `heapMb` (`--js-flags=--max-old-space-size`) exist in Chromium only; the WebKit iPad
 * projects have the size and the pixel ratio of their devices. A real weak or strong device is the Android emulator job (V2-M18 S4).
 */
export interface DeviceClass {
  readonly viewport: { readonly width: number; readonly height: number };
  readonly pixelRatio: number;
  readonly cpuSlowdown: number;
  readonly heapMb?: number;
}

export const DEVICE_CLASSES = {
  /** The smallest supported width (UIX-016): a Pixel 7 reduced to 360 x 640. */
  'small-phone': { viewport: { width: 360, height: 640 }, pixelRatio: 2.625, cpuSlowdown: 1 },
  /** An old 8 inch Android tablet. */
  'tablet-small-old': { viewport: { width: 600, height: 960 }, pixelRatio: 1.5, cpuSlowdown: 6, heapMb: 512 },
  /** A current compact tablet (Galaxy Tab S9). */
  'tablet-small-new': { viewport: { width: 640, height: 1024 }, pixelRatio: 2.5, cpuSlowdown: 1 },
  /** A cheap 10 inch tablet. */
  'tablet-large-weak': { viewport: { width: 800, height: 1280 }, pixelRatio: 2, cpuSlowdown: 4, heapMb: 768 },
  /** A 12.9 inch class tablet. */
  'tablet-large-new': { viewport: { width: 1024, height: 1366 }, pixelRatio: 2, cpuSlowdown: 1 },
} as const satisfies Record<string, DeviceClass>;

export type DeviceClassName = keyof typeof DEVICE_CLASSES;
