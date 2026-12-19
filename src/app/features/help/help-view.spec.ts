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
  return { fixture, el, text: (id: string) => el.querySelector(`[data-testid="${id}"]`)?.textContent?.trim() };
}

describe('HelpView', () => {
  it('UIX-078 is the overview, the first steps and the advanced use, the same in every edition', async () => {
    const { el } = await render(HelpView);
    expect(Array.from(el.querySelectorAll('section'), (section) => section.getAttribute('data-section'))).toEqual(['overview', 'start', 'advanced']);
    expect(el.querySelectorAll('h2.cm-page-section')).toHaveLength(3);
    expect(el.querySelectorAll('[data-section="overview"] p')).toHaveLength(4);
    expect(el.querySelectorAll('[data-section="start"] li')).toHaveLength(6);
    expect(el.querySelectorAll('[data-section="advanced"] p')).toHaveLength(5);
    TestBed.resetTestingModule();
    const pro = await render(HelpView, 'pro');
    expect(pro.el.innerHTML).toBe(el.innerHTML);
  });

  it('UIX-079 web and free show the version, the edition and the note on the trial version', async () => {
    for (const edition of ['web', 'free'] as const) {
      TestBed.resetTestingModule();
      const page = await render(InfoView, edition);
      expect(page.text('info-version')).toBe(translate('help.info.version').replace('{{version}}', 'v-test'));
      expect(page.text('info-edition')).toBe(translate(`help.info.edition.${edition}`));
      expect(page.text('info-trial')).toBe(translate('help.info.trial'));
    }
  });

  it('UIX-079 pro names itself and has no trial note', async () => {
    const pro = await render(InfoView, 'pro');
    expect(pro.text('info-edition')).toBe(translate('help.info.edition.pro'));
    expect(pro.text('info-trial')).toBeUndefined();
  });

  const privacy = { web: ['web'], free: ['free'], pro: [] } as const;
  for (const [edition, paragraphs] of Object.entries(privacy)) {
    it(`UIX-079 the privacy note of ${edition} has the two shared paragraphs and what is special to this edition`, async () => {
      const { el } = await render(InfoView, edition as EditionName);
      expect(Array.from(el.querySelectorAll('[data-testid="info-privacy"] p'), (p) => p.textContent?.trim())).toEqual(
        ['general', 'local', ...paragraphs].map((key) => translate(`help.info.privacy.${key}`)),
      );
    });
  }
});
