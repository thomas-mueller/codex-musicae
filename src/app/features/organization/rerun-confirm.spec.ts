import { TestBed } from '@angular/core/testing';

import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { CommandBus } from '../../input/command-bus';
import { NavigationHandler } from '../../input/navigation-handler';
import { APP_VERSION } from '../../ports/app-version';
import { ActiveHistory } from '../../state/active-history';
import { DetectionService } from '../../state/detection.service';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { DetectionTool } from './detection-tool';
import { RerunConfirm } from './rerun-confirm';

const SIZE = { width: 600, height: 800 };
const BOX = { x: 0, y: 100, width: 600, height: 100 };

describe('Confirmation before a rerun of all pages replaces hand edits', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }] });
  });

  async function mount() {
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'id-a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    const doc = session.activeDocument()!;
    await new Promise((resolve) => setTimeout(resolve, 10)); // a started detection settles before its results are faked
    const service = TestBed.inject(DetectionService);
    service.stop(doc);
    const pages = doc.pageInfos().length;
    doc.detection.reset(pages);
    for (let pageIndex = 0; pageIndex < pages; pageIndex++) {
      doc.detection.finish(pageIndex, 'done', { pageIndex, ...SIZE, systems: [BOX, { ...BOX, y: 300 }] });
    }
    const rerun = vi.spyOn(service, 'rerun').mockImplementation(() => undefined);
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    ui.setMode('organization');
    const choice = TestBed.createComponent(DetectionTool);
    const dialog = TestBed.createComponent(RerunConfirm);
    await choice.whenStable();
    const find = (root: HTMLElement, id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    // the dialog is rendered in the overlay, not in its component
    const inDialogPart = (id: string) => find(overlayRoot(), id);
    const press = async (id: string) => {
      (find(choice.nativeElement, id)?.querySelector('button') ?? inDialogPart(id))!.click();
      await choice.whenStable();
      await dialog.whenStable();
    };
    const edit = () => doc.deleteSystem({ pageIndex: 0, system: 1 });
    return { doc, ui, rerun, inDialog: inDialogPart, press, edit, dialog };
  }

  it('ORG-041 without hand edits all pages run at once', async () => {
    const { rerun, inDialog, press } = await mount();
    await press('detect-all');
    expect(rerun).toHaveBeenCalledTimes(1);
    expect(inDialog('rerun-dialog')).toBeNull();
  });

  it('ORG-041 with a hand edit the rerun of all pages asks, and runs on confirm with the pending parameters kept', async () => {
    const { doc, rerun, inDialog, press, edit } = await mount();
    edit();
    const params = { pageIndex: 0, params: { ...doc.detection.params(), dpi: 200 } };
    doc.paramsEdit.set(params);
    await press('detect-all');
    expect(rerun).not.toHaveBeenCalled();
    expect(inDialog('rerun-dialog')!.closest('[role="alertdialog"]')!.getAttribute('aria-label')).toBe(translate('a11y.rerunConfirm'));
    expect(inDialog('rerun-dialog')!.textContent!.trim()).toBe(translate('rerun.question'));
    expect(doc.paramsEdit()).toBe(params);
    await press('rerun-confirm');
    expect(rerun).toHaveBeenCalledWith(doc, 'all', 0);
    await vi.waitFor(() => expect(inDialog('rerun-dialog')).toBeNull());
  });

  it('ORG-041 a rerun of the current page does not ask', async () => {
    const { rerun, inDialog, press, edit, doc } = await mount();
    edit();
    await press('detect-page');
    expect(rerun).toHaveBeenCalledWith(doc, 'page', 0);
    expect(inDialog('rerun-dialog')).toBeNull();
  });

  it('ORG-041 cancel, the scrim, Back and a mode change run nothing; undo is blocked while the question is open', async () => {
    const { ui, rerun, inDialog, press, edit, dialog } = await mount();
    edit();
    TestBed.inject(NavigationHandler);
    const history = TestBed.inject(ActiveHistory);
    const ways = [
      () => press('rerun-cancel'),
      async () => overlayRoot().querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click(),
      async () => TestBed.inject(CommandBus).dispatch({ type: 'Back' }),
      async () => ui.setMode('presentation'),
    ];
    for (const way of ways) {
      ui.setMode('organization');
      await press('detect-all');
      expect(history.canUndo()).toBe(false);
      await way();
      await dialog.whenStable();
      await vi.waitFor(() => expect(inDialog('rerun-dialog')).toBeNull());
    }
    expect(rerun).not.toHaveBeenCalled();
  });
});
