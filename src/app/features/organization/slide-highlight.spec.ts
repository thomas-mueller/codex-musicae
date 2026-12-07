import { TestBed } from '@angular/core/testing';

import { SlideHighlight } from './slide-highlight';

const system = (index: number, height: number) => ({ index, pageIndex: 0, box: { x: 0, y: index * 100, width: 500, height } });

describe('SlideHighlight', () => {
  async function mount(areas: { rect: { x: number; y: number; width: number; height: number }; slides: number[]; color: number; firstSystem: number; lastSystem: number }[]) {
    const fixture = TestBed.createComponent(SlideHighlight);
    fixture.componentRef.setInput('areas', areas);
    fixture.componentRef.setInput('systems', [system(1, 40), system(2, 80)]);
    fixture.componentRef.setInput('scale', 1);
    fixture.componentRef.setInput('numbered', true);
    await fixture.whenStable();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.number'));
  }
  const area = (firstSystem: number, lastSystem: number, slides: number[]) => ({
    rect: { x: 0, y: 100, width: 500, height: 200 }, slides, color: 0, firstSystem, lastSystem,
  });

  it('ORG-061 a number is as large as the numbers of its systems would be on average', async () => {
    const size = async (first: number, last: number) => parseFloat((await mount([area(first, last, [1])]))[0]!.style.fontSize);
    const [small, large, both] = [await size(1, 1), await size(2, 2), await size(1, 2)];
    expect(large).toBeGreaterThan(small);
    expect(both).toBeCloseTo((small + large) / 2);
  });

  it('ORG-061 numbers of areas with the same top right corner stand side by side', async () => {
    const [first, second] = await mount([area(1, 2, [1]), area(1, 1, [2])]);
    expect(second!.style.right).not.toBe(first!.style.right);
  });
});
