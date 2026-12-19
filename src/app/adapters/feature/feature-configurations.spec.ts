import { TUNABLES } from '../../../config/tunables';
import { FEATURES as WEB } from '../../../config/features.web';
import { FEATURES as NATIVE } from '../../../config/features.native';
import { resolveFeatures, type Edition } from '../../../config/edition';
import type { FeatureFlags } from '../../ports/feature-flags';
import { memoryPreferences } from '../../state/testing/fake-ports';
import { createPreferences, switchForKey } from './feature-preferences';

// TST-020, R-22j/k: every key the app persists is written in the paid configuration and in no free one, except the keys of the first-run hints (DEC-241).
const PERSISTED_KEYS = [
  ...Object.keys(TUNABLES.persistence.switchByKeyPrefix),
  TUNABLES.persistence.sessionKey,
  TUNABLES.persistence.overwriteKey,
  TUNABLES.persistence.crossFileCloseKey,
  TUNABLES.persistence.hintsKey,
  'tool.pen', // a setting: every other key falls to the settings switch
];

const CONFIGURATIONS: ReadonlyArray<[string, Readonly<Record<string, boolean>>, Edition]> = [
  ['free web', WEB, 'free'],
  ['free native', NATIVE, 'free'],
  ['paid native', NATIVE, 'paid'],
];

describe('persistence in the free and the paid configuration', () => {
  it.each(CONFIGURATIONS)('TST-020 EDN-005 %s: a key is stored exactly when its switch is on', async (_name, features, edition) => {
    const flags = resolveFeatures(features, edition) as unknown as FeatureFlags;
    for (const key of PERSISTED_KEYS) {
      const store = memoryPreferences();
      await createPreferences(flags, () => store).set(key, 'value');
      const stored = store.data.has(key);
      expect(stored, `${key} (${switchForKey(key)}) in ${edition}`).toBe(flags[switchForKey(key)]);
      if (edition === 'free') {
        expect(stored, `${key} in a free configuration`).toBe(switchForKey(key) === 'firstRunHints');
      } else {
        expect(stored, `${key} in the paid configuration`).toBe(true);
      }
    }
  });

  it('TST-020 EDN-005 every switch that guards a stored key exists in both feature files, so no configuration can lack one', () => {
    const guards = new Set([...PERSISTED_KEYS.map((key) => switchForKey(key)), TUNABLES.persistence.defaultKeySwitch]);
    for (const name of guards) {
      expect(Object.keys(WEB), name).toContain(name);
      expect(Object.keys(NATIVE), name).toContain(name);
    }
  });
});
