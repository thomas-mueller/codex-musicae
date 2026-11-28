import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { SystemFill } from './system-fill';

const SCALE = 2;

describe('SystemFill', () => {
  it('ORG-026 covers every system box and fades out over the feather of the tunables, which follows the zoom', async () => {
    const fixture = TestBed.createComponent(SystemFill);
    fixture.componentRef.setInput('systems', [
      { index: 1, pageIndex: 0, box: { x: 10, y: 20, width: 300, height: 50 } },
      { index: 2, pageIndex: 0, box: { x: 10, y: 120, width: 300, height: 60 } },
    ]);
    fixture.componentRef.setInput('scale', SCALE);
    await fixture.whenStable();
    const areas = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="system-fill"]'));
    expect(areas.map((a) => [a.style.left, a.style.top, a.style.width, a.style.height].map(parseFloat))).toEqual([
      [20, 40, 600, 100],
      [20, 240, 600, 120],
    ]);
    const feather = TUNABLES.colors.systemFill.featherPt * SCALE;
    expect(areas[0]!.style.boxShadow).toContain(`${feather}px ${feather / 2}px`);
    expect(areas[0]!.style.boxShadow).toContain('var(--cm-system-fill)');
  });
});
