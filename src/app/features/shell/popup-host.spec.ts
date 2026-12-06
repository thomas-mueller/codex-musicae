import { TestBed } from '@angular/core/testing';

import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { CommandBus } from '../../input/command-bus';
import { NavigationHandler } from '../../input/navigation-handler';
import { APP_VERSION } from '../../ports/app-version';
import { UiStore } from '../../state/ui.store';
import { PopupHost } from './popup-host';

describe('PopupHost', () => {
  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v0.0.0-test' }],
    });
    const fixture = TestBed.createComponent(PopupHost);
    const store = TestBed.inject(UiStore);
    store.openPopup('markList');
    await fixture.whenStable();
    return { fixture, store, el: fixture.nativeElement as HTMLElement };
  }

  it('UIX-056 a press outside closes a popup without a backdrop; one on its own control or inside it does not', async () => {
    const { store, el } = await setup();
    const press = (target: Element) => target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const trigger = el.ownerDocument.body.appendChild(el.ownerDocument.createElement('button'));
    trigger.setAttribute('data-popup-trigger', '');
    store.openPopup('markText');
    press(trigger);
    expect(store.popup()).not.toBeNull();
    press(el.ownerDocument.body);
    expect(store.popup()).toBeNull();
    store.openPopup('markList'); // the others have a backdrop, which the library dismisses
    press(el.ownerDocument.body);
    expect(store.popup()).not.toBeNull();
    trigger.remove();
  });

  it('UIX-056 Escape closes the popup', async () => {
    const { store } = await setup();
    TestBed.inject(NavigationHandler);
    TestBed.inject(CommandBus).dispatch({ type: 'Back' });
    expect(store.popup()).toBeNull();
  });

  it('UIX-056 on compact layouts the organization sheet stays while the choice of the refine tool is open, which stands at its tool', async () => {
    const { fixture, store } = await setup();
    store.hasDocument.set(true);
    store.setMode('organization');
    store.setViewport(380, 700);
    store.openPopup('refine');
    await fixture.whenStable();
    expect(overlayRoot().querySelector('.cm-sheet app-mark-tools')).not.toBeNull();
    expect(overlayRoot().querySelector('[data-testid="refine-choice"][data-popup] app-refine-choice')).not.toBeNull();
  });
});
