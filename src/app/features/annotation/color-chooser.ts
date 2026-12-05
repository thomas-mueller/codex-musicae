import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { hexToHsl, hslToHex, HUE_MAX, PERCENT_MAX, readableOn } from '../../core';
import type { Hsl } from '../../core';
import { MatIconButton } from '@angular/material/button';
import { MatSlider, MatSliderThumb } from '@angular/material/slider';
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
  imports: [LabelDirective, MatIcon, MatIconButton, MatSlider, MatSliderThumb, TranslocoPipe],
  template: `
    <span class="sample" [style.background]="hex()">
      <button matIconButton class="done" [style.color]="check()" appLabel="confirm" (click)="done.emit()"><mat-icon svgIcon="confirm" /></button>
    </span>
    <mat-slider class="hue cm-over-track" min="0" [max]="hueMax" [style.--cm-track]="hueTrack">
      <input #hue matSliderThumb [value]="hsl().h" [attr.aria-label]="'a11y.hue' | transloco" (input)="setHue(hue.valueAsNumber)" (change)="apply()" />
    </mat-slider>
    <mat-slider class="lightness cm-over-track" min="0" [max]="lightnessMax" [style.--cm-track]="lightnessTrack()">
      <input #light matSliderThumb [value]="hsl().l" [attr.aria-label]="'a11y.lightness' | transloco" (input)="setLightness(light.valueAsNumber)" (change)="apply()" />
    </mat-slider>
  `,
  styles: `
    /* as wide as the palette whose place it takes */
    :host { display: flex; flex-direction: column; gap: var(--cm-dialog-gap); width: calc(3 * var(--cm-toggle-cell) + 2 * var(--cm-dialog-gap)); }
    .sample {
      display: flex;
      justify-content: center;
      height: var(--cm-touch-target);
      border-radius: var(--cm-popup-radius);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, currentcolor 25%, transparent); /* white shows on the popup */
    }
    /* the colors a slider chooses from lie behind it, in place of its own track */
    mat-slider::before {
      content: '';
      position: absolute;
      inset: calc(50% - var(--cm-touch-target) / 6) 0;
      border-radius: var(--cm-touch-target);
      background: var(--cm-track);
      pointer-events: none;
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
