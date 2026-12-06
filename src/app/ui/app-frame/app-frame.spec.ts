import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatToolbarHarness } from '@angular/material/toolbar/testing';

import { AppFrame } from './app-frame';

@Component({
  imports: [AppFrame],
  template: `
    <app-frame [bottom]="bottom()">
      <span appFrameTop>top</span>
      <span class="content">content</span>
      <span appFrameBottom>bottom</span>
    </app-frame>
  `,
})
class Host {
  readonly bottom = signal(true);
}

describe('AppFrame', () => {
  it('UIX-047 two single-row toolbars take the bar contents; the rest lies between them, and a bar can be hidden', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const bars = await TestbedHarnessEnvironment.loader(fixture).getAllHarnesses(MatToolbarHarness);
    expect(await Promise.all(bars.map((bar) => bar.hasMultipleRows()))).toEqual([false, false]);
    expect(await Promise.all(bars.map(async (bar) => (await bar.host()).text()))).toEqual(['top', 'bottom']);
    expect(el.querySelector('.middle')!.textContent).toBe('content');
    const footer = el.querySelector<HTMLElement>('[data-area="bottom"]')!;
    expect(footer.hidden).toBe(false);
    fixture.componentInstance.bottom.set(false);
    await fixture.whenStable();
    expect(footer.hidden).toBe(true);
  });
});
