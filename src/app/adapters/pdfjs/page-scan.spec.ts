import { describe, expect, it } from 'vitest';

import { findPageScan } from './page-scan';

const OPS = {
  save: 1, restore: 2, transform: 3, paintFormXObjectBegin: 4, paintFormXObjectEnd: 5, paintImageXObject: 6, paintImageMaskXObject: 7,
  paintInlineImageXObject: 8, paintImageXObjectRepeat: 9, constructPath: 10,
};
type Op = readonly [keyof typeof OPS, unknown?];
const list = (...ops: Op[]) => ({ fnArray: ops.map(([name]) => OPS[name]), argsArray: ops.map(([, args]) => args ?? null) });
const VIEW = [0, 0, 576, 720] as const;
const find = (...ops: Op[]) => findPageScan(list(...ops), OPS, VIEW, 576);
const FULL: Op = ['transform', [576, 0, 0, 720, 0, 0]];
const IMAGE: Op = ['paintImageXObject', ['img_1', 1200, 1500]];

describe('findPageScan', () => {
  it('DET-036 finds the one picture of a page with its pixels and its place', () => {
    expect(find(['save'], FULL, IMAGE, ['restore'])).toEqual({ widthPx: 1200, heightPx: 1500, rect: { x: 0, y: 0, width: 576, height: 720 } });
  });

  it('DET-036 takes the size of a stencil from its arguments', () => {
    expect(find(FULL, ['paintImageMaskXObject', [{ width: 2400, height: 3000 }]])).toMatchObject({ widthPx: 2400, heightPx: 3000 });
  });

  it('DET-036 follows nested transforms, saved states and forms, and turns the place into display space', () => {
    const scan = find(
      ['save'], ['transform', [2, 0, 0, 2, 100, 100]], ['restore'], // undone again
      ['paintFormXObjectBegin', [[1, 0, 0, 1, 10, 20]]], ['transform', [288, 0, 0, 360, 40, 80]], IMAGE, ['paintFormXObjectEnd'],
    );
    expect(scan?.rect).toEqual({ x: 50, y: 260, width: 288, height: 360 });
  });

  it('DET-036 measures from the page box and in the units the page is shown in', () => {
    const scan = findPageScan(list(['transform', [576, 0, 0, 720, 10, 20]], IMAGE), OPS, [10, 20, 586, 740], 1152);
    expect(scan?.rect).toEqual({ x: 0, y: 0, width: 1152, height: 1440 });
  });

  it('DET-036 vector drawing beside the picture does not matter', () => {
    expect(find(['constructPath'], FULL, IMAGE, ['constructPath'])).not.toBeNull();
  });

  for (const [name, ops] of [
    ['no picture', [['constructPath']]],
    ['two pictures', [FULL, IMAGE, IMAGE]],
    ['a second picture of another kind', [FULL, IMAGE, ['paintInlineImageXObject', [{}]]]],
    ['a picture of a kind without a known size', [FULL, ['paintImageXObjectRepeat', ['img_1', 1, 1, []]]]],
    ['a turned picture', [['transform', [0, 720, -576, 0, 576, 0]], IMAGE]],
    ['a mirrored picture', [['transform', [576, 0, 0, -720, 0, 720]], IMAGE]],
  ] as const) {
    it(`DET-036 ${name} is no page scan`, () => {
      expect(find(...(ops as unknown as Op[]))).toBeNull();
    });
  }
});
