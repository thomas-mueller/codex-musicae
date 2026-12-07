import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { TestBed } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { MatTooltipHarness } from '@angular/material/tooltip/testing';
import { TranslocoService } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import german from '../../../assets/i18n/de.json';
import english from '../../../assets/i18n/en.json';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestLanguages } from '../../../testing/transloco';
import { APP_VERSION } from '../../ports/app-version';
import { LanguageStore } from '../../state/language.store';
import { SettingsRegistry } from '../../state/settings-registry';
import { UiStore } from '../../state/ui.store';
import { AppShell } from '../shell/app-shell';

type Texts = { a11y: Record<string, string>; tooltip: Record<string, string>; settings: Record<string, Record<string, string>> };
const FILES: Record<string, unknown> = { en: english, de: german };
const read = (language: string) => FILES[language] as Texts;
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

describe('changing the language', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestLanguages(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }] });
  });
  afterEach(() => vi.useRealTimers());

  async function render() {
    TestBed.inject(LanguageStore);
    const ui = TestBed.inject(UiStore);
    const fixture = TestBed.createComponent(AppShell);
    await settle();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    // after the first render, whose size observer reports the test DOM's 0x0: the sidenav is open on a wide window
    ui.setViewport(TUNABLES.layout.sidenavWideMinWidthPx, TUNABLES.layout.compactMaxHeightPx + 100);
    await fixture.whenStable();
    el.querySelector<HTMLElement>('[data-side-area="settings"] mat-expansion-panel-header')!.click();
    await fixture.whenStable();
    const show = async (language: string) => {
      // what the composition root does with LanguageStore.active
      TestBed.inject(TranslocoService).setActiveLang(language);
      await settle();
      await fixture.whenStable();
    };
    const texts = () => ({
      headings: Array.from(el.querySelectorAll('app-settings-view h2'), (h) => h.textContent?.trim()),
      label: el.querySelector('[data-setting="language"] > span')?.textContent?.trim(),
      reset: el.querySelector('app-settings-page header button')?.textContent?.trim(),
      buttons: Array.from(el.querySelectorAll('[data-area="top"] button'), (b) => b.getAttribute('aria-label')),
      view: el.querySelector('[data-side-area="settings"] mat-panel-title')?.textContent?.trim(),
      modes: el.querySelector('app-mode-switch')?.getAttribute('aria-label'),
    });
    // the options of the dropdown exist while it is open
    const options = async () => {
      const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness.with({ selector: '[data-setting="language"] mat-select' }));
      await select.open();
      const texts = await Promise.all((await select.getOptions()).map((option) => option.getText()));
      await select.close();
      return texts;
    };
    return { fixture, el, show, texts, options };
  }

  it('I18-004 choosing German changes headings, options, labels and buttons at once; language names stay', async () => {
    const { show, texts, options } = await render();
    const en = read('en');
    const de = read('de');
    expect(texts().headings).toEqual(Object.values(en.settings['groups']!));
    expect(texts().modes).toBe(en.a11y['modeSwitch']);
    const names = (await options()).slice(1);
    await show('de');
    const german = texts();
    expect(german.headings).toEqual(Object.values(de.settings['groups']!));
    expect(german.label).toBe(de.settings['language']!['label']);
    const germanOptions = await options();
    expect(germanOptions[0]).toBe(de.settings['language']!['system']);
    expect(germanOptions.slice(1)).toEqual(names);
    expect(german.reset).toBe(de.settings['reset']!['button']);
    expect(german.view).toBe(de.a11y['settings']);
    expect(german.modes).toBe(de.a11y['modeSwitch']);
    expect(german.buttons).toContain(de.a11y['mainMenu']);
    expect(german.buttons).toContain(de.a11y['openFile']);
    expect(german.buttons).not.toContain(en.a11y['openFile']);
  });

  it('I18-004 the select shows the registered choice and changes it', async () => {
    const { fixture } = await render();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness.with({ selector: '[data-setting="language"] mat-select' }));
    expect(await (await select.host()).getAttribute('data-value')).toBe('system');
    await select.open();
    await select.clickOptions({ text: german.settings.language.names.de });
    await fixture.whenStable();
    expect(TestBed.inject(LanguageStore).active()).toBe('de');
    expect(TestBed.inject(SettingsRegistry).entries()[0]!.value()).toBe('de');
  });

  it('I18-004 a tooltip shown after the change is German', async () => {
    const { fixture, show } = await render();
    await show('de');
    const tooltip = await TestbedHarnessEnvironment.loader(fixture).getHarness(
      MatTooltipHarness.with({ selector: `[aria-label="${read('de').a11y['openFile']}"]` }),
    );
    await tooltip.show();
    expect(await tooltip.getTooltipText()).toBe(read('de').tooltip['openFile']);
  });

  it('GEN-013 the visible text of the settings mode and of its dialog is translated text only', async () => {
    const { el, fixture, show } = await render();
    TestBed.inject(UiStore).requestReset();
    await fixture.whenStable();
    for (const language of ['en', 'de']) {
      await show(language);
      const known = new Set<string>();
      const collect = (value: unknown): void =>
        typeof value === 'string' ? void known.add(value) : Object.values(value as object).forEach(collect);
      collect(read(language));
      known.add('v-test'); // GEN-013 allows the version string (UIX-035)
      const walker = el.ownerDocument.createTreeWalker(el.querySelector('[data-sidenav]')!, NodeFilter.SHOW_TEXT);
      const dialog = el.ownerDocument.createTreeWalker(el.querySelector('app-reset-confirm')!, NodeFilter.SHOW_TEXT);
      const shown: string[] = [];
      for (const tree of [walker, dialog]) {
        for (let node = tree.nextNode(); node; node = tree.nextNode()) {
          const text = node.textContent?.trim() ?? '';
          if (text !== '') {
            shown.push(text);
          }
        }
      }
      expect(shown.length, language).toBeGreaterThan(0);
      expect(shown.filter((text) => !known.has(text)), language).toEqual([]);
    }
  });
});
