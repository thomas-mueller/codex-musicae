import { InjectionToken } from '@angular/core';

import type { EditionName } from '../core';

/** The customer-facing edition of this build (UIX-064): web, free or pro. Fixed at build time; the composition root provides it. */
export const EDITION_NAME = new InjectionToken<EditionName>('EDITION_NAME', { providedIn: 'root', factory: () => 'free' });
