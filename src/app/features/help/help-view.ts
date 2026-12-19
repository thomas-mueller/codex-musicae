import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** A block of a section: paragraphs or a numbered list (all texts are translation keys). */
interface Block {
  readonly kind: 'text' | 'steps';
  readonly keys: readonly string[];
}

interface Section {
  readonly id: string;
  readonly titleKey: string;
  readonly blocks: readonly Block[];
}

/** UIX-078: what the app is, the way from a new PDF to playing, and the less obvious controls. */
const SECTIONS: readonly Section[] = [
  { id: 'overview', titleKey: 'help.overview.title', blocks: [{ kind: 'text', keys: ['p1', 'p2', 'p3', 'p4'].map((key) => `help.overview.${key}`) }] },
  { id: 'start', titleKey: 'help.start.title', blocks: [{ kind: 'steps', keys: ['step1', 'step2', 'step3', 'step4', 'step5', 'step6'].map((key) => `help.start.${key}`) }] },
  { id: 'advanced', titleKey: 'help.advanced.title', blocks: [{ kind: 'text', keys: ['p1', 'p2', 'p3', 'p4', 'p5'].map((key) => `help.advanced.${key}`) }] },
];

/**
 * The Help area: an overview, the first steps and the advanced use, the same in every edition (what only the pro edition
 * saves is part of the text, to raise interest in it). No tutorial. UIX-078
 */
@Component({
  selector: 'app-help-view',
  imports: [TranslocoPipe],
  template: `
      @for (section of sections; track section.id) {
        <section [attr.data-section]="section.id">
          <h2 class="cm-page-section">{{ section.titleKey | transloco }}</h2>
          @for (block of section.blocks; track $index) {
            @if (block.kind === 'text') {
              @for (key of block.keys; track key) {
                <p>{{ key | transloco }}</p>
              }
            } @else {
              <ol>
                @for (key of block.keys; track key) {
                  <li>{{ key | transloco }}</li>
                }
              </ol>
            }
          }
        </section>
      }
  `,
  styles: `
    :host { display: block; }
    p { margin: var(--cm-settings-gap) 0 0; line-height: 1.5; }
    ol { margin: var(--cm-settings-gap) 0 0; padding-inline-start: calc(var(--cm-gap) * 3); }
    li { line-height: 1.5; margin-block-end: calc(var(--cm-settings-gap) / 2); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpView {
  protected readonly sections = SECTIONS;
}
