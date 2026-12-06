import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIcon } from '@angular/material/icon';

import { TUNABLES } from '../../../config/tunables';

@Component({ selector: 'app-test-icons', imports: [MatIcon], template: '@for (name of names; track name) {<mat-icon [svgIcon]="name" />}' })
class Icons {
  protected readonly names = Object.keys(TUNABLES.icons);
}

describe('provideSvgIcons', () => {
  it('UIX-010 every key of T:icons is registered and draws its symbol with the view box of the sprite', async () => {
    const fixture = TestBed.createComponent(Icons);
    await fixture.whenStable();
    const icons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('mat-icon'));
    expect(icons).toHaveLength(Object.keys(TUNABLES.icons).length);
    for (const icon of icons) {
      const name = icon.getAttribute('data-mat-icon-name');
      expect(icon.querySelector('svg')?.getAttribute('viewBox'), name ?? '').toBeTruthy();
      expect(icon.querySelector('svg path'), name ?? '').not.toBeNull();
      expect(icon.getAttribute('aria-hidden'), name ?? '').toBe('true');
    }
  });
});
