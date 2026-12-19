import { DestroyRef, effect, inject, Injectable, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ActiveHistory } from '../state/active-history';
import { CrossFilePlayback } from '../state/cross-file-playback.service';
import { CrossFileService } from '../state/cross-file.service';
import { FilePrompts } from '../state/file-prompts';
import { OrgViewStore } from '../state/org-view.store';
import { PresentationPlatform } from '../state/presentation-platform';
import { SlideDeadTimeStore } from '../state/slide-dead-time.store';
import { SessionStore } from '../state/session.store';
import { SlideTurnStore } from '../state/slide-turn.store';
import { StrokeGate } from '../state/stroke-gate';
import { TextEditStore } from '../state/text-edit.store';
import { UiStore } from '../state/ui.store';
import { CommandBus } from './command-bus';
import type { Command, Point } from './command-bus';

/**
 * Reacts to navigation commands by mode. NAV-001..NAV-005, NAV-015, NAV-017..NAV-019, UIX-018.
 * Zoom and double-tap commands act on the pages only: NAV-013, NAV-016, NAV-017.
 */
@Injectable({ providedIn: 'root' })
export class NavigationHandler {
  private readonly ui = inject(UiStore);
  private readonly textEdit = inject(TextEditStore);
  private readonly session = inject(SessionStore);
  private readonly org = inject(OrgViewStore);
  private readonly gate = inject(StrokeGate);
  private readonly deadTime = inject(SlideDeadTimeStore);
  private readonly turns = inject(SlideTurnStore);
  private readonly platform = inject(PresentationPlatform);
  private readonly prompts = inject(FilePrompts);
  private readonly playback = inject(CrossFilePlayback);
  private readonly crossFile = inject(CrossFileService);
  private readonly history = inject(ActiveHistory);
  private previousMode = this.ui.mode();

  constructor() {
    const bus = inject(CommandBus);
    bus.commands$.pipe(takeUntilDestroyed()).subscribe((command) => this.handle(command));
    // PLT-004: Esc or a system gesture left fullscreen; presentation mode ends with it.
    const stopExternalExit = this.platform.onExternalExit(() => bus.dispatch({ type: 'ExitPresentation' }));
    inject(DestroyRef).onDestroy(stopExternalExit);
    // UIX-018: entering presentation, however it happens (command or mode button).
    effect(() => {
      const mode = this.ui.mode();
      untracked(() => {
        if (mode === 'presentation' && this.previousMode !== 'presentation') {
          this.enterPresentation();
        }
        this.previousMode = mode;
      });
    });
  }

  private handle(command: Command): void {
    // PLT-016: a denied fullscreen request is retried inside the next gesture of presentation mode.
    if (this.ui.mode() === 'presentation' && command.type !== 'ExitPresentation' && command.type !== 'ToggleFullScreen') {
      this.platform.retryEnter();
    }
    switch (command.type) {
      // ANN-013: while a stroke is in progress these wait until it has ended.
      case 'Next':
        return this.change(1, () => this.step(1), command.pointer === true);
      case 'Previous':
        return this.change(-1, () => this.step(-1), command.pointer === true);
      case 'First':
        return this.change(-1, () => this.jump('first'));
      case 'Last':
        return this.change(1, () => this.jump('last'));
      case 'ExitPresentation':
        return this.exitPresentation();
      // UIX-067: called inside the key event, which the browser demands for its full screen (PLT-004)
      case 'ToggleFullScreen':
        return this.ui.setMode(this.ui.mode() === 'presentation' ? 'organization' : 'presentation');
      case 'Back':
        // NAV-036: with nothing left to close Esc switches the active tool off; Android Back takes a step of it back instead (NAV-038)
        if (!this.handleBack()) {
          this.ui.clearOrgTool();
          this.ui.setTool(null);
        }
        return;
      // NAV-039: in slide mode the key goes to the previous slide; on the pages it takes a step of the tool back (NAV-038)
      case 'StepBack':
        if (this.ui.mode() === 'presentation') {
          return this.change(-1, () => this.step(-1));
        }
        this.history.undoToolStep();
        return;
      // NAV-037: not deferred to the end of a stroke; like the buttons, they do nothing during one.
      case 'Undo':
        return this.history.undo();
      case 'Redo':
        return this.history.redo();
      case 'ZoomBy':
        return this.zoomBy(command.factor, command.anchor);
      case 'ZoomIn':
        return this.zoomStep(1);
      case 'ZoomOut':
        return this.zoomStep(-1);
      case 'ZoomReset':
        return this.zoomReset();
      case 'Pinch':
        return this.pinch(command.dx, command.dy, command.factor, command.anchor);
      case 'DoubleTapZoom':
        return this.doubleTapZoom(command.anchor);
    }
  }

  /**
   * NAV-025: slide mode has no bars, so all its triggers arrive here, where the dead time drops those that come too soon.
   * NAV-035: the step tells the direction of its animation, as a step into another file does not by its slide numbers.
   */
  private change(direction: 1 | -1, turn: () => void, pointer = false): void {
    this.gate.run(() => (this.ui.mode() === 'presentation' ? this.deadTime.run(() => this.turns.run(direction, turn), pointer) : turn()));
  }

  /** NAV-017: full screen mode is always at fit scale, so zoom commands act on the pages only. */
  private zoomBy(factor: number, anchor: Point): void {
    if (this.ui.mode() === 'organization') {
      this.org.zoomAt(factor, anchor);
    }
  }

  /** NAV-028: scrolls by the movement of the two fingers, then zooms. */
  private pinch(dx: number, dy: number, factor: number, anchor: Point): void {
    if (this.ui.mode() === 'organization') {
      this.org.panBy(dx, dy);
      this.org.zoomAt(factor, anchor);
    }
  }

  /** NAV-017, NAV-033: one step of the zoom of the pages. */
  private zoomStep(direction: 1 | -1): void {
    if (this.ui.mode() !== 'organization') {
      return;
    }
    if (direction === 1) {
      this.org.zoomIn();
    } else {
      this.org.zoomOut();
    }
  }

  private zoomReset(): void {
    if (this.ui.mode() === 'organization') {
      this.org.zoomReset();
    }
  }

  /** NAV-016: a double tap zooms the pages. */
  private doubleTapZoom(anchor: Point): void {
    if (this.ui.mode() === 'organization') {
      this.org.toggleDoubleTapZoom(anchor);
    }
  }

  private readyDocument() {
    const doc = this.session.activeDocument();
    return doc?.status() === 'ready' ? doc : null;
  }

  /** NAV-003: clamped, no wrap. NAV-005: organization mode moves by page. FIL-051, FIL-052: a turn may change the file. */
  private step(direction: 1 | -1): void {
    if (this.ui.mode() === 'organization') {
      return direction === 1 ? this.org.next() : this.org.previous();
    }
    this.playback.step(direction);
  }

  private jump(which: 'first' | 'last'): void {
    if (this.ui.mode() === 'organization') {
      return this.org.goToPage(which === 'first' ? 0 : this.org.pageCount() - 1, true);
    }
    const doc = this.readyDocument();
    if (doc && doc.slideCount() > 0) {
      doc.goToSlide(which === 'first' ? 0 : doc.slideCount() - 1);
    }
  }

  private exitPresentation(): void {
    if (this.ui.mode() === 'presentation') {
      this.ui.setMode('organization');
    }
  }

  /**
   * PLT-007, NAV-038: the Android back button closes what Esc closes; with nothing to close it takes back a step of the tool
   * in use. Returns false when it did neither, and the app is minimized.
   */
  handleSystemBack(): boolean {
    return this.handleBack() || this.history.undoToolStep();
  }

  /** NAV-036: the first applicable step wins. Returns whether one applied. */
  handleBack(): boolean {
    const prompt = this.prompts.current();
    const notice = this.prompts.notice();
    const crossFile = this.crossFile.notice();
    if (this.textEdit.editing()) {
      this.textEdit.commit(); // ANN-041
    } else if (prompt !== null) {
      // Escape and Back answer a save question with Cancel (DEC-166)
      void (prompt.kind === 'overwrite' ? this.session.answerOverwrite(prompt, 'cancel') : this.session.answerClose(prompt, 'cancel'));
    } else if (this.ui.pendingReset()) {
      this.ui.cancelReset();
    } else if (this.ui.pendingRerun() !== null) {
      this.ui.pendingRerun.set(null);
    } else if (this.ui.cancelFileMove !== null) {
      this.ui.cancelFileMove(); // FIL-053: the list stays open
    } else if (this.ui.popup() !== null) {
      this.ui.closePopup();
    } else if (notice !== null) {
      this.prompts.dismissNotice(notice);
    } else if (crossFile !== null) {
      this.crossFile.dismiss(crossFile);
    } else if (this.ui.sidenavOpen()) {
      this.ui.closeSidenav(); // NAV-036: before what lies under it
    } else if (this.ui.refineDraft() !== null) {
      this.ui.refineDraft.set(null);
    } else if (this.ui.pendingJump() !== null) {
      this.ui.cancelPicking();
    } else if (this.ui.selection() !== null) {
      this.ui.deselect();
    } else if (this.ui.mode() === 'presentation') {
      this.ui.setMode('organization');
    } else {
      return false;
    }
    return true;
  }

  private enterPresentation(): void {
    this.ui.setTool(null);
  }
}
