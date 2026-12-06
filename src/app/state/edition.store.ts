import { computed, inject, Injectable } from '@angular/core';

import { editionOf, missingAdditions } from '../core';
import { FEATURE_FLAGS } from '../ports/feature-flags';

/** The edition of this build and what pro would add to it, from the feature switches. UIX-064 */
@Injectable({ providedIn: 'root' })
export class EditionStore {
  private readonly flags = inject(FEATURE_FLAGS);
  readonly edition = computed(() => editionOf(this.flags));
  readonly additions = computed(() => missingAdditions(this.edition()));
}
