import { TestBed } from '@angular/core/testing';

import { SystemFill } from './system-fill';

const SCALE = 2;

describe('SystemFill', () => {
  it('ORG-061 covers exactly every system box, with no edge around it', async () => {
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
    expect(areas.map((a) => a.style.boxShadow)).toEqual(['', '']);
  });

  it('ORG-061 the colors of the slide highlight alternate by the number of the system, also on a later page', async () => {
    const fixture = TestBed.createComponent(SystemFill);
    fixture.componentRef.setInput('systems', [4, 5, 6].map((index) => ({ index, pageIndex: 1, box: { x: 0, y: index, width: 1, height: 1 } })));
    fixture.componentRef.setInput('scale', 1);
    await fixture.whenStable();
    const areas = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="system-fill"]'));
    const [even, odd, again] = areas.map((a) => a.style.background);
    expect(odd).not.toBe(even);
    expect(again).toBe(even);
  });
});
