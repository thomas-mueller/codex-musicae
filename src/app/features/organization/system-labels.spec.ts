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

/** Systems 1 to 7 of a file played straight through: each is played once, at its place. */
const STRAIGHT = Array.from({ length: 7 }, (_, i) => [i + 1]);

describe('SystemLabels', () => {
  async function mount(inputs: { systems?: SystemInfo[]; numbers?: number[][] } = {}) {
    const fixture = TestBed.createComponent(SystemLabels);
    fixture.componentRef.setInput('systems', inputs.systems ?? systems);
    fixture.componentRef.setInput('numbers', inputs.numbers ?? STRAIGHT);
    fixture.componentRef.setInput('scale', SCALE);
    await fixture.whenStable();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="system-label"]'));
  }

  it('ORG-061 shows the playing-order number of each system', async () => {
    const labels = await mount();
    expect(labels.map((l) => l.textContent)).toEqual(['4', '5', '6', '7']);
    expect(labels.map((l) => l.dataset['system'])).toEqual(['4', '5', '6', '7']);
  });

  it('ORG-028 PLY-010 a repeated system shows all its numbers, and a system that is never played shows none', async () => {
    const labels = await mount({ numbers: [[1], [2], [3], [4, 9], [], [5], [6]] });
    expect(labels.map((l) => l.textContent)).toEqual(['4, 9', '5', '6']);
    expect(labels.map((l) => l.dataset['system'])).toEqual(['4', '6', '7']);
  });

  it('ORG-061 puts each number at the height of its system, across the page, not centered on the system', async () => {
    const labels = await mount();
    expect(labels.map((l) => [l.style.top, l.style.height].map(parseFloat))).toEqual([[50, 50], [150, 20], [250, 20], [250, 20]]);
    for (const label of labels) {
      expect([label.style.left, label.style.width]).toEqual(['', '']); // left: 0 and right: 0 come from the styles
    }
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

  it('ORG-031 a list of numbers is fitted by all its characters', async () => {
    const [label] = await mount({ systems: [{ index: 1, pageIndex: 0, box: { x: 0, y: 0, width: 80, height: 200 } }], numbers: [[3, 9]] });
    expect(parseFloat(label!.style.fontSize) * TUNABLES.layout.systemLabelAdvanceEm * '3, 9'.length).toBeCloseTo(80 * SCALE);
  });
});
