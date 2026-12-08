import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestTransloco } from '../../../testing/transloco';
import type { HintId } from '../../core';
import { HintService } from '../../state/hint.service';
import { HintAnchors } from '../../ui/hint-anchor/hint-anchor';
import { HintHost } from './hint-host';

describe('HintHost', () => {
  it('HNT-007 UIX-071 a control that is slid out of its strip is brought into view before the bubble points at it', async () => {
    const target = signal<HTMLElement | null>(null);
    const hints = { current: signal<HintId | null>(null), applicable: signal<readonly HintId[]>(['markTools']), dismiss: vi.fn(), dismissAll: vi.fn() };
    TestBed.configureTestingModule({
      providers: [provideTestTransloco(), { provide: HintService, useValue: hints }, { provide: HintAnchors, useValue: { elementOf: () => target } }],
    });
    const fixture = TestBed.createComponent(HintHost);
    const element = (fixture.nativeElement as HTMLElement).ownerDocument.createElement('div');
    element.scrollIntoView = vi.fn();
    hints.current.set('markTools');
    target.set(element);
    await fixture.whenStable();
    expect(element.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('HNT-009 HNT-006 pressing close-all does not count as a tap that closes the one bubble, which would take the button away', async () => {
    const hints = { current: signal<HintId | null>('openFile'), applicable: signal<readonly HintId[]>(['openFile']), dismiss: vi.fn(), dismissAll: vi.fn() };
    const target = signal<HTMLElement | null>(null);
    TestBed.configureTestingModule({
      providers: [provideTestTransloco(), { provide: HintService, useValue: hints }, { provide: HintAnchors, useValue: { elementOf: () => target } }],
    });
    const fixture = TestBed.createComponent(HintHost);
    const doc = (fixture.nativeElement as HTMLElement).ownerDocument;
    const anchor = doc.body.appendChild(doc.createElement('div'));
    target.set(anchor);
    await fixture.whenStable();
    const close = overlayRoot().querySelector<HTMLElement>('[data-testid="hint-bubble"] button')!;
    close.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(hints.dismiss).not.toHaveBeenCalled();
    close.click();
    expect(hints.dismissAll).toHaveBeenCalled();
    anchor.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(hints.dismiss).toHaveBeenCalled();
    anchor.remove();
  });
});
