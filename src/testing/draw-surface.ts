import { signal } from '@angular/core';
import type { Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { fitScale } from '../app/core';
import type { Size, SlideComposition } from '../app/core';
import { DrawSurfaces } from '../app/input/draw-surface';
import type { DrawPlace, DrawSurface } from '../app/input/draw-surface';

type Sheet = Partial<Pick<DrawSurface, 'hide' | 'drag' | 'drop'>> & {
  composition(): SlideComposition | null;
  readonly live?: DrawPlace['live'];
  /** For the size of the cursor. */
  readonly scale?: Signal<number>;
  /** On top of the size that fits, around the middle. */
  readonly zoom?: number;
};

/**
 * Attaches a sheet to draw on: the composition lies in the middle of the stage, as large as fits into it. What a spec does
 * not name does nothing. Returns the detach.
 */
export function attachSheet(sheet: Sheet): () => void {
  const idle = () => undefined;
  const fit = (composition: SlideComposition, stage: Size) => fitScale({ width: composition.width, height: composition.height }, stage, 'contain');
  return TestBed.inject(DrawSurfaces).attach({
    scale: sheet.scale ?? signal(1),
    at: (_client, stage) => {
      const composition = sheet.composition();
      if (!composition) {
        return null;
      }
      const scale = fit(composition, stage) * (sheet.zoom ?? 1);
      return {
        composition,
        pxPerUnit: scale,
        toUnits: (client) => ({
          x: composition.width / 2 + (client.x - stage.x - stage.width / 2) / scale,
          y: composition.height / 2 + (client.y - stage.y - stage.height / 2) / scale,
        }),
        live: sheet.live ?? { begin: idle, add: idle, clear: idle },
      };
    },
    hide: sheet.hide ?? idle,
    drag: sheet.drag ?? idle,
    drop: sheet.drop ?? idle,
  });
}
