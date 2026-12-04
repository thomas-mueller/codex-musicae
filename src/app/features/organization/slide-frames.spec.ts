import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import type { SlideFrame } from '../../core';
import { SlideFrames } from './slide-frames';

const frame = (over: Partial<SlideFrame>): SlideFrame => ({
  rect: { x: 10, y: 20, width: 200, height: 100 },
  slides: [1],
  color: 0,
  style: 0,
  thinTop: false,
  thinBottom: false,
  corner: 'topRight',
  ...over,
});

describe('SlideFrames', () => {
  async function render(frames: readonly SlideFrame[], numbered: boolean) {
    const fixture = TestBed.createComponent(SlideFrames);
    fixture.componentRef.setInput('frames', frames);
    fixture.componentRef.setInput('scale', 2);
    fixture.componentRef.setInput('numbered', numbered);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    return { boxes: Array.from(root.querySelectorAll<HTMLElement>('.frame')), numbers: Array.from(root.querySelectorAll<HTMLElement>('.number')) };
  }

  it('ORG-052 ORG-053 draws each rectangle at the page scale, dashed or dotted, thin where the slide continues', async () => {
    const { boxes, numbers } = await render([frame({ thinBottom: true }), frame({ style: 1, color: 1, thinTop: true })], false);
    const [first, second] = boxes.map((box) => box.style);
    expect([first!.left, first!.top, first!.width, first!.height]).toEqual(['20px', '40px', '400px', '200px']);
    const { lineWidthPx, thinLineWidthPx } = TUNABLES.layout.slideFrame;
    expect([first!.borderStyle, first!.borderTopWidth, first!.borderBottomWidth]).toEqual(['dashed', `${lineWidthPx}px`, `${thinLineWidthPx}px`]);
    expect([second!.borderStyle, second!.borderTopWidth, second!.borderBottomWidth]).toEqual(['dotted', `${thinLineWidthPx}px`, `${lineWidthPx}px`]);
    expect(first!.borderColor).not.toBe(second!.borderColor);
    expect(numbers).toEqual([]);
  });

  it('ORG-054 ORG-055 writes the numbers in the color of their rectangle, listed together', async () => {
    const { boxes, numbers } = await render([frame({ slides: [2, 6], corner: 'bottomLeft' })], true);
    expect(numbers.map((number) => number.textContent)).toEqual(['2, 6']);
    expect(numbers[0]!.style.color).toBe(boxes[0]!.style.borderColor);
    expect(numbers[0]!.style.justifyContent).toBe('flex-start');
    expect(numbers[0]!.style.opacity).toBe(String(TUNABLES.layout.slideFrame.numberOpacity));
  });
});
