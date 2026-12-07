import { computed, DestroyRef, Directive, ElementRef, inject, signal } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { classifyTrack, heldPinchFactor, isDoubleTap, pinchStep, pointerPolicy, shouldIgnoreTouch, tapZoneOf } from '../core';
import type { PenEvent, PointerPolicy, PointerSample } from '../core';
import { HeldStep } from '../state/held-step';
import { OrgViewStore } from '../state/org-view.store';
import { SessionStore } from '../state/session.store';
import { SlideNavStore } from '../state/slide-nav.store';
import { StylusStore } from '../state/stylus.store';
import { UiStore } from '../state/ui.store';
import { CommandBus } from './command-bus';
import { CursorInput } from './cursor-input';
import { InkInput } from './ink-input';
import { MoveInput } from './move-input';
import { StampInput } from './stamp-input';
import { TextInput } from './text-input';
import type { Command, Point } from './command-bus';
import { WheelInput } from './wheel-input';

interface Track {
  readonly policy: PointerPolicy;
  readonly samples: PointerSample[];
  /** Started on a marker, chip, tool target or popup: those handle the tap themselves. */
  readonly interactive: boolean;
  /** The pointer is a finger. */
  readonly touch: boolean;
}

/** Elements of organization mode that react to taps themselves; a double tap there is not a zoom. */
const OWN_TAP_TARGETS = '[data-marker],[data-chip],[data-popup],[data-tool-layer]';
/** The input of a text being written: its pointers move the writing cursor and are none of the stage's. */
const TEXT_EDITOR = '[data-text-editor]';

/**
 * The stage of all three modes. Turns pointer events into commands: `pointerPolicy` is called here and nowhere else
 * (ARC-006); it decides whether a pointer draws, navigates, pinches or selects. NAV-006..NAV-010, NAV-029, ANN-008
 */
@Directive({
  selector: '[appPointerStage]',
  host: {
    '[style.touch-action]': 'touchAction()',
    // ANN-046: on the stage, because the stage captures the pointer while it draws.
    '[style.cursor]': 'cursorStyle()',
    '(pointerdown)': 'onDown($event)',
    '(pointerup)': 'onUp($event)',
    '(pointercancel)': 'onCancel($event)',
    '(wheel)': 'onWheel($event)',
  },
})
export class PointerStage {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly ui = inject(UiStore);
  private readonly nav = inject(SlideNavStore);
  private readonly bus = inject(CommandBus);
  private readonly ink = inject(InkInput);
  private readonly text = inject(TextInput);
  private readonly stamp = inject(StampInput);
  private readonly mover = inject(MoveInput);
  private readonly cursor = inject(CursorInput);
  private readonly stylus = inject(StylusStore);
  private readonly wheel = new WheelInput();
  /** Active pointers; only those with a single-pointer gesture role carry a track. */
  private readonly pointers = new Map<number, Track | null>();
  /** Latest stage position of every active pointer (pinch). */
  private readonly positions = new Map<number, Point>();
  /** Where each touch began (stage position); tells a resting palm from a deliberate gesture when the pen arrives. */
  private readonly touchStarts = new Map<number, Point>();
  /** Touches rejected as palms (STY-004): ignored until they lift. */
  private readonly ignored = new Set<number>();
  /** Where the two pinching pointers were at the previous move; null while nothing is pinched. */
  private pinchPair: readonly [Point, Point] | null = null;
  /** Zoom and distance of the pointers when the pinch began, or when its pointers last changed. */
  private pinchStart = { zoom: 1, distance: 0 };
  private readonly org = inject(OrgViewStore);
  private readonly session = inject(SessionStore);
  private lastTap: PointerSample | null = null;
  private readonly held = inject(HeldStep);
  /** NAV-029: the pointer resting on a tap zone that navigates, and whether its holding has stepped. */
  private holding: { readonly pointerId: number; readonly start: Point; readonly stop: () => void; repeated: boolean } | null = null;
  /** The pointer that draws a stroke (role 'draw'), if any. ANN-008 */
  private drawPointerId: number | null = null;
  /** Client position where the stroke began, and whether it has moved beyond the tap threshold since (STY-004). */
  private drawStartX = 0;
  private drawStartY = 0;
  private drawMoved = false;
  /** The pointer that may become a tap of the text or stamp tool: decided on release, so a pinch places nothing. */
  private tapPointerId: number | null = null;
  /** ANN-051: that pointer pressed on a text or stamp, and whether it has since begun to drag it. */
  private movable = false;
  private readonly moving = signal(false);
  /** The stamp tool's mouse or pen is where a stamp would overlap one; set per move, but only a change is noticed. */
  private readonly overStamp = signal(false);

  /** Organization mode scrolls natively (one finger, both axes), unless a drawing tool takes the finger; it never zooms the page itself. */
  protected readonly touchAction = computed(() => (this.ui.mode() === 'organization' && this.ui.tool() === null ? 'pan-x pan-y' : 'none'));

  /** The pencil and the circle replace the pointer; a thin highlighter stroke gets a crosshair. */
  protected readonly cursorStyle = computed(() => {
    // ANN-054: over a stamp that the one to be placed would overlap, the cursor is the mover's
    if (this.moving() || this.ui.tool() === 'mover' || (this.ui.tool() === 'stamp' && this.overStamp())) {
      return 'move';
    }
    if (this.ui.tool() === 'text') {
      return 'text';
    }
    const kind = this.cursor.stroke()?.shape.kind;
    return kind === 'crosshair' ? 'crosshair' : kind === undefined ? null : 'none';
  });

  constructor() {
    // Native listener: a host binding would schedule change detection for every move, which a stroke must not cause (ANN-011).
    const onMove = (event: PointerEvent): void => this.onMove(event);
    const onLeave = (event: PointerEvent): void => this.trackPen(event, 'pen-leave');
    this.element.addEventListener('pointermove', onMove, { passive: true });
    this.element.addEventListener('pointerleave', onLeave, { passive: true });
    this.element.addEventListener('pointerout', onLeave, { passive: true });
    // Only `pointerleave`: `pointerout` also fires between the children of the stage.
    const onGone = (): void => this.cursor.at(null);
    this.element.addEventListener('pointerleave', onGone, { passive: true });
    // NAV-028: organization mode scrolls natively with one finger; two fingers are ours, so the browser must not scroll.
    const onTouchMove = (event: TouchEvent): void => {
      if (this.ui.mode() === 'organization' && event.touches.length >= 2) {
        event.preventDefault();
      }
    };
    this.element.addEventListener('touchmove', onTouchMove, { passive: false });
    inject(DestroyRef).onDestroy(() => {
      this.element.removeEventListener('touchmove', onTouchMove);
      this.element.removeEventListener('pointermove', onMove);
      this.element.removeEventListener('pointerleave', onLeave);
      this.element.removeEventListener('pointerout', onLeave);
      this.element.removeEventListener('pointerleave', onGone);
      this.cancelDrawing();
      this.endHold();
    });
  }

  protected onDown(event: PointerEvent): void {
    this.trackPen(event, 'pen-down');
    if (event.button !== 0 || this.ui.popup() !== null) {
      return;
    }
    if (event.target instanceof Element && event.target.closest(TEXT_EDITOR) !== null) {
      return;
    }
    // ANN-062: a drawing tool leaves the controls on the pages alone
    if (this.ui.tool() !== null && event.target instanceof Element && event.target.closest(OWN_TAP_TARGETS) !== null) {
      return;
    }
    if (this.isPalm(event)) {
      this.ignored.add(event.pointerId);
      return;
    }
    this.showCursor(event);
    // A further pointer ends the single-pointer gestures in progress (pinch, S3) and discards a stroke being drawn.
    this.cancelDrawing();
    this.endHold();
    for (const id of this.pointers.keys()) {
      this.pointers.set(id, null);
    }
    this.pointers.set(event.pointerId, null);
    const policy = pointerPolicy({
      mode: this.ui.mode(),
      toolActive: this.ui.tool() !== null,
      pointerCount: this.pointers.size,
      zoomed: this.ui.mode() === 'annotation' && this.isZoomed(),
    });
    const first = this.sample(event);
    this.positions.set(event.pointerId, { x: first.x, y: first.y });
    if (event.pointerType === 'touch') {
      this.touchStarts.set(event.pointerId, { x: first.x, y: first.y });
    }
    if (policy.role === 'pinch') {
      this.beginPinch();
    } else if (policy.role === 'draw' && (this.ui.tool() === 'text' || this.ui.tool() === 'stamp' || this.ui.tool() === 'mover')) {
      event.preventDefault(); // else the compatibility mouse events take the focus from the input
      this.tapPointerId = event.pointerId;
      this.drawStartX = event.clientX;
      this.drawStartY = event.clientY;
      this.movable = this.mover.press({ x: event.clientX, y: event.clientY }, this.element.getBoundingClientRect());
      this.element.setPointerCapture(event.pointerId);
    } else if (policy.role === 'draw') {
      if (this.ink.begin({ x: event.clientX, y: event.clientY }, this.element.getBoundingClientRect())) {
        this.drawPointerId = event.pointerId;
        this.drawStartX = event.clientX;
        this.drawStartY = event.clientY;
        this.drawMoved = false;
        this.element.setPointerCapture(event.pointerId); // the stroke continues beyond the stage
      }
    } else if (policy.role === 'gestures' || policy.role === 'org-select') {
      const interactive = event.target instanceof Element && event.target.closest(OWN_TAP_TARGETS) !== null;
      this.pointers.set(event.pointerId, { policy, samples: [first], interactive, touch: event.pointerType === 'touch' });
      if (policy.role === 'gestures') {
        this.element.setPointerCapture(event.pointerId); // organization keeps the clicks of its own elements
        if (policy.tapZones && !interactive && this.ui.mode() === 'annotation') {
          this.startHold(event.pointerId, first);
        }
      }
    }
  }

  private onMove(event: PointerEvent): void {
    this.trackPen(event, event.buttons !== 0 ? 'pen-move' : 'pen-hover');
    if (this.ignored.has(event.pointerId)) {
      return;
    }
    this.showCursor(event);
    if (event.pointerId === this.drawPointerId) {
      this.drawMoved ||= Math.hypot(event.clientX - this.drawStartX, event.clientY - this.drawStartY) > TUNABLES.gestures.tapMaxMovePx;
      this.ink.move(clientPoints(event));
      return;
    }
    if (event.pointerId === this.tapPointerId) {
      this.moveTap(event);
      return;
    }
    const sample = this.sample(event);
    const resting = this.holding?.pointerId === event.pointerId ? this.holding : null;
    if (resting !== null && Math.hypot(sample.x - resting.start.x, sample.y - resting.start.y) > TUNABLES.gestures.tapMaxMovePx) {
      resting.stop();
    }
    if (this.positions.has(event.pointerId)) {
      this.positions.set(event.pointerId, { x: sample.x, y: sample.y });
    }
    if (this.pinchPair !== null) {
      this.pinch();
      return;
    }
    const track = this.pointers.get(event.pointerId);
    const previous = track?.samples[track.samples.length - 1];
    track?.samples.push(sample);
    // NAV-034: one pointer pans a zoomed slide; organization mode scrolls natively.
    if (track?.policy.pan && previous !== undefined && this.ui.mode() !== 'organization') {
      this.bus.dispatch({ type: 'Pan', dx: sample.x - previous.x, dy: sample.y - previous.y });
    }
  }

  protected onWheel(event: WheelEvent): void {
    // ANN-062: the pages stay where they are while a stroke is drawn on them
    if (this.ui.strokeInProgress() && this.ui.mode() === 'organization') {
      event.preventDefault();
      return;
    }
    const rect = this.element.getBoundingClientRect();
    const mode = this.ui.mode();
    const result = this.wheel.handle(
      { deltaX: event.deltaX, deltaY: event.deltaY, deltaMode: event.deltaMode, ctrlKey: event.ctrlKey, shiftKey: event.shiftKey, t: event.timeStamp },
      { mode, zoomed: mode === 'annotation' && this.isZoomed(), anchor: { x: event.clientX - rect.left, y: event.clientY - rect.top } },
    );
    if (result.preventDefault) {
      event.preventDefault();
    }
    if (result.command !== null) {
      this.bus.dispatch(result.command);
    }
  }

  protected onUp(event: PointerEvent): void {
    this.trackPen(event, 'pen-up');
    if (this.ignored.delete(event.pointerId)) {
      return;
    }
    if (event.pointerId === this.drawPointerId) {
      this.drawPointerId = null;
      this.ink.end();
    }
    if (event.pointerId === this.tapPointerId) {
      const client = { x: event.clientX, y: event.clientY };
      if (this.moving()) {
        this.mover.release(client);
        this.cancelDrawing();
      } else {
        this.cancelDrawing();
        const tool = this.ui.tool();
        if (tool !== 'mover') {
          (tool === 'stamp' ? this.stamp : this.text).tap(client, this.element.getBoundingClientRect());
          this.showCursor(event); // after a stamp the pointer is over one: the cursor says so at once
        }
      }
    }
    const track = this.pointers.get(event.pointerId);
    const repeated = this.holding?.pointerId === event.pointerId && this.holding.repeated;
    this.forget(event.pointerId);
    // NAV-029: the release that ends a repetition is no tap and no swipe.
    if (!track || repeated) {
      return;
    }
    track.samples.push(this.sample(event));
    const command = this.commandFor(track);
    if (command !== null) {
      this.bus.dispatch(command);
    }
  }

  protected onCancel(event: PointerEvent): void {
    this.trackPen(event, 'pen-cancel');
    if (this.ignored.delete(event.pointerId)) {
      return;
    }
    if (event.pointerId === this.drawPointerId || event.pointerId === this.tapPointerId) {
      this.cancelDrawing();
    }
    this.forget(event.pointerId);
  }

  /** ANN-046: a finger has no cursor. ANN-054: where a stamp would overlap one, no preview of it is shown. */
  private showCursor(event: PointerEvent): void {
    const client = event.pointerType === 'touch' ? null : { x: event.clientX, y: event.clientY };
    const over = client !== null && this.ui.tool() === 'stamp' && this.mover.overlapsStamp(client, this.element.getBoundingClientRect());
    this.overStamp.set(over);
    this.cursor.at(over ? null : client);
  }

  /** STY-004: any pen event feeds the pen state for palm rejection. */
  private trackPen(event: PointerEvent, type: PenEvent['type']): void {
    if (event.pointerType !== 'pen') {
      return;
    }
    const wasActive = this.stylus.penNow().active;
    this.stylus.feedPen({ type, t: event.timeStamp });
    if (!wasActive && this.stylus.penNow().active) {
      this.dropRestingTouches();
    }
  }

  /** STY-004: a touch (pen not yet near) that has hardly moved was a palm; touches that moved are deliberate and stay. */
  private isPalm(event: PointerEvent): boolean {
    return event.pointerType === 'touch' && shouldIgnoreTouch(this.stylus.penNow(), event.timeStamp, TUNABLES.stylus.palmRejectionGraceMs);
  }

  /** The pen has just come near: touches in progress that have not moved more than the tap threshold are cancelled. */
  private dropRestingTouches(): void {
    for (const [id, start] of [...this.touchStarts]) {
      const now = this.positions.get(id) ?? start;
      const moved = id === this.drawPointerId ? this.drawMoved : (id === this.tapPointerId && this.moving()) || Math.hypot(now.x - start.x, now.y - start.y) > TUNABLES.gestures.tapMaxMovePx;
      if (moved) {
        continue;
      }
      if (id === this.drawPointerId || id === this.tapPointerId) {
        this.cancelDrawing();
      }
      this.forget(id);
      this.ignored.add(id);
    }
  }

  /** Beyond the tap threshold a press of the text or stamp tool drags what it lies on; on nothing it is no tap any more. */
  private moveTap(event: PointerEvent): void {
    if (!this.moving()) {
      if (Math.hypot(event.clientX - this.drawStartX, event.clientY - this.drawStartY) <= TUNABLES.gestures.tapMaxMovePx) {
        return;
      }
      if (!this.movable) {
        this.tapPointerId = null;
        return;
      }
      this.moving.set(true);
      this.mover.start();
    }
    this.cursor.at(null); // the stamp cursor would hide where it goes
    this.mover.drag({ x: event.clientX, y: event.clientY });
  }

  /** Ends a stroke or a drag without keeping it, and a tap of the text or stamp tool without making it. */
  private cancelDrawing(): void {
    this.tapPointerId = null;
    this.movable = false;
    this.moving.set(false);
    this.mover.cancel();
    if (this.drawPointerId !== null) {
      this.drawPointerId = null;
      this.ink.cancel();
    }
  }

  /** NAV-029: a pointer held still on the left or right zone repeats that zone's step. */
  private startHold(pointerId: number, start: PointerSample): void {
    const zone = tapZoneOf(start.x, this.element.getBoundingClientRect().width, TUNABLES.gestures.tapZones);
    if (zone === 'center') {
      return;
    }
    const command: Command = { type: zone === 'right' ? 'Next' : 'Previous' };
    const step = (): void => {
      if (this.holding !== null) {
        this.holding.repeated = true;
      }
      this.bus.dispatch(command);
    };
    this.holding = { pointerId, start, repeated: false, stop: this.held.hold(zone === 'right' ? 1 : -1, step, TUNABLES.layout.longPressMs) };
  }

  private endHold(): void {
    this.holding?.stop();
    this.holding = null;
  }

  private forget(pointerId: number): void {
    if (this.holding?.pointerId === pointerId) {
      this.endHold();
    }
    this.pointers.delete(pointerId);
    this.positions.delete(pointerId);
    this.touchStarts.delete(pointerId);
    // The pair may have changed (a third finger): measure from where its pointers are now, so the view does not jump.
    if (this.pinchPair !== null) {
      this.beginPinch();
    }
  }

  private pair(): readonly [Point, Point] | null {
    const [a, b] = [...this.positions.values()];
    return a !== undefined && b !== undefined ? [a, b] : null;
  }

  private beginPinch(): void {
    this.pinchPair = this.pair();
    const zoom = this.ui.mode() === 'organization' ? (this.session.activeDocument()?.orgZoom() ?? 1) : this.nav.view().zoom;
    this.pinchStart = { zoom, distance: this.pinchPair === null ? 0 : distanceOf(this.pinchPair) };
  }

  /** NAV-034, NAV-023, NAV-028: one command per move, with the movement of the midpoint and the change of distance. */
  private pinch(): void {
    const previous = this.pinchPair;
    const next = this.pair();
    if (previous === null || next === null) {
      return;
    }
    this.pinchPair = next;
    const { dx, dy, factor, anchor } = pinchStep(previous, next);
    const { zoom, distance } = this.pinchStart;
    const limits = this.ui.mode() === 'organization' ? this.org.zoomLimits() : TUNABLES.zoom;
    const before = distanceOf(previous);
    // Without a distance to measure from there is nothing to hold on to.
    const held = distance > 0 && before > 0 ? heldPinchFactor(zoom, before / distance, factor, limits) : factor;
    this.bus.dispatch({ type: 'Pinch', dx, dy, factor: Number.isFinite(held) ? held : 1, anchor });
  }

  private isZoomed(): boolean {
    return this.nav.view().zoom > 1 + TUNABLES.zoom.fitEpsilon;
  }

  private commandFor(track: Track): Command | null {
    const width = this.element.getBoundingClientRect().width;
    const kind = classifyTrack(track.samples, width, TUNABLES.gestures);
    const last = track.samples[track.samples.length - 1];
    if (track.policy.role === 'org-select') {
      return kind === 'tap' && !track.interactive && last !== undefined ? this.doubleTap(last) : null;
    }
    if (kind === 'tap' && track.policy.tapZones && last !== undefined) {
      const zone = tapZoneOf(last.x, width, TUNABLES.gestures.tapZones);
      const touch = track.touch ? ({ touch: true } as const) : {};
      return zone === 'left' ? { type: 'Previous', ...touch } : zone === 'right' ? { type: 'Next', ...touch } : { type: 'ToggleMode' };
    }
    if (track.policy.swipes && kind === 'swipe-left') {
      return track.touch ? { type: 'Next', touch: true } : { type: 'Next' };
    }
    if (track.policy.swipes && kind === 'swipe-right') {
      return track.touch ? { type: 'Previous', touch: true } : { type: 'Previous' };
    }
    return null;
  }

  /** NAV-016: the second of two quick taps close together zooms; the pair is used up. */
  private doubleTap(tap: PointerSample): Command | null {
    const previous = this.lastTap;
    if (previous !== null && isDoubleTap(previous, tap, { intervalMs: TUNABLES.gestures.doubleTapMaxIntervalMs, distancePx: TUNABLES.gestures.doubleTapMaxDistancePx })) {
      this.lastTap = null;
      return { type: 'DoubleTapZoom', anchor: { x: tap.x, y: tap.y } };
    }
    this.lastTap = tap;
    return null;
  }

  private sample(event: PointerEvent): PointerSample {
    const rect = this.element.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top, t: event.timeStamp };
  }
}

function distanceOf([a, b]: readonly [Point, Point]): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Every sample of the move (coalesced events where the browser has them), oldest first. */
function clientPoints(event: PointerEvent): Point[] {
  const coalesced = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
  return (coalesced.length > 0 ? coalesced : [event]).map((e) => ({ x: e.clientX, y: e.clientY }));
}
