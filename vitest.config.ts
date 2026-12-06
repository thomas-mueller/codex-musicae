import { readFileSync } from 'node:fs';

import { defineConfig } from 'vitest/config';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

import { TUNABLES } from './src/config/tunables';

/** A worker is shared only by consecutive files of one environment, so the node specs run as one block (TST-031). */
class ByEnvironment extends BaseSequencer {
  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    const node = (file: TestSpecification) => readFileSync(file.moduleId, 'utf8').startsWith('// @vitest-environment node');
    const sorted = await super.sort(files);
    return [...sorted.filter(node), ...sorted.filter((file) => !node(file))];
  }
}

export default defineConfig({
  test: {
    testTimeout: TUNABLES.testing.unitTestTimeoutMs,
    hookTimeout: TUNABLES.testing.unitTestTimeoutMs,
    sequence: { sequencer: ByEnvironment },
  },
});
