import { signal } from '@angular/core';
import type { Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { fitScale } from '../app/core';
import type { Point, Rect, Size } from '../app/core';
import { DrawSurfaces } from '../app/input/draw-surface';
import type { DrawPlace, DrawSurface } from '../app/input/draw-surface';

/** The size of the page of a test sheet, in its units. */
const SHEET: Size = { width: 100, height: 200 };

/** The client position that shows `p` of the sheet on `stage`; `zoom` is on top of the size that fits. */
export function sheetClient(p: Point, stage: Rect, zoom = 1): Point {
  const scale = fitScale(SHEET, stage, 'contain') * zoom;
  return { x: stage.x + stage.width / 2 + (p.x - SHEET.width / 2) * scale, y: stage.y + stage.height / 2 + (p.y - SHEET.height / 2) * scale };
}

type Sheet = Partial<Pick<DrawSurface, 'hide' | 'drag' | 'drop'>> & {
  readonly live?: DrawPlace['live'];
  /** For the size of the cursor. */
  readonly scale?: Signal<number>;
  /** On top of the size that fits, around the middle. */
  readonly zoom?: number;
};

/**
 * Attaches a sheet to draw on: the first page lies in the middle of the stage, as large as fits into it; beside it there is
 * nothing to draw on. What a spec does not name does nothing. Returns the detach.
 */
export function attachSheet(sheet: Sheet): () => void {
  const idle = () => undefined;
  return TestBed.inject(DrawSurfaces).attach({
    scale: sheet.scale ?? signal(1),
    at: (client, stage) => {
      const scale = fitScale(SHEET, stage, 'contain') * (sheet.zoom ?? 1);
      const toUnits = (at: Point): Point => ({
        x: SHEET.width / 2 + (at.x - stage.x - stage.width / 2) / scale,
        y: SHEET.height / 2 + (at.y - stage.y - stage.height / 2) / scale,
      });
      const { x, y } = toUnits(client);
      return x < 0 || y < 0 || x > SHEET.width || y > SHEET.height
        ? null
        : { pageIndex: 0, pxPerUnit: scale, toUnits, live: sheet.live ?? { begin: idle, add: idle, clear: idle } };
    },
    hide: sheet.hide ?? idle,
    drag: sheet.drag ?? idle,
    drop: sheet.drop ?? idle,
  });
}
