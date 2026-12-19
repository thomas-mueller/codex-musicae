import { effect, inject, Injectable, Injector, untracked } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { overwriteVerdict } from '../core';
import type { OverwriteAnswer, OverwriteVerdict } from '../core';
import { FILE_ACCESS } from '../ports/file-access';
import type { FileRef } from '../ports/file-access';
import { PREFERENCES } from '../ports/preferences';
import { SettingsRegistry } from './settings-registry';

/** "Do not ask again" for the files of these names (D-1); for every file it is the setting "Overwrite files without asking". */
interface StoredChoices {
  readonly names: readonly string[];
}

const NONE: StoredChoices = { names: [] };

function parse(value: unknown): { stored: StoredChoices; allBefore: boolean } {
  const stored = value as { names?: unknown; all?: unknown } | null | undefined;
  return {
    stored: { names: Array.isArray(stored?.names) ? stored.names.filter((name): name is string => typeof name === 'string') : [] },
    allBefore: stored?.all === true, // from before the setting existed
  };
}

/**
 * What may be overwritten without asking. The stored choices persist where the build stores per-file choices; the answers of
 * this session and the files already warned about are remembered by file identity. FIL-033, FIL-038, FIL-057, FIL-041
 */
@Injectable({ providedIn: 'root' })
export class OverwriteChoices {
  private readonly preferences = inject(PREFERENCES);
  /** The file access is asked for when files are compared: "Reset all settings" needs none. */
  private readonly injector = inject(Injector);
  /** FIL-058: the setting for every file; on in an edition that stores it from the first "do not ask again" for all files. */
  private readonly setting = inject(SettingsRegistry).register({
    id: 'overwriteAll',
    group: 'general',
    labelKey: 'settings.overwriteAll.label',
    hintKey: 'settings.overwriteAll.hint',
    feature: 'persistFileChoices',
    persist: true,
    type: 'boolean',
    defaultValue: false,
  });
  /** An edition that stores no choices (the setting is disabled there) keeps "do not ask again" for all files for the session. */
  private allThisSession = false;
  /** The setting at the last look, to see it being switched off. */
  private wasOn = false;
  private stored: StoredChoices = NONE;
  private changed = false;
  private pending: Promise<void>;
  private readonly answers: { ref: FileRef; answer: OverwriteAnswer }[] = [];
  private readonly warned: FileRef[] = [];

  constructor() {
    this.pending = this.preferences.get<unknown>(TUNABLES.persistence.overwriteKey).then((value) => {
      // A choice made while the read was running wins.
      const read = parse(value);
      if (!this.changed) {
        this.stored = read.stored;
      }
      return read.allBefore ? this.migrateAll(read.stored) : undefined;
    });
    // FIL-058: switching the setting off asks again for every file
    effect(() => {
      const on = this.setting.value() === true;
      if (this.wasOn && !on) {
        untracked(() => void this.forget());
      }
      this.wasOn = on;
    });
  }

  async verdict(ref: FileRef): Promise<OverwriteVerdict> {
    await this.pending;
    const found = await this.find(this.answers.map((entry) => entry.ref), ref);
    return overwriteVerdict({
      answer: this.answers.find((entry) => entry.ref === found)?.answer ?? 'none',
      silencedAll: this.setting.enabled ? this.setting.value() === true : this.allThisSession,
      silencedName: this.stored.names.includes(ref.name),
    });
  }

  /** The answer for this session; the newest one counts. */
  answer(ref: FileRef, answer: Exclude<OverwriteAnswer, 'none'>): void {
    this.answers.unshift({ ref, answer });
  }

  /** "Do not ask again" for the files of this name, or for all files. */
  silence(scope: 'file' | 'all', name: string): Promise<void> {
    if (scope === 'all') {
      this.allThisSession = !this.setting.enabled;
      return this.setting.set(true);
    }
    const next: StoredChoices = { names: [...new Set([...this.stored.names, name])] };
    return this.store(next, () => this.preferences.set(TUNABLES.persistence.overwriteKey, next));
  }

  /** UIX-023: forgets the stored choices (the setting is reset with the others). The answers of this session are not settings and stay. */
  reset(): Promise<void> {
    this.allThisSession = false;
    return this.store(NONE, () => this.preferences.remove(TUNABLES.persistence.overwriteKey));
  }

  /** Switching the setting off: the answers "Overwrite" of this session and the stored names no longer count; "Cancel" stays (FIL-036). */
  private forget(): Promise<void> {
    this.answers.splice(0, this.answers.length, ...this.answers.filter((entry) => entry.answer !== 'allowed'));
    return this.store(NONE, () => this.preferences.remove(TUNABLES.persistence.overwriteKey));
  }

  /** The stored value of before the setting existed said "all": it is the setting now, once, and is gone from the stored value. */
  private migrateAll(stored: StoredChoices): Promise<void> {
    if (!this.setting.enabled) {
      this.allThisSession = true;
      return Promise.resolve();
    }
    void this.setting.set(true);
    return this.preferences.set(TUNABLES.persistence.overwriteKey, stored);
  }

  /** True the first time only for each file: the warning about a file that cannot be written appears once. */
  async firstWarning(ref: FileRef): Promise<boolean> {
    const before = [...this.warned];
    this.warned.push(ref); // at once, so that a second call running beside this one finds it
    return (await this.find(before, ref)) === undefined;
  }

  private store(next: StoredChoices, write: () => Promise<void>): Promise<void> {
    this.changed = true;
    this.stored = next;
    this.pending = this.pending.then(write, write);
    return this.pending;
  }

  private async find(refs: readonly FileRef[], ref: FileRef): Promise<FileRef | undefined> {
    for (const candidate of refs) {
      if (candidate.id === ref.id || (await this.injector.get(FILE_ACCESS).isSame(candidate, ref))) {
        return candidate;
      }
    }
    return undefined;
  }
}
