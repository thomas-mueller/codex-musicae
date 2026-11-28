import { describe, expect, it } from 'vitest';

import { mayUseImageDecoder } from './app.config';

describe('which browsers decode with ImageDecoder', () => {
  it('NFR-028 not WebKit: Safari and every browser on iOS name the same vendor', () => {
    expect(mayUseImageDecoder('Apple Computer, Inc.')).toBe(false);
  });

  it('NFR-028 Chromium (also the Android WebView) and Firefox do', () => {
    expect(mayUseImageDecoder('Google Inc.')).toBe(true);
    expect(mayUseImageDecoder('')).toBe(true); // Firefox
  });
});
