import { ChangeDetectionStrategy, Component, DOCUMENT, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { Popover } from './popover';

@Component({
  imports: [Popover],
  template: `
    <span #anchor></span>
    <app-popover [origin]="anchor" [backdrop]="backdrop()" [side]="side()" [anchor]="edge()" [open]="open()" testId="panel" (dismissed)="dismissals = dismissals + 1">
      <ng-template><button type="button">entry</button></ng-template>
    </app-popover>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly open = signal(false);
  readonly backdrop = signal(true);
  readonly side = signal<'above' | 'below' | 'after' | 'before'>('below');
  readonly edge = signal<'top' | 'bottom'>('top');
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

  it('UIX-056 it takes no focus, leaves Escape to the app and reports a press on its backdrop', async () => {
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

  it.each(['above', 'below', 'after', 'before'] as const)('HNT-007 the pane of a panel %s its control says so, for the triangle of a hint', async (side) => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.side.set(side);
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();
    const pane = TestBed.inject(DOCUMENT).body.querySelector('.cm-popover-pane')!;
    expect(pane.classList).toContain(`cm-popover-to-${side}`);
    expect([...pane.classList].some((name) => name.startsWith('cm-popover-at-'))).toBe(true);
  });

  it.each([['top', 'after'], ['bottom', 'after'], ['top', 'before'], ['bottom', 'before']] as const)(
    'ANN-057 beside a strip the panel lines up with the %s of its control first, %s it, so that a panel that grows upward keeps its first row',
    async (anchor, side) => {
      const fixture = TestBed.createComponent(Host);
      fixture.componentInstance.side.set(side);
      fixture.componentInstance.edge.set(anchor);
      fixture.componentInstance.open.set(true);
      await fixture.whenStable();
      expect(TestBed.inject(DOCUMENT).body.querySelector('.cm-popover-pane')!.classList).toContain(`cm-popover-at-${anchor}`);
    },
  );

  it('UIX-056 without a backdrop the page stays in use', async () => {
    const { body } = await setup(false);
    expect(body.querySelector('[data-testid="panel"]')).not.toBeNull();
    expect(body.querySelector('.cdk-overlay-backdrop')).toBeNull();
  });
});
