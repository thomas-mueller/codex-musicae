import { TestBed } from '@angular/core/testing';
import type { Type } from '@angular/core';
import { vi } from 'vitest';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { StampPopup } from './stamp-popup';
import { TextPopup } from './text-popup';

async function show<T>(component: Type<T>) {
  TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] });
  const settings = TestBed.inject(ToolSettingsStore);
  await settings.ready;
  const fixture = TestBed.createComponent(component);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  /** Fake timers only while holding: the zoneless stability check needs real ones. */
  const hold = async (selector: string): Promise<void> => {
    const element = root.querySelector<HTMLElement>(selector)!;
    vi.useFakeTimers();
    element.dispatchEvent(new PointerEvent('pointerdown', { clientX: 5, clientY: 5, bubbles: true }));
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs);
    vi.useRealTimers();
    element.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    element.click();
    await fixture.whenStable();
  };
  const count = (selector: string): number => root.querySelectorAll(selector).length;
  return { settings, fixture, root, hold, count };
}

describe('menus of text and stamps', () => {
  afterEach(() => vi.useRealTimers());

  it('ANN-057 a long press on the text sample shows the palette; a pick sets the color and hides it', async () => {
    const { settings, root, hold, count, fixture } = await show(TextPopup);
    expect(count('.swatch')).toBe(0);
    await hold('[data-testid="text-preview"]');
    expect(count('.swatch')).toBe(settings.palette('pen').length);
    expect(count('.row')).toBe(1);
    root.querySelectorAll<HTMLButtonElement>('.swatch')[2]!.click();
    await fixture.whenStable();
    expect(settings.colorOf('text')).toBe(settings.palette('pen')[2]);
    expect(count('.swatch')).toBe(0);
    await hold('[data-testid="text-preview"]');
    await hold('[data-testid="text-preview"]');
    expect(count('.swatch')).toBe(0);
  });

  it('ANN-057 in the stamp menu the palette takes the place of the stamps; a long press on a color opens the chooser', async () => {
    const { count, hold } = await show(StampPopup);
    expect(count('.recent')).toBe(TUNABLES.stamps.recentCount);
    await hold('[data-testid="stamp-preview"]');
    expect([count('.recent'), count('.swatch') > 0, count('.smaller')]).toEqual([0, true, 1]);
    await hold('.swatch');
    expect([count('app-color-chooser'), count('.smaller'), count('[data-testid="stamp-preview"]')]).toEqual([1, 0, 0]);
  });

  it('ANN-058 the full list is one grid in the set order, with cresc. and decresc. in italic', async () => {
    const { root, fixture, count } = await show(StampPopup);
    root.querySelector<HTMLButtonElement>('[aria-label="More stamps"]')!.click();
    await fixture.whenStable();
    expect(count('[data-testid="stamp-list"] > button')).toBe(TUNABLES.stamps.symbols.length);
    const ids = TUNABLES.stamps.symbols.map((symbol) => symbol.id);
    const order = ['glasses', 'finger-0', 'arrow-up', 'down-bow', 'breath', 'accent', 'sharp', 'pp', 'cresc', 'decresc', 'segno', 'letter-A', 'number-1'];
    expect(order.map((id) => ids.indexOf(id))).toEqual(order.map((id) => ids.indexOf(id)).sort((a, b) => a - b));
    expect(ids[0]).toBe('glasses');
    const word = root.querySelector('[data-testid="stamp-cresc"] .text')!;
    expect([word.textContent, word.classList.contains('italic')]).toEqual(['cresc.', true]);
  });

  it('ANN-047 ANN-057 the stamp menu: smaller, larger, a pick of a latest stamp and of a color from its palette', async () => {
    const { settings, root, hold, fixture } = await show(StampPopup);
    const click = async (selector: string): Promise<void> => {
      root.querySelector<HTMLElement>(selector)!.click();
      await fixture.whenStable();
    };
    await click('.smaller');
    expect(settings.stampSize()).toBe(TUNABLES.stamps.defaultSizePt - TUNABLES.stamps.size.step);
    await click(`[data-testid="stamp-${TUNABLES.stamps.initial[2]}"]`);
    expect(settings.stamp()).toBe(TUNABLES.stamps.initial[2]);
    await hold('[data-testid="stamp-preview"]');
    await click('.swatch:nth-child(3)');
    expect(settings.colorOf('stamp')).toBe(settings.palette('pen')[2]);
    expect(root.querySelectorAll('.recent')).toHaveLength(TUNABLES.stamps.recentCount);
  });

  it('ANN-039 smaller makes the next text smaller and stops at the minimum', async () => {
    const { settings, root, fixture } = await show(TextPopup);
    await settings.setTextSize(TUNABLES.textNote.size.min + TUNABLES.textNote.size.step);
    await fixture.whenStable();
    root.querySelector<HTMLElement>('.smaller')!.click();
    await fixture.whenStable();
    expect(settings.textSize()).toBe(TUNABLES.textNote.size.min);
    expect(root.querySelector('.smaller')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('ANN-059 the selected color and stamp are ringed thin and dark, as the highlighter cursor is, not in the accent color', async () => {
    const { root, hold, fixture } = await show(StampPopup);
    expect(root.querySelector('.recent.toggled')).not.toBeNull();
    const rulesOf = (selector: string): string =>
      [...root.ownerDocument.querySelectorAll('style')]
        .flatMap((style) => (style.textContent ?? '').split('}'))
        .filter((rule) => rule.includes(selector) && rule.includes('box-shadow'))
        .join();
    const cell = rulesOf('.cell.toggled');
    await hold('[data-testid="stamp-preview"]');
    await fixture.whenStable();
    expect(root.querySelector('.swatch.toggled')).not.toBeNull();
    for (const rule of [cell, rulesOf('.swatch.toggled')]) {
      expect(rule).toContain('var(--cm-cursor-ring-dark)');
      expect(rule).toContain('var(--cm-cursor-line)');
      expect(rule).not.toContain('--cm-accent');
    }
  });
});

