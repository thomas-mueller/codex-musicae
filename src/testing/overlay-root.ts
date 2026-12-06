import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';

/** Where menus, popovers and sheets are rendered: outside their component, in the body of the test page. */
export const overlayRoot = (): HTMLElement => TestBed.inject(DOCUMENT).body;
