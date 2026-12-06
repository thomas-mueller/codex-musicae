import { TestBed } from '@angular/core/testing';
import { MAT_TOOLTIP_DEFAULT_OPTIONS } from '@angular/material/tooltip';

import { TUNABLES } from '../../config/tunables';
import { provideTooltipDefaults } from './tooltip-defaults';

describe('tooltip defaults', () => {
  it('UIX-049 the delays are the tunables, on touch too, and a tooltip takes no pointer events', () => {
    TestBed.configureTestingModule({ providers: [provideTooltipDefaults()] });
    expect(TestBed.inject(MAT_TOOLTIP_DEFAULT_OPTIONS)).toEqual({
      showDelay: TUNABLES.layout.tooltipHoverDelayMs,
      hideDelay: 0,
      touchLongPressShowDelay: 0,
      touchendHideDelay: TUNABLES.layout.tooltipTouchLingerMs,
      disableTooltipInteractivity: true,
    });
  });
});
