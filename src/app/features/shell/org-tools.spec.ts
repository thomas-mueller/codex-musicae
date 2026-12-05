import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { APP_VERSION } from '../../ports/app-version';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { PopupHost } from './popup-host';
import { ToolArea } from './tool-area';

const WIDE = { width: TUNABLES.layout.compactMaxWidthPx + 100, height: TUNABLES.layout.compactMaxHeightPx + 100 };

describe('organization tools', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }] }),
  );

  async function openDocument() {
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    ui.setMode('organization');
    ui.setViewport(WIDE.width, WIDE.height);
    return { doc: session.activeDocument()!, ui };
  }

  for (const [where, component, compact] of [['strip', ToolArea, false], ['sheet', PopupHost, true]] as const) {
    it(`ORG-059 the ${where} holds three separated groups, the marks list first in the second`, async () => {
      const { doc, ui } = await openDocument();
      await new Promise((resolve) => setTimeout(resolve, 10)); // detection runs: its button would be the one to stop it
      doc.detection.finish(0, 'done', null);
      doc.detection.finish(1, 'done', null);
      if (compact) {
        ui.setViewport(TUNABLES.layout.compactMaxWidthPx - 1, TUNABLES.layout.compactMaxHeightPx - 1);
        ui.openPopup('org');
      }
      const fixture = TestBed.createComponent<ToolArea | PopupHost>(component);
      await fixture.whenStable();
      const root: HTMLElement = compact ? overlayRoot().querySelector('.cm-sheet')! : fixture.nativeElement;
      const groups: string[][] = [[]];
      for (const element of root.querySelectorAll('mat-divider, button[aria-label]')) {
        if (element.tagName === 'MAT-DIVIDER') {
          groups.push([]);
        } else {
          groups.at(-1)!.push(element.getAttribute('aria-label')!);
        }
      }
      const names = (...keys: string[]) => keys.map((key) => translate(`a11y.${key}`));
      expect(groups).toEqual([
        names('detectPage', 'detectAll', 'refineSystem', 'deleteSystem'),
        names('markList', 'bookmark', 'startMark', 'stop', 'jump', 'slideBreak'),
        names('undo', 'redo'),
      ]);
    });
  }

  it('ORG-021 compact: the marks list is a sheet of the popup host; expanded: the popup host renders nothing for it', async () => {
    const { ui } = await openDocument();
    const fixture = TestBed.createComponent(PopupHost);
    ui.openPopup('markList');
    await fixture.whenStable();
    expect(overlayRoot().querySelector('app-mark-list')).toBeNull();
    ui.setViewport(TUNABLES.layout.compactMaxWidthPx - 1, TUNABLES.layout.compactMaxHeightPx - 1);
    await fixture.whenStable();
    expect(overlayRoot().querySelector('.cm-sheet app-mark-list')).not.toBeNull();
  });

  it('ORG-021 expanded: the marks list opens in a panel at its button in the strip', async () => {
    const { ui } = await openDocument();
    const fixture = TestBed.createComponent(ToolArea);
    await fixture.whenStable();
    const panel = () => overlayRoot().querySelector<HTMLElement>('[data-testid="mark-list-panel"]');
    expect(panel()).toBeNull();
    ui.openPopup('markList');
    await fixture.whenStable();
    expect(panel()!.hasAttribute('data-popup')).toBe(true);
    expect(panel()!.querySelector('app-mark-list')).not.toBeNull();
  });
});
