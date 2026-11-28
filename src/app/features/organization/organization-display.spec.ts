import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { APP_VERSION } from '../../ports/app-version';
import { DetectionService } from '../../state/detection.service';
import { SessionStore } from '../../state/session.store';
import { SettingsRegistry } from '../../state/settings-registry';
import { OrganizationViewer } from './organization-viewer';

const PAGE = { width: 600, height: 800 };
const SYSTEMS = [0, 1].map((i) => ({ x: 50, y: 100 + i * 300, width: 500, height: 100 }));

describe('OrganizationViewer display settings', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(900);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }] });
  });
  afterEach(() => vi.restoreAllMocks());

  async function mount() {
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    await new Promise((resolve) => setTimeout(resolve, 10)); // a started detection settles before its results are faked
    const doc = session.activeDocument()!;
    TestBed.inject(DetectionService).stop(doc);
    doc.detection.reset(2);
    doc.detection.finish(0, 'done', { pageIndex: 0, ...PAGE, systems: SYSTEMS });
    const fixture = TestBed.createComponent(OrganizationViewer);
    fixture.componentRef.setInput('document', doc);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const all = (testId: string) => Array.from(root.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`));
    const turn = async (id: string, value: boolean) => {
      await TestBed.inject(SettingsRegistry).entries().find((setting) => setting.definition.id === id)!.set(value);
      await fixture.whenStable();
    };
    const plain = () => all('org-bar').map((bar) => bar.classList.contains('plain'));
    return { fixture, doc, all, turn, plain };
  }

  it('ORG-026 ORG-027 ORG-028 by default the systems are numbered, not filled, and the bars have no tint', async () => {
    const { all, plain } = await mount();
    expect(all('system-label').map((label) => label.textContent)).toEqual(['1', '2']);
    expect(all('system-fill')).toHaveLength(0);
    expect(plain()).toEqual([true, true, true]);
  });

  it('ORG-026 ORG-029 "Highlight systems" fills every system and gives the numbers the contrasting color', async () => {
    const { all, turn } = await mount();
    await turn('highlightSystems', true);
    expect(all('system-fill')).toHaveLength(2);
    expect(all('system-label').every((label) => label.classList.contains('on-fill'))).toBe(true);
  });

  it('ORG-027 "Highlight vertical-space bars" tints the bars', async () => {
    const { turn, plain } = await mount();
    await turn('highlightBars', true);
    expect(plain()).toEqual([false, false, false]);
  });

  it('ORG-028 without "Number systems" there are no numbers', async () => {
    const { all, turn } = await mount();
    await turn('numberSystems', false);
    expect(all('system-label')).toHaveLength(0);
  });

  it('ORG-026 ORG-028 DET-021 a page outside the finished prefix gets neither fill nor numbers', async () => {
    const { fixture, doc, all, turn } = await mount();
    await turn('highlightSystems', true);
    doc.detection.reset(2);
    doc.detection.finish(1, 'done', { pageIndex: 1, ...PAGE, systems: SYSTEMS }); // page 0 is still waiting
    await fixture.whenStable();
    expect(all('org-bar-provisional').length).toBeGreaterThan(0);
    expect(all('system-fill')).toHaveLength(0);
    expect(all('system-label')).toHaveLength(0);
  });
});
