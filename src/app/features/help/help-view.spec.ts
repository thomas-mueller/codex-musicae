import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { provideTestTransloco, translate } from '../../../testing/transloco';
import { APP_VERSION } from '../../ports/app-version';
import { EDITION_NAME } from '../../ports/edition-name';
import type { EditionName } from '../../core';
import { HelpView } from './help-view';
import { InfoView } from './info-view';

async function render<T>(view: Type<T>, edition: EditionName = 'free') {
  TestBed.configureTestingModule({ providers: [provideTestTransloco(), { provide: APP_VERSION, useValue: 'v-test' }, { provide: EDITION_NAME, useValue: edition }] });
  const fixture = TestBed.createComponent(view);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, el, text: (id: string) => el.querySelector(`[data-testid="${id}"]`)?.textContent?.trim(), items: () => Array.from(el.querySelectorAll('li'), (li) => li.textContent?.trim()) };
}

describe('HelpView', () => {
  it('UIX-075 is a manual in sections with settings-style titles, steps and closed panels', async () => {
    const { el, fixture } = await render(HelpView);
    expect(Array.from(el.querySelectorAll('section'), (section) => section.getAttribute('data-section'))).toEqual(
      ['overview', 'start', 'modes', 'moving', 'marks', 'annotating', 'longPress', 'files', 'settings'],
    );
    expect(el.querySelectorAll('h2.cm-page-section')).toHaveLength(9);
    expect(el.querySelectorAll('[data-section="start"] li')).toHaveLength(6);
    expect(el.querySelectorAll('[data-section="longPress"] li')).toHaveLength(7); // every long-press function with its control
    const panels = Array.from(el.querySelectorAll<HTMLElement>('mat-expansion-panel'));
    expect(panels.length).toBeGreaterThan(5);
    expect(panels.every((panel) => !panel.classList.contains('mat-expanded'))).toBe(true);
    panels[0]!.querySelector<HTMLElement>('mat-expansion-panel-header')!.click();
    await fixture.whenStable();
    expect(panels[0]!.classList.contains('mat-expanded')).toBe(true);
  });

  it('UIX-076 free shows the version, the edition and what pro adds', async () => {
    const page = await render(InfoView);
    expect(page.text('info-version')).toBe(translate('help.info.version').replace('{{version}}', 'v-test'));
    expect(page.text('info-edition')).toBe(translate('help.info.edition.free'));
    expect(page.text('info-pro')).toBe(translate('help.info.pro.intro'));
    expect(page.items()).toEqual(['saving', 'sending', 'keeping', 'reading'].map((key) => translate(`help.info.pro.${key}`)));
  });

  it('UIX-076 web names itself, and pro has no list', async () => {
    expect((await render(InfoView, 'web')).text('info-edition')).toBe(translate('help.info.edition.web'));
    TestBed.resetTestingModule();
    const pro = await render(InfoView, 'pro');
    expect(pro.text('info-edition')).toBe(translate('help.info.edition.pro'));
    expect(pro.text('info-pro')).toBeUndefined();
    expect(pro.items()).toEqual([]);
  });

  const privacy = {
    web: ['storage', 'host'],
    free: ['storage', 'files', 'network'],
    pro: ['storage', 'files', 'sending', 'network'],
  } as const;
  for (const [edition, paragraphs] of Object.entries(privacy)) {
    it(`UIX-072 the privacy note of ${edition} says what this edition stores`, async () => {
      const { el } = await render(InfoView, edition as EditionName);
      expect(Array.from(el.querySelectorAll('[data-testid="info-privacy"] p'), (p) => p.textContent?.trim())).toEqual(
        ['general', ...paragraphs.map((key) => `${edition}.${key}`)].map((key) => translate(`help.info.privacy.${key}`)),
      );
    });
  }
});
