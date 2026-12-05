import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconButton } from '@angular/material/button';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { MatTooltipHarness } from '@angular/material/tooltip/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { LongPressDirective } from '../long-press.directive';
import { LabelDirective } from './label.directive';

@Component({
  imports: [LabelDirective, LongPressDirective, MatButtonToggle, MatIconButton],
  template: `
    <button matIconButton appLabel="undo" disabledInteractive [disabled]="disabled()" (click)="clicks = clicks + 1"></button>
    <button matIconButton appLabel="redo" appLongPress (click)="clicks = clicks + 1" (longPress)="longPresses = longPresses + 1"></button>
    <mat-button-toggle appLabel="pen" appLongPress (change)="changes = changes + 1"></mat-button-toggle>
  `,
})
class Host {
  readonly disabled = signal(false);
  clicks = 0;
  longPresses = 0;
  changes = 0;
}

describe('LabelDirective', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestTransloco()] }));
  afterEach(() => vi.useRealTimers());

  async function setup() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const [plain, held, toggle] = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
    return { fixture, host: fixture.componentInstance, plain: plain!, held: held!, toggle: toggle! };
  }

  /** The browser's events of a long press, the click after the release included. */
  function longPress(button: HTMLElement) {
    vi.useFakeTimers();
    button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs);
    vi.useRealTimers();
    button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    button.click();
  }

  it('GEN-010 names the control and gives it its tooltip; a toggle names the button inside', async () => {
    const { fixture, plain, toggle } = await setup();
    expect(plain.getAttribute('aria-label')).toBe(translate('a11y.undo'));
    expect(toggle.getAttribute('aria-label')).toBe(translate('a11y.pen'));
    const tooltip = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatTooltipHarness.with({ selector: 'button' }));
    await tooltip.show();
    expect(await tooltip.getTooltipText()).toBe(translate('tooltip.undo'));
  });

  it('UIX-047 a disabled control that stays focusable does nothing when clicked', async () => {
    const { fixture, host, plain } = await setup();
    host.disabled.set(true);
    await fixture.whenStable();
    expect(plain.getAttribute('aria-disabled')).toBe('true');
    plain.click();
    expect(host.clicks).toBe(0);
    host.disabled.set(false);
    await fixture.whenStable();
    plain.click();
    expect(host.clicks).toBe(1);
  });

  it('UIX-022 the click that ends a long press does not act, on a button and on a toggle', async () => {
    const { host, held, toggle } = await setup();
    longPress(held);
    expect([host.longPresses, host.clicks]).toEqual([1, 0]);
    longPress(toggle);
    expect(host.changes).toBe(0);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    held.click();
    toggle.click();
    expect([host.clicks, host.changes]).toEqual([1, 1]);
  });
});
