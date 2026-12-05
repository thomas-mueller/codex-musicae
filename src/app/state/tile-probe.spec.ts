// @vitest-environment node
import { TileProbe } from './tile-probe';
import type { TileLayerReport } from './tile-probe';

describe('TileProbe', () => {
  it('TST-017 reads the registered layers that have something to report, until they leave', () => {
    const probe = new TileProbe();
    const report = { kind: 'page' } as TileLayerReport;
    const leave = probe.register(() => report);
    probe.register(() => null);
    expect(probe.read()).toEqual([report]);
    leave();
    expect(probe.read()).toEqual([]);
  });
});
