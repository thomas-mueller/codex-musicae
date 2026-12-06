import type { Mode } from './gestures';

/** The first-run hints, in the order of the workflow they explain. HNT-001 */
export const HINT_IDS = [
  'openFile',
  'detectionProgress',
  'detectionTools',
  'markTools',
  'markJump',
  'markBreak',
  'toolsOrganization',
  'annotationMode',
  'aspectRatio',
  'penColor',
  'toolsAnnotation',
  'slideMode',
] as const;

export type HintId = (typeof HINT_IDS)[number];

/** HNT-014: the narrow layout has the tools behind one button: one hint per mode explains them, instead of those of single tools. */
const NARROW_ONLY: readonly HintId[] = ['toolsOrganization', 'toolsAnnotation'];
const WIDE_ONLY: readonly HintId[] = ['detectionTools', 'markTools', 'markJump', 'markBreak', 'penColor'];

/** The hints of a layout, in order; the x/n of a bubble counts these. */
export function hintsFor(narrow: boolean): readonly HintId[] {
  const left = narrow ? WIDE_ONLY : NARROW_ONLY;
  return HINT_IDS.filter((id) => !left.includes(id));
}

/** What the hints look at; the state layer fills it from its stores. */
export interface HintFacts {
  /** A file is open or being opened. */
  readonly fileOpen: boolean;
  /** Detection of the current file is running. */
  readonly detecting: boolean;
  /** The current file is ready and has detected systems. */
  readonly systemsShown: boolean;
  /** The mode in use (the settings mode counts as the one it returns to). */
  readonly mode: Mode;
  /** The narrow layout: the tools are behind one button. */
  readonly narrow: boolean;
  /** The current file has a jump, or a slide break. */
  readonly hasJump: boolean;
  readonly hasBreak: boolean;
}

/** HNT-002: the moment a hint's step becomes relevant. */
function relevant(id: HintId, facts: HintFacts): boolean {
  switch (id) {
    case 'openFile':
      return !facts.fileOpen;
    case 'detectionProgress':
      return facts.detecting;
    case 'detectionTools':
    case 'markTools':
    case 'markJump':
    case 'markBreak':
    case 'toolsOrganization':
    case 'annotationMode':
      return facts.systemsShown && facts.mode === 'organization';
    case 'penColor':
    case 'toolsAnnotation':
    case 'aspectRatio':
    case 'slideMode':
      return facts.systemsShown && facts.mode === 'annotation';
  }
}

/** HNT-010: the step the hint explains has been taken already, so the hint is not shown. */
function taken(id: HintId, facts: HintFacts): boolean {
  switch (id) {
    case 'openFile':
      return facts.fileOpen;
    case 'markJump':
      return facts.hasJump;
    case 'markBreak':
      return facts.hasBreak;
    case 'annotationMode':
      return facts.systemsShown && (facts.mode === 'annotation' || facts.mode === 'presentation');
    case 'slideMode':
      return facts.mode === 'presentation';
    default:
      return false;
  }
}

/** What the hints do now: the one to show, and the ones whose step is taken and are to be counted as shown. */
interface HintPlan {
  readonly current: HintId | null;
  readonly taken: readonly HintId[];
}

/**
 * HNT-002, HNT-010: the first hint, in workflow order, that is relevant, not yet shown and whose step is not yet taken. No
 * hint is shown in the presentation mode, nor with the hints off.
 */
export function planHints(facts: HintFacts, shown: readonly HintId[], enabled: boolean): HintPlan {
  const open = hintsFor(facts.narrow).filter((id) => !shown.includes(id));
  const takenNow = open.filter((id) => taken(id, facts));
  if (!enabled || facts.mode === 'presentation') {
    return { current: null, taken: takenNow };
  }
  return { current: open.find((id) => !takenNow.includes(id) && relevant(id, facts)) ?? null, taken: takenNow };
}

/** What the app remembers between starts besides the switch: the version the hints were last due for, and who switched them on. */
interface HintStartup {
  /** HNT-005: another app version than the stored one switches the hints on. A first start is not a change. */
  readonly versionChanged: boolean;
  /**
   * HNT-004: the switch is on by the app (the first start, a new version), not by the user, so it goes off by itself once every
   * hint was seen. Switched on by the user it stays on until the user switches it off.
   */
  readonly auto: boolean;
}

/** HNT-004, HNT-005: reads the stored memory `{ version, auto }`; none, or an unreadable one, is a first start. */
export function readHintStartup(stored: unknown, version: string): HintStartup {
  const value = stored as { version?: unknown; auto?: unknown } | null | undefined;
  if (typeof value?.version !== 'string') {
    return { versionChanged: false, auto: true };
  }
  const versionChanged = value.version !== version;
  return { versionChanged, auto: versionChanged || value.auto !== false };
}
