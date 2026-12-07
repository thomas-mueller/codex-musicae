import { computed, Directive, effect, ElementRef, inject, Injectable, input, signal } from '@angular/core';
import type { Signal } from '@angular/core';

/** The controls that carry a hint anchor, by anchor id. A control that is not on the screen is not in the list. HNT-001 */
@Injectable({ providedIn: 'root' })
export class HintAnchors {
  private readonly anchors = signal<readonly { readonly id: string; readonly element: HTMLElement }[]>([]);

  add(id: string, element: HTMLElement): () => void {
    this.anchors.update((list) => [...list, { id, element }]);
    return () => this.anchors.update((list) => list.filter((anchor) => anchor.element !== element || anchor.id !== id));
  }

  /** The first element of this anchor that is part of the page. */
  elementOf(id: Signal<string | null>): Signal<HTMLElement | null> {
    return computed(() => this.anchors().find((anchor) => anchor.id === id() && anchor.element.isConnected)?.element ?? null);
  }
}

/** Marks the control or area that first-run hints explain, by hint id or several; `null` marks nothing. HNT-001 */
@Directive({ selector: '[appHintAnchor]' })
export class HintAnchorDirective {
  readonly appHintAnchor = input.required<string | readonly string[] | null>();

  private readonly anchors = inject(HintAnchors);

  constructor() {
    const anchors = this.anchors;
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    effect((onCleanup) => {
      const ids = [this.appHintAnchor() ?? []].flat();
      const removals = ids.map((id) => anchors.add(id, element));
      onCleanup(() => removals.forEach((remove) => remove()));
    });
  }
}
