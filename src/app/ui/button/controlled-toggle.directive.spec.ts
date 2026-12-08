import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';

import { ControlledToggleDirective } from './controlled-toggle.directive';

@Component({
  imports: [ControlledToggleDirective, MatButtonToggle, MatButtonToggleGroup],
  template: `
    <mat-button-toggle-group multiple>
      @for (name of names; track name) {
        <mat-button-toggle [value]="name" [appPressed]="chosen() === name" (appToggle)="asked.push(name)"></mat-button-toggle>
      }
    </mat-button-toggle-group>
  `,
})
class Host {
  readonly names = ['one', 'two'];
  readonly chosen = signal('one');
  readonly asked: string[] = [];
}

describe('ControlledToggleDirective', () => {
  async function setup() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
    const pressed = () => buttons.map((button) => button.getAttribute('aria-pressed'));
    return { fixture, host: fixture.componentInstance, buttons, pressed };
  }

  it('UIX-048 a click only asks; the toggles show what the state says', async () => {
    const { fixture, host, buttons, pressed } = await setup();
    expect(pressed()).toEqual(['true', 'false']);
    buttons[1]!.click();
    await fixture.whenStable();
    expect(host.asked).toEqual(['two']);
    expect(pressed()).toEqual(['true', 'false']);
    host.chosen.set('two');
    await fixture.whenStable();
    expect(pressed()).toEqual(['false', 'true']);
  });

  it('NAV-036 the keys of a pedal change no toggle and stay with the app', async () => {
    const { host, buttons } = await setup();
    for (const [key, keyCode] of [['ArrowLeft', 37], ['ArrowUp', 38], ['ArrowRight', 39], ['ArrowDown', 40]] as const) {
      const event = new KeyboardEvent('keydown', { key, keyCode, bubbles: true, cancelable: true });
      buttons[0]!.dispatchEvent(event);
      expect(event.defaultPrevented, key).toBe(false);
    }
    expect(host.asked).toEqual([]);
  });
});
