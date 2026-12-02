import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { CommandBus } from '../../input/command-bus';
import { NavigationHandler } from '../../input/navigation-handler';
import { APP_VERSION } from '../../ports/app-version';
import { OrgViewStore } from '../../state/org-view.store';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { OrganizationViewer } from './organization-viewer';

const VIEW_WIDTH = 300;
const VIEW_HEIGHT = 2000;
const SIZE = { width: 600, height: 800 };
const LARGE = { x: 0, y: 100, width: 600, height: 200 };
const SMALL = { x: 100, y: 150, width: 100, height: 50 };
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

describe('Refine and delete tools in the organization viewer', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(VIEW_WIDTH);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEW_HEIGHT);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
    TestBed.configureTestingModule({
      providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }],
    });
  });
  afterEach(() => vi.restoreAllMocks());

  /** Page 0 has a small system inside a large one; page 1 stays pending. */
  async function mount() {
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'id-a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    const doc = session.activeDocument()!;
    doc.detection.reset(2);
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    ui.setMode('organization');
    const fixture = TestBed.createComponent(OrganizationViewer);
    fixture.componentRef.setInput('document', doc);
    await fixture.whenStable();
    await settle();
    doc.detection.finish(0, 'done', { pageIndex: 0, ...SIZE, systems: [LARGE, SMALL] });
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const all = (id: string) => root.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`);
    const one = (id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const scale = () => TestBed.inject(OrgViewStore).scale();
    /** A pointer event on the refine layer at a point of the page; jsdom puts the layer at the client origin. */
    const pointer = async (type: string, x: number, y: number, pointerId = 1) => {
      const event = new MouseEvent(type, { clientX: x * scale(), clientY: y * scale(), button: 0, bubbles: true });
      Object.defineProperty(event, 'pointerId', { value: pointerId });
      root.querySelector('app-refine-layer')!.dispatchEvent(event);
      await fixture.whenStable();
    };
    const drag = async (from: [number, number], to: [number, number]) => {
      await pointer('pointerdown', ...from);
      await pointer('pointermove', ...to);
      await pointer('pointerup', ...to);
    };
    const tool = async (name: 'refine' | 'delete') => {
      ui.toggleOrgTool(name);
      await fixture.whenStable();
    };
    return { doc, ui, fixture, root, all, one, pointer, drag, tool };
  }

  it('ORG-040 a tool has a layer only on pages whose detection has finished, and markers are inert', async () => {
    const { all, root, tool } = await mount();
    expect(all('delete-target')).toHaveLength(0);
    await tool('refine');
    expect(root.querySelectorAll('app-refine-layer')).toHaveLength(1);
    expect(root.querySelector('app-jump-markers')!.hasAttribute('inert')).toBe(true);
    await tool('refine');
    expect(root.querySelectorAll('app-refine-layer')).toHaveLength(0);
    expect(root.querySelector('app-jump-markers')!.hasAttribute('inert')).toBe(false);
  });

  it('ORG-039 a click deletes a system; where boxes overlap, the smaller one lies on top', async () => {
    const { doc, all, fixture, tool } = await mount();
    await tool('delete');
    const targets = [...all('delete-target')];
    expect(targets.map((target) => target.dataset['system'])).toEqual(['1', '2']);
    targets.at(-1)!.click();
    await fixture.whenStable();
    expect(doc.systems().map((system) => system.box)).toEqual([LARGE]);
  });

  it('ORG-034 a drag draws the rectangle, an edge resizes it and the confirm icon saves it', async () => {
    const { doc, ui, one, drag, fixture, tool } = await mount();
    await tool('refine');
    await drag([100, 400], [300, 500]);
    expect(ui.refineDraft()?.rect).toEqual({ x: 100, y: 400, width: 200, height: 100 });
    expect(one('refine-draft')!.hidden).toBe(false);
    await drag([300, 450], [400, 450]);
    expect(ui.refineDraft()?.rect).toEqual({ x: 100, y: 400, width: 300, height: 100 });
    one('refine-confirm')!.click();
    await fixture.whenStable();
    expect(doc.systems()).toHaveLength(3);
    expect(ui.refineDraft()).toBeNull();
    expect(one('refine-confirm')).toBeNull();
  });

  it('ORG-034 a drag keeps the browser from selecting or dragging page content, which would cancel it', async () => {
    const { root, tool } = await mount();
    await tool('refine');
    const down = new MouseEvent('pointerdown', { button: 0, bubbles: true, cancelable: true });
    root.querySelector('app-refine-layer')!.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
  });

  it('ORG-034 the pointer shows a resize cursor over the corners and edges of the rectangle', async () => {
    const { root, drag, pointer, tool, ui, fixture } = await mount();
    await tool('refine');
    const cursor = () => root.querySelector<HTMLElement>('app-refine-layer')!.style.cursor;
    await drag([100, 400], [300, 500]);
    const expected: [number, number, string][] = [
      [100, 400, 'nwse-resize'], [300, 500, 'nwse-resize'], [300, 400, 'nesw-resize'], [100, 500, 'nesw-resize'],
      [200, 400, 'ns-resize'], [200, 500, 'ns-resize'], [100, 450, 'ew-resize'], [300, 450, 'ew-resize'],
      [200, 450, 'default'], [500, 700, 'default'],
    ];
    for (const [x, y, name] of expected) {
      await pointer('pointermove', x, y);
      expect(cursor(), `at ${x}, ${y}`).toBe(name);
    }
    ui.refineDraft.set(null);
    await fixture.whenStable();
    expect(cursor()).toBe('');
  });

  it('ORG-034 a tap outside the rectangle confirms it and starts no other; a tap inside does not', async () => {
    const { doc, ui, pointer, drag, tool } = await mount();
    await tool('refine');
    await drag([100, 400], [300, 500]);
    await pointer('pointerdown', 200, 450);
    await pointer('pointerup', 200, 450);
    expect(ui.refineDraft()).not.toBeNull();
    await pointer('pointerdown', 500, 700);
    await pointer('pointerup', 500, 700);
    expect(doc.systems()).toHaveLength(3);
    expect(ui.refineDraft()).toBeNull();
  });

  it('ORG-034 a tap beside the pages confirms the rectangle', async () => {
    const { doc, root, drag, fixture, tool } = await mount();
    await tool('refine');
    await drag([100, 400], [300, 500]);
    root.querySelector<HTMLElement>('[data-testid="org-viewer"]')!.click();
    await fixture.whenStable();
    expect(doc.systems()).toHaveLength(3);
  });

  it('ORG-034 a tiny drag and a drag broken off by a second finger draw nothing', async () => {
    const { ui, pointer, drag, tool } = await mount();
    await tool('refine');
    await drag([100, 400], [100 + TUNABLES.layout.refineMinSizePx / 100, 600]);
    expect(ui.refineDraft()).toBeNull();
    await pointer('pointerdown', 100, 400);
    await pointer('pointermove', 300, 500);
    await pointer('pointerdown', 400, 600, 2);
    await pointer('pointerup', 300, 500);
    expect(ui.refineDraft()).toBeNull();
  });

  it('ORG-034 Escape, the other tool and leaving the mode drop the rectangle unsaved', async () => {
    const { doc, ui, drag, fixture, tool } = await mount();
    TestBed.inject(NavigationHandler);
    const bus = TestBed.inject(CommandBus);
    for (const drop of [() => bus.dispatch({ type: 'Back' }), () => ui.toggleOrgTool('delete'), () => ui.setMode('annotation')]) {
      ui.setMode('organization');
      ui.setOrgTool('refine');
      await fixture.whenStable();
      await drag([100, 400], [300, 500]);
      expect(ui.refineDraft()).not.toBeNull();
      drop();
      await fixture.whenStable();
      expect(ui.refineDraft()).toBeNull();
      ui.setOrgTool(null);
      await tool('refine');
      await tool('refine');
    }
    expect(doc.systems()).toHaveLength(2);
  });
});
