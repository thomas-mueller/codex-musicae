import { TestBed } from '@angular/core/testing';

import { UiStore } from './ui.store';

describe('UiStore', () => {
  let store: UiStore;
  beforeEach(() => {
    store = TestBed.inject(UiStore);
  });

  it('UIX-025 defaults to organization mode without tool or popup', () => {
    expect(store.mode()).toBe('organization');
    expect(store.tool()).toBeNull();
    expect(store.popup()).toBeNull();
  });

  it('ANN-007 leaving annotation mode deactivates the tool and returning does not restore it', () => {
    store.hasDocument.set(true);
    for (const other of ['presentation', 'organization'] as const) {
      store.setMode('annotation');
      store.toggleTool('highlighter');
      expect(store.tool()).toBe('highlighter');
      store.setMode(other);
      expect(store.tool()).toBeNull();
      store.setMode('annotation');
      expect(store.tool()).toBeNull();
    }
  });

  it('ANN-007 tools can only be activated in annotation mode', () => {
    store.hasDocument.set(true);
    store.setMode('organization');
    store.toggleTool('pen');
    expect(store.tool()).toBeNull();
  });

  it('UIX-056 a surface that closed itself closes the popup only while that popup is still the open one', () => {
    store.hasDocument.set(true);
    store.openPopup('first');
    store.openPopup('second');
    store.dismissPopup('first');
    expect(store.popup()?.id).toBe('second');
    store.dismissPopup('second');
    expect(store.popup()).toBeNull();
  });

  it('ANN-013 strokeInProgress is false by default', () => {
    expect(store.strokeInProgress()).toBe(false);
  });

  it('UIX-025 switching to a mode other than annotation clears the tool', () => {
    store.setTool('pen');
    store.setMode('organization');
    expect(store.tool()).toBeNull();
    store.hasDocument.set(true);
    store.setMode('annotation');
    store.setTool('eraser');
    store.setMode('presentation');
    expect(store.tool()).toBeNull();
  });

  it('UIX-003 sizeClass follows the viewport', () => {
    store.setViewport(360, 800);
    expect(store.sizeClass()).toBe('compact');
    store.setViewport(1280, 800);
    expect(store.sizeClass()).toBe('expanded');
  });

  it('UIX-052 presentation mode is refused without a document', () => {
    store.setMode('presentation');
    expect(store.mode()).toBe('organization');
    store.hasDocument.set(true);
    store.setMode('presentation');
    expect(store.mode()).toBe('presentation');
  });

  it('FIL-007 tools need a document; tapping the active tool deactivates it', () => {
    store.setMode('annotation');
    store.toggleTool('pen');
    expect(store.tool()).toBeNull();
    store.hasDocument.set(true);
    store.toggleTool('pen');
    expect(store.tool()).toBe('pen');
    store.toggleTool('pen');
    expect(store.tool()).toBeNull();
  });

  it('UIX-056 only one popup is open at a time and togglePopup closes it', () => {
    store.openPopup('a');
    store.openPopup('b');
    expect(store.popup()).toEqual({ id: 'b' });
    store.togglePopup('b');
    expect(store.popup()).toBeNull();
  });

  it('UIX-025 the settings mode opens without a document and its button returns to the mode before', () => {
    for (const before of ['annotation', 'organization'] as const) {
      store.setMode(before);
      store.togglePage('settings');
      expect(store.mode()).toBe('settings');
      store.togglePage('settings');
      expect(store.mode()).toBe(before);
    }
  });

  it('UIX-025 choosing the settings mode again keeps the way back, and closing outside it does nothing', () => {
    store.setMode('organization');
    store.setMode('settings');
    store.setMode('settings');
    store.closePage();
    expect(store.mode()).toBe('organization');
    store.closePage();
    expect(store.mode()).toBe('organization');
  });

  it('UIX-062 help is a page like settings: another page replaces the open one, and the way back is the mode before the first', () => {
    store.setMode('annotation');
    store.togglePage('help');
    expect(store.mode()).toBe('help');
    expect(store.workMode()).toBe('annotation');
    store.togglePage('settings');
    expect(store.mode()).toBe('settings');
    store.togglePage('help');
    store.togglePage('help');
    expect(store.mode()).toBe('annotation');
  });

  it('UIX-025 entering the settings mode closes the popup and deactivates tool, selection and picking', () => {
    store.hasDocument.set(true);
    store.toggleTool('pen');
    store.openPopup('info');
    store.select({ kind: 'jump', id: 1 });
    store.startPicking({ from: { pageIndex: 0, system: 1 } });
    store.togglePage('settings');
    expect(store.popup()).toBeNull();
    expect(store.tool()).toBeNull();
    expect(store.selection()).toBeNull();
    expect(store.pendingJump()).toBeNull();
    store.toggleTool('pen');
    expect(store.tool()).toBeNull();
  });

  it('UIX-023 the reset is only asked for in the settings mode, and leaving it drops the question', () => {
    store.requestReset();
    expect(store.pendingReset()).toBe(false);
    store.setMode('settings');
    store.requestReset();
    expect(store.pendingReset()).toBe(true);
    store.setMode('annotation');
    expect(store.pendingReset()).toBe(false);
  });

  it('ORG-043 ORG-044 no organization tool at first; pressing the active one deactivates it, one at a time', () => {
    store.hasDocument.set(true);
    store.setMode('organization');
    expect(store.orgTool()).toBeNull();
    for (const tool of ['refine', 'delete', 'bookmark', 'start', 'stop', 'jump', 'break'] as const) {
      store.toggleOrgTool(tool);
      expect(store.orgTool()).toBe(tool);
    }
    store.toggleOrgTool('break');
    expect(store.orgTool()).toBeNull();
  });

  it('ORG-045 another tool, clearing the tool and another mode drop a half-defined jump', () => {
    store.hasDocument.set(true);
    store.setMode('organization');
    const pending = { from: { pageIndex: 0, system: 1 } };
    for (const drop of [() => store.toggleOrgTool('stop'), () => store.clearOrgTool(), () => store.setMode('annotation')]) {
      store.setMode('organization');
      store.setOrgTool('jump');
      store.startPicking(pending);
      drop();
      expect(store.pendingJump()).toBeNull();
    }
  });
});
