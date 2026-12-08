import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { paramsPreview } from '../../core';
import { ParamsPreviewLayer } from './params-preview';

const PAGE = { width: 600, height: 800 };
const PARAMS = { ...TUNABLES.detection.defaultParams, minSystemWidth: 0.5, maxSystemWidth: 0.9, minSystemHeight: 0.1, maxSystemHeight: 0.2 };

describe('size preview of the detection parameters', () => {
  it('ORG-049 centers the largest and the smallest system on the page', () => {
    expect(paramsPreview(PAGE, PARAMS)).toEqual({
      outer: { x: expect.closeTo(30), y: 320, width: 540, height: 160 },
      inner: { x: 150, y: 360, width: 300, height: 80 },
    });
  });

  it('ORG-049 with only a minimum width of zero, bars above and below show the heights, as wide as the maximum width', () => {
    const { outer, inner } = paramsPreview(PAGE, { ...PARAMS, minSystemWidth: 0 });
    expect(inner).toEqual({ x: outer.x, y: 360, width: outer.width, height: 80 });
  });

  it('ORG-049 with only a minimum height of zero, bars left and right show the widths, as high as the maximum height', () => {
    const { outer, inner } = paramsPreview(PAGE, { ...PARAMS, minSystemHeight: 0 });
    expect(inner).toEqual({ x: 150, y: outer.y, width: 300, height: outer.height });
  });

  it('ORG-049 with both minimums zero nothing is left open; with maximums of one the outer rectangle is the page', () => {
    const { outer, inner } = paramsPreview(PAGE, { ...PARAMS, minSystemWidth: 0, minSystemHeight: 0, maxSystemWidth: 1, maxSystemHeight: 1 });
    expect(outer).toEqual({ x: 0, y: 0, ...PAGE });
    expect([inner.width, inner.height]).toEqual([0, 0]);
  });

  it('ORG-049 cuts one even-odd polygon, so that the inner rectangle stays open', async () => {
    const fixture = TestBed.createComponent(ParamsPreviewLayer);
    fixture.componentRef.setInput('size', PAGE);
    fixture.componentRef.setInput('params', { ...PARAMS, maxSystemWidth: 1 });
    await fixture.whenStable();
    const area = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="params-preview"]')!;
    expect(area.getAttribute('data-shape')).toBe(
      'polygon(evenodd, 0px 320px, 600px 320px, 600px 480px, 0px 480px, 0px 320px, 150px 360px, 450px 360px, 450px 440px, 150px 440px, 150px 360px)',
    );
  });
});
