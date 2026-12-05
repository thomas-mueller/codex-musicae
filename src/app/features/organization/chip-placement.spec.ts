// @vitest-environment node
import { chipPlacement } from './chip-placement';

const GAP = 8;
const CHIP = { width: 200, height: 56 };
const VIEW = { x: 0, y: 1000, width: 400, height: 600 };

describe('chipPlacement', () => {
  it('MRK-056 sits below the bar, right-aligned', () => {
    const bar = { x: 0, y: 1100, width: 400, height: 20 };
    expect(chipPlacement(bar, CHIP, VIEW, GAP)).toEqual({ x: 400 - CHIP.width - GAP, y: 1100 + 20 + GAP });
  });

  it('MRK-056 flips above the bar when below would leave the viewport', () => {
    const bar = { x: 0, y: 1560, width: 400, height: 20 };
    expect(chipPlacement(bar, CHIP, VIEW, GAP).y).toBe(1560 - GAP - CHIP.height);
  });

  it('MRK-056 stays inside the viewport when neither side fits', () => {
    const bar = { x: 0, y: 1000, width: 400, height: 600 };
    const { y } = chipPlacement(bar, CHIP, VIEW, GAP);
    expect(y).toBeGreaterThanOrEqual(VIEW.y);
    expect(y + CHIP.height).toBeLessThanOrEqual(VIEW.y + VIEW.height);
  });

  it('MRK-056 is clamped horizontally into the viewport', () => {
    const wide = { x: 0, y: 1100, width: 2000, height: 20 };
    expect(chipPlacement(wide, CHIP, VIEW, GAP).x).toBe(VIEW.width - CHIP.width);
    const left = { x: -500, y: 1100, width: 300, height: 20 };
    expect(chipPlacement(left, CHIP, VIEW, GAP).x).toBe(VIEW.x);
  });

  it('MRK-056 on the left side it is aligned with the left edge of what it belongs to', () => {
    const marker = { x: 40, y: 1100, width: 60, height: 20 };
    expect(chipPlacement(marker, CHIP, VIEW, GAP, 'left')).toEqual({ x: 40, y: 1100 + 20 + GAP });
  });
});
