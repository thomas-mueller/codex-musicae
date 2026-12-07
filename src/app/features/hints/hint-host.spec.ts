import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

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
});
