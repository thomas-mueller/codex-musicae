# Project template

What of this project's setup carries over to another app. Nothing here is about music; the app's own domain (requirements, detection, playing order, marks) is left out.

| File | Covers |
|---|---|
| [architecture.md](architecture.md) | Layers, ports and adapters, state, input, workers, performance and memory, file structure |
| [implementation-rules.md](implementation-rules.md) | How code, tests, requirements and documents are written; how a coding agent works in the repository |
| [build-and-ci.md](build-and-ci.md) | Toolchain, build variants, lint checks, tests, versions, GitHub workflows, signing and distribution |
| [ui.md](ui.md) | The reusable Angular Material layer in `src/app/ui/` |

Stack: Angular (standalone, signals, zoneless, strict TypeScript), Angular Material and CDK, Capacitor, Vitest, Playwright; Comlink for workers.

These pages describe and point; the code, `AGENTS.md`, `docs/architecture.md` and `docs/ci.md` stay the sources of truth for this project.

## Starting a new app from it

1. `ng new` (standalone, zoneless, strict), then the folder structure and the boundary lint rules ([architecture.md](architecture.md)).
2. Copy `AGENTS.md` and cut the domain rules ([implementation-rules.md](implementation-rules.md)).
3. Copy the checks in `scripts/` you want, their self-test and the workflows ([build-and-ci.md](build-and-ci.md)).
4. Copy `src/app/ui/` ([ui.md](ui.md)).
5. Set up the tunables file, the translation files and the first port with its adapter.
