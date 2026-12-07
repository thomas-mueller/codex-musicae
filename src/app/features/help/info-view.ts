import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { APP_VERSION } from '../../ports/app-version';
import { EditionStore } from '../../state/edition.store';

/** The Info area: the version and the edition, and in web and free what pro adds. UIX-076 */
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
}
