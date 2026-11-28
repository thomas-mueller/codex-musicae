import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import type { SystemInfo } from '../../core';

/**
 * ORG-026: a transparent area over every music system of one page, with soft fading edges. The edge is a shadow of the same
 * color around the box, spread by half its blur, so that the area is still full at the box and fades away outside it.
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
        [style.box-shadow]="shadow()"
      ></div>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .area { position: absolute; background: var(--cm-system-fill); opacity: var(--cm-system-fill-opacity); pointer-events: none; }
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
    }));
  });
  protected readonly shadow = computed(() => {
    const feather = TUNABLES.colors.systemFill.featherPt * this.scale();
    return `0 0 ${feather}px ${feather / 2}px var(--cm-system-fill)`;
  });
}
