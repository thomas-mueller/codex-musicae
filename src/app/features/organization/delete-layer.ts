import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { TranslocoPipe } from '@jsverse/transloco';

import { rectArea } from '../../core';
import type { SystemInfo } from '../../core';

/** ORG-039: with the delete tool every system of a page is a target; where boxes overlap the smallest one is on top. */
@Component({
  selector: 'app-delete-layer',
  imports: [TranslocoPipe],
  template: `
    @for (target of targets(); track target.system) {
      <button
        type="button"
        class="target"
        data-tool-layer
        data-testid="delete-target"
        [attr.data-system]="target.system"
        [attr.aria-label]="'a11y.deleteSystem' | transloco"
        [style.left.px]="target.box.x * scale()"
        [style.top.px]="target.box.y * scale()"
        [style.width.px]="target.box.width * scale()"
        [style.height.px]="target.box.height * scale()"
        (click)="remove.emit(target.system)"
      ></button>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .target { position: absolute; box-sizing: border-box; padding: 0; background: transparent; border: 1px dashed var(--cm-accent); pointer-events: auto; cursor: pointer; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeleteLayer {
  /** The systems of one page in reading order. */
  readonly systems = input.required<readonly SystemInfo[]>();
  readonly scale = input.required<number>();
  /** The 1-based number on its page of the system to delete. */
  readonly remove = output<number>();

  protected readonly targets = computed(() =>
    this.systems()
      .map(({ box }, i) => ({ system: i + 1, box }))
      .sort((a, b) => rectArea(b.box) - rectArea(a.box)),
  );
}
