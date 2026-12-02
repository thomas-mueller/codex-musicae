import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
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

  it('ORG-021 compact: the marks list is a sheet of the popup host; expanded: the popup host renders nothing for it', async () => {
    const { ui } = await openDocument();
    const fixture = TestBed.createComponent(PopupHost);
    ui.openPopup('markList');
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('app-mark-list')).toBeNull();
    ui.setViewport(TUNABLES.layout.compactMaxWidthPx - 1, TUNABLES.layout.compactMaxHeightPx - 1);
    await fixture.whenStable();
    expect(root.querySelector('.popup.sheet app-mark-list')).not.toBeNull();
  });

  it('ORG-021 expanded: the marks list opens in a panel beside its button inside the strip', async () => {
    const { ui } = await openDocument();
    const fixture = TestBed.createComponent(ToolArea);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="mark-list-panel"]')).toBeNull();
    ui.openPopup('markList');
    await fixture.whenStable();
    const panel = root.querySelector<HTMLElement>('[data-testid="mark-list-panel"]');
    expect(panel).not.toBeNull();
    expect(panel!.closest('.anchor')!.querySelector('button')).not.toBeNull(); // the button the panel belongs to
    expect(panel!.dataset['side']).toBe(TUNABLES.layout.toolStripSide);
    expect(panel!.hasAttribute('data-popup')).toBe(true); // taps inside do not close it
    expect(panel!.querySelector('app-mark-list')).not.toBeNull();
  });
});
