import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { BarTints } from './bar-tints';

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
});
