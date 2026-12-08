import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { UiStore } from './ui.store';

describe('UiStore', () => {
  let store: UiStore;
  beforeEach(() => {
    store = TestBed.inject(UiStore);
  });

  it('FIL-048 defaults to organization mode without tool or popup', () => {
    expect(store.mode()).toBe('organization');
    expect(store.tool()).toBeNull();
    expect(store.popup()).toBeNull();
  });

  it('ANN-062 a change of the mode releases the drawing tool and coming back does not restore it', () => {
    store.hasDocument.set(true);
    store.toggleTool('highlighter');
    expect(store.tool()).toBe('highlighter');
    store.setMode('presentation');
    expect(store.tool()).toBeNull();
    store.setMode('organization');
    expect(store.tool()).toBeNull();
  });

  it('ANN-062 no drawing tool in full screen', () => {
    store.hasDocument.set(true);
    store.setMode('presentation');
    store.toggleTool('pen');
    expect(store.tool()).toBeNull();
  });

  it('ANN-062 UIX-069 a drawing tool and a mark or detection tool release each other', () => {
    store.hasDocument.set(true);
    store.toggleOrgTool('stop');
    store.toggleTool('pen');
    expect([store.tool(), store.orgTool()]).toEqual(['pen', null]);
    store.toggleOrgTool('refine');
    expect([store.tool(), store.orgTool()]).toEqual([null, 'refine']);
    store.select({ kind: 'break', at: { pageIndex: 0, system: 1 } });
    store.toggleTool('eraser');
    expect([store.orgTool(), store.selection()]).toEqual([null, null]);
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

  it('UIX-003 sizeClass follows the viewport', () => {
    store.setViewport(360, 800);
    expect(store.sizeClass()).toBe('compact');
    store.setViewport(1280, 800);
    expect(store.sizeClass()).toBe('expanded');
  });

  it('UIX-067 presentation mode is refused without a document', () => {
    store.setMode('presentation');
    expect(store.mode()).toBe('organization');
    store.hasDocument.set(true);
    store.setMode('presentation');
    expect(store.mode()).toBe('presentation');
  });

  it('FIL-007 tools need a document; tapping the active tool deactivates it', () => {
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

  it('UIX-068 the sidenav is closed at start, stays as chosen through a change of the size and is closed by a change of the mode', () => {
    store.hasDocument.set(true);
    expect(store.sidenavOpen()).toBe(false);
    store.toggleSidenav();
    store.setViewport(1600, TUNABLES.layout.compactMaxHeightPx + 100);
    store.setViewport(1600, TUNABLES.layout.compactMaxHeightPx - 1); // an on-screen keyboard
    expect(store.sidenavOpen()).toBe(true);
    store.setMode('presentation');
    store.setMode('organization');
    expect(store.sidenavOpen()).toBe(false);
  });

  it('UIX-023 a change of the mode drops the question of the reset', () => {
    store.hasDocument.set(true);
    store.requestReset();
    expect(store.pendingReset()).toBe(true);
    store.setMode('presentation');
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
    for (const drop of [() => store.toggleOrgTool('stop'), () => store.clearOrgTool(), () => store.setMode('presentation')]) {
      store.setMode('organization');
      store.setOrgTool('jump');
      store.startPicking(pending);
      drop();
      expect(store.pendingJump()).toBeNull();
    }
  });
});
