import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestTransloco } from '../../../testing/transloco';
import { withAlpha } from '../../core';
import type { MarkMarker } from '../../core';
import { MarkMarkers } from './mark-markers';

const PAGE = { width: 600, height: 800 };
const marker = (over: Partial<MarkMarker>): MarkMarker => ({
  key: 'jump:1', kind: 'jump', role: 'origin', side: 'right', pageIndex: 0, box: { x: 0, y: 200, width: 500, height: 100 },
  mark: { kind: 'jump', id: 1 }, otherJunction: 2, otherFile: null, colorIndex: 0, label: '4 → 5 ×2', ...over,
});
const point = (kind: 'start' | 'stop' | 'break' | 'bookmark', label = ''): MarkMarker =>
  marker({ key: kind, kind, role: null, mark: kind === 'bookmark' ? { kind, id: 1 } : kind === 'start' ? { kind } : { kind, at: { pageIndex: 0, system: 1 } }, otherJunction: null, label, side: kind === 'start' || kind === 'bookmark' ? 'left' : 'right' });

describe('MarkMarkers', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestTransloco()] }));

  async function mount(markers: MarkMarker[], selected: MarkMarker['mark'] | null = null) {
    const fixture = TestBed.createComponent(MarkMarkers);
    fixture.componentRef.setInput('markers', markers);
    fixture.componentRef.setInput('scale', 0.5);
    fixture.componentRef.setInput('size', PAGE);
    fixture.componentRef.setInput('selected', selected);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const chips = (kind: string) => Array.from(root.querySelectorAll<HTMLElement>(`[data-testid="${kind}-marker"]`));
    return { fixture, chips };
  }
  const icon = (chip: HTMLElement) => chip.querySelector('mat-icon')!.getAttribute('data-mat-icon-name');
  /** A color as the test DOM writes it in a style. */
  const color = (fixture: { nativeElement: HTMLElement }, hex: string) =>
    Object.assign(fixture.nativeElement.ownerDocument.createElement('i').style, { background: hex }).background;

  it('MRK-031 MRK-052 a jump chip shows its icon and label inside its color, at each end', async () => {
    const { fixture, chips } = await mount([marker({}), marker({ key: 'jumpEnd:1', role: 'target', side: 'left' })]);
    const [start, end] = chips('jump');
    expect(icon(start!)).toBe('jump');
    expect(icon(end!)).toBe('jumpEnd');
    expect(start!.querySelector('[data-testid="jump-marker-label"]')!.textContent).toBe('4 → 5 ×2');
    expect(start!.style.background).toBe(color(fixture, withAlpha(TUNABLES.colors.jumpPalette[0]!, TUNABLES.colors.markerFillOpacity)));
  });

  it('MRK-030 MRK-035 chips stand at the edge of their side, and the label width is limited', async () => {
    const { chips } = await mount([point('bookmark'), point('stop', '3')]);
    const gap = TUNABLES.layout.markerGapPx;
    expect(parseFloat(chips('bookmark')[0]!.style.left)).toBe(gap);
    expect(parseFloat(chips('stop')[0]!.style.left)).toBe(PAGE.width - gap); // unmeasured in the test DOM: width 0
    expect(parseFloat(chips('stop')[0]!.style.maxWidth)).toBe(TUNABLES.layout.markerMaxWidthPx);
  });

  it('MRK-044 a tap on any chip emits its mark; the chip of the selected mark is marked', async () => {
    const jump = { kind: 'jump', id: 5 } as const;
    const { fixture, chips } = await mount([marker({ mark: jump, key: 'jump:5' }), point('stop', '3')], jump);
    const taps: MarkMarker['mark'][] = [];
    fixture.componentInstance.markerTap.subscribe((tapped) => taps.push(tapped.mark));
    chips('stop')[0]!.click();
    chips('jump')[0]!.click();
    expect(taps).toEqual([{ kind: 'stop', at: { pageIndex: 0, system: 1 } }, jump]);
    expect(chips('jump')[0]!.classList.contains('selected')).toBe(true);
    expect(chips('stop')[0]!.classList.contains('selected')).toBe(false);
  });
});
