import { OverlayContainer } from '@angular/cdk/overlay';
import { DestroyRef, inject, Injectable } from '@angular/core';
import type { MatTooltip } from '@angular/material/tooltip';

import { TUNABLES } from '../../config/tunables';

/**
 * A tooltip lies over every other layer (`theme.scss`), so that a menu, sheet or dialog that opens at the same moment, as
 * a long press does, never hides it. It then gets in the way of that layer, so it goes by itself: when another layer opens
 * while a tooltip shows, the tooltip hides after `T:layout.tooltipTouchLingerMs`, as after a finger is lifted. UIX-082
 */
@Injectable({ providedIn: 'root' })
export class TooltipConflicts {
  private readonly tooltips = new Set<MatTooltip>();

  constructor() {
    if (typeof MutationObserver === 'undefined') {
      return;
    }
    const observer = new MutationObserver((records) => {
      if (records.some((record) => Array.from(record.addedNodes).some(isOtherLayer))) {
        this.hideAll();
      }
    });
    observer.observe(inject(OverlayContainer).getContainerElement(), { childList: true });
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  /** Watches a tooltip until `release` is called with it. */
  watch(tooltip: MatTooltip): void {
    this.tooltips.add(tooltip);
  }

  release(tooltip: MatTooltip): void {
    this.tooltips.delete(tooltip);
  }

  private hideAll(): void {
    for (const tooltip of this.tooltips) {
      if (tooltip._isTooltipVisible()) {
        tooltip.hide(TUNABLES.layout.tooltipTouchLingerMs);
      }
    }
  }
}

/** A layer of the overlay container that holds no tooltip. */
function isOtherLayer(node: Node): boolean {
  return node instanceof HTMLElement && !node.matches('.mat-mdc-tooltip-panel') && node.querySelector('.mat-mdc-tooltip-panel') === null;
}
