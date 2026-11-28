import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { BarTints } from './bar-tints';
import { BarsLayer } from './bars-layer';

const BARS = [{ junction: 1, pageIndex: 0, y: 100, height: 40 }];
const PROVISIONAL = [{ junction: -1, pageIndex: 0, y: 300, height: 0, provisional: true }];

describe('bar tints', () => {
  it('ORG-027 DET-021 tint every bar of finished and of waiting pages, a thin one at least minHeightPx high', async () => {
    const fixture = TestBed.createComponent(BarTints);
    fixture.componentRef.setInput('scale', 2);
    fixture.componentRef.setInput('bars', BARS);
    fixture.componentRef.setInput('provisionalBars', PROVISIONAL);
    await fixture.whenStable();
    const tints = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.tint'));
    expect(tints.map((tint) => [parseFloat(tint.style.top), parseFloat(tint.style.height)])).toEqual([
      [200, 80],
      [600, TUNABLES.colors.orgBar.minHeightPx],
    ]);
    expect(tints.map((tint) => tint.classList.contains('provisional'))).toEqual([false, true]);
  });

  it('ORG-027 the bars themselves keep their marks and can be tapped, and a selection is still marked', async () => {
    const fixture = TestBed.createComponent(BarsLayer);
    fixture.componentRef.setInput('scale', 1);
    fixture.componentRef.setInput('bars', BARS);
    fixture.componentRef.setInput('rows', new Map([[1, { hasBreak: true, hasStop: true }]]));
    const taps: number[] = [];
    fixture.componentInstance.barTap.subscribe((junction) => taps.push(junction));
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const bar = root.querySelector<HTMLElement>('[data-testid="org-bar"]')!;
    expect(root.querySelector('[data-testid="org-bar-break-line"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="org-bar-stop-icon"]')).not.toBeNull();
    bar.click();
    expect(taps).toEqual([1]);
    fixture.componentRef.setInput('selectedJunction', 1);
    await fixture.whenStable();
    expect(bar.classList.contains('selected')).toBe(true);
  });
});
