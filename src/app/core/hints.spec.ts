import { HINT_IDS, hintsFor, planHints, readHintStartup } from './hints';
import type { HintFacts, HintId } from './hints';

const NONE: HintFacts = { fileOpen: false, detecting: false, systemsShown: false, mode: 'organization', narrow: false, hasJump: false, hasBreak: false };
const ORGANIZATION: HintFacts = { ...NONE, fileOpen: true, systemsShown: true };
const ANNOTATION: HintFacts = { ...ORGANIZATION, mode: 'annotation' };
const NARROW_ORGANIZATION: HintFacts = { ...ORGANIZATION, narrow: true };
const NARROW_ANNOTATION: HintFacts = { ...ANNOTATION, narrow: true };
const current = (facts: HintFacts, shown: readonly HintId[] = [], enabled = true) => planHints(facts, shown, enabled).current;
const before = (id: HintId): HintId[] => HINT_IDS.slice(0, HINT_IDS.indexOf(id));

describe('hints', () => {
  it('HNT-001 HNT-003 there are exactly the hints of both layouts; none is for the refine tool or the detected systems', () => {
    expect(HINT_IDS).toHaveLength(12);
  });

  it.each<[string, HintFacts, HintId | null]>([
    ['no file is open', NONE, 'openFile'],
    ['detection runs', { ...NONE, fileOpen: true, detecting: true }, 'detectionProgress'],
    ['systems are shown in organization mode', ORGANIZATION, 'detectionTools'],
    ['systems are shown in annotation mode', ANNOTATION, 'aspectRatio'],
    ['a file is open and nothing else happens', { ...NONE, fileOpen: true }, null],
  ])('HNT-002 first hint when %s', (_name, facts, expected) => {
    expect(current(facts)).toBe(expected);
  });

  it('HNT-002 the hints follow in workflow order, one at a time', () => {
    const order: Array<[HintFacts, HintId]> = [
      [ORGANIZATION, 'detectionTools'],
      [ORGANIZATION, 'markTools'],
      [ORGANIZATION, 'markJump'],
      [ORGANIZATION, 'markBreak'],
      [NARROW_ORGANIZATION, 'toolsOrganization'],
      [ORGANIZATION, 'annotationMode'],
      [ANNOTATION, 'aspectRatio'],
      [ANNOTATION, 'penColor'],
    ];
    for (const [facts, id] of order) {
      expect(current(facts, before(id)), id).toBe(id);
    }
    expect(current(ORGANIZATION, before('annotationMode').concat('annotationMode'))).toBeNull();
    expect(current(ANNOTATION, before('slideMode'))).toBe('slideMode');
  });

  it('HNT-014 the narrow layout has one hint per mode for its tools instead of those of single tools', () => {
    expect(hintsFor(true)).toEqual(['openFile', 'detectionProgress', 'toolsOrganization', 'annotationMode', 'aspectRatio', 'toolsAnnotation', 'slideMode']);
    expect(hintsFor(false)).toEqual(['openFile', 'detectionProgress', 'detectionTools', 'markTools', 'markJump', 'markBreak', 'annotationMode', 'aspectRatio', 'penColor', 'slideMode']);
    expect(current(NARROW_ORGANIZATION)).toBe('toolsOrganization');
    expect(current(NARROW_ORGANIZATION, ['toolsOrganization'])).toBe('annotationMode');
    expect(current(NARROW_ANNOTATION, ['aspectRatio'])).toBe('toolsAnnotation');
    expect(current(ORGANIZATION, [])).toBe('detectionTools');
  });

  it('HNT-002 a hint that was shown is not shown again', () => {
    expect(current(NONE, ['openFile'])).toBeNull();
  });

  it('HNT-010 a step already taken is not a hint, and counts as shown', () => {
    expect(planHints(ORGANIZATION, [], true).taken).toEqual(['openFile']);
    expect(planHints({ ...ORGANIZATION, hasJump: true, hasBreak: true }, before('markJump'), true)).toEqual({
      current: 'annotationMode',
      taken: ['markJump', 'markBreak'],
    });
    expect(planHints({ ...ANNOTATION, mode: 'presentation' }, [], true).taken).toEqual(['openFile', 'annotationMode', 'slideMode']);
  });

  it('HNT-004 HNT-006 no hint with the switch off or in presentation mode', () => {
    expect(current(NONE, [], false)).toBeNull();
    expect(current({ ...ANNOTATION, mode: 'presentation' })).toBeNull();
  });

  it('HNT-004 HNT-005 a first start and a new version are the app\'s doing, a switch the user turned on is not', () => {
    expect(readHintStartup(undefined, 'v1.16.0')).toEqual({ versionChanged: false, auto: true });
    expect(readHintStartup({ version: 'v1.16.0' }, 'v1.16.0')).toEqual({ versionChanged: false, auto: true });
    expect(readHintStartup({ version: 'v1.16.0', auto: false }, 'v1.16.0')).toEqual({ versionChanged: false, auto: false });
    expect(readHintStartup({ version: 'v1.15.0', auto: false }, 'v1.16.0')).toEqual({ versionChanged: true, auto: true });
    for (const none of [null, 'x', {}, { version: 3 }]) {
      expect(readHintStartup(none, 'v1.16.0')).toEqual({ versionChanged: false, auto: true });
    }
  });
});
