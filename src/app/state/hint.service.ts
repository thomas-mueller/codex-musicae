import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { HINT_IDS, hintsFor, isPageMode, planHints, readHintStartup } from '../core';
import type { HintFacts, HintId } from '../core';
import { APP_VERSION } from '../ports/app-version';
import { FEATURE_FLAGS } from '../ports/feature-flags';
import { PREFERENCES } from '../ports/preferences';
import { CLOCK } from './clock';
import { SessionStore } from './session.store';
import { SettingsRegistry } from './settings-registry';
import { UiStore } from './ui.store';

/**
 * The first-run hints (HNT-001…HNT-010): shows one hint at a time. While "Show hints" is on at the start of the app, that start
 * shows all of them, whatever was seen before; once the user has seen every hint in one session, or cancels them, the switch
 * goes off. A new app version switches it on again. Switching it on during a session takes effect at the next start;
 * switching it off stops the hints at once (HNT-004, HNT-005). The switch and the app version it was last on for are the
 * only things free and web keep between starts (DEC-241). Created by the shell, so the setting exists before the settings are
 * shown or reset.
 */
@Injectable({ providedIn: 'root' })
export class HintService {
  private readonly preferences = inject(PREFERENCES);
  private readonly version = inject(APP_VERSION);
  private readonly session = inject(SessionStore);
  private readonly ui = inject(UiStore);
  private readonly clock = inject(CLOCK);
  /** DEC-241: the switch of the whole feature; on in every edition. */
  private readonly available = inject(FEATURE_FLAGS).firstRunHints;
  /** HNT-004 */
  private readonly registry = inject(SettingsRegistry);
  private readonly setting = this.registry.register({
    id: 'showHints',
    group: 'general',
    labelKey: 'settings.hints.label',
    persist: true,
    feature: 'firstRunHints',
    type: 'boolean',
    defaultValue: true,
  });
  private readonly enabled = this.setting.value;
  /** What was shown in this session; null until the stored version is read, nothing is shown before. */
  private readonly shown = signal<readonly HintId[] | null>(null);
  private loaded: Promise<void>;
  /** HNT-004: the switch is on by the app, so it goes off by itself once every hint was seen; false once the user switched it on. */
  private auto = true;
  private previouslyEnabled = false;
  /** A reset is about to switch the setting on. */
  private resetting = false;
  /** The switch as it was at the start: a later change on switches nothing on before the next start. */
  private readonly onAtStart = signal(false);
  private writes: Promise<void> = Promise.resolve();

  private readonly narrow = computed(() => this.ui.sizeClass() === 'compact');
  /** HNT-011: the hints of the layout in use. */
  readonly applicable = computed(() => hintsFor(this.narrow()));
  private readonly facts = computed<HintFacts>(() => {
    const document = this.session.activeDocument();
    const ready = document?.status() === 'ready';
    const progress = ready ? document.detectionProgress() : null;
    return {
      fileOpen: this.session.tabs().length > 0,
      detecting: progress !== null && progress.total > 0 && progress.done < progress.total,
      systemsShown: ready && document.detectionComplete() && document.systems().length > 0,
      mode: this.ui.workMode(),
      narrow: this.narrow(),
      hasJump: ready && document.systemMarks().jumps.length > 0,
      hasBreak: ready && document.systemMarks().breaks.length > 0,
    };
  });
  private readonly plan = computed(() => {
    const shown = this.shown();
    return shown === null ? null : planHints(this.facts(), shown, this.available && this.enabled() && this.onAtStart());
  });

  /** The hint to show now, or null. None shows over the settings, and its time starts only when they are left. */
  readonly current = computed<HintId | null>(() => (isPageMode(this.ui.mode()) ? null : (this.plan()?.current ?? null)));

  constructor() {
    // UIX-023: created at the app start (by the hint host), so it exists at the time of a reset.
    this.registry.registerReset(() => this.reset());
    this.loaded = Promise.all([this.preferences.get<unknown>(TUNABLES.persistence.hintsKey), this.setting.ready]).then(async ([stored]) => {
      const startup = readHintStartup(stored, this.version);
      // HNT-005: a new app version switches the hints on again.
      if (startup.versionChanged) {
        await this.setting.set(true);
      }
      this.auto = startup.auto;
      if (stored === undefined || startup.versionChanged) {
        this.writeMemory();
      }
      this.previouslyEnabled = untracked(this.enabled);
      this.onAtStart.set(this.previouslyEnabled);
      this.shown.set([]);
    });
    // HNT-004: a switch the user turns on stays on; the app's own stays on only until every hint was seen.
    effect(() => {
      const enabled = this.enabled();
      if (this.shown() === null) {
        return;
      }
      untracked(() => {
        if (enabled && !this.previouslyEnabled) {
          // a reset switches it on too; that is not the user's own choice
          if (this.resetting) {
            this.resetting = false;
          } else {
            this.auto = false;
            this.writeMemory();
          }
        }
        this.previouslyEnabled = enabled;
      });
    });
    // HNT-004: once all were seen the switch goes off.
    effect(() => {
      // only a session that started with the hints on counts: switched on later, the switch stays on for the next start
      if (this.auto && this.onAtStart() && this.enabled() && this.applicable().every((id) => this.shown()?.includes(id))) {
        untracked(() => void this.setting.set(false));
      }
    });
    // HNT-010: a step that is taken counts as shown.
    effect(() => {
      const taken = this.plan()?.taken ?? [];
      if (taken.length > 0) {
        untracked(() => this.markShown(taken));
      }
    });
    // HNT-006: a bubble closes by itself
    effect((onCleanup) => {
      const current = this.current();
      if (current !== null) {
        onCleanup(this.clock.schedule(TUNABLES.hints.autoHideMs, () => this.dismiss()));
      }
    });
  }

  /** HNT-006: closes the hint that is shown; it counts as shown. */
  dismiss(): void {
    const current = untracked(this.current);
    if (current !== null) {
      this.markShown([current]);
    }
  }

  /** HNT-009: the user cancels the hints of this version. */
  dismissAll(): void {
    this.markShown(HINT_IDS);
  }

  /** UIX-023: forgets the version memory and what was shown; the registry switches the hints on again. */
  async reset(): Promise<void> {
    this.resetting = !this.previouslyEnabled;
    await this.loaded;
    this.shown.set([]);
    this.auto = true;
    await this.write(() => this.preferences.remove(TUNABLES.persistence.hintsKey));
  }

  private writeMemory(): void {
    const memory = { version: this.version, auto: this.auto };
    void this.write(() => this.preferences.set(TUNABLES.persistence.hintsKey, memory));
  }

  private markShown(ids: readonly HintId[]): void {
    const shown = this.shown();
    if (shown === null || ids.every((id) => shown.includes(id))) {
      return;
    }
    this.shown.set(HINT_IDS.filter((id) => shown.includes(id) || ids.includes(id)));
  }

  private write(task: () => Promise<void>): Promise<void> {
    this.writes = this.writes.then(task, task);
    return this.writes;
  }
}
