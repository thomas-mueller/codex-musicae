import { inject, Injectable } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { initialAspectRatio, orientationOf } from '../core';
import type { Orientation, PageBreak } from '../core';
import { DEVICE_INFO } from '../ports/device-info';
import { PageBreakStore } from './page-break.store';
import { UiStore } from './ui.store';

/** What a `DocumentStore` needs to lay out its slides (SLD-020, SLD-023, SLD-027); every function reads signals. */
export interface RatioDefaults {
  orientation(): Orientation;
  /** Device screen ratio arranged for the orientation, within the limits of the ratio setting. */
  screenRatio(orientation: Orientation): number;
  /** The same ratio as the screen really has it, for slides that use the full screen. */
  fullScreenRatio(orientation: Orientation): number;
  pageBreak(): PageBreak;
}

/** Documents created without the service (specs): landscape, a square screen, no page breaks. */
export const NO_RATIO_DEFAULTS: RatioDefaults = {
  orientation: () => 'landscape',
  screenRatio: () => 1,
  fullScreenRatio: () => 1,
  pageBreak: () => 'off',
};

/** Signal-backed layout inputs from the viewport, the device and the page-break setting. */
@Injectable({ providedIn: 'root' })
export class RatioDefaultsProvider implements RatioDefaults {
  private readonly pageBreaks = inject(PageBreakStore);
  private readonly ui = inject(UiStore);
  private readonly device = inject(DEVICE_INFO);

  orientation(): Orientation {
    const { width, height } = this.ui.viewport();
    return orientationOf(width, height);
  }

  screenRatio(orientation: Orientation): number {
    const { width, height } = this.screen(orientation);
    return initialAspectRatio(width, height, TUNABLES.aspectRatio);
  }

  fullScreenRatio(orientation: Orientation): number {
    const { width, height } = this.screen(orientation);
    return width / height;
  }

  pageBreak(): PageBreak {
    return this.pageBreaks.pageBreak();
  }

  private screen(orientation: Orientation): { readonly width: number; readonly height: number } {
    const { width, height } = this.device.screenSize();
    const long = Math.max(width, height);
    const short = Math.min(width, height);
    return orientation === 'landscape' ? { width: long, height: short } : { width: short, height: long };
  }
}
