import { expect, type Page } from '@playwright/test';

import { TUNABLES } from '../../src/config/tunables';
import type { TileLayerReport } from '../../src/app/state/tile-probe';
import { forceFileInput, openScore } from './score';
import { DETECTION_TIMEOUT_MS } from './timing';

/** The development build: the only one with the debug hook. */
export const DEV_URL = 'http://127.0.0.1:4174';
const PLACE_TOLERANCE_PX = 1.5;
/** Bitmaps are whole pixels. */
const BITMAP_TOLERANCE_PX = 3;
/** A gap narrower than this is rounding, not an area without a tile. */
const GAP_TOLERANCE_PX = 2;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface QueueLoad {
  queued: number;
  running: number;
  peakQueued: number;
}

type Hook = { __cm: { tileLayers: () => TileLayerReport[]; queueLoad: () => QueueLoad; cache: { totalBytes: number } } };

/** Opens the development build with the standard score in annotation mode; resolves once the first slide exists. */
export async function openScoreWithProbe(page: Page): Promise<void> {
  await forceFileInput(page);
  await page.goto(DEV_URL);
  await openScore(page);
  await expect(page.locator('app-bottom-bar .indicator')).toHaveText(/^\d+ \/ \d+/, { timeout: DETECTION_TIMEOUT_MS });
}

const layers = (page: Page): Promise<TileLayerReport[]> => page.evaluate(() => (globalThis as unknown as Hook).__cm.tileLayers());

export const load = (page: Page): Promise<{ queue: QueueLoad; bytes: number }> =>
  page.evaluate(() => {
    const hook = (globalThis as unknown as Hook).__cm;
    return { queue: hook.queueLoad(), bytes: hook.cache.totalBytes };
  });

/** Two frames: scroll positions are taken over once per animation frame. */
const twoFrames = (page: Page): Promise<void> => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/**
 * Waits until a slide or page is there, no layer expects anything more, and still does not after the zoom settle time.
 * Returns the milliseconds it took.
 */
export async function settleTiles(page: Page, timeoutMs: number = TUNABLES.budgets.stressSettleMs): Promise<number> {
  const start = Date.now();
  const quiet = async (): Promise<boolean> => {
    const found = await layers(page);
    return found.length > 0 && found.every((layer) => !layer.pending);
  };
  await expect(async () => {
    await twoFrames(page);
    expect(await quiet()).toBe(true);
    await page.waitForTimeout(TUNABLES.rendering.zoomSettleMs * 2);
    expect(await quiet()).toBe(true);
  }).toPass({ timeout: timeoutMs });
  return Date.now() - start;
}

function intersection(a: Box, b: Box): Box | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const width = Math.min(a.x + a.width, b.x + b.width) - x;
  const height = Math.min(a.y + a.height, b.y + b.height) - y;
  return width > GAP_TOLERANCE_PX && height > GAP_TOLERANCE_PX ? { x, y, width, height } : null;
}

/** What is left of `area` after the `covers` are taken away. */
function uncovered(area: Box, covers: readonly Box[]): Box[] {
  let rest = [area];
  for (const cover of covers) {
    rest = rest.flatMap((piece) => {
      const cut = intersection(piece, cover);
      if (!cut) {
        return [piece];
      }
      const bottom = cut.y + cut.height;
      const right = cut.x + cut.width;
      return [
        { x: piece.x, y: piece.y, width: piece.width, height: cut.y - piece.y },
        { x: piece.x, y: bottom, width: piece.width, height: piece.y + piece.height - bottom },
        { x: piece.x, y: cut.y, width: cut.x - piece.x, height: cut.height },
        { x: right, y: cut.y, width: piece.x + piece.width - right, height: cut.height },
      ].filter((part) => part.width > GAP_TOLERANCE_PX && part.height > GAP_TOLERANCE_PX);
    });
  }
  return rest;
}

const text = (box: Box): string => `${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)}`;

function layerViolations(layer: TileLayerReport, ratios: readonly number[]): string[] {
  const where = layer.kind === 'page' ? `page ${layer.pageIndex}` : 'slide';
  const found: string[] = [];
  const visible = intersection(layer.origin, layer.viewport);
  if (!visible) {
    return found;
  }
  if (layer.missing > 0) {
    found.push(`${where}: ${layer.missing} piece(s) of the slide are blank`);
  }
  if (!layer.tiled) {
    return found;
  }
  for (const tile of layer.tiles) {
    const expected = {
      x: layer.origin.x + tile.rect.x * layer.unitPx,
      y: layer.origin.y + tile.rect.y * layer.unitPx,
      width: tile.rect.width * layer.unitPx,
      height: tile.rect.height * layer.unitPx,
    };
    if (!intersection(expected, layer.viewport) && !intersection(tile.box, layer.viewport)) {
      continue;
    }
    if (!tile.current) {
      found.push(`${where}: stale tile on screen at ${text(tile.box)}`);
      continue;
    }
    if (!tile.drawn) {
      found.push(`${where}: blank tile at ${text(expected)}`);
      continue;
    }
    const off = Math.max(
      Math.abs(tile.box.x - expected.x),
      Math.abs(tile.box.y - expected.y),
      Math.abs(tile.box.width - expected.width),
      Math.abs(tile.box.height - expected.height),
    );
    if (off > PLACE_TOLERANCE_PX) {
      found.push(`${where}: tile misplaced: is ${text(tile.box)}, belongs at ${text(expected)}`);
    }
    if (!ratios.some((ratio) => Math.abs(tile.bitmapWidth - tile.box.width * ratio) <= BITMAP_TOLERANCE_PX)) {
      found.push(`${where}: tile resolution: bitmap ${tile.bitmapWidth} px wide on a box of ${Math.round(tile.box.width)} CSS px`);
    }
  }
  const drawn = layer.tiles.filter((tile) => tile.current && tile.drawn).map((tile) => tile.box);
  for (const gap of uncovered(visible, drawn)) {
    found.push(`${where}: visible area without a current tile at ${text(gap)}`);
  }
  return found;
}

/**
 * NFR-021, NFR-022: what is wrong with the tiles on screen, after settling: place, resolution, blank or stale tiles,
 * visible areas without a tile. Empty when all is well.
 */
export async function tileViolations(page: Page): Promise<string[]> {
  const dpr = await page.evaluate(() => globalThis.devicePixelRatio);
  const full = Math.min(dpr, TUNABLES.resources.devicePixelRatioCap);
  // The governor may have lowered the resolution (NFR-010).
  const ratios = [full, full * TUNABLES.resources.governorLowResFactor];
  return (await layers(page)).flatMap((layer) => layerViolations(layer, ratios));
}
