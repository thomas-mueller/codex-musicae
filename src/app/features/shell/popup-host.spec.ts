import { TestBed } from '@angular/core/testing';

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
    store.openPopup('slider');
    await fixture.whenStable();
    return { fixture, store, el: fixture.nativeElement as HTMLElement };
  }

  it('UIX-013 a pointer-down outside closes the popup, one inside does not', async () => {
    const { fixture, store, el } = await setup();
    el.querySelector('.popup')?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(store.popup()).not.toBeNull();
    el.ownerDocument.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await fixture.whenStable();
    expect(store.popup()).toBeNull();
    expect(el.querySelector('.popup')).toBeNull();
  });

  it('UIX-013 Escape closes the popup', async () => {
    const { store } = await setup();
    TestBed.inject(NavigationHandler);
    TestBed.inject(CommandBus).dispatch({ type: 'Back' });
    expect(store.popup()).toBeNull();
  });

  it('UIX-040 the menus that open at their controls are not rendered here', async () => {
    const { fixture, store, el } = await setup();
    for (const id of ['overflow-bottom', 'modes', 'recent']) {
      store.openPopup(id);
      await fixture.whenStable();
      expect(el.querySelector('.popup'), id).toBeNull();
    }
  });

  it('UIX-040 on compact layouts the organization sheet stays while a choice of one of its tools is open, which stands at its tool', async () => {
    const { fixture, store, el } = await setup();
    store.hasDocument.set(true);
    store.setMode('organization');
    store.setViewport(380, 700);
    for (const [id, menu, tool] of [['detectionChoice', 'detection-menu', 'app-detection-tool'], ['refine', 'refine-menu', 'app-refine-tools']] as const) {
      store.openPopup(id);
      await fixture.whenStable();
      expect(el.querySelector(`.popup.sheet app-mark-tools`), id).not.toBeNull();
      expect(el.querySelector(`.popup.sheet ${tool} .anchor > [data-testid="${menu}"][data-popup]`), id).not.toBeNull();
    }
    store.closePopup();
    await fixture.whenStable();
    expect(el.querySelector('.popup')).toBeNull();
  });
});
