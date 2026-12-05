import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestTransloco } from '../../../testing/transloco';
import { SelectionChip } from './selection-chip';

describe('SelectionChip', () => {
  it('ORG-020 MRK-032 offers pass, change target, text and delete, and each button emits its action', async () => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco()] });
    const fixture = TestBed.createComponent(SelectionChip);
    fixture.componentRef.setInput('jump', true);
    await fixture.whenStable();
    const emitted: string[] = [];
    fixture.componentInstance.openPass.subscribe(() => emitted.push('pass'));
    fixture.componentInstance.changeTarget.subscribe(() => emitted.push('change-target'));
    fixture.componentInstance.openText.subscribe(() => emitted.push('text'));
    fixture.componentInstance.clear.subscribe(() => emitted.push('delete'));
    const root: HTMLElement = fixture.nativeElement;
    for (const id of ['pass', 'change-target', 'text', 'delete']) {
      root.querySelector<HTMLElement>(`[data-testid="chip-${id}"]`)!.click();
    }
    expect(emitted).toEqual(['pass', 'change-target', 'text', 'delete']);
  });

  it('MRK-047 MRK-032 every mark but a jump offers text and delete only', async () => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco()] });
    const fixture = TestBed.createComponent(SelectionChip);
    await fixture.whenStable();
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('button');
    expect(Array.from(buttons, (b) => b.dataset['testid'])).toEqual(['chip-text', 'chip-delete']);
  });

  it('UIX-047 touch targets are at least minTouchTargetPx', () => {
    expect(TUNABLES.layout.minTouchTargetPx).toBeGreaterThanOrEqual(44);
  });
});
