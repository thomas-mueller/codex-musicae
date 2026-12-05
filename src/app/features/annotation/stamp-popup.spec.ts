import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { StampPopup } from './stamp-popup';

async function setup() {
  TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] });
  const settings = TestBed.inject(ToolSettingsStore);
  await settings.ready;
  const fixture = TestBed.createComponent(StampPopup);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const click = async (selector: string): Promise<void> => {
    root.querySelector<HTMLButtonElement>(selector)!.click();
    await fixture.whenStable();
  };
  const cells = (): string[] => [...root.querySelectorAll('mat-grid-tile mat-button-toggle, mat-grid-tile button[matIconButton], .grid > *')].map((el) =>
    el.getAttribute('data-testid') ?? el.getAttribute('aria-label') ?? '');
  return { settings, fixture, root, click, cells };
}

describe('StampPopup', () => {
  it('ANN-047 shows the five latest used and "more" in two rows, then smaller, the sample and larger', async () => {
    const { root, cells } = await setup();
    expect(cells()).toEqual([...TUNABLES.stamps.initial.map((id) => `stamp-${id}`), 'More stamps', 'Smaller', 'stamp-preview', 'Larger']);
    expect(root.querySelector('[data-testid="stamp-preview"] app-stamp-glyph')?.getAttribute('data-symbol')).toBe(TUNABLES.stamps.initial[0]);
  });

  it('ANN-047 ANN-049 "more" lists every stamp; a pick selects it and goes back; the back button too', async () => {
    const { settings, root, click } = await setup();
    await click('[aria-label="More stamps"]');
    expect(root.querySelectorAll('[data-testid="stamp-list"] button')).toHaveLength(TUNABLES.stamps.symbols.length);
    await click('[data-testid="stamp-coda"] button');
    expect(settings.stamp()).toBe('coda');
    expect(root.querySelector('[data-testid="stamp-list"]')).toBeNull();
    expect(root.querySelector('[data-testid="stamp-preview"] app-stamp-glyph')?.getAttribute('data-symbol')).toBe('coda');
    await click('[aria-label="More stamps"]');
    await click('[aria-label="Back to the latest stamps"]');
    expect(root.querySelector('[data-testid="stamp-list"]')).toBeNull();
  });

  it('ANN-061 only the full list of a menu that is to fill takes all the width', async () => {
    const { fixture, root, click } = await setup();
    const filling = (): boolean => root.classList.contains('filling');
    await click('[aria-label="More stamps"]');
    expect(filling()).toBe(false);
    fixture.componentRef.setInput('fill', true);
    await fixture.whenStable();
    expect(filling()).toBe(true);
    await click('[aria-label="Back to the latest stamps"]');
    expect(filling()).toBe(false);
  });

  it('ANN-033 smaller and larger change the size by a step and are disabled at the limits', async () => {
    const { settings, root, click, fixture } = await setup();
    const { size, defaultSizePt } = TUNABLES.stamps;
    await click('.larger');
    expect(settings.stampSize()).toBe(defaultSizePt + size.step);
    await settings.setStampSize(size.min);
    await fixture.whenStable();
    expect(root.querySelector('.smaller')?.getAttribute('aria-disabled')).toBe('true');
    await settings.setStampSize(size.max);
    await fixture.whenStable();
    expect(root.querySelector('.larger')?.getAttribute('aria-disabled')).toBe('true');
  });
});
