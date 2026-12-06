/**
 * core/edition — which edition a build is, from its feature switches (UIX-064, EDN-019). Pure.
 * The names are the customer-facing ones: `pro` is the paid edition, whose internal name stays `paid`.
 */

/** The switches that tell the editions apart: the four of EDN-019 and the one only web has (EDN-009). */
interface EditionFlags {
  readonly readMetadata: boolean;
  readonly autosave: boolean;
  readonly saveCopy: boolean;
  readonly sendTo: boolean;
  readonly persistSettings: boolean;
  readonly webOrganizational?: boolean;
}

type EditionName = 'web' | 'free' | 'pro';

/** What pro adds to free and web (EDN-019); each names a text of the info page. */
const PRO_ADDITIONS = ['saving', 'sending', 'keeping', 'reading'] as const;

/** Web is the build whose switches contain the web-only one; pro is the build with all four switches of EDN-019 on. */
export function editionOf(flags: EditionFlags): EditionName {
  if (flags.webOrganizational !== undefined) {
    return 'web';
  }
  const pro = flags.readMetadata && (flags.autosave || flags.saveCopy) && flags.sendTo && flags.persistSettings;
  return pro ? 'pro' : 'free';
}

/** The additions to list: none for pro, which has them all. */
export function missingAdditions(edition: EditionName): readonly (typeof PRO_ADDITIONS)[number][] {
  return edition === 'pro' ? [] : PRO_ADDITIONS;
}
