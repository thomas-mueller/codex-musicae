/**
 * Fixtures: core/metadata, the detection parameters of schema 3 and the conversion of schema 2 levels
 * Requirements: SAV-019, SAV-003, DET-031
 * Expected values were derived by hand from the contract. Do not edit them without recording the reason in docs/changelog.md.
 */
import type { DetectionParams } from '../detection-params';
import { EMPTY_SYSTEM_MARKS } from '../marks';
import type { EmbeddedMetadata, MetadataPage, ParseResult } from '../metadata';

const FILE: DetectionParams = { minSystemWidth: 0.5, maxSystemWidth: 1, minSystemHeight: 0, maxSystemHeight: 1, dpi: 150 };
const OWN: DetectionParams = { minSystemWidth: 0.3, maxSystemWidth: 0.9, minSystemHeight: 0.02, maxSystemHeight: 0.25, dpi: 200 };
const text = (p: DetectionParams): string =>
  `{"minSystemWidth":${p.minSystemWidth},"maxSystemWidth":${p.maxSystemWidth},"minSystemHeight":${p.minSystemHeight},"maxSystemHeight":${p.maxSystemHeight},"dpi":${p.dpi}}`;
const PAGE: MetadataPage = { pageIndex: 0, width: 595, height: 842, state: 'done', systems: [{ x: 50, y: 100, width: 495, height: 120 }] };
const PAGE_TEXT = '{"pageIndex":0,"width":595,"height":842,"state":"done","systems":[[50,100,495,120]]';
const MARKS_TEXT = '"marks":{"jumps":[],"bookmarks":[],"stops":[],"breaks":[],"start":null,"nextJumpId":1,"nextBookmarkId":1}';
const fileText = (version: number, detection: string): string =>
  `{"schemaVersion":${version},"appVersion":"v1.8.0","pageCount":1,"detection":${detection},${MARKS_TEXT},"aspectRatio":{}}`;
const metadata = (params: DetectionParams, page: MetadataPage = PAGE): EmbeddedMetadata => ({
  schemaVersion: 3, appVersion: 'v1.8.0', pageCount: 1, detection: { params, pages: [page] }, marks: EMPTY_SYSTEM_MARKS, aspectRatio: {},
});

export const paramsSerializeCases: ReadonlyArray<{ id: string; name: string; metadata: EmbeddedMetadata; expectedText: string }> = [
  { id: 'SP01', name: 'the five parameters of the file', metadata: metadata(FILE), expectedText: fileText(3, `{"params":${text(FILE)},"pages":[${PAGE_TEXT}}]}`) },
  { id: 'SP02', name: 'a page with its own set, written after its systems', metadata: metadata(FILE, { ...PAGE, params: OWN }), expectedText: fileText(3, `{"params":${text(FILE)},"pages":[${PAGE_TEXT},"params":${text(OWN)}}]}`) },
  { id: 'SP03', name: 'a page set equal to the file set is not written', metadata: metadata(FILE, { ...PAGE, params: { ...FILE } }), expectedText: fileText(3, `{"params":${text(FILE)},"pages":[${PAGE_TEXT}}]}`) },
  { id: 'SP04', name: 'values are rounded to 2 decimals', metadata: metadata({ ...FILE, minSystemWidth: 0.123456 }), expectedText: fileText(3, `{"params":${text({ ...FILE, minSystemWidth: 0.12 })},"pages":[${PAGE_TEXT}}]}`) },
];

const ok = (value: EmbeddedMetadata): ParseResult => ({ kind: 'ok', value, pendingV1Marks: null });
const invalid = (reason: string): ParseResult => ({ kind: 'invalid', reason });
const withParams = (patch: Record<string, unknown>): string => fileText(3, JSON.stringify({ params: { ...FILE, ...patch }, pages: [] }));
const withPageParams = (own: unknown): string => fileText(3, `{"params":${text(FILE)},"pages":[${PAGE_TEXT},"params":${JSON.stringify(own)}}]}`);
const level = (name: string, extra = ''): string => fileText(2, `{"level":"${name}","pages":[${PAGE_TEXT}${extra}}]}`);

export const paramsParseCases: ReadonlyArray<{ id: string; name: string; text: string; expected: ParseResult }> = [
  { id: 'PP01', name: 'a file set and a page set', text: withPageParams(OWN), expected: ok(metadata(FILE, { ...PAGE, params: OWN })) },
  { id: 'PP02', name: 'a page without its own set has no params key', text: fileText(3, `{"params":${text(FILE)},"pages":[${PAGE_TEXT}}]}`), expected: ok(metadata(FILE)) },
  { id: 'PP03', name: 'no parameter set', text: fileText(3, '{"pages":[]}'), expected: invalid('detection.params') },
  { id: 'PP04', name: 'a level in schema 3 is not a parameter set', text: fileText(3, '{"level":"fast","pages":[]}'), expected: invalid('detection.params') },
  { id: 'PP05', name: 'a missing value', text: withParams({ minSystemWidth: undefined }), expected: invalid('detection.params.minSystemWidth') },
  { id: 'PP06', name: 'a negative size', text: withParams({ minSystemHeight: -0.1 }), expected: invalid('detection.params.minSystemHeight') },
  { id: 'PP07', name: 'a size above the page', text: withParams({ maxSystemWidth: 1.01 }), expected: invalid('detection.params.maxSystemWidth') },
  { id: 'PP08', name: 'a size that is no number', text: withParams({ maxSystemHeight: '1' }), expected: invalid('detection.params.maxSystemHeight') },
  { id: 'PP09', name: 'a maximum width under the minimum', text: withParams({ minSystemWidth: 0.6, maxSystemWidth: 0.5 }), expected: invalid('detection.params.maxSystemWidth') },
  { id: 'PP10', name: 'a maximum height under the minimum', text: withParams({ minSystemHeight: 0.6, maxSystemHeight: 0.5 }), expected: invalid('detection.params.maxSystemHeight') },
  { id: 'PP11', name: 'a resolution of 0', text: withParams({ dpi: 0 }), expected: invalid('detection.params.dpi') },
  { id: 'PP12', name: 'a fractional resolution', text: withParams({ dpi: 150.5 }), expected: invalid('detection.params.dpi') },
  { id: 'PP13', name: 'an invalid page set is named by its page', text: withPageParams({ ...OWN, dpi: -1 }), expected: invalid('detection.pages[0].params.dpi') },
  { id: 'PP14', name: 'a page set that is no object', text: withPageParams(null), expected: invalid('detection.pages[0].params') },
  { id: 'PU2-01', name: 'schema 2 fast is 100 dpi', text: level('fast'), expected: ok(metadata({ ...FILE, dpi: 100 })) },
  { id: 'PU2-02', name: 'schema 2 standard is 150 dpi', text: level('standard'), expected: ok(metadata(FILE)) },
  { id: 'PU2-03', name: 'schema 2 fine is 200 dpi with a minimum width of 0.4', text: level('fine'), expected: ok(metadata({ ...FILE, minSystemWidth: 0.4, dpi: 200 })) },
  { id: 'PU2-04', name: 'schema 2 knows no page sets: the key is ignored', text: level('standard', ',"params":1'), expected: ok(metadata(FILE)) },
  { id: 'PU2-05', name: 'an unknown level of schema 2', text: level('slow'), expected: invalid('detection.level') },
  { id: 'PU2-06', name: 'a level named like an object property is unknown', text: level('toString'), expected: invalid('detection.level') },
];
