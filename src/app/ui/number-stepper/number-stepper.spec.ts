import { TestBed } from '@angular/core/testing';

import { provideTestTransloco } from '../../../testing/transloco';
import { NumberStepper } from './number-stepper';

describe('NumberStepper', () => {
  it('MRK-023 a number that cannot be typed is plain text, so that no field takes a key', async () => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco()] });
    const fixture = TestBed.createComponent(NumberStepper);
    fixture.componentRef.setInput('shown', '2');
    fixture.componentRef.setInput('editable', false);
    fixture.componentRef.setInput('valueTestId', 'value');
    fixture.componentRef.setInput('testIdPrefix', 'step');
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('input')).toBeNull();
    expect(root.querySelector('[data-testid="value"]')!.textContent).toBe('2');
  });
});
