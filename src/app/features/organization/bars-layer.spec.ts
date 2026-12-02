import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import type { Bar } from '../../core';
import type { ProvisionalBar } from '../../state/detection-run';
import { BarsLayer } from './bars-layer';
import { barKey } from './bar-rows';
import type { BarLines } from './bar-rows';

const SCALE = 0.5;

function mount(inputs: {
  bars?: Bar[];
  provisionalBars?: ProvisionalBar[];
  lines?: Map<string, BarLines>;
}) {
  const fixture = TestBed.createComponent(BarsLayer);
  fixture.componentRef.setInput('scale', SCALE);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  return fixture;
}

const bars = (fixture: { nativeElement: HTMLElement }, testId = 'org-bar') =>
  Array.from(fixture.nativeElement.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`));

describe('BarsLayer', () => {
  it('ORG-008 places a bar at y × scale with height × scale', async () => {
    const fixture = mount({ bars: [{ junction: 1, pageIndex: 0, y: 200, height: 60 }] });
    await fixture.whenStable();
    const [bar] = bars(fixture);
    expect(parseFloat(bar!.style.top)).toBeCloseTo(200 * SCALE);
    expect(parseFloat(bar!.style.height)).toBeCloseTo(60 * SCALE);
  });

  it('ORG-008 draws a zero-height bar as a line of orgBar.minHeightPx', async () => {
    const fixture = mount({ bars: [{ junction: 0, pageIndex: 0, y: 0, height: 0 }] });
    await fixture.whenStable();
    expect(parseFloat(bars(fixture)[0]!.style.height)).toBe(TUNABLES.colors.orgBar.minHeightPx);
  });

  it('ORG-009 a page without bars draws nothing', async () => {
    const fixture = mount({});
    await fixture.whenStable();
    expect(bars(fixture)).toHaveLength(0);
    expect(bars(fixture, 'org-bar-provisional')).toHaveLength(0);
  });

  it('DET-021 provisional bars are empty and apart from the finished ones', async () => {
    const fixture = mount({ provisionalBars: [{ junction: -1, pageIndex: 2, y: 10, height: 20, provisional: true }] });
    await fixture.whenStable();
    const [bar] = bars(fixture, 'org-bar-provisional');
    expect(bar!.childElementCount).toBe(0);
    expect(bar!.textContent).toBe('');
    expect(bars(fixture)).toHaveLength(0);
  });

  it('MRK-053 a bar draws the green start, the red stop and the dashed blue break line it is given, others none', async () => {
    const fixture = mount({
      bars: [
        { junction: 2, pageIndex: 0, y: 0, height: 20 },
        { junction: 3, pageIndex: 0, y: 50, height: 20 },
      ],
      lines: new Map([[barKey(2, 0), { start: true, stop: true, break: true }]]),
    });
    await fixture.whenStable();
    const [marked, plain] = bars(fixture);
    for (const kind of ['start', 'stop', 'break']) {
      expect(marked!.querySelector(`[data-testid="org-bar-${kind}-line"]`), kind).not.toBeNull();
    }
    expect(plain!.childElementCount).toBe(0);
  });
});
