import type { Provider } from '@angular/core';
import { MAT_TOOLTIP_DEFAULT_OPTIONS } from '@angular/material/tooltip';
import type { MatTooltipDefaultOptions } from '@angular/material/tooltip';

import { TUNABLES } from '../../config/tunables';

/**
 * The delays of every tooltip. On touch devices the show delay runs after the long-press delay, so that one is zero and a
 * tooltip appears after the show delay. A tooltip takes no pointer events: it never lies between a finger and a control.
 */
export function provideTooltipDefaults(): Provider {
  const options: MatTooltipDefaultOptions = {
    showDelay: TUNABLES.layout.tooltipHoverDelayMs,
    hideDelay: 0,
    touchLongPressShowDelay: 0,
    touchendHideDelay: TUNABLES.layout.tooltipTouchLingerMs,
    disableTooltipInteractivity: true,
  };
  return { provide: MAT_TOOLTIP_DEFAULT_OPTIONS, useValue: options };
}
