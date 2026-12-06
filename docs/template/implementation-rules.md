# Implementation rules

The rules of `AGENTS.md` that hold for any app. "Lint" means `npm run lint` fails on a violation.

## Code

- Angular standalone, signals, zoneless, OnPush, `inject()`, strict TypeScript; official style guide and `ng generate` naming.
- Layers and their imports as in [architecture.md](architecture.md) (lint).
- Derived state is `computed()` over pure functions; no hand-synchronized state.
- No magic numbers, colors, icon names or key bindings in code: they live in `config/tunables.ts` (lint); every number there has a comment with unit and meaning (lint).
- No console output in production code (lint).
- Release what you allocate: bitmaps, canvases, native objects.
- Code only for one browser engine needs a test on that engine. Platform code that cannot be verified is marked in a comment.
- No unused code: what a change makes unused goes in the same change (lint: files, exports, dependencies, translation keys; by hand: public methods, CSS, icons, tunables).
- No new dependency unless planned and recorded; production licenses come from an allow-list, no GPL family (lint).

## UI

- Material component first, then CDK; own UI only where neither can, listed with a reason and approved (lint).
- Looks change in one theme through tokens; no styling of library internals outside it (lint).
- No hard-coded user-visible text (lint); icon-first, every icon-only control has a name and a tooltip.
- State opens and closes overlays; placement belongs to the library.
- Errors show as icons with a tooltip, not as sentences.

## Tests

- Test names carry the requirement ID.
- A test proves something the app decides and fails when that breaks. Nothing tests what a library, the browser or lint already guarantees.
- Each rule is proved once, at the lowest level that can show it: pure function, then store, then component, then E2E. E2E only for what needs a real browser, plus one path per feature.
- Algorithms and technical behaviour are tested with their edge cases; UI is tested sparingly.
- A changed requirement replaces its tests in the same change (lint: no test names only retired IDs).
- Existing tests are not edited to make code pass.
- Logic specs run without a simulated browser; E2E tests that share a setup and do not disturb each other are one test.

## Requirements and documents

- Requirements are lines `ID [target·status·milestone] text` in one file. IDs are never reused; a changed requirement gets status `changed` and points to its successor.
- `done` needs a test that names the ID, or an entry with a reason in the exceptions file; the traceability table is generated (lint: both).
- Decisions and their reasons are numbered entries; settled decisions are not reopened.
- Behaviour changes are listed in a changelog.
- Each milestone is a self-contained file: tasks, requirement IDs, contracts, test tables, a "do not" list, acceptance criteria.
- Ambiguous or contradictory input goes to a questions file instead of being guessed.

## Working with a coding agent

- `AGENTS.md` is the single source of the standing instructions; copies for other tools are generated and checked (`npm run sync:agents`, lint).
- One session per milestone; plan first, wait for approval; stay inside the scope.
- The owner alone commits, pushes, tags, merges and manages branches and secrets. The agent leaves changes in the working tree and proposes a commit message.
- After each step: lint, unit tests and build; slow E2E runs only at the end of a milestone, with open points written down until then.
