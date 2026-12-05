# Architecture

An offline-first client app with one Angular code base for browser (PWA), Android and iOS (Capacitor), heavy work off the main thread, and no backend.

## Principles

1. **Pure core.** Everything that decides something is plain TypeScript in `core/`, takes all values as arguments and is deterministic.
2. **Thin adapters.** Every platform or library capability sits behind a port: an interface plus an injection token. Features never call platform APIs.
3. **One-way data flow.** Ports and input produce events, stores hold state as signals, derived state is `computed()` over `core/`, components render.
4. **Commands, not event handlers.** Inputs become semantic commands; components react to commands only.
5. **Explicit budgets.** Work is prioritized, cancellable and memory-bounded.

## File structure

```
src/
  config/            tunables.ts (every number, color, icon name, key binding), feature switches per build variant
  app/
    app.config.ts    composition root: the only place that imports adapters
    core/            pure TypeScript
    ports/           interfaces, injection tokens, result and error types
    adapters/        web/, capacitor/, one folder per library, workers/ (worker entry points), feature/ (switch wrappers)
    state/           signal stores and services
    input/           keymap, gesture recognizers, command bus
    ui/              app-independent Material pieces
    features/        standalone OnPush components, one folder per area
  assets/            translations, icon sprite
  testing/           test helpers and repository-wide rule tests
scripts/             build helpers and lint checks (testable logic in scripts/lib/)
e2e/                 Playwright specs, support/ helpers, fixtures, perf/, stress/
docs/
```

## Import rules

Enforced by `eslint-plugin-boundaries` and `no-restricted-imports` in `eslint.config.mjs`; `npm run lint:selftest` proves that a violation fails.

| Layer | May import |
|---|---|
| `core/` | itself only: no Angular, DOM or libraries |
| `ports/` | `core/`; Angular only for `InjectionToken` and `Signal` types |
| `adapters/` | `core/`, `ports/`, `config/`, libraries |
| `state/` | `core/`, `ports/`, `config/` |
| `input/` | `core/`, `state/`, `config/` |
| `features/` | `core/`, `state/`, `input/`, `ports/` (types), `config/`, `ui/` |
| `ui/` | itself, Angular, Material, CDK, Transloco, `config/` |
| `app.config.ts`, `main.ts` | everything |

Platform globals (`window`, `document`, `navigator`, storage) and `@capacitor/*` are lint errors outside `adapters/` and the composition root.

## Ports and adapters

- A port method returns `Result<T, E>` (`ports/result.ts`) with a closed set of error codes. No exception crosses a port; adapters map library exceptions to codes; the UI maps codes to icons.
- Long-running calls take an `AbortSignal`.
- The composition root chooses the implementation per platform (`Capacitor.isNativePlatform()`); a port may be absent on a platform and is then injected as optional.
- Cross-cutting switches (for example "keep nothing between starts") are wrappers around a port, wired in the composition root, so no feature branches on them.
- Typical ports: file access, preferences, app lifecycle, fullscreen, wake lock, back button, "open with", share, system languages, device information, feature flags, clock.

## State

Signal stores in `state/`: one for the session (open documents), one per document, one for global UI state (mode, tool, open popup, viewport), one for preferences. Components never mutate state directly. Undo and redo are a bounded history of commands with `do` and `undo`. Settings are declared in a registry with default, group, switch and reset handler, so "reset all" and the settings page need no list of their own.

## Input

Raw events, then recognizers (tap, swipe, pinch, long press; thresholds in tunables), then **one resolver** that decides from mode, tool and pointer type what a pointer does, then commands on a command bus. The keymap is data. Work per pointer event (drawing) stays outside Angular reactivity.

## Workers

- One worker per heavy library (image analysis; building the output file), plus the library's own where it has one. Entry points in `adapters/workers/`, created with `new Worker(new URL(…, import.meta.url), { type: 'module' })`.
- Calls go through **Comlink**; large data is **transferred**, not copied (`Comlink.transfer`).
- The worker is created on first use. Heavy WASM or JS libraries are loaded lazily inside it and served as assets, not bundled into the app.
- Cancellation: the main-thread proxy takes an `AbortSignal`, sends `cancel(taskId)` and resolves `cancelled` at once.
- The adapter is testable without a worker: its constructor takes the function that creates the worker API.
- Memory owned by a library (OpenCV matrices) is freed in `finally`.

## Performance

| Technique | Where | Idea |
|---|---|---|
| Priority scheduler | `state/scheduler.ts`, rules in `core/scheduler.ts` | One queue ranked input > visible > prefetch > save > background. Higher work pauses or cancels lower; a view key cancels renders of a view that is gone; background work pauses while the user acts, on battery saver and (native) when hidden |
| Byte-budget LRU cache | `state/bitmap-cache.ts`, `core/lru-cache.ts`, `core/cache-budget.ts` | Budget from device memory; the cache owns its bitmaps and closes every one that leaves |
| Prefetch within budget | `core/prefetch-budget.ts` | Only as many neighbors as fit without evicting what is shown |
| Degradation ladder | `state/resource-governor.ts` | On memory failures: drop prefetch, then lower the render resolution, then free inactive documents; recover step by step. Never fail outright |
| Bounded surfaces | tunables `resources` | Device pixel ratio cap, canvas pixel cap, tiles of limited size, `OffscreenCanvas` where there is one |
| Layered drawing | ink and live layers | Finished content is cached in a layer; the live stroke draws only new segments, once per animation frame |
| Transform, then re-render | zoom | Zoom is a view transform during the gesture; sharp tiles follow when it settles |
| Hidden pages | renderer | Do not rely on animation frames in a hidden page; choose a render path that goes on |
| Zoneless, OnPush, signals | everywhere | Change detection only where state changed |
| Lazy assets | `ngsw-config.json` | The service worker prefetches the shell and the heavy library, loads large optional assets on demand |
| Budgets | `angular.json`, tunables `budgets`, `e2e/perf/`, `e2e/stress/` | Bundle size fails the build; latency, long tasks, heap and queue length are measured |

Priorities when two goals meet: speed first, memory second, results stay correct.

## Offline and privacy

No network requests except the app's own assets; no CDN, no analytics. Guarded twice: a static check in lint and an E2E test that records every request. The PWA works offline through the Angular service worker.

## Data compatibility

Anything the app stores in user files or preferences carries a `schemaVersion`. A change means a new version with a migration in `core/`; old data keeps opening.
