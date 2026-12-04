import { Renderer2 } from '@angular/core';

import type { Edges } from '../../core';

const SAFE_AREA_CLASS = 'cm-safe-area';

/**
 * The window without its safe-area insets (notch, home indicator), measured with a probe that CSS lays out.
 * UNVERIFIED(ios): the insets are zero in every browser the tests run in.
 */
export function screenEdges(document: Document, renderer: Renderer2): Edges {
  const probe = renderer.createElement('div') as HTMLElement;
  renderer.addClass(probe, SAFE_AREA_CLASS);
  renderer.appendChild(document.body, probe);
  const { left, top, right, bottom } = probe.getBoundingClientRect();
  renderer.removeChild(document.body, probe);
  return { left, top, right, bottom };
}
