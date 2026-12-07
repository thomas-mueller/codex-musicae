import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { candidateOpacity } from '../../core';
import type { SystemInfo } from '../../core';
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
    return { strengths };
  }

  it('MRK-025 the candidates fade with their distance as the tunable says', async () => {
    const { strengths } = await mount();
    for (const system of [1, 3, COUNT]) {
      expect(strengths().get(system), `${system}`).toBeCloseTo(candidateOpacity(TUNABLES.marks.candidate.fading, system - 1, TUNABLES.marks.candidate), 4);
    }
  });
});
