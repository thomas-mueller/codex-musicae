import { describe, expect, it } from 'vitest';

import { WebAppLifecycle } from './adapters/web/web-app-lifecycle';
import { pausesWhenHidden } from './app.config';

const platform = (native: boolean) => ({ isNativePlatform: () => native });
const env = () => ({
  document: Object.assign(new EventTarget(), { visibilityState: 'visible' }),
  window: new EventTarget(),
  clock: { schedule: () => () => undefined },
});

describe('what a hidden app does with detection', () => {
  it('DET-027 DET-028 the web goes on, the native platforms wait', () => {
    expect(pausesWhenHidden(platform(false))).toBe(false);
    expect(pausesWhenHidden(platform(true))).toBe(true);
  });

  it('DET-027 DET-028 the lifecycle reports the rule it is made with; without one the web rule', () => {
    expect(new WebAppLifecycle(1, env()).pausesWhenHidden).toBe(false);
    expect(new WebAppLifecycle(1, env(), true).pausesWhenHidden).toBe(true);
  });
});
