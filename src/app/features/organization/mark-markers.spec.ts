import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import type { MarkMarker } from '../../core';
import { MarkMarkers } from './mark-markers';

const PAGE = { width: 600, height: 800 };
const marker = (over: Partial<MarkMarker>): MarkMarker => ({
  key: 'jump:1', kind: 'jump', role: 'origin', side: 'right', pageIndex: 0, box: { x: 0, y: 200, width: 500, height: 100 },
  jumpId: 1, otherJunction: 2, colorIndex: 0, label: '4 → 5 ×2', ...over,
});
const point = (kind: 'start' | 'stop' | 'break' | 'bookmark', label = ''): MarkMarker =>
  marker({ key: kind, kind, role: null, jumpId: null, otherJunction: null, label, side: kind === 'start' || kind === 'bookmark' ? 'left' : 'right' });

describe('MarkMarkers', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestTransloco()] }));

  async function mount(markers: MarkMarker[], selectedJumpId: number | null = null) {
    const fixture = TestBed.createComponent(MarkMarkers);
    fixture.componentRef.setInput('markers', markers);
    fixture.componentRef.setInput('scale', 0.5);
    fixture.componentRef.setInput('size', PAGE);
    fixture.componentRef.setInput('selectedJumpId', selectedJumpId);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const chips = (kind: string) => Array.from(root.querySelectorAll<HTMLElement>(`[data-testid="${kind}-marker"]`));
    return { fixture, chips };
  }
  const icon = (chip: HTMLElement) => chip.querySelector('app-icon use')!.getAttribute('href');
  /** A color as the test DOM writes it in a style. */
  const color = (fixture: { nativeElement: HTMLElement }, hex: string) =>
    Object.assign(fixture.nativeElement.ownerDocument.createElement('i').style, { background: hex }).background;

  it('MRK-031 MRK-052 a jump chip shows its icon and label inside its color, at each end', async () => {
    const { fixture, chips } = await mount([marker({ colorIndex: 2 }), marker({ key: 'jumpEnd:1', role: 'target', side: 'left' })]);
    const [start, end] = chips('jump');
    expect(icon(start!)).toContain(TUNABLES.icons.jump);
    expect(icon(end!)).toContain(TUNABLES.icons.jumpEnd);
    expect(start!.querySelector('[data-testid="jump-marker-label"]')!.textContent).toBe('4 → 5 ×2');
    expect(start!.style.background).toBe(color(fixture, TUNABLES.colors.jumpPalette[2]!));
  });

  it('MRK-033 MRK-034 MRK-036 start green, stop red and larger, break blue, bookmarks from their palette', async () => {
    const { fixture, chips } = await mount([point('start', 'Intro'), point('stop', '3'), point('break', '3 | 4'), point('bookmark')]);
    const { markStart, markStop, markBreak, bookmarkPalette } = TUNABLES.colors;
    const expected = [['start', markStart, true], ['stop', markStop, true], ['break', markBreak, false], ['bookmark', bookmarkPalette[0]!, false]] as const;
    for (const [kind, hex, large] of expected) {
      const [chip] = chips(kind);
      expect(chip!.style.background, kind).toBe(color(fixture, hex));
      expect(chip!.classList.contains('large'), kind).toBe(large);
    }
    expect(chips('bookmark')[0]!.querySelector('.label')).toBeNull(); // no text: the icon alone
    expect(chips('bookmark')[0]!.getAttribute('aria-label')).toBe(translate('a11y.bookmark'));
  });

  it('MRK-030 MRK-035 chips stand at the edge of their side, and the label width is limited', async () => {
    const { chips } = await mount([point('bookmark'), point('stop', '3')]);
    const gap = TUNABLES.layout.markerGapPx;
    expect(parseFloat(chips('bookmark')[0]!.style.left)).toBe(gap);
    expect(parseFloat(chips('stop')[0]!.style.left)).toBe(PAGE.width - gap); // unmeasured in the test DOM: width 0
    expect(parseFloat(chips('stop')[0]!.style.maxWidth)).toBe(TUNABLES.layout.markerMaxWidthPx);
  });

  it('ORG-020 only a jump reacts to a tap; the selected jump is marked', async () => {
    const { fixture, chips } = await mount([marker({ jumpId: 5, key: 'jump:5' }), point('stop', '3')], 5);
    const taps: number[] = [];
    fixture.componentInstance.markerTap.subscribe((id) => taps.push(id));
    chips('stop')[0]!.click();
    chips('jump')[0]!.click();
    expect(taps).toEqual([5]);
    expect(chips('jump')[0]!.classList.contains('selected')).toBe(true);
    expect(chips('stop')[0]!.classList.contains('selected')).toBe(false);
  });
});
