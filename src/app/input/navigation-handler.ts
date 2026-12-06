import { DestroyRef, effect, inject, Injectable, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { FIT_VIEW } from '../core';
import { ActiveHistory } from '../state/active-history';
import { CrossFilePlayback } from '../state/cross-file-playback.service';
import { CrossFileService } from '../state/cross-file.service';
import { FilePrompts } from '../state/file-prompts';
import { OrgViewStore } from '../state/org-view.store';
import { PresentationPlatform } from '../state/presentation-platform';
import { SlideDeadTimeStore } from '../state/slide-dead-time.store';
import { SessionStore } from '../state/session.store';
import { StrokeGate } from '../state/stroke-gate';
import { TextEditStore } from '../state/text-edit.store';
import { UiStore } from '../state/ui.store';
import { SlideNavStore } from '../state/slide-nav.store';
import { CommandBus } from './command-bus';
import type { Command, Point } from './command-bus';

/**
 * Reacts to navigation commands by mode. NAV-001..NAV-005, NAV-015, NAV-017..NAV-019, UIX-018.
 * Zoom, pan and double-tap commands follow the mode: NAV-013, NAV-034, NAV-016, NAV-017.
 */
@Injectable({ providedIn: 'root' })
export class NavigationHandler {
  private readonly ui = inject(UiStore);
  private readonly textEdit = inject(TextEditStore);
  private readonly session = inject(SessionStore);
  private readonly org = inject(OrgViewStore);
  private readonly slideNav = inject(SlideNavStore);
  private readonly gate = inject(StrokeGate);
  private readonly deadTime = inject(SlideDeadTimeStore);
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
    if (this.ui.mode() === 'presentation' && command.type !== 'ToggleMode' && command.type !== 'ExitPresentation') {
      this.platform.retryEnter();
    }
    switch (command.type) {
      // ANN-013: while a stroke is in progress these wait until it has ended.
      case 'Next':
        return this.change(() => this.step(1), command.touch === true);
      case 'Previous':
        return this.change(() => this.step(-1), command.touch === true);
      case 'First':
        return this.change(() => this.jump('first'));
      case 'Last':
        return this.change(() => this.jump('last'));
      case 'ToggleMode':
        return this.toggleMode();
      case 'ExitPresentation':
        return this.exitPresentation();
      case 'Back':
        this.handleBack();
        return;
      // NAV-022: not deferred to the end of a stroke; like the buttons, they do nothing during one.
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
      case 'Pan':
        return this.pan(command.dx, command.dy);
      case 'DoubleTapZoom':
        return this.doubleTapZoom(command.anchor);
    }
  }

  /** NAV-025: slide mode has no bars, so all its triggers arrive here, where the dead time drops those that come too soon. */
  private change(turn: () => void, touch = false): void {
    this.gate.run(() => (this.ui.mode() === 'presentation' ? this.deadTime.run(turn, touch) : turn()));
  }

  /** NAV-017: presentation mode is always at fit scale, so zoom and pan commands are ignored there. */
  private zoomBy(factor: number, anchor: Point): void {
    const mode = this.ui.mode();
    if (mode === 'annotation') {
      this.slideNav.zoomAt(factor, anchor);
    } else if (mode === 'organization') {
      this.org.zoomAt(factor, anchor);
    }
  }

  /** NAV-023: annotation zooms and pans in one step; NAV-028: organization scrolls by the movement, then zooms. */
  private pinch(dx: number, dy: number, factor: number, anchor: Point): void {
    const mode = this.ui.mode();
    if (mode === 'annotation') {
      this.slideNav.zoomAt(factor, anchor, { x: dx, y: dy });
    } else if (mode === 'organization') {
      this.org.panBy(dx, dy);
      this.org.zoomAt(factor, anchor);
    }
  }

  /** NAV-017, NAV-033: one step of the mode's zoom; none in presentation mode. */
  private zoomStep(direction: 1 | -1): void {
    const mode = this.ui.mode();
    const view = mode === 'annotation' ? this.slideNav : mode === 'organization' ? this.org : null;
    if (direction === 1) {
      view?.zoomIn();
    } else {
      view?.zoomOut();
    }
  }

  private zoomReset(): void {
    const mode = this.ui.mode();
    if (mode === 'annotation') {
      this.slideNav.zoomReset();
    } else if (mode === 'organization') {
      this.org.zoomReset();
    }
  }

  /** NAV-034, NAV-028: organization mode scrolls natively with one finger; its pans come from two fingers. */
  private pan(dx: number, dy: number): void {
    const mode = this.ui.mode();
    if (mode === 'annotation') {
      this.slideNav.panBy(dx, dy);
    } else if (mode === 'organization') {
      this.org.panBy(dx, dy);
    }
  }

  /** NAV-016: a double tap zooms in organization mode only; in annotation mode it would delay the tap zones. */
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
    const mode = this.ui.mode();
    if (mode === 'settings') {
      return;
    }
    if (mode === 'organization') {
      return direction === 1 ? this.org.next() : this.org.previous();
    }
    this.playback.step(direction);
  }

  private jump(which: 'first' | 'last'): void {
    if (this.ui.mode() === 'settings') {
      return;
    }
    if (this.ui.mode() === 'organization') {
      return this.org.goToPage(which === 'first' ? 0 : this.org.pageCount() - 1, true);
    }
    const doc = this.readyDocument();
    if (doc && doc.slideCount() > 0) {
      doc.goToSlide(which === 'first' ? 0 : doc.slideCount() - 1);
    }
  }

  private toggleMode(): void {
    const mode = this.ui.mode();
    if (mode === 'annotation') {
      this.ui.setMode('presentation');
    } else if (mode === 'presentation') {
      this.ui.setMode('annotation');
    }
  }

  private exitPresentation(): void {
    if (this.ui.mode() === 'presentation') {
      this.ui.setMode('annotation');
    }
  }

  /** NAV-018: the first applicable step wins. Returns whether one applied (the Android back button minimizes the app otherwise, PLT-007). */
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
    } else if (this.ui.refineDraft() !== null) {
      this.ui.refineDraft.set(null);
    } else if (this.ui.pendingJump() !== null) {
      this.ui.cancelPicking();
    } else if (this.ui.selection() !== null) {
      this.ui.deselect();
    } else if (this.ui.mode() === 'settings') {
      this.ui.closeSettings();
    } else if (this.ui.mode() === 'presentation') {
      this.ui.setMode('annotation');
    } else {
      return false;
    }
    return true;
  }

  private enterPresentation(): void {
    this.ui.setTool(null);
    this.readyDocument()?.slideView.set(FIT_VIEW);
  }
}
