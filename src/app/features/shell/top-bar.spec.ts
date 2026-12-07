import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { TopBar } from './top-bar';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const SIZES = {
  compact: { width: TUNABLES.layout.compactMaxWidthPx - 1, height: TUNABLES.layout.compactMaxHeightPx + 100 },
  landscapePhone: { width: TUNABLES.layout.compactMaxWidthPx + 100, height: TUNABLES.layout.compactMaxHeightPx - 1 },
  expanded: { width: TUNABLES.layout.compactMaxWidthPx + 100, height: TUNABLES.layout.compactMaxHeightPx + 100 },
} as const;

async function render(size: keyof typeof SIZES) {
  TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] });
  const ui = TestBed.inject(UiStore);
  ui.setViewport(SIZES[size].width, SIZES[size].height);
  const fixture = TestBed.createComponent(TopBar);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const find = (key: string) => el.querySelector<HTMLButtonElement>(`button[aria-label="${translate(`a11y.${key}`)}"]`);
  const labels = () => Array.from(el.querySelectorAll('button'), (b) => b.getAttribute('aria-label'));
  const open = async () => {
    await TestBed.inject(SessionStore).openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    await settle();
    ui.hasDocument.set(true);
    await fixture.whenStable();
  };
  return { fixture, find, labels, open };
}

describe('TopBar', () => {
  it('UIX-052 a narrow top bar has one menu button for the modes, settings and help', async () => {
    const narrow = await render('compact');
    expect(narrow.find('mainMenu')).not.toBeNull();
    expect(narrow.find('modeAnnotation')).toBeNull();
    expect(narrow.find('settings')).toBeNull();
  });

  it('UIX-052 a landscape phone is compact but wide enough for the three mode buttons next to the menu', async () => {
    const wide = await render('landscapePhone');
    expect(wide.find('mainMenu')).not.toBeNull(); // UIX-062: the menu of settings and help, next to the three modes
    expect(wide.find('settings')).toBeNull();
    expect(wide.find('modeAnnotation')).not.toBeNull();
  });
});
