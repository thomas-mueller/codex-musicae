import { vi } from 'vitest';

import { WebDeviceInfo } from './web-device-info';

/** A visual viewport as far as the adapter uses one. */
function viewport(offsetTop: number, height: number) {
  const target = new EventTarget();
  return Object.assign(target, { offsetTop, height });
}

describe('WebDeviceInfo, the visible edge of the window', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('ANN-040 is the lower edge of the visual viewport, which an on-screen keyboard raises; without one the window height', () => {
    vi.stubGlobal('visualViewport', viewport(20, 400));
    expect(new WebDeviceInfo().visibleBottom()).toBe(420);
    vi.stubGlobal('visualViewport', null);
    vi.stubGlobal('innerHeight', 700);
    expect(new WebDeviceInfo().visibleBottom()).toBe(700);
  });

  it('ANN-040 calls back when the viewport is resized or scrolled, until it is unsubscribed', () => {
    const visible = viewport(0, 400);
    vi.stubGlobal('visualViewport', visible);
    const changed = vi.fn();
    const end = new WebDeviceInfo().onVisibleBottomChange(changed);
    visible.dispatchEvent(new Event('resize'));
    visible.dispatchEvent(new Event('scroll'));
    end();
    visible.dispatchEvent(new Event('resize'));
    expect(changed).toHaveBeenCalledTimes(2);
  });
});
