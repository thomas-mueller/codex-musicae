import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { hexToHsl, hslToHex, HUE_MAX, PERCENT_MAX, readableOn } from '../../core';
import type { Hsl } from '../../core';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/** The hues of the rainbow track: red, yellow, green, cyan, blue, magenta and red again. */
const RAINBOW_STEPS = 6;
const HUE_STOPS = Array.from({ length: RAINBOW_STEPS + 1 }, (_, step) => (step * HUE_MAX) / RAINBOW_STEPS);
const MIDDLE = PERCENT_MAX / 2;

/**
 * Changes one color of the palette with two sliders: the color and how dark or light it is. The color is shown while a
 * slider moves and applied when it is let go. ANN-020
 */
@Component({
  selector: 'app-color-chooser',
  imports: [LabelDirective, MatIcon, MatIconButton, TranslocoPipe],
  template: `
    <span class="sample" [style.background]="hex()">
      <button matIconButton class="done" [style.color]="check()" appLabel="confirm" (click)="done.emit()"><mat-icon svgIcon="confirm" /></button>
    </span>
    <input #hue type="range" class="hue" min="0" [max]="hueMax" [value]="hsl().h" [attr.aria-label]="'a11y.hue' | transloco" [style.--cm-track]="hueTrack" (input)="setHue(hue.valueAsNumber)" (change)="apply()" />
    <input #light type="range" class="lightness" min="0" [max]="lightnessMax" [value]="hsl().l" [attr.aria-label]="'a11y.lightness' | transloco" [style.--cm-track]="lightnessTrack()" (input)="setLightness(light.valueAsNumber)" (change)="apply()" />
  `,
  styles: `
    /* the size of the palette menu: three columns wide, three rows of touch targets */
    :host { display: flex; flex-direction: column; gap: var(--cm-dialog-gap); width: calc(3 * var(--cm-touch-target) + 2 * var(--cm-dialog-gap)); }
    .sample {
      display: flex;
      justify-content: center;
      height: var(--cm-touch-target);
      border-radius: var(--cm-popup-radius);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, currentcolor 25%, transparent); /* white shows on the popup */
    }
    input { appearance: none; width: 100%; height: var(--cm-touch-target); margin: 0; background: transparent; cursor: pointer; }
    input::-webkit-slider-runnable-track { height: calc(var(--cm-touch-target) / 3); border-radius: 999px; background: var(--cm-track); }
    input::-moz-range-track { height: calc(var(--cm-touch-target) / 3); border-radius: 999px; background: var(--cm-track); }
    input::-webkit-slider-thumb {
      appearance: none;
      width: calc(var(--cm-touch-target) / 2);
      height: calc(var(--cm-touch-target) / 2);
      margin-top: calc(var(--cm-touch-target) / -12);
      border: 3px solid var(--cm-cursor-ring-light);
      border-radius: 50%;
      background: transparent;
      box-shadow: 0 0 0 1px var(--cm-cursor-ring-dark);
    }
    input::-moz-range-thumb {
      box-sizing: border-box;
      width: calc(var(--cm-touch-target) / 2);
      height: calc(var(--cm-touch-target) / 2);
      border: 3px solid var(--cm-cursor-ring-light);
      border-radius: 50%;
      background: transparent;
      box-shadow: 0 0 0 1px var(--cm-cursor-ring-dark);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ColorChooser {
  /** The color that is being changed. */
  readonly color = input.required<string>();
  /** The new color, when a slider is let go. */
  readonly picked = output<string>();
  readonly done = output<void>();
  protected readonly hueMax = HUE_MAX;
  protected readonly lightnessMax = PERCENT_MAX;
  /** Kept as sliders show it: a color that went through gray, black or white would lose its hue. */
  protected readonly hsl = linkedSignal<Hsl, Hsl>({
    source: () => hexToHsl(this.color()),
    computation: (source, previous) => (previous !== undefined && hslToHex(previous.value) === this.color() ? previous.value : source),
  });
  /** The color itself until a slider has moved: whole-number sliders cannot say every color exactly. */
  protected readonly hex = linkedSignal(() => this.color());
  protected readonly check = computed(() => readableOn(this.hex(), TUNABLES.colors.chooserCheck.dark, TUNABLES.colors.chooserCheck.light));
  protected readonly hueTrack = gradient(HUE_STOPS.map((h) => hslToHex({ h, s: TUNABLES.colors.chooser.saturation, l: MIDDLE })));
  protected readonly lightnessTrack = computed(() => {
    const { h, s } = this.hsl();
    return gradient([hslToHex({ h, s, l: 0 }), hslToHex({ h, s, l: MIDDLE }), hslToHex({ h, s, l: PERCENT_MAX })]);
  });

  /** A hue gets a visible saturation and lightness, also for an entry that was black, white or gray. */
  protected setHue(h: number): void {
    const { saturation, hueLightnessMin, hueLightnessMax } = TUNABLES.colors.chooser;
    this.show({ h, s: saturation, l: Math.max(hueLightnessMin, Math.min(hueLightnessMax, this.hsl().l)) });
  }

  protected setLightness(l: number): void {
    this.show({ ...this.hsl(), l });
  }

  protected apply(): void {
    if (this.hex() !== this.color()) {
      this.picked.emit(this.hex());
    }
  }

  private show(next: Hsl): void {
    this.hsl.set(next);
    this.hex.set(hslToHex(next));
  }
}

function gradient(colors: readonly string[]): string {
  return `linear-gradient(to right, ${colors.join(', ')})`;
}
