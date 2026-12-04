import {
  afterNextRender, afterRenderEffect, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { TEXT_METRICS } from '../../../config/text-metrics';
import { TUNABLES } from '../../../config/tunables';
import { textBoxSize, textLines, textPlacement } from '../../core';
import type { SlideComposition } from '../../core';
import { TextInput } from '../../input/text-input';
import { DEVICE_INFO } from '../../ports/device-info';
import { TextEditStore } from '../../state/text-edit.store';

/** What a tap does not confirm a text from: the stage (it confirms itself, after telling a tap from a pinch). */
const STAGE = '[appPointerStage]';
/** Room beside the longest line, in text sizes: the screen font is only like the font of the file. */
const SPARE_WIDTH = 2;

/**
 * ANN-040…ANN-042: the input in which a text is written, lying where and as large as the text will be; it sits inside the
 * slide, so zoom and pan apply to it. It is there for as long as the text tool is, so that it can take the focus inside the
 * tap. Escape discards; every press outside the stage confirms. While an on-screen keyboard would cover the text, the slide
 * is moved up.
 */
@Component({
  selector: 'app-text-editor',
  imports: [TranslocoPipe],
  template: `
    <textarea
      #field
      data-text-editor
      data-testid="text-editor"
      tabindex="-1"
      wrap="off"
      spellcheck="false"
      autocomplete="off"
      [class.open]="edit.editing()"
      [attr.aria-label]="'a11y.textInput' | transloco"
      (input)="type()"
      (keydown.escape)="discard($event)"
    ></textarea>
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    textarea {
      position: absolute; top: 0; left: 0; margin: 0; padding: 0; border: 0; overflow: hidden; resize: none; white-space: pre;
      background: transparent; transform-origin: 0 0; opacity: 0; outline: 0;
    }
    textarea.open { opacity: 1; pointer-events: auto; outline: 1px dashed currentColor; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:pointerdown)': 'onOutside($event)' },
})
export class TextEditor {
  /** What the slide shows, and its size on screen in CSS px per slide unit. */
  readonly composition = input.required<SlideComposition | null>();
  readonly scale = input.required<number>();

  protected readonly edit = inject(TextEditStore);
  private readonly textInput = inject(TextInput);
  private readonly device = inject(DEVICE_INFO);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly field = viewChild.required<ElementRef<HTMLTextAreaElement>>('field');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      destroyRef.onDestroy(this.textInput.attach({ composition: () => this.composition(), focus: () => this.focus() }));
      destroyRef.onDestroy(this.device.onVisibleBottomChange(() => this.keepVisible()));
    });
    afterRenderEffect(() => {
      this.edit.session();
      this.scale();
      this.show();
    });
    // the tool was switched off with the input: nothing may stay behind
    destroyRef.onDestroy(() => {
      this.edit.commit();
      this.shift(0);
    });
  }

  protected type(): void {
    const field = this.field().nativeElement;
    const typed = field.value;
    this.edit.type(typed);
    const kept = this.edit.session()?.draft.value ?? typed;
    if (kept !== typed) {
      // characters the font cannot write were left out (LIM-044): the cursor stays behind what was kept
      const cursor = Math.max(0, (field.selectionStart ?? typed.length) - (typed.length - kept.length));
      field.value = kept;
      field.setSelectionRange(cursor, cursor);
    }
  }

  protected discard(event: Event): void {
    event.stopPropagation();
    this.edit.discard();
    this.field().nativeElement.blur();
  }

  protected onOutside(event: Event): void {
    if (this.edit.editing() && event.target instanceof Element && event.target.closest(STAGE) === null) {
      this.edit.commit();
    }
  }

  private focus(): void {
    const field = this.field().nativeElement;
    field.value = this.edit.session()?.draft.value ?? '';
    this.show();
    field.focus({ preventScroll: true });
    field.setSelectionRange(field.value.length, field.value.length);
  }

  /** Puts the input where the text is, in the font, size and color it will have. */
  private show(): void {
    const field = this.field().nativeElement;
    const session = this.edit.session();
    const box = session ? session.doc.pageInfos()[session.draft.pageIndex]?.box : undefined;
    const scale = this.scale();
    if (!session || !box || scale <= 0) {
      if (!session && field.ownerDocument.activeElement === field) {
        field.blur(); // confirmed from outside: the keyboard goes with it
      }
      this.shift(0);
      return;
    }
    const { draft, placement } = session;
    const { origin, right, down } = textPlacement(placement, box, draft);
    const { editorFontPx, fontFamily, lineHeight } = TUNABLES.textNote;
    const k = (draft.sizePt * scale) / editorFontPx;
    const { width } = textBoxSize(draft.value, draft.sizePt, TEXT_METRICS);
    const style = field.style;
    style.fontFamily = fontFamily;
    style.fontSize = `${editorFontPx}px`;
    style.lineHeight = String(lineHeight);
    style.color = draft.color;
    style.width = `${(width / draft.sizePt + SPARE_WIDTH) * editorFontPx}px`;
    style.height = `${textLines(draft.value).length * lineHeight * editorFontPx}px`;
    style.transform = `matrix(${right.x * k}, ${right.y * k}, ${down.x * k}, ${down.y * k}, ${origin.x * scale}, ${origin.y * scale})`;
    this.keepVisible();
  }

  /** Moves the slide up by as much as the input reaches below what is seen, but not so far that its top leaves the stage. */
  private keepVisible(): void {
    this.shift(0);
    const stage = this.host.parentElement?.parentElement;
    if (!this.edit.editing() || !stage) {
      return;
    }
    const field = this.field().nativeElement.getBoundingClientRect();
    const area = stage.getBoundingClientRect();
    const hidden = field.bottom - Math.min(this.device.visibleBottom(), area.bottom);
    this.shift(Math.max(0, Math.min(hidden, field.top - area.top)));
  }

  /** `translate` of the slide: it adds to the transform of zoom and pan. */
  private shift(px: number): void {
    const slide = this.host.parentElement;
    if (slide) {
      slide.style.translate = px === 0 ? '' : `0 ${-px}px`;
    }
  }
}
