import { inject, Injectable } from '@angular/core';

import { EDITION_NAME } from '../ports/edition-name';

/** The edition of this build. UIX-079 */
@Injectable({ providedIn: 'root' })
export class EditionStore {
  readonly edition = inject(EDITION_NAME);
}
