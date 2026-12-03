import { TestBed } from '@angular/core/testing';

import en from '../../../assets/i18n/en.json';
import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { PREFERENCES } from '../../ports/preferences';
import { memoryPreferences } from '../../state/testing/fake-ports';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { ToolPopup } from './tool-popup';

describe('ToolPopup', () => {
  async function setup(tool: 'pen' | 'highlighter') {
    const preferences = memoryPreferences();
    TestBed.configureTestingModule({
      providers: [provideTestTransloco(), provideTestPorts(), { provide: PREFERENCES, useValue: preferences }],
    });
    const settings = TestBed.inject(ToolSettingsStore);
    await settings.ready;
    const fixture = TestBed.createComponent(ToolPopup);
    fixture.componentRef.setInput('tool', tool);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, root, settings, preferences };
  }

  const button = (root: HTMLElement, which: 'thinner' | 'thicker'): HTMLButtonElement => root.querySelector(`.${which}`) as HTMLButtonElement;
  const line = (root: HTMLElement): HTMLElement => root.querySelector('.line') as HTMLElement;

  it('ANN-004 ANN-022 ANN-025 shows 6 colors, thinner and thicker and a preview for the pen and the highlighter', async () => {
    for (const tool of ['pen', 'highlighter'] as const) {
      TestBed.resetTestingModule();
      const { root } = await setup(tool);
      expect(root.querySelectorAll('.swatch')).toHaveLength(6);
      expect(button(root, 'thinner').getAttribute('aria-label')).toBe(en.a11y.thinner);
      expect(button(root, 'thicker').getAttribute('aria-label')).toBe(en.a11y.thicker);
      expect(root.querySelectorAll('.preview .line')).toHaveLength(1);
    }
  });

  it('ANN-004 the selected color is marked toggled', async () => {
    const { root } = await setup('pen');
    const swatches = [...root.querySelectorAll<HTMLElement>('.swatch')];
    expect(swatches.map((e) => e.classList.contains('toggled'))).toEqual(
      TUNABLES.colors.penPresets.map((c) => c === TUNABLES.annotation.defaultPen.color),
    );
  });

  it('ANN-022 ANN-025 a color and a step apply at once, are persisted and show in the preview', async () => {
    const { fixture, root, settings, preferences } = await setup('highlighter');
    const widthPt = TUNABLES.annotation.defaultHighlighter.widthPt + TUNABLES.annotation.highlighterWidth.step;
    (root.querySelectorAll('.swatch')[3] as HTMLButtonElement).click();
    button(root, 'thicker').click();
    await fixture.whenStable();
    await settings.ready;
    const saved = { color: TUNABLES.colors.highlighterPresets[3], widthPt };
    expect(settings.highlighter()).toEqual(saved);
    expect(preferences.data.get('tool.highlighter')).toEqual(saved);
    expect(root.querySelectorAll('.swatch')[3]?.classList.contains('toggled')).toBe(true);
    expect(line(root).style.height).toBe(`${widthPt}px`); // no slide: one px per point
    expect(line(root).style.opacity).toBe(String(TUNABLES.annotation.highlighterOpacity));
  });

  it('ANN-023 the buttons are disabled at the minimum and the maximum', async () => {
    const { fixture, root, settings } = await setup('pen');
    const disabled = (which: 'thinner' | 'thicker'): boolean => button(root, which).getAttribute('aria-disabled') === 'true';
    expect([disabled('thinner'), disabled('thicker')]).toEqual([false, false]);
    button(root, 'thinner').click();
    await fixture.whenStable();
    expect(settings.pen().widthPt).toBe(TUNABLES.annotation.penWidth.min);
    expect([disabled('thinner'), disabled('thicker')]).toEqual([true, false]);
    for (let i = 0; i < 20; i++) {
      button(root, 'thicker').click();
      await fixture.whenStable();
    }
    expect(settings.pen().widthPt).toBe(TUNABLES.annotation.penWidth.max);
    expect([disabled('thinner'), disabled('thicker')]).toEqual([false, true]);
  });

  it('ANN-019 the pen and highlighter popups hold colors and thickness only, no finger-drawing toggle', async () => {
    for (const tool of ['pen', 'highlighter'] as const) {
      TestBed.resetTestingModule();
      const { root } = await setup(tool);
      expect(root.querySelectorAll('button')).toHaveLength(root.querySelectorAll('.swatch, .thinner, .thicker').length);
    }
  });
});
