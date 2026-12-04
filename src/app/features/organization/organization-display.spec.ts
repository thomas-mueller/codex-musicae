import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { APP_VERSION } from '../../ports/app-version';
import { DetectionService } from '../../state/detection.service';
import { SessionStore } from '../../state/session.store';
import { SettingsRegistry } from '../../state/settings-registry';
import { UiStore } from '../../state/ui.store';
import { POPUP_DETECTION_PARAMS } from './detection-popups';
import { OrganizationViewer } from './organization-viewer';
import { addJump } from '../../../testing/junction-edits';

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
    const turn = async (id: string, value: boolean | string) => {
      await TestBed.inject(SettingsRegistry).entries().find((setting) => setting.definition.id === id)!.set(value);
      await fixture.whenStable();
    };
    return { fixture, root, doc, all, turn };
  }

  it('ORG-026 ORG-027 ORG-028 by default the systems are numbered, not filled, and the bars have no tint', async () => {
    const { all } = await mount();
    expect(all('system-label').map((label) => label.textContent)).toEqual(['1', '2']);
    expect(all('system-fill')).toHaveLength(0);
    expect(all('org-bar-tint')).toHaveLength(0);
  });

  it('ORG-026 ORG-029 highlighted systems are filled, without bar tint, and their numbers stay as they are', async () => {
    const { all, turn } = await mount();
    const classes = () => all('system-label').map((label) => label.className);
    const before = classes();
    await turn('highlight', 'systems');
    expect(all('system-fill')).toHaveLength(2);
    expect(all('org-bar-tint')).toHaveLength(0);
    expect(classes()).toEqual(before);
  });

  it('ORG-049 the size preview lies on the current page only while the parameters are open, and follows a change', async () => {
    const { fixture, doc, all } = await mount();
    const ui = TestBed.inject(UiStore);
    const preview = () => all('params-preview');
    expect(preview()).toHaveLength(0);
    ui.openPopup(POPUP_DETECTION_PARAMS);
    await fixture.whenStable();
    expect(preview()).toHaveLength(1);
    const before = preview()[0]!.getAttribute('data-shape');
    doc.paramsEdit.set({ pageIndex: 0, params: { ...TUNABLES.detection.defaultParams, maxSystemHeight: 0.5 } });
    await fixture.whenStable();
    expect(preview()[0]!.getAttribute('data-shape')).not.toBe(before);
    ui.closePopup();
    await fixture.whenStable();
    expect(preview()).toHaveLength(0);
  });

  it('ORG-027 highlighted bars are tinted, and no system is filled', async () => {
    const { all, turn } = await mount();
    await turn('highlight', 'bars');
    expect(all('org-bar-tint')).toHaveLength(3);
    expect(all('system-fill')).toHaveLength(0);
  });

  it('ORG-055 with the choice "none" there are no numbers', async () => {
    const { all, turn } = await mount();
    await turn('pageNumbers', 'none');
    expect(all('system-label')).toHaveLength(0);
  });

  it('ORG-051 ORG-055 the slides are drawn when switched on, without numbers; the choice "slide numbers" numbers them instead of the systems', async () => {
    const { root, all, turn } = await mount();
    const numbers = () => Array.from(root.querySelectorAll('app-slide-frames .number'), (number) => number.textContent);
    expect(all('slide-frame')).toHaveLength(0);
    await turn('showSlides', true);
    expect(all('slide-frame').length).toBeGreaterThan(0);
    expect(numbers()).toEqual([]);
    await turn('pageNumbers', 'slide');
    expect(numbers()).toEqual(all('slide-frame').map((frame) => frame.getAttribute('data-slides')));
    expect(all('system-label')).toHaveLength(0);
    await turn('showSlides', false);
    expect(all('slide-frame')).toHaveLength(0);
    expect(all('system-label')).toHaveLength(2);
  });

  it('ORG-026 ORG-029 fill, bar tint and numbers lie in the blend layer, below the bars and markers', async () => {
    const { root, turn } = await mount();
    for (const [highlight, layer] of [['systems', 'app-system-fill'], ['bars', 'app-bar-tints']] as const) {
      await turn('highlight', highlight);
      for (const selector of [layer, 'app-system-labels']) {
        expect(root.querySelector(`.blend > ${selector}`)).not.toBeNull();
      }
    }
    expect(root.querySelector('.blend app-bars-layer, .blend app-mark-markers')).toBeNull();
  });

  it('ORG-028 PLY-010 the numbers follow the playing order of the marks', async () => {
    const { fixture, doc, all } = await mount();
    addJump(doc, { origin: 2, target: 0, pass: 1 }); // from the end back to the start, once
    await fixture.whenStable();
    expect(all('system-label').map((label) => label.textContent)).toEqual(['1, 3', '2, 4']);
  });

  it('ORG-026 ORG-028 DET-021 a page outside the finished prefix gets neither fill nor numbers', async () => {
    const { fixture, doc, all, turn } = await mount();
    await turn('highlight', 'systems');
    doc.detection.reset(2);
    doc.detection.finish(1, 'done', { pageIndex: 1, ...PAGE, systems: SYSTEMS }); // page 0 is still waiting
    await fixture.whenStable();
    expect(all('org-bar-provisional').length).toBeGreaterThan(0);
    expect(all('system-fill')).toHaveLength(0);
    expect(all('system-label')).toHaveLength(0);
  });
});
