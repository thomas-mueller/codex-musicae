/**
 * core/page-view — what a file shows over its pages: the numbers, the highlight and the user's marks.
 * Requirements: ORG-060, ORG-063, ORG-065, ORG-069.
 */

/** Systems and slides are never numbered together. */
type Numbering = 'system' | 'slide' | 'none';

/** Systems and slides are never highlighted together either. */
type Highlight = 'none' | 'systems' | 'slides';

export interface PageView {
  readonly numbers: Numbering;
  readonly highlight: Highlight;
  readonly marks: boolean;
}

export const DEFAULT_PAGE_VIEW: PageView = { numbers: 'none', highlight: 'none', marks: true };

/** A box of the user. */
export type PageViewBox = 'numberSystems' | 'highlightSystems' | 'highlightSlides' | 'numberSlides' | 'showMarks';

/**
 * ORG-063: what shows for a while after a change of the slide format: the slides highlighted and numbered. A view that
 * highlights the slides anyway stays as it is.
 */
export function previewPageView(view: PageView): PageView {
  return view.highlight === 'slides' ? view : { ...view, highlight: 'slides', numbers: 'slide' };
}

/**
 * ORG-069: the numbers the pages show while a tool of the organization strip is active or a detection runs: a view that is
 * unchanged from the start (nothing highlighted, nothing numbered) shows the system numbers meanwhile; any choice of the user stands.
 */
export function workingPageView(view: PageView, working: boolean): PageView {
  return working && view.numbers === DEFAULT_PAGE_VIEW.numbers && view.highlight === DEFAULT_PAGE_VIEW.highlight ? { ...view, numbers: 'system' } : view;
}

/** A highlight box checks its highlight in place of the other; leaving the slide highlight takes the slide numbers away. */
function highlighted(view: PageView, highlight: Highlight): PageView {
  return { ...view, highlight, numbers: highlight !== 'slides' && view.numbers === 'slide' ? 'none' : view.numbers };
}

/** The view after the user set a box. */
export function nextPageView(view: PageView, box: PageViewBox, checked: boolean): PageView {
  switch (box) {
    case 'showMarks':
      return { ...view, marks: checked };
    case 'numberSystems':
      return { ...view, numbers: checked ? 'system' : 'none' };
    case 'numberSlides':
      return view.highlight === 'slides' ? { ...view, numbers: checked ? 'slide' : 'none' } : view;
    case 'highlightSystems':
      return highlighted(view, checked ? 'systems' : 'none');
    case 'highlightSlides':
      return highlighted(view, checked ? 'slides' : 'none');
  }
}

/** The choices as the session stores them: only what differs from the start. */
export interface StoredPageView {
  readonly numbers?: 'system' | 'slide';
  readonly highlight?: 'systems' | 'slides';
  readonly hideMarks?: true;
}

export function storedPageView({ numbers, highlight, marks }: PageView): StoredPageView {
  return {
    ...(numbers === 'none' ? {} : { numbers }),
    ...(highlight === 'none' ? {} : { highlight }),
    ...(marks ? {} : { hideMarks: true as const }),
  };
}

/** Anything may be stored: a value that is none of the stored ones is the start value. */
export function readPageView(stored: Readonly<Record<string, unknown>>): StoredPageView {
  const { numbers, highlight, hideMarks } = stored;
  return {
    ...(numbers === 'system' || numbers === 'slide' ? { numbers } : {}),
    ...(highlight === 'systems' || highlight === 'slides' ? { highlight } : {}),
    ...(hideMarks === true ? { hideMarks } : {}),
  };
}

export function restoredPageView({ numbers, highlight, hideMarks }: StoredPageView): PageView {
  // highlighted(): slide numbers without their highlight are no state of the boxes
  return highlighted({ numbers: numbers ?? 'none', highlight: highlight ?? 'none', marks: hideMarks !== true }, highlight ?? 'none');
}
