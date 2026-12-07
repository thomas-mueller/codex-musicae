/**
 * core/layout — size class and width of the layout. Requirements: UIX-003, UIX-068, FIL-024.
 */
type SizeClass = 'compact' | 'expanded';

/** 'compact' if width < compactMaxWidthPx OR height < compactMaxHeightPx, else 'expanded' (limits are exclusive upper bounds). */
export function sizeClassOf(
  width: number,
  height: number,
  limits: { readonly compactMaxWidthPx: number; readonly compactMaxHeightPx: number },
): SizeClass {
  return width < limits.compactMaxWidthPx || height < limits.compactMaxHeightPx ? 'compact' : 'expanded';
}

/** FIL-024: too narrow for the file buttons of the top bar. A width of 0 means not measured yet and is not narrow. */
export function isNarrow(width: number, limits: { readonly compactMaxWidthPx: number }): boolean {
  return width > 0 && width < limits.compactMaxWidthPx;
}

/** UIX-068: beside the score and open at start, beside it and closed, or over it. */
type SidenavLayout = 'wide' | 'medium' | 'overlay';

/** 'overlay' in the compact size class, else 'wide' from sidenavWideMinWidthPx on and 'medium' below. */
export function sidenavLayoutOf(
  width: number,
  height: number,
  limits: { readonly compactMaxWidthPx: number; readonly compactMaxHeightPx: number; readonly sidenavWideMinWidthPx: number },
): SidenavLayout {
  if (sizeClassOf(width, height, limits) === 'compact') {
    return 'overlay';
  }
  return width >= limits.sidenavWideMinWidthPx ? 'wide' : 'medium';
}
