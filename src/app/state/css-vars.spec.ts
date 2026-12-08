// @vitest-environment node
import { TUNABLES } from '../../config/tunables';
import { tunablesToCssVars } from './css-vars';

describe('tunablesToCssVars', () => {
  it('GEN-008 maps the canvas grey', () => {
    expect(tunablesToCssVars(TUNABLES)['--cm-canvas-grey']).toBe(TUNABLES.colors.canvasGrey);
  });

  it('UIX-066 maps the text scale as a percentage of the device size', () => {
    expect(tunablesToCssVars(TUNABLES)['--cm-font-scale']).toBe(`${TUNABLES.typography.scalePercent}%`);
  });

  it('UIX-047 maps bar height and touch target in px', () => {
    const vars = tunablesToCssVars(TUNABLES);
    expect(vars['--cm-bar-height']).toBe(`${TUNABLES.layout.barHeightPx}px`);
    expect(vars['--cm-touch-target']).toBe(`${TUNABLES.layout.minTouchTargetPx}px`);
  });

  it('ORG-061 maps the color of the system numbers without a highlight', () => {
    const vars = tunablesToCssVars(TUNABLES);
    expect(vars['--cm-org-number']).toBe(TUNABLES.colors.orgNumber.color);
  });
});
