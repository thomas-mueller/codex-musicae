import { EnvironmentProviders, inject, provideEnvironmentInitializer } from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';

/**
 * Registers the icons of an app for `<mat-icon svgIcon="…">`: each key of `names` draws the symbol of `sprite` whose id is
 * its value, so templates never name a glyph. The sprite is text of the bundle: icons are there from the first frame, without
 * a request. UIX-010
 */
export function provideSvgIcons(sprite: string, names: Readonly<Record<string, string>>): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const registry = inject(MatIconRegistry);
    const sanitizer = inject(DomSanitizer);
    const parsed = new DOMParser().parseFromString(sprite, 'image/svg+xml');
    const symbols = new Map(Array.from(parsed.querySelectorAll('symbol'), (symbol) => [symbol.id, symbol]));
    for (const [name, id] of Object.entries(names)) {
      const symbol = symbols.get(id);
      if (symbol !== undefined) {
        const svg = `<svg viewBox="${symbol.getAttribute('viewBox')}">${symbol.innerHTML}</svg>`;
        // the text of the app's own bundle, never of a document or a request
        registry.addSvgIconLiteral(name, sanitizer.bypassSecurityTrustHtml(svg));
      }
    }
  });
}
