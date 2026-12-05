import { ChangeDetectionStrategy, Component, DOCUMENT, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { Popover } from './popover';

@Component({
  imports: [Popover],
  template: `
    <span #anchor></span>
    <app-popover [origin]="anchor" [backdrop]="backdrop()" [open]="open()" testId="panel" (dismissed)="dismissals = dismissals + 1">
      <ng-template><button type="button">entry</button></ng-template>
    </app-popover>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly open = signal(false);
  readonly backdrop = signal(true);
  dismissals = 0;
}

describe('Popover', () => {
  async function setup(backdrop: boolean) {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    host.backdrop.set(backdrop);
    host.open.set(true);
    await fixture.whenStable();
    const body = TestBed.inject(DOCUMENT).body;
    return { host, body, stable: () => fixture.whenStable() };
  }

  it('UIX-050 it takes no focus, leaves Escape to the app and reports a press on its backdrop', async () => {
    const { host, body, stable } = await setup(true);
    const panel = body.querySelector('[data-testid="panel"]')!;
    expect(panel.hasAttribute('data-popup')).toBe(true);
    expect(panel.contains(body.ownerDocument.activeElement)).toBe(false);
    body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    await stable();
    expect(body.querySelector('[data-testid="panel"]')).not.toBeNull();
    body.querySelector<HTMLElement>('.cdk-overlay-transparent-backdrop')!.click();
    expect(host.dismissals).toBe(1);
  });

  it('UIX-050 without a backdrop the page stays in use', async () => {
    const { body } = await setup(false);
    expect(body.querySelector('[data-testid="panel"]')).not.toBeNull();
    expect(body.querySelector('.cdk-overlay-backdrop')).toBeNull();
  });
});
