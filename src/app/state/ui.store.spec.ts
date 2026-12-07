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
    for (const [from, other] of [['organization', 'presentation'], ['organization', 'annotation'], ['annotation', 'organization']] as const) {
      store.setMode(from);
      store.toggleTool('highlighter');
      expect(store.tool()).toBe('highlighter');
      store.setMode(other);
      expect(store.tool()).toBeNull();
      store.setMode(from);
      expect(store.tool()).toBeNull();
    }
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

  it('UIX-077 presentation mode is refused without a document', () => {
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

  const wide = TUNABLES.layout.sidenavWideMinWidthPx;
  const tall = TUNABLES.layout.compactMaxHeightPx + 100;

  it('UIX-068 the sidenav is open at start on wide windows only', () => {
    expect(store.sidenavOpen()).toBe(false); // not measured yet
    for (const [width, open] of [[wide, true], [wide - 1, false], [TUNABLES.layout.compactMaxWidthPx - 1, false], [wide, true]] as const) {
      store.setViewport(width, tall);
      expect(store.sidenavOpen(), `${width}`).toBe(open);
    }
  });

  it('UIX-068 the choice of the user holds until the width gives another layout; the height alone changes nothing', () => {
    store.setViewport(wide, tall);
    store.toggleSidenav();
    store.setViewport(wide + 100, tall);
    expect(store.sidenavOpen()).toBe(false);
    store.setViewport(wide - 1, tall);
    store.toggleSidenav();
    expect(store.sidenavOpen()).toBe(true);
    store.setViewport(wide - 1, TUNABLES.layout.compactMaxHeightPx - 1); // an on-screen keyboard
    expect(store.sidenavOpen()).toBe(true);
    store.setViewport(wide - 1, tall); // and gone again
    expect(store.sidenavOpen()).toBe(true);
    store.setViewport(TUNABLES.layout.compactMaxWidthPx - 1, tall);
    expect(store.sidenavOpen()).toBe(false);
  });

  it('UIX-068 it covers the score only as an overlay outside full screen mode; choosing a mode closes the overlay only', () => {
    store.hasDocument.set(true);
    store.setViewport(wide, tall);
    expect(store.sidenavCovers()).toBe(false);
    store.setMode('annotation');
    expect(store.sidenavOpen()).toBe(true);
    store.setViewport(TUNABLES.layout.compactMaxWidthPx - 1, tall);
    store.toggleSidenav();
    expect(store.sidenavCovers()).toBe(true);
    store.setMode('organization');
    expect(store.sidenavOpen()).toBe(false);
  });

  it('UIX-023 a change of the mode drops the question of the reset', () => {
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
