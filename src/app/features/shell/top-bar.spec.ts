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
  it.each(['compact', 'expanded'] as const)('UIX-067 UIX-068 the %s top bar has the files and the sidenav button, and no mode switch', async (size) => {
    const bar = await render(size);
    await bar.open();
    expect(bar.find('openFile')).not.toBeNull();
    expect(bar.find('mainMenu')).not.toBeNull();
    expect(bar.labels().at(-1)).toBe(translate('a11y.mainMenu'));
    expect(bar.find('fullScreen')).toBeNull();
  });
});
