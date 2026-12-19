import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { EditionName } from '../../core';
import { APP_VERSION } from '../../ports/app-version';
import { EditionStore } from '../../state/edition.store';

/** UIX-079: the paragraphs of the privacy note after the two all editions share; the pro edition has none of its own. */
const PRIVACY: Record<EditionName, readonly string[]> = {
  web: ['help.info.privacy.web'],
  free: ['help.info.privacy.free'],
  pro: [],
};

/** The Info area: the version and the edition, in web and free the note on the trial version, and the privacy note (UIX-079). */
@Component({
  selector: 'app-info-view',
  imports: [TranslocoPipe],
  template: `
    <p data-testid="info-version">{{ 'help.info.version' | transloco: { version } }}</p>
    <p data-testid="info-edition">{{ 'help.info.edition.' + edition | transloco }}</p>
    @if (edition !== 'pro') {
      <p data-testid="info-trial">{{ 'help.info.trial' | transloco }}</p>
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InfoView {
  protected readonly version = inject(APP_VERSION);
  protected readonly edition = inject(EditionStore).edition;
  protected readonly privacy = ['help.info.privacy.general', 'help.info.privacy.local', ...PRIVACY[this.edition]];
}
