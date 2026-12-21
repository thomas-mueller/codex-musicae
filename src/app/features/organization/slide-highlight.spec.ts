import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { SlideHighlight } from './slide-highlight';

describe('SlideHighlight', () => {
  async function mount(areas: { rect: { x: number; y: number; width: number; height: number }; slides: number[]; color: number; firstSystem: number; lastSystem: number }[]) {
    const fixture = TestBed.createComponent(SlideHighlight);
    fixture.componentRef.setInput('areas', areas);
    fixture.componentRef.setInput('scale', 1);
    fixture.componentRef.setInput('numbered', true);
    await fixture.whenStable();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.number'));
  }
  const area = (firstSystem: number, lastSystem: number, slides: number[]) => ({
    rect: { x: 0, y: 100, width: 500, height: 200 }, slides, color: 0, firstSystem, lastSystem,
  });

  it('ORG-061 every number has the one size and weight of the tunables, whatever its systems and the zoom', async () => {
    const numbers = await mount([area(1, 1, [1]), area(2, 2, [2]), area(1, 2, [3])]);
    for (const number of numbers) {
      expect([number.style.fontSize, number.style.fontWeight]).toEqual([`${TUNABLES.layout.slideNumberRem}rem`, String(TUNABLES.layout.slideNumberWeight)]);
    }
  });

  it('ORG-061 numbers of areas with the same top right corner stand side by side', async () => {
    const [first, second] = await mount([area(1, 2, [1]), area(1, 1, [2])]);
    expect(second!.style.right).not.toBe(first!.style.right);
  });
});
