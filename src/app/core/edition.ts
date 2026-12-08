/**
 * core/edition — what the info page says about the edition of a build (UIX-076, EDN-019). Pure.
 * The names are the customer-facing ones: `pro` is the paid edition, whose internal name stays `paid`.
 */

export type EditionName = 'web' | 'free' | 'pro';

/** What pro adds to free and web (EDN-019); each names a text of the info section. */
const PRO_ADDITIONS = ['saving', 'sending', 'keeping', 'reading'] as const;

/** The additions to list: none for pro, which has them all. */
export function missingAdditions(edition: EditionName): readonly (typeof PRO_ADDITIONS)[number][] {
  return edition === 'pro' ? [] : PRO_ADDITIONS;
}
