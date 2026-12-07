// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { DEFAULT_PAGE_VIEW, nextPageView, previewPageView, readPageView, restoredPageView, storedPageView } from './page-view';
import type { PageView, PageViewBox } from './page-view';

type Click = [PageViewBox, boolean];
const after = (...clicks: Click[]): PageView => clicks.reduce((view, [box, checked]) => nextPageView(view, box, checked), DEFAULT_PAGE_VIEW);
const set = (box: PageViewBox, checked = true): Click => [box, checked];
const written = ({ numbers, highlight }: PageView) => [numbers, highlight];
const shown = (...clicks: Click[]) => written(after(...clicks));

describe('page view', () => {
  it('ORG-060 at the start the systems are numbered, no slide is highlighted and the marks show', () => {
    expect(DEFAULT_PAGE_VIEW).toEqual({ numbers: 'system', highlight: 'none', marks: true });
  });

  it('ORG-060 systems and slides are never numbered together, and slide numbers need the highlight', () => {
    expect(shown(set('numberSlides'))).toEqual(['system', 'none']);
    expect(shown(set('highlightSlides'))).toEqual(['system', 'slides']);
    expect(shown(set('highlightSlides'), set('numberSlides'))).toEqual(['slide', 'slides']);
    expect(shown(set('highlightSlides'), set('numberSlides'), set('numberSystems'))).toEqual(['system', 'slides']);
    expect(shown(set('highlightSlides'), set('numberSlides'), set('highlightSlides', false))).toEqual(['system', 'none']);
    expect(shown(set('numberSystems', false), set('highlightSlides'), set('highlightSlides', false))).toEqual(['none', 'none']);
  });

  it('ORG-026 ORG-060 systems or slides are highlighted, never both', () => {
    expect(shown(set('highlightSystems'))).toEqual(['system', 'systems']);
    expect(shown(set('highlightSlides'), set('numberSlides'), set('highlightSystems'))).toEqual(['system', 'systems']);
    expect(shown(set('highlightSystems'), set('highlightSlides'))).toEqual(['system', 'slides']);
    expect(shown(set('highlightSystems'), set('highlightSystems', false))).toEqual(['system', 'none']);
  });

  it('ORG-063 the preview highlights and numbers the slides, whatever else is checked', () => {
    for (const view of [DEFAULT_PAGE_VIEW, after(set('highlightSystems'), set('numberSystems', false))]) {
      expect(written(previewPageView(view))).toEqual(['slide', 'slides']);
    }
    expect(previewPageView(after(set('showMarks', false))).marks).toBe(false);
  });

  it('ORG-063 a view that highlights the slides anyway is its own preview', () => {
    const view = after(set('highlightSlides'));
    expect(previewPageView(view)).toBe(view);
  });

  it('ORG-060 the session keeps what differs from the start', () => {
    expect(storedPageView(DEFAULT_PAGE_VIEW)).toEqual({});
    const view = after(set('highlightSlides'), set('numberSlides'), set('showMarks', false));
    expect(restoredPageView(readPageView({ ...storedPageView(view) }))).toEqual(view);
    const systems = after(set('highlightSystems'));
    expect(restoredPageView(readPageView({ ...storedPageView(systems) }))).toEqual(systems);
    expect(restoredPageView(readPageView({ numbers: 'slide' }))).toEqual(DEFAULT_PAGE_VIEW);
    expect(restoredPageView(readPageView({ numbers: 'x', highlight: 'bars', hideMarks: 'yes' }))).toEqual(DEFAULT_PAGE_VIEW);
  });
});
