import { TUNABLES } from '../../../config/tunables';
import type { FeatureFlags } from '../../ports/feature-flags';
import type { Preferences } from '../../ports/preferences';

const SWITCH_BY_PREFIX: Readonly<Record<string, string>> = TUNABLES.persistence.switchByKeyPrefix;
/** The switch that guards a preference key (EDN-005): the longest matching prefix in the tunables, else the settings switch. */
export function switchForKey(key: string): keyof FeatureFlags {
  const prefix = Object.keys(SWITCH_BY_PREFIX).find((name) => key === name || key.startsWith(`${name}.`));
  return (prefix === undefined ? TUNABLES.persistence.defaultKeySwitch : SWITCH_BY_PREFIX[prefix]) as keyof FeatureFlags;
}

/**
 * EDN-005, EDN-008: wraps the preferences store; every key whose switch is off is neither read nor written, so a free build
 * persists no app state, the keys of the first-run hints excepted (their own switch is on in every edition). With the switch on the call goes straight to the
 * inner store (paid keeps the V1 behavior).
 */
export class FeaturePreferences implements Preferences {
  constructor(
    private readonly inner: Preferences,
    private readonly flags: FeatureFlags,
  ) {}

  private stored(key: string): boolean {
    return this.flags[switchForKey(key)] === true;
  }

  get<T>(key: string): Promise<T | undefined> {
    return this.stored(key) ? this.inner.get<T>(key) : Promise.resolve(undefined);
  }

  set<T>(key: string, value: T): Promise<void> {
    return this.stored(key) ? this.inner.set(key, value) : Promise.resolve();
  }

  remove(key: string): Promise<void> {
    return this.stored(key) ? this.inner.remove(key) : Promise.resolve();
  }
}

/**
 * EDN-014, EDN-008: the preferences of a build: the platform store behind the switch-aware wrapper. A build without any
 * persistence switch still stores the keys of the first-run hints, whose switch is on everywhere, and nothing else (DEC-241).
 */
export function createPreferences(flags: FeatureFlags, makeStore: () => Preferences): Preferences {
  return new FeaturePreferences(makeStore(), flags);
}
