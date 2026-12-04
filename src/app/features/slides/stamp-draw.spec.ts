import type { PlacedStamp } from '../../core';
import { drawStamps } from './stamp-draw';

function recorder() {
  const calls: unknown[][] = [];
  const record = (name: string) => (...args: unknown[]) => void calls.push([name, ...args]);
  const context = {
    save: () => undefined,
    restore: () => undefined,
    beginPath: () => undefined,
    closePath: record('close'),
    fill: record('fill'),
    setTransform: record('transform'),
    scale: record('scale'),
    moveTo: record('move'),
    lineTo: record('line'),
    bezierCurveTo: record('curve'),
    fillText: record('text'),
    measureText: (text: string) => ({ width: text.length * 5 }) as TextMetrics,
    font: '',
    fillStyle: '',
    textBaseline: 'top' as CanvasTextBaseline,
  };
  return { calls, context: context as unknown as Parameters<typeof drawStamps>[0] };
}

const placed = (shape: PlacedStamp['shape']): PlacedStamp => ({
  note: { id: 'a', pageIndex: 0, at: { x: 0, y: 0 }, symbol: 'p', sizePt: 10, color: '#000000', rotate: 0 },
  shape,
  origin: { x: 20, y: 30 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
});

describe('drawStamps', () => {
  it('ANN-012 ANN-048 fills the outline from the top-left corner of the box, y turned down', () => {
    const { calls, context } = recorder();
    drawStamps(context, [placed({ box: [1, -1, 3, 2], path: 'M1 2L3 -1C1 0 2 0 3 0Z' })], { x: 0, y: 0 }, 2);
    expect(calls).toEqual([
      ['transform', 2, 0, 0, 2, 40, 60], ['move', 0, 0], ['line', 20, 30], ['curve', 0, 20, 10, 20, 20, 20], ['close'], ['fill'],
    ]);
  });

  it('ANN-048 writes a text stamp on its baseline, stretched to the width of its box', () => {
    const { calls, context } = recorder();
    drawStamps(context, [placed({ box: [0, -0.2, 2, 1], text: 'AB' })], { x: 0, y: 0 }, 1);
    expect(calls.slice(1)).toEqual([['scale', 2, 1], ['text', 'AB', 0, 10]]);
  });
});
