import { TestBed } from '@angular/core/testing';

import { provideTestTransloco, translate } from '../../../testing/transloco';
import { APP_VERSION } from '../../ports/app-version';
import { FEATURE_FLAGS } from '../../ports/feature-flags';
import type { FeatureFlags } from '../../ports/feature-flags';
import { HelpView } from './help-view';

const OFF: FeatureFlags = { readMetadata: false, autosave: false, saveCopy: false, sendTo: false, recentFiles: false, sessionRestore: false, persistSettings: false, persistFileChoices: false, restoreZoom: false, firstRunHints: true };
const PRO: FeatureFlags = { ...OFF, readMetadata: true, autosave: true, saveCopy: true, sendTo: true, persistSettings: true };

async function render(flags: FeatureFlags = OFF) {
  TestBed.configureTestingModule({ providers: [provideTestTransloco(), { provide: APP_VERSION, useValue: 'v-test' }, { provide: FEATURE_FLAGS, useValue: flags }] });
  const fixture = TestBed.createComponent(HelpView);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const info = el.querySelector('[data-section="info"]')!;
  return { fixture, el, text: (id: string) => info.querySelector(`[data-testid="${id}"]`)?.textContent?.trim(), items: () => Array.from(info.querySelectorAll('li'), (li) => li.textContent?.trim()) };
}

describe('HelpView', () => {
  it('UIX-063 is a manual in sections with settings-style titles, steps and closed panels', async () => {
    const { el, fixture } = await render();
    expect(Array.from(el.querySelectorAll('section'), (section) => section.getAttribute('data-section'))).toEqual(
      ['overview', 'start', 'modes', 'moving', 'marks', 'annotating', 'longPress', 'files', 'settings', 'info'],
    );
    expect(el.querySelector('h1.cm-page-title')?.textContent?.trim()).toBe(translate('a11y.help'));
    expect(el.querySelectorAll('h2.cm-page-section')).toHaveLength(10);
    expect(el.querySelectorAll('[data-section="start"] li')).toHaveLength(6);
    expect(el.querySelectorAll('[data-section="longPress"] li')).toHaveLength(7); // every long-press function with its control
    const panels = Array.from(el.querySelectorAll<HTMLElement>('mat-expansion-panel'));
    expect(panels.length).toBeGreaterThan(5);
    expect(panels.every((panel) => !panel.classList.contains('mat-expanded'))).toBe(true);
    panels[0]!.querySelector<HTMLElement>('mat-expansion-panel-header')!.click();
    await fixture.whenStable();
    expect(panels[0]!.classList.contains('mat-expanded')).toBe(true);
  });

  it('UIX-064 free shows the version, the edition and what pro adds as the last section', async () => {
    const page = await render();
    expect(page.el.querySelector('section:last-of-type')?.getAttribute('data-section')).toBe('info');
    expect(page.text('info-version')).toBe(translate('help.info.version').replace('{{version}}', 'v-test'));
    expect(page.text('info-edition')).toBe(translate('help.info.edition.free'));
    expect(page.text('info-pro')).toBe(translate('help.info.pro.intro'));
    expect(page.items()).toEqual(['saving', 'sending', 'keeping', 'reading'].map((key) => translate(`help.info.pro.${key}`)));
  });

  it('UIX-064 web names itself, and pro has no list', async () => {
    expect((await render({ ...OFF, webOrganizational: false })).text('info-edition')).toBe(translate('help.info.edition.web'));
    TestBed.resetTestingModule();
    const pro = await render(PRO);
    expect(pro.text('info-edition')).toBe(translate('help.info.edition.pro'));
    expect(pro.text('info-pro')).toBeUndefined();
    expect(pro.items()).toEqual([]);
  });
});
