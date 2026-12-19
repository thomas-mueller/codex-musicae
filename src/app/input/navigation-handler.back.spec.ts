import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import { UiStore } from '../state/ui.store';
import { CommandBus } from './command-bus';
import { NavigationHandler } from './navigation-handler';

function setup() {
  TestBed.configureTestingModule({ providers: provideTestPorts() });
  const ui = TestBed.inject(UiStore);
  ui.hasDocument.set(true);
  return { ui, handler: TestBed.inject(NavigationHandler) };
}

describe('NavigationHandler.handleBack', () => {
  it('PLT-007 closes a popup first and reports it handled', () => {
    const { ui, handler } = setup();
    ui.setMode('presentation');
    ui.popup.set({ id: 'tool' });
    expect(handler.handleBack()).toBe(true);
    expect(ui.popup()).toBeNull();
    expect(ui.mode()).toBe('presentation');
  });

  it('PLT-007 UIX-067 leaves full screen mode for the pages', () => {
    const { ui, handler } = setup();
    ui.setMode('presentation');
    expect(handler.handleBack()).toBe(true);
    expect(ui.mode()).toBe('organization');
  });

  it('NAV-036 with nothing to close Esc switches the active organization or drawing tool off; Android Back leaves it', () => {
    const { ui, handler } = setup();
    const bus = TestBed.inject(CommandBus);
    ui.toggleOrgTool('jump');
    expect(handler.handleSystemBack()).toBe(false);
    expect(ui.orgTool()).toBe('jump');
    bus.dispatch({ type: 'Back' });
    expect(ui.orgTool()).toBeNull();
    ui.setTool('pen');
    bus.dispatch({ type: 'Back' });
    expect(ui.tool()).toBeNull();
  });

  it('NAV-036 Esc closes a popup first and leaves the tool', () => {
    const { ui } = setup();
    ui.toggleOrgTool('stop');
    ui.popup.set({ id: 'tool' });
    TestBed.inject(CommandBus).dispatch({ type: 'Back' });
    expect(ui.popup()).toBeNull();
    expect(ui.orgTool()).toBe('stop');
  });

  it('PLT-007 reports nothing handled on the pages, so Android minimizes the app', () => {
    const { handler } = setup();
    expect(handler.handleBack()).toBe(false);
  });
});
