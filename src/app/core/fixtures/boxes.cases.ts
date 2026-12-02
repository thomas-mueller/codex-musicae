/**
 * Fixtures: core/boxes and the insertion rule of core/marks
 * Requirements: ORG-036..ORG-039, MRK-013, MRK-015
 * Expected values were derived by hand from the contract.
 * Do not edit expected values without recording the reason in docs/changelog.md.
 */
import type { InsertedSystem } from '../boxes';
import type { Rect, Size } from '../geometry';
import { EMPTY_SYSTEM_MARKS } from '../marks';
import type { FileRef, SystemMarks, SystemRef } from '../marks';

const r = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });
const s = (pageIndex: number, system: number): SystemRef => ({ pageIndex, system });
const f = (file: string, pageIndex: number, system: number): FileRef => ({ file, pageIndex, system });
const marks = (patch: Partial<SystemMarks> = {}): SystemMarks => ({ ...EMPTY_SYSTEM_MARKS, ...patch });

export const PAGE: Size = { width: 600, height: 800 };

const TOP = r(50, 100, 500, 80);
const MIDDLE = r(50, 300, 500, 80);
const BOTTOM = r(50, 500, 500, 80);
const ALL = [TOP, MIDDLE, BOTTOM];

export const insertSystemCases: ReadonlyArray<{
  id: string; req?: string; name: string; boxes: Rect[]; rect: Rect; expected: InsertedSystem | null;
}> = [
  { id: 'I01', name: 'first system of an empty page', boxes: [], rect: TOP, expected: { boxes: [TOP], system: 1 } },
  { id: 'I02', name: 'above all systems', boxes: ALL, rect: r(50, 10, 500, 60),
    expected: { boxes: [r(50, 10, 500, 60), TOP, MIDDLE, BOTTOM], system: 1 } },
  { id: 'I03', name: 'between two systems', boxes: ALL, rect: r(50, 200, 500, 60),
    expected: { boxes: [TOP, r(50, 200, 500, 60), MIDDLE, BOTTOM], system: 2 } },
  { id: 'I04', name: 'below all systems', boxes: ALL, rect: r(50, 700, 500, 60),
    expected: { boxes: [TOP, MIDDLE, BOTTOM, r(50, 700, 500, 60)], system: 4 } },
  { id: 'I05', name: 'equal top, further left comes first', boxes: [r(300, 100, 200, 80)], rect: r(50, 100, 200, 80),
    expected: { boxes: [r(50, 100, 200, 80), r(300, 100, 200, 80)], system: 1 } },
  { id: 'I06', name: 'equal top, further right comes second', boxes: [r(50, 100, 200, 80)], rect: r(300, 100, 200, 80),
    expected: { boxes: [r(50, 100, 200, 80), r(300, 100, 200, 80)], system: 2 } },
  { id: 'I07', name: 'equal top and left comes after the existing box', boxes: [TOP, MIDDLE], rect: r(50, 100, 200, 40),
    expected: { boxes: [TOP, r(50, 100, 200, 40), MIDDLE], system: 2 } },
  { id: 'I08', name: 'an overlapping box removes nothing', boxes: ALL, rect: r(50, 150, 500, 200),
    expected: { boxes: [TOP, r(50, 150, 500, 200), MIDDLE, BOTTOM], system: 2 } },
  { id: 'I09', name: 'a box inside another one', boxes: [TOP], rect: r(100, 120, 100, 20),
    expected: { boxes: [TOP, r(100, 120, 100, 20)], system: 2 } },
  { id: 'I10', name: 'the top decides before the left', boxes: [r(10, 200, 100, 50)], rect: r(400, 100, 100, 50),
    expected: { boxes: [r(400, 100, 100, 50), r(10, 200, 100, 50)], system: 1 } },
  { id: 'I11', name: 'unsorted input comes out in reading order', boxes: [BOTTOM, TOP], rect: MIDDLE,
    expected: { boxes: [TOP, MIDDLE, BOTTOM], system: 2 } },
  { id: 'I12', name: 'partly outside at the top left is clamped', boxes: [TOP], rect: r(-20, -30, 120, 90),
    expected: { boxes: [r(0, 0, 100, 60), TOP], system: 1 } },
  { id: 'I13', name: 'partly outside at the bottom right is clamped', boxes: [], rect: r(550, 750, 100, 100),
    expected: { boxes: [r(550, 750, 50, 50)], system: 1 } },
  { id: 'I14', name: 'larger than the page becomes the page', boxes: [], rect: r(-10, -10, 700, 900),
    expected: { boxes: [r(0, 0, 600, 800)], system: 1 } },
  { id: 'I15', name: 'fully outside the page is rejected', boxes: ALL, rect: r(700, 100, 50, 50), expected: null },
  { id: 'I16', name: 'touching the page edge from outside is rejected', boxes: ALL, rect: r(100, -50, 50, 50), expected: null },
  { id: 'I17', name: 'no width is rejected', boxes: ALL, rect: r(100, 100, 0, 50), expected: null },
  { id: 'I18', name: 'no height is rejected', boxes: ALL, rect: r(100, 100, 50, 0), expected: null },
  { id: 'I19', name: 'a size that rounds to nothing is rejected', boxes: [], rect: r(100, 100, 50, 0.004), expected: null },
  { id: 'I20', name: 'the new box is rounded as it is saved', boxes: [], rect: r(10.123456, 20.987654, 100.005001, 50.004999),
    expected: { boxes: [r(10.12, 20.99, 100.01, 50)], system: 1 } },
  { id: 'I21', name: 'a top that rounds to an equal top is ordered by the left', boxes: [r(300, 100, 100, 50)],
    rect: r(50, 100.004, 100, 50), expected: { boxes: [r(50, 100, 100, 50), r(300, 100, 100, 50)], system: 1 } },
];

export const removeSystemBoxCases: ReadonlyArray<{
  id: string; req?: string; name: string; boxes: Rect[]; system: number; expected: Rect[] | null;
}> = [
  { id: 'R01', name: 'first system', boxes: ALL, system: 1, expected: [MIDDLE, BOTTOM] },
  { id: 'R02', name: 'middle system', boxes: ALL, system: 2, expected: [TOP, BOTTOM] },
  { id: 'R03', name: 'last system', boxes: ALL, system: 3, expected: [TOP, MIDDLE] },
  { id: 'R04', name: 'only system leaves the page empty', boxes: [TOP], system: 1, expected: [] },
  { id: 'R05', name: 'the number counts in reading order', boxes: [BOTTOM, TOP, MIDDLE], system: 1, expected: [MIDDLE, BOTTOM] },
  { id: 'R06', name: 'number 0 does not exist', boxes: ALL, system: 0, expected: null },
  { id: 'R07', name: 'number above the count does not exist', boxes: ALL, system: 4, expected: null },
  { id: 'R08', name: 'a fraction is no number', boxes: ALL, system: 1.5, expected: null },
  { id: 'R09', name: 'an empty page has no system', boxes: [], system: 1, expected: null },
];

const DRAWN = r(100, 100, 200, 100);

export const hintBoxCases: ReadonlyArray<{
  id: string; req: string; name: string; rect: Rect; components: Rect[]; expected: Rect | null;
}> = [
  { id: 'H01', req: 'ORG-038', name: 'no components at all', rect: DRAWN, components: [], expected: null },
  { id: 'H02', req: 'ORG-038', name: 'no component inside', rect: DRAWN, components: [r(10, 10, 20, 20), r(400, 400, 20, 20)],
    expected: null },
  { id: 'H03', req: 'ORG-038', name: 'a component crossing an edge does not count', rect: DRAWN,
    components: [r(90, 120, 50, 20), r(280, 120, 50, 20), r(120, 90, 20, 50), r(120, 180, 20, 50)], expected: null },
  { id: 'H04', req: 'ORG-038', name: 'a component around the rectangle does not count', rect: DRAWN,
    components: [r(0, 0, 600, 800)], expected: null },
  { id: 'H05', req: 'ORG-037', name: 'one component', rect: DRAWN, components: [r(120, 130, 50, 20)],
    expected: r(120, 130, 50, 20) },
  { id: 'H06', req: 'ORG-037', name: 'two components are combined', rect: DRAWN,
    components: [r(120, 130, 50, 20), r(220, 160, 50, 20)], expected: r(120, 130, 150, 50) },
  { id: 'H07', req: 'ORG-037', name: 'many components in any order', rect: DRAWN,
    components: [r(200, 150, 10, 10), r(110, 160, 10, 10), r(280, 140, 10, 10), r(150, 105, 10, 10), r(160, 185, 10, 10)],
    expected: r(110, 105, 180, 90) },
  { id: 'H08', req: 'ORG-037', name: 'a component on the edges counts', rect: DRAWN, components: [DRAWN], expected: DRAWN },
  { id: 'H09', req: 'ORG-037', name: 'components outside or crossing are left out', rect: DRAWN,
    components: [r(120, 130, 50, 20), r(90, 110, 50, 20), r(500, 500, 10, 10)], expected: r(120, 130, 50, 20) },
  { id: 'H10', req: 'ORG-037', name: 'nested components give the outer one', rect: DRAWN,
    components: [r(130, 130, 10, 10), r(120, 120, 100, 50)], expected: r(120, 120, 100, 50) },
  { id: 'H11', req: 'ORG-037', name: 'a rectangle partly outside the page', rect: r(-50, -50, 150, 150),
    components: [r(0, 0, 40, 40), r(60, 70, 40, 30)], expected: r(0, 0, 100, 100) },
];

const BEFORE_INSERT = marks({
  jumps: [
    { id: 1, from: s(0, 3), to: s(0, 1), pass: 1 },
    { id: 2, from: s(0, 1), to: s(1, 2), pass: 1, text: 'coda' },
    { id: 3, from: s(0, 2), to: f('b.pdf', 0, 2), pass: 2 },
  ],
  bookmarks: [{ id: 1, at: s(0, 2), ref: f('b.pdf', 0, 3) }, { id: 2, at: s(1, 2) }],
  stops: [{ at: s(0, 1) }, { at: s(0, 2), text: 'wait' }],
  breaks: [{ at: s(0, 2) }, { at: s(1, 1) }],
  start: { at: s(0, 2) },
  nextJumpId: 4,
  nextBookmarkId: 3,
});

export const insertMarksCases: ReadonlyArray<{
  id: string; name: string; marks: SystemMarks; inserted: SystemRef; expected: SystemMarks;
}> = [
  { id: 'M01', name: 'marks at and after the new number move down by one', marks: BEFORE_INSERT, inserted: s(0, 2),
    expected: marks({
      jumps: [
        { id: 1, from: s(0, 4), to: s(0, 1), pass: 1 },
        { id: 2, from: s(0, 1), to: s(1, 2), pass: 1, text: 'coda' },
        { id: 3, from: s(0, 3), to: f('b.pdf', 0, 2), pass: 2 },
      ],
      bookmarks: [{ id: 1, at: s(0, 3), ref: f('b.pdf', 0, 3) }, { id: 2, at: s(1, 2) }],
      stops: [{ at: s(0, 1) }, { at: s(0, 3), text: 'wait' }],
      breaks: [{ at: s(0, 3) }, { at: s(1, 1) }],
      start: { at: s(0, 3) },
      nextJumpId: 4,
      nextBookmarkId: 3,
    }) },
  { id: 'M02', name: 'a new first system moves every mark of its page', marks: BEFORE_INSERT, inserted: s(0, 1),
    expected: marks({
      jumps: [
        { id: 1, from: s(0, 4), to: s(0, 2), pass: 1 },
        { id: 2, from: s(0, 2), to: s(1, 2), pass: 1, text: 'coda' },
        { id: 3, from: s(0, 3), to: f('b.pdf', 0, 2), pass: 2 },
      ],
      bookmarks: [{ id: 1, at: s(0, 3), ref: f('b.pdf', 0, 3) }, { id: 2, at: s(1, 2) }],
      stops: [{ at: s(0, 2) }, { at: s(0, 3), text: 'wait' }],
      breaks: [{ at: s(0, 3) }, { at: s(1, 1) }],
      start: { at: s(0, 3) },
      nextJumpId: 4,
      nextBookmarkId: 3,
    }) },
  { id: 'M03', name: 'a new last system moves nothing', marks: BEFORE_INSERT, inserted: s(0, 4), expected: BEFORE_INSERT },
  { id: 'M04', name: 'a page without marks moves nothing', marks: BEFORE_INSERT, inserted: s(2, 1), expected: BEFORE_INSERT },
  { id: 'M05', name: 'only the marks of the page of the new system move', marks: BEFORE_INSERT, inserted: s(1, 1),
    expected: marks({
      ...BEFORE_INSERT,
      jumps: [
        { id: 1, from: s(0, 3), to: s(0, 1), pass: 1 },
        { id: 2, from: s(0, 1), to: s(1, 3), pass: 1, text: 'coda' },
        { id: 3, from: s(0, 2), to: f('b.pdf', 0, 2), pass: 2 },
      ],
      bookmarks: [{ id: 1, at: s(0, 2), ref: f('b.pdf', 0, 3) }, { id: 2, at: s(1, 3) }],
      breaks: [{ at: s(0, 2) }, { at: s(1, 2) }],
    }) },
  { id: 'M06', name: 'no marks stay no marks', marks: marks(), inserted: s(0, 1), expected: marks() },
];
