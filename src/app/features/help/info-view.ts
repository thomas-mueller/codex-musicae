import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { EditionName } from '../../core';
import { APP_VERSION } from '../../ports/app-version';
import { EditionStore } from '../../state/edition.store';

/** UIX-072: the paragraphs of the privacy note after the one all editions share. */
const PRIVACY: Record<EditionName, readonly string[]> = {
  web: ['help.info.privacy.web.storage', 'help.info.privacy.web.host'],
  free: ['help.info.privacy.free.storage', 'help.info.privacy.free.files', 'help.info.privacy.free.network'],
  pro: ['help.info.privacy.pro.storage', 'help.info.privacy.pro.files', 'help.info.privacy.pro.sending', 'help.info.privacy.pro.network'],
};

/** The Info area: the version and the edition, in web and free what pro adds (UIX-076), and the privacy note (UIX-072). */
@Component({
  selector: 'app-info-view',
  imports: [TranslocoPipe],
  template: `
    <p data-testid="info-version">{{ 'help.info.version' | transloco: { version } }}</p>
    <p data-testid="info-edition">{{ 'help.info.edition.' + editions.edition | transloco }}</p>
    @if (editions.additions.length > 0) {
      <p data-testid="info-pro">{{ 'help.info.pro.intro' | transloco }}</p>
      <ul>
        @for (addition of editions.additions; track addition) {
          <li>{{ 'help.info.pro.' + addition | transloco }}</li>
        }
      </ul>
    }
    <h2 class="cm-page-section">{{ 'help.info.privacy.title' | transloco }}</h2>
    <div data-testid="info-privacy">
      @for (key of privacy; track key) {
        <p>{{ key | transloco }}</p>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    p { margin: var(--cm-settings-gap) 0 0; line-height: 1.5; }
    ul { margin: var(--cm-settings-gap) 0 0; padding-inline-start: calc(var(--cm-gap) * 3); }
    li { line-height: 1.5; margin-block-end: calc(var(--cm-settings-gap) / 2); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InfoView {
  protected readonly version = inject(APP_VERSION);
  protected readonly editions = inject(EditionStore);
  protected readonly privacy = ['help.info.privacy.general', ...PRIVACY[this.editions.edition]];
}
