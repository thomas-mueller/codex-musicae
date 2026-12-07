import { effect, inject, Injectable, signal, untracked } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { PREFERENCES } from '../ports/preferences';
import { UiStore } from './ui.store';

/**
 * UIX-068: whether the sidenav is open on wide windows, kept between app starts. The preferences store it only where
 * settings are kept (EDN-005: pro). Created by the shell.
 */
@Injectable({ providedIn: 'root' })
export class SidenavMemory {
  private readonly preferences = inject(PREFERENCES);
  private readonly ui = inject(UiStore);
  private readonly read = signal(false);

  constructor() {
    void this.preferences.get<unknown>(TUNABLES.persistence.sidenavKey).then((stored) => {
      if (typeof stored === 'boolean') {
        this.ui.sidenavWide.set(stored);
      }
      this.read.set(true);
    });
    // nothing is written before the stored choice is read, so the start value does not replace it
    effect(() => {
      const open = this.ui.sidenavWide();
      if (this.read()) {
        untracked(() => void this.preferences.set(TUNABLES.persistence.sidenavKey, open));
      }
    });
  }
}
