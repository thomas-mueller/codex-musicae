import { describe, expect, it } from 'vitest';

import { TOOLTIP_GAP, tooltipCases, tooltipScreen, tooltipSize } from './fixtures/tooltip.cases';
import { placeMenu, placeTooltip } from './tooltip-position';

describe('placeTooltip', () => {
  for (const c of tooltipCases) {
    it(`UIX-027 ${c.id}: ${c.name}`, () => {
      expect(placeTooltip(c.anchor, c.size ?? tooltipSize, c.area ?? tooltipScreen, c.side, TOOLTIP_GAP)).toEqual(c.expected);
    });
  }
});

describe('placeMenu', () => {
  const area = { left: 0, top: 0, right: 400, bottom: 600 };
  const control = (left: number, top: number) => ({ left, top, right: left + 40, bottom: top + 40 });
  const size = (height: number) => ({ width: 100, height });

  it('UIX-041 above and below: the preferred side, else the other, else the side with more room, limited to it', () => {
    expect(placeMenu(control(180, 300), size(100), area, 'above')).toEqual({ left: 150, top: 200, maxHeight: 300 });
    expect(placeMenu(control(180, 50), size(100), area, 'above')).toEqual({ left: 150, top: 90, maxHeight: 510 });
    expect(placeMenu(control(180, 200), size(900), area, 'above')).toEqual({ left: 150, top: 240, maxHeight: 360 });
    expect(placeMenu(control(180, 400), size(900), area, 'below')).toEqual({ left: 150, top: 0, maxHeight: 400 });
  });

  it('UIX-041 beside a control: downward, upward where there is too little room, else where there is more of it', () => {
    expect(placeMenu(control(0, 100), size(200), area, 'right')).toEqual({ left: 40, top: 100, maxHeight: 500 });
    expect(placeMenu(control(0, 500), size(200), area, 'right')).toEqual({ left: 40, top: 340, maxHeight: 540 });
    expect(placeMenu(control(0, 100), size(900), area, 'right')).toEqual({ left: 40, top: 100, maxHeight: 500 });
    expect(placeMenu(control(0, 500), size(900), area, 'right')).toEqual({ left: 40, top: 0, maxHeight: 540 });
  });

  it('UIX-041 UIX-005 on a right-hand strip the menu opens to the left, and it is never pushed out of the screen', () => {
    expect(placeMenu(control(360, 100), size(200), area, 'left')).toEqual({ left: 260, top: 100, maxHeight: 500 });
    expect(placeMenu(control(20, 100), size(200), area, 'left').left).toBe(0);
    expect(placeMenu(control(340, 100), size(200), area, 'right').left).toBe(300);
  });
});
