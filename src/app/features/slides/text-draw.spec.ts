import { TEXT_METRICS } from '../../../config/text-metrics';
import type { PlacedText } from '../../core';
import { drawTexts } from './text-draw';

/** Records what is drawn; every character measures 5 units. */
function recorder() {
  const calls: unknown[][] = [];
  const context = {
    font: '',
    fillStyle: '',
    textBaseline: 'top' as CanvasTextBaseline,
    save: () => undefined,
    restore: () => undefined,
    setTransform: (...args: number[]) => calls.push(['transform', ...args]),
    scale: (x: number) => calls.push(['scale', x]),
    fillText: (text: string, x: number, y: number) => calls.push(['text', text, x, y]),
    measureText: (text: string) => ({ width: text.length * 5 }) as TextMetrics,
  };
  return { calls, context: context as unknown as Parameters<typeof drawTexts>[0] };
}

describe('drawTexts', () => {
  it('ANN-041 ANN-012 draws each line one line height lower, stretched to its width in the file', () => {
    const { calls, context } = recorder();
    const placed: PlacedText = {
      note: { id: 'a', pageIndex: 0, at: { x: 0, y: 0 }, text: 'mm\nii', sizePt: 10, color: '#000000', rotate: 0 },
      origin: { x: 20, y: 30 },
      right: { x: 1, y: 0 },
      down: { x: 0, y: 1 },
    };
    drawTexts(context, [placed], { x: 10, y: 10 }, 2, TEXT_METRICS);
    expect(calls[0]).toEqual(['transform', 2, 0, 0, 2, 20, 40]);
    expect(calls[1]).toEqual(['scale', (2 * 8.33) / 10]);
    expect(calls[2]).toEqual(['text', 'mm', 0, 10 * TEXT_METRICS.ascent]);
    expect(calls[4]).toEqual(['text', 'ii', 0, 10 * (TEXT_METRICS.ascent + TEXT_METRICS.lineHeight)]);
  });
});
