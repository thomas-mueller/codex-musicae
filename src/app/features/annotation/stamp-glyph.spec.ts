import { TestBed } from '@angular/core/testing';

import { STAMP_SHAPES } from '../../../config/stamp-shapes';
import { StampGlyph } from './stamp-glyph';

const SPAN = 1.1;
const EM_PX = 40;

async function show(symbol: string, span: number | null) {
  const fixture = TestBed.createComponent(StampGlyph);
  fixture.componentRef.setInput('symbol', symbol);
  fixture.componentRef.setInput('emPx', EM_PX);
  fixture.componentRef.setInput('span', span);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('StampGlyph', () => {
  it('ANN-047 without a span it is as large as the stamp; with one it fills a cell and shrinks what is wider', async () => {
    const [left, , right] = STAMP_SHAPES['fine']!.box;
    const exact = await show('fine', null);
    expect(parseFloat(exact.style.width)).toBeCloseTo((right - left) * EM_PX, 6);
    const cell = await show('fine', SPAN);
    expect(parseFloat(cell.style.width)).toBeCloseTo(SPAN * EM_PX, 6);
    const text = cell.querySelector<HTMLElement>('.text')!;
    expect(text.textContent).toBe('Fine');
    expect(parseFloat(text.style.fontSize) * (right - left)).toBeCloseTo(SPAN * EM_PX, 6);
  });

  it('ANN-058 an altered note name is drawn as text and the outline of its sharp or flat', async () => {
    const element = await show('name-en-C-sharp', null);
    expect(element.querySelector('text')?.textContent).toBe('C');
    expect(element.querySelector('path')?.getAttribute('d')).toMatch(/^M/);
  });
});
