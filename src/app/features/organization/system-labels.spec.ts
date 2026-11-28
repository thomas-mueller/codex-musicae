import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import type { SystemInfo } from '../../core';
import { SystemLabels } from './system-labels';

const SCALE = 0.5;
/** The second page of a file: its systems follow three on the first page. The last two stand side by side. */
const systems: SystemInfo[] = [
  { index: 4, pageIndex: 1, box: { x: 40, y: 100, width: 500, height: 100 } }, // width / height 5
  { index: 5, pageIndex: 1, box: { x: 40, y: 300, width: 600, height: 40 } }, // 15
  { index: 6, pageIndex: 1, box: { x: 40, y: 500, width: 200, height: 40 } },
  { index: 7, pageIndex: 1, box: { x: 300, y: 500, width: 200, height: 40 } },
];

describe('SystemLabels', () => {
  async function mount(inputs: { systems?: SystemInfo[]; filled?: boolean } = {}) {
    const fixture = TestBed.createComponent(SystemLabels);
    fixture.componentRef.setInput('systems', inputs.systems ?? systems);
    fixture.componentRef.setInput('scale', SCALE);
    if (inputs.filled !== undefined) {
      fixture.componentRef.setInput('filled', inputs.filled);
    }
    await fixture.whenStable();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="system-label"]'));
  }

  it('ORG-028 shows the number of each system on its page, starting at 1 on every page', async () => {
    const labels = await mount();
    expect(labels.map((l) => l.textContent)).toEqual(['1', '2', '3', '4']);
    expect(labels.map((l) => l.dataset['system'])).toEqual(['4', '5', '6', '7']);
  });

  it('ORG-028 centers the number in the box of its own system, so side by side systems keep their numbers apart', async () => {
    const labels = await mount();
    const boxOf = (label: HTMLElement) => [label.style.left, label.style.top, label.style.width, label.style.height].map(parseFloat);
    expect(boxOf(labels[0]!)).toEqual([20, 50, 250, 50]);
    expect(boxOf(labels[2]!)).toEqual([20, 250, 100, 20]);
    expect(boxOf(labels[3]!)).toEqual([150, 250, 100, 20]);
  });

  it('ORG-030 a wider and flatter system has a bolder number', async () => {
    const labels = await mount();
    const { narrow, wide } = TUNABLES.layout.systemLabelWeight;
    expect(labels[0]!.style.fontWeight).toBe(String(narrow.weight));
    expect(labels[1]!.style.fontWeight).toBe(String(wide.weight));
  });

  it('ORG-031 the digits cover systemLabelHeightRatio of the system height', async () => {
    const [first] = await mount();
    const digitHeight = parseFloat(first!.style.fontSize) * TUNABLES.layout.systemLabelDigitEm;
    expect(digitHeight).toBeCloseTo(TUNABLES.layout.systemLabelHeightRatio * 100 * SCALE);
  });

  it('ORG-031 a number that does not fit a narrow system is reduced to its width, never under the floor', async () => {
    const narrow = (width: number): SystemInfo[] => [{ index: 1, pageIndex: 0, box: { x: 0, y: 0, width, height: 200 } }];
    const [reduced] = await mount({ systems: narrow(50) });
    expect(parseFloat(reduced!.style.fontSize) * TUNABLES.layout.systemLabelAdvanceEm).toBeCloseTo(50 * SCALE);
    const [floored] = await mount({ systems: narrow(2) });
    expect(parseFloat(floored!.style.fontSize)).toBe(TUNABLES.layout.systemLabelMinFontPx);
  });

  it('ORG-029 on filled systems the numbers take the contrasting color', async () => {
    expect((await mount()).some((l) => l.classList.contains('on-fill'))).toBe(false);
    expect((await mount({ filled: true })).every((l) => l.classList.contains('on-fill'))).toBe(true);
  });
});
