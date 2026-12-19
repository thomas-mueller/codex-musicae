# Own UI where Material has nothing (UIX-044)

The app uses Angular Material, then the Angular CDK. What is listed here is own code, with the reason; a new entry needs the owner's approval. `npm run lint` (`scripts/check-material.mjs`) reads the first list: one line per file, `- **path** reason`. The check allows every finding in such a file and fails on an entry without a finding.

## Files the check allows

- **src/app/features/annotation/text-editor.ts** The text field on the page follows the page's transform.
- **src/app/features/organization/mark-markers.ts** Mark labels on pages are measured, kept apart and scaled with the page; `mat-chip` is too large and would cover notes.
- **src/app/features/organization/mark-layer.ts** Tap zones over the music of a page.
- **src/app/features/organization/delete-layer.ts** Tap targets over the systems of a page.

## Own code the check does not see

- The ticks of the bookmarks over the page slider (`shell/bottom-bar.html`, ORG-068): Material's slider tick marks cannot be colored one by one.
- Canvas and page overlay layers, tap zones, refine drag layer, stroke cursor and preview, stamp glyph: music content, speed.
- Placement of controls floating on a page (`organization/chip-placement.ts`): follows page coordinates; the controls themselves are Material.
- Mouse drag of a tool strip (`ui/drag-scroll.directive.ts`): neither Material nor the CDK scrolls an element by dragging it; touch and wheel are the browser's (UIX-071, approved in DEC-242).
- Long press and hold-repeat (`ui/long-press.directive.ts`, `files/open-file.directive.ts`): no Material equivalent; the file picker must open inside the tap.
- Keyboard, pedal, pointer and wheel input, Back and Esc order, size class: playing depends on it.
- Triangle of a hint bubble (`ui/theme/theme.scss`): neither Material nor the CDK has a pointed bubble; the CDK still places it (HNT-007, approved in V2-M17 S9).
- Hidden file input of the web adapter, hidden scroll bar in organization mode: platform behaviour.
