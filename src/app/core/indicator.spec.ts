// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { counterText } from './indicator';

const STYLE = { separator: ' / ', openSuffix: '+' };

describe('counterText', () => {
  it('ORG-004 SLD-016 writes "x / n"', () => {
    expect(counterText(2, 7, false, STYLE)).toBe('2 / 7');
  });

  it('ORG-032 SLD-016 appends "+" to n while it can still grow', () => {
    expect(counterText(1, 3, true, STYLE)).toBe('1 / 3+');
  });

  it('ORG-032 a total follows what has arrived: "x / n+ / total"', () => {
    expect(counterText(2, 3, true, STYLE, 12)).toBe('2 / 3+ / 12');
  });

  it('ORG-032 n may be below x: the page on screen need not be processed', () => {
    expect(counterText(10, 3, true, STYLE)).toBe('10 / 3+');
    expect(counterText(10, 0, true, STYLE)).toBe('10 / 0+');
  });
});
