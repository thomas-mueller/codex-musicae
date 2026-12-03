import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { candidateOpacity } from '../../core';
import type { CandidateFading, SystemInfo } from '../../core';
import { SettingsRegistry } from '../../state/settings-registry';
import { MarkDisplayStore } from '../../state/mark-display.store';
import { MarkLayer } from './mark-layer';

const COUNT = 15;
const SYSTEMS: SystemInfo[] = Array.from({ length: COUNT }, (_, i) => ({
  index: i + 1,
  pageIndex: 0,
  box: { x: 0, y: i * 50, width: 500, height: 40 },
}));

describe('MarkLayer candidates', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] }));

  /** The jump starts at system 1; the strength of every candidate by system number. */
  async function mount() {
    TestBed.inject(MarkDisplayStore);
    const fixture = TestBed.createComponent(MarkLayer);
    fixture.componentRef.setInput('systems', SYSTEMS);
    fixture.componentRef.setInput('scale', 1);
    fixture.componentRef.setInput('ends', ['left']);
    fixture.componentRef.setInput('pageIndex', 0);
    fixture.componentRef.setInput('pageSystemCounts', [COUNT]);
    fixture.componentRef.setInput('pending', { from: { pageIndex: 0, system: 1 } });
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const strengths = () =>
      new Map(Array.from(root.querySelectorAll<HTMLElement>('[data-testid="mark-zone"]'), (z) => [Number(z.dataset['system']), Number(z.style.opacity)]));
    const choose = async (fading: CandidateFading) => {
      await TestBed.inject(SettingsRegistry).entries().find((s) => s.definition.id === 'candidateFading')!.set(fading);
      await fixture.whenStable();
    };
    return { strengths, choose };
  }

  it('MRK-025 the candidates fade with their distance as the setting says', async () => {
    const { strengths, choose } = await mount();
    for (const fading of ['linear', 'exponential', 'constant'] as const) {
      await choose(fading);
      for (const system of [1, 3, COUNT]) {
        expect(strengths().get(system), `${fading} ${system}`).toBeCloseTo(candidateOpacity(fading, system - 1, TUNABLES.marks.candidate), 4);
      }
    }
  });
});
