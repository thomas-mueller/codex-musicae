import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import en from '../../../assets/i18n/en.json';
import { TUNABLES } from '../../../config/tunables';
import { hslToHex } from '../../core';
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

  const pressed = (swatch: Element | undefined): boolean => swatch?.querySelector('button')?.getAttribute('aria-pressed') === 'true';

  it('ANN-004 the selected color is marked pressed', async () => {
    const { root } = await setup('pen');
    const swatches = [...root.querySelectorAll<HTMLElement>('.swatch')];
    expect(swatches.map(pressed)).toEqual(
      TUNABLES.colors.penPresets.map((c) => c === TUNABLES.annotation.defaultPen.color),
    );
  });

  it('ANN-022 ANN-025 a color and a step apply at once, are persisted and show in the preview', async () => {
    const { fixture, root, settings, preferences } = await setup('highlighter');
    const widthPt = TUNABLES.annotation.defaultHighlighter.widthPt + TUNABLES.annotation.highlighterWidth.step;
    (root.querySelectorAll('.swatch button')[3] as HTMLButtonElement).click();
    button(root, 'thicker').click();
    await fixture.whenStable();
    await settings.ready;
    const saved = { color: TUNABLES.colors.highlighterPresets[3], widthPt };
    expect(settings.highlighter()).toEqual(saved);
    expect(preferences.data.get('tool.highlighter')).toEqual(saved);
    expect(pressed(root.querySelectorAll('.swatch')[3])).toBe(true);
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

  /** A long press on the swatch, with the click that the browser sends when it is let go. */
  async function longPress(fixture: { whenStable(): Promise<unknown> }, swatch: HTMLElement): Promise<void> {
    vi.useFakeTimers();
    swatch.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs);
    vi.useRealTimers();
    swatch.click();
    await fixture.whenStable();
  }
  const slide = async (fixture: { whenStable(): Promise<unknown> }, input: HTMLInputElement, value: number): Promise<void> => {
    input.value = String(value);
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const release = async (fixture: { whenStable(): Promise<unknown> }, input: HTMLInputElement): Promise<void> => {
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  };

  it('ANN-020 a long press on a color of either tool selects it and opens the chooser with two sliders; the check returns', async () => {
    for (const tool of ['pen', 'highlighter'] as const) {
      TestBed.resetTestingModule();
      const { fixture, root, settings } = await setup(tool);
      await longPress(fixture, root.querySelectorAll<HTMLElement>('.swatch button')[3]!);
      expect(settings.setting(tool).color).toBe(settings.palette(tool)[3]);
      expect(root.querySelectorAll('.swatch')).toHaveLength(0);
      expect(root.querySelectorAll('app-color-chooser input[type=range]')).toHaveLength(2);
      expect(root.querySelector('.hue input')?.getAttribute('aria-label')).toBe(en.a11y.hue);
      expect(root.querySelector('.lightness input')?.getAttribute('aria-label')).toBe(en.a11y.lightness);
      for (const slider of ['.hue', '.lightness']) {
        expect(root.querySelector<HTMLElement>(slider)!.style.getPropertyValue('--cm-track')).toContain('linear-gradient');
      }
      root.querySelector<HTMLButtonElement>('.done')?.click();
      await fixture.whenStable();
      expect(root.querySelectorAll('.swatch')).toHaveLength(6);
      expect(pressed(root.querySelectorAll('.swatch')[3])).toBe(true);
    }
  });

  it('ANN-020 a slider shows the color while it moves and changes the palette when it is let go', async () => {
    const { fixture, root, settings } = await setup('pen');
    await longPress(fixture, root.querySelectorAll<HTMLElement>('.swatch button')[5]!); // near black
    const before = settings.pen().color;
    const hue = root.querySelector<HTMLInputElement>('.hue input')!;
    const sample = root.querySelector<HTMLElement>('.sample')!;
    await slide(fixture, hue, 240);
    const blue = hslToHex({ h: 240, s: TUNABLES.colors.chooser.saturation, l: TUNABLES.colors.chooser.hueLightnessMin });
    expect(sample.style.background).not.toBe('');
    expect(settings.pen().color).toBe(before);
    await release(fixture, hue);
    expect(settings.palette('pen')[5]).toBe(blue);
    expect(settings.pen().color).toBe(blue);
    const light = root.querySelector<HTMLInputElement>('.lightness input')!;
    await slide(fixture, light, 100);
    await release(fixture, light);
    expect(settings.pen().color).toBe('#FFFFFF');
    await slide(fixture, light, 40); // the hue survives white
    await release(fixture, light);
    expect(settings.pen().color).toBe(hslToHex({ h: 240, s: TUNABLES.colors.chooser.saturation, l: 40 }));
  });

  it('ANN-020 the check sits on the preview, black or white by the better contrast, also while a slider moves', async () => {
    const { fixture, root } = await setup('pen');
    await longPress(fixture, root.querySelectorAll<HTMLElement>('.swatch button')[5]!); // near black
    const check = root.querySelector<HTMLElement>('.sample .done')!;
    expect(check.style.color).toBe('rgb(255, 255, 255)');
    await slide(fixture, root.querySelector<HTMLInputElement>('.lightness input')!, 100);
    expect(check.style.color).toBe('rgb(0, 0, 0)');
  });

  it('ANN-020 letting a slider go without a move leaves the color exactly as it was', async () => {
    const { fixture, root, settings, preferences } = await setup('highlighter');
    await longPress(fixture, root.querySelectorAll<HTMLElement>('.swatch button')[0]!);
    await release(fixture, root.querySelector<HTMLInputElement>('.hue input')!);
    expect(settings.palette('highlighter')).toEqual(TUNABLES.colors.highlighterPresets);
    expect(preferences.data.has('tool.highlighterPalette')).toBe(false);
  });
});
