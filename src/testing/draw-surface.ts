import { TestBed } from '@angular/core/testing';

import { DrawSurfaces, slideDrawSurface } from '../app/input/draw-surface';
import { SlideNavStore } from '../app/state/slide-nav.store';

type Slide = Parameters<typeof slideDrawSurface>[1];

/** Attaches a slide to draw on, as the slide view does; what a spec does not name does nothing. Returns the detach. */
export function attachSlide(slide: Partial<Slide> & Pick<Slide, 'composition'>): () => void {
  const idle = () => undefined;
  return TestBed.inject(DrawSurfaces).attach(
    slideDrawSurface(TestBed.inject(SlideNavStore), { live: { begin: idle, add: idle, clear: idle }, hide: idle, drag: idle, drop: idle, ...slide }),
  );
}
