import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe, translateSignal } from '@jsverse/transloco';

import { APP_VERSION } from '../../ports/app-version';
import { EditionStore } from '../../state/edition.store';
import { PageColumn } from '../../ui/page-column/page-column';
import { PanelList } from '../../ui/panel-list/panel-list';
import type { PanelItem } from '../../ui/panel-list/panel-list';

/** A block of a section: paragraphs, a numbered list, a bulleted list or closed panels (all texts are translation keys). */
type Block =
  | { readonly kind: 'text'; readonly keys: readonly string[] }
  | { readonly kind: 'steps' | 'bullets'; readonly keys: readonly string[] }
  | { readonly kind: 'panels'; readonly items: readonly PanelItem[] };

interface Section {
  readonly id: string;
  readonly titleKey: string;
  readonly blocks: readonly Block[];
}

/** UIX-063: the usual way first, the long press with each control, details in panels. The info section follows in the template. */
const SECTIONS: readonly Section[] = [
  { id: 'overview', titleKey: 'help.overview.title', blocks: [{ kind: 'text', keys: ['help.overview.p1', 'help.overview.p2'] }] },
  {
    id: 'start',
    titleKey: 'help.start.title',
    blocks: [{ kind: 'steps', keys: ['help.start.step1', 'help.start.step2', 'help.start.step3', 'help.start.step4', 'help.start.step5', 'help.start.step6'] }],
  },
  { id: 'modes', titleKey: 'help.modes.title', blocks: [{ kind: 'text', keys: ['help.modes.p1', 'help.modes.p2', 'help.modes.p3'] }] },
  {
    id: 'moving',
    titleKey: 'help.moving.title',
    blocks: [
      { kind: 'text', keys: ['help.moving.p1'] },
      {
        kind: 'panels',
        items: [
          { id: 'touch', titleKey: 'help.moving.touch.title', lineKeys: ['help.moving.touch.l1', 'help.moving.touch.l2'] },
          { id: 'keys', titleKey: 'help.moving.keys.title', lineKeys: ['help.moving.keys.l1', 'help.moving.keys.l2', 'help.moving.keys.l3'] },
          { id: 'hold', titleKey: 'help.moving.hold.title', lineKeys: ['help.moving.hold.l1'] },
          { id: 'zoom', titleKey: 'help.moving.zoom.title', lineKeys: ['help.moving.zoom.l1', 'help.moving.zoom.l2'] },
          { id: 'deadTime', titleKey: 'help.moving.deadTime.title', lineKeys: ['help.moving.deadTime.l1'] },
        ],
      },
    ],
  },
  {
    id: 'marks',
    titleKey: 'help.marks.title',
    blocks: [
      { kind: 'text', keys: ['help.marks.p1', 'help.marks.p2'] },
      {
        kind: 'panels',
        items: [
          { id: 'jump', titleKey: 'help.marks.jump.title', lineKeys: ['help.marks.jump.l1', 'help.marks.jump.l2'] },
          { id: 'break', titleKey: 'help.marks.brk.title', lineKeys: ['help.marks.brk.l1'] },
          { id: 'ratio', titleKey: 'help.marks.ratio.title', lineKeys: ['help.marks.ratio.l1'] },
        ],
      },
    ],
  },
  {
    id: 'annotating',
    titleKey: 'help.annotating.title',
    blocks: [
      { kind: 'text', keys: ['help.annotating.p1'] },
      {
        kind: 'panels',
        items: [
          { id: 'colors', titleKey: 'help.annotating.colors.title', lineKeys: ['help.annotating.colors.l1'] },
          { id: 'stamps', titleKey: 'help.annotating.stamps.title', lineKeys: ['help.annotating.stamps.l1', 'help.annotating.stamps.l2'] },
        ],
      },
    ],
  },
  {
    id: 'longPress',
    titleKey: 'help.longPress.title',
    blocks: [
      { kind: 'text', keys: ['help.longPress.p1'] },
      {
        kind: 'bullets',
        keys: ['openFile', 'tools', 'refine', 'detect', 'jump', 'palette', 'fileRow'].map((key) => `help.longPress.${key}`),
      },
    ],
  },
  { id: 'files', titleKey: 'help.files.title', blocks: [{ kind: 'text', keys: ['help.files.p1', 'help.files.p2', 'help.files.p3'] }] },
  { id: 'settings', titleKey: 'help.settingsHelp.title', blocks: [{ kind: 'text', keys: ['help.settingsHelp.p1', 'help.settingsHelp.p2'] }] },
];

/**
 * The page of the menu entry "Info": a manual in sections (the usual way, the three modes, moving, marks, annotating, long
 * press, files, settings) with the details in closed panels, and last the version and the edition. No tutorial. UIX-062…064
 */
@Component({
  selector: 'app-help-view',
  imports: [PageColumn, PanelList, TranslocoPipe],
  template: `
    <app-page-column>
      <h1 class="cm-page-title">{{ 'a11y.help' | transloco }}</h1>
      @for (section of sections; track section.id) {
        <section [attr.data-section]="section.id">
          <h2 class="cm-page-section">{{ section.titleKey | transloco }}</h2>
          @for (block of section.blocks; track $index) {
            @switch (block.kind) {
              @case ('text') {
                @for (key of block.keys; track key) {
                  <p>{{ key | transloco }}</p>
                }
              }
              @case ('steps') {
                <ol>
                  @for (key of block.keys; track key) {
                    <li>{{ key | transloco }}</li>
                  }
                </ol>
              }
              @case ('bullets') {
                <ul>
                  @for (key of block.keys; track key) {
                    <li>{{ key | transloco }}</li>
                  }
                </ul>
              }
              @case ('panels') {
                <app-panel-list [items]="block.items" />
              }
            }
          }
        </section>
      }
      <section data-section="info">
        <h2 class="cm-page-section">{{ 'help.info.title' | transloco }}</h2>
        <p data-testid="info-version">{{ 'help.info.version' | transloco: { version } }}</p>
        <p data-testid="info-edition">{{ 'help.info.edition.' + editions.edition() | transloco }}</p>
        @if (editions.additions().length > 0) {
          <p data-testid="info-pro">{{ 'help.info.pro.intro' | transloco }}</p>
          <ul>
            @for (addition of editions.additions(); track addition) {
              <li>{{ 'help.info.pro.' + addition | transloco }}</li>
            }
          </ul>
        }
      </section>
    </app-page-column>
  `,
  styles: `
    :host { display: flex; flex: 1; min-width: 0; min-height: 0; }
    p { margin: var(--cm-settings-gap) 0 0; line-height: 1.5; }
    ol, ul { margin: var(--cm-settings-gap) 0 0; padding-inline-start: calc(var(--cm-gap) * 3); }
    li { line-height: 1.5; margin-block-end: calc(var(--cm-settings-gap) / 2); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'region', '[attr.aria-label]': 'label()' },
})
export class HelpView {
  protected readonly label = translateSignal('a11y.helpView');
  protected readonly sections = SECTIONS;
  protected readonly version = inject(APP_VERSION);
  protected readonly editions = inject(EditionStore);
}
