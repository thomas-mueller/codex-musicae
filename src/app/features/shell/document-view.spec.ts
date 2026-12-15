import { TestBed } from '@angular/core/testing';
import { MatSelect } from '@angular/material/select';
import { By } from '@angular/platform-browser';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { DocumentView } from './document-view';

/** The number field shows as many decimals as the precision of a typed ratio has (SLD-032). */
const DECIMALS = String(TUNABLES.aspectRatio.precision).split('.')[1]?.length ?? 0;

describe('DocumentView', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] }));

  async function mount(open = true) {
    const session = TestBed.inject(SessionStore);
    if (open) {
      await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    }
    const fixture = TestBed.createComponent(DocumentView);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const button = (label: string) => root.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!;
    const field = () => root.querySelector<HTMLInputElement>('[data-testid="ratio"]')!;
    const off = () => [...['Higher', 'Wider', 'Screen ratio'].map((label) => button(label).getAttribute('aria-disabled') === 'true'), field().disabled];
    const select = () => fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect;
    return { fixture, button, field, off, select, doc: session.activeDocument() };
  }

  it('SLD-032 without a file everything is off', async () => {
    const { field, off, select } = await mount(false);
    expect(off()).toEqual([true, true, true, true]);
    expect(field().value).toBe('');
    expect(select().disabled).toBe(true);
  });

  it('SLD-032 SLD-013 SLD-030 higher and wider step the number between them; the reset is on only with an override', async () => {
    const { fixture, button, field, off, doc } = await mount();
    expect(off()).toEqual([false, false, true, false]);
    expect(field().value).toBe((1280 / 800).toFixed(DECIMALS)); // the fake 1280x800 screen
    button('Higher').click();
    await fixture.whenStable();
    const { step } = TUNABLES.aspectRatio;
    expect(field().value).toBe(((Math.ceil(1280 / 800 / step - 1e-9) - 1) * step).toFixed(DECIMALS)); // SLD-013: the next lower multiple of the step
    button('Wider').click();
    button('Screen ratio').click();
    await fixture.whenStable();
    expect(doc!.ratioOverride()).toEqual({});
  });

  it('SLD-032 a typed ratio is moved into the range', async () => {
    const { fixture, field, doc } = await mount();
    field().value = '9';
    field().dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(doc!.aspectRatio()).toBe(TUNABLES.aspectRatio.max);
    expect(field().value).toBe(TUNABLES.aspectRatio.max.toFixed(DECIMALS));
  });

  it('SLD-032 SLD-027 the slides per page are chosen for the file; a number turns the ratio controls off', async () => {
    const { fixture, off, select, doc } = await mount();
    select().open();
    await fixture.whenStable();
    select().options.find((option) => option.value === 2)!._selectViaInteraction();
    await fixture.whenStable();
    expect(doc!.pageBreak()).toBe(2);
    expect(off()).toEqual([true, true, true, true]);
  });

  it('ORG-065 unticking "Show marks" releases the mark tool and the selected mark, which would keep them visible', async () => {
    const { fixture, doc } = await mount();
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    ui.toggleOrgTool('break');
    ui.select({ kind: 'break', at: { pageIndex: 0, system: 1 } });
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('[data-testid="showMarks"] input')!.click();
    await fixture.whenStable();
    expect(doc!.pageView().marks).toBe(false);
    expect([ui.orgTool(), ui.selection()]).toEqual([null, null]);
  });
});
