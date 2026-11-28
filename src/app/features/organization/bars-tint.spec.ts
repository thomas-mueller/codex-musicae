import { TestBed } from '@angular/core/testing';

import { BarsLayer } from './bars-layer';

async function mount(tinted: boolean | undefined, selectedJunction: number | null = null) {
  const fixture = TestBed.createComponent(BarsLayer);
  fixture.componentRef.setInput('scale', 1);
  fixture.componentRef.setInput('bars', [{ junction: 1, pageIndex: 0, y: 100, height: 40 }]);
  fixture.componentRef.setInput('provisionalBars', [{ junction: -1, pageIndex: 0, y: 300, height: 40, provisional: true }]);
  fixture.componentRef.setInput('rows', new Map([[1, { hasBreak: true, hasStop: true }]]));
  fixture.componentRef.setInput('selectedJunction', selectedJunction);
  if (tinted !== undefined) {
    fixture.componentRef.setInput('tinted', tinted);
  }
  const taps: number[] = [];
  fixture.componentInstance.barTap.subscribe((junction) => taps.push(junction));
  await fixture.whenStable();
  const root: HTMLElement = fixture.nativeElement;
  return { root, taps, bar: root.querySelector<HTMLElement>('[data-testid="org-bar"]')!, provisional: root.querySelector('[data-testid="org-bar-provisional"]')! };
}

describe('BarsLayer without the highlight', () => {
  it('ORG-027 the bars are tinted unless told otherwise', async () => {
    const { bar, provisional } = await mount(undefined);
    expect(bar.classList.contains('plain')).toBe(false);
    expect(provisional.classList.contains('plain')).toBe(false);
  });

  it('ORG-027 without it no bar has a tint, while the marks on the bar stay and the bar can still be tapped', async () => {
    const { root, bar, provisional, taps } = await mount(false);
    expect(bar.classList.contains('plain')).toBe(true);
    expect(provisional.classList.contains('plain')).toBe(true);
    expect(root.querySelector('[data-testid="org-bar-break-line"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="org-bar-stop-icon"]')).not.toBeNull();
    bar.click();
    expect(taps).toEqual([1]);
  });

  it('ORG-027 a selected bar is still marked as selected', async () => {
    const { bar } = await mount(false, 1);
    expect(bar.classList.contains('selected')).toBe(true);
  });
});
