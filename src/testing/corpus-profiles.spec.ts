// @vitest-environment node
import { readFileSync } from 'node:fs';

import { TUNABLES } from '../config/tunables';

const profiles = JSON.parse(readFileSync('e2e/corpus/profiles.json', 'utf8')) as Record<string, { default?: boolean; params: Record<string, number> }>;

describe('corpus detection profiles', () => {
  it('DET-032 TST-024 the one default profile runs with the default parameters of the app', () => {
    const defaults = Object.values(profiles).filter((profile) => profile.default === true);
    expect(defaults.map((profile) => profile.params)).toEqual([TUNABLES.detection.defaultParams]);
  });

  it('DET-030 TST-024 every profile gives all five parameters', () => {
    for (const [name, profile] of Object.entries(profiles)) {
      expect(Object.keys(profile.params).sort(), name).toEqual(Object.keys(TUNABLES.detection.defaultParams).sort());
    }
  });
});
