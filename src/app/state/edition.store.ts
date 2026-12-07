import { inject, Injectable } from '@angular/core';

import { missingAdditions } from '../core';
import { EDITION_NAME } from '../ports/edition-name';

/** The edition of this build and what pro would add to it. UIX-076 */
@Injectable({ providedIn: 'root' })
export class EditionStore {
  readonly edition = inject(EDITION_NAME);
  readonly additions = missingAdditions(this.edition);
}
