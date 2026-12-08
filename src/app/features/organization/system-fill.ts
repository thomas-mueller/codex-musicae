import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { SystemInfo } from '../../core';
import { systemColor } from './system-color';

/**
 * ORG-026: an area over every music system of one page, exactly its detected box, in the colors of the slide highlight,
 * alternating by system. The blend layer around it multiplies it onto the page.
 */
@Component({
  selector: 'app-system-fill',
  template: `
    @for (area of areas(); track area.index) {
      <div
        class="area"
        data-testid="system-fill"
        [attr.data-system]="area.index"
        [style.left.px]="area.left"
        [style.top.px]="area.top"
        [style.width.px]="area.width"
        [style.height.px]="area.height"
        [style.background]="area.color"
      ></div>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .area { position: absolute; opacity: var(--cm-slide-highlight-opacity); pointer-events: none; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SystemFill {
  readonly systems = input<readonly SystemInfo[]>([]);
  readonly scale = input.required<number>();

  protected readonly areas = computed(() => {
    const scale = this.scale();
    return this.systems().map(({ index, box }) => ({
      index,
      left: box.x * scale,
      top: box.y * scale,
      width: box.width * scale,
      height: box.height * scale,
      color: systemColor(index).fill,
    }));
  });
}
