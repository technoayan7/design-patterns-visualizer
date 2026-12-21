# Interactive Design Patterns Visualizer

An animated, step-through playground for 28 patterns (the 23 Gang-of-Four patterns plus 5 distributed-systems patterns), built with React 19, TypeScript, Tailwind CSS v4, React Flow (`@xyflow/react`), framer-motion and Lucide.

| Category | Patterns |
| --- | --- |
| Creational | Factory Method, Abstract Factory, Builder, Prototype, Singleton |
| Structural | Adapter, Bridge, Composite, Decorator, Facade, Flyweight, Proxy |
| Behavioral | Chain of Responsibility, Command, Interpreter, Iterator, Mediator, Memento, Observer, State, Strategy, Template Method, Visitor |
| Distributed | Circuit Breaker, Retry with Backoff, Saga, Transactional Outbox, CQRS |

Each pattern tells an everyday story — coffee add-ons for Decorator, a travel plug for Adapter, a vending machine for State, a YouTube channel for Observer, redialling a busy friend for Retry — with trigger chips that change the run. Every listing is a short (≈20–35 line), complete program with a tiny `main` that compiles and runs with only the standard library.

## Features

- **Compare Without Pattern** (`A`): the tightly coupled anti-pattern version of every simulation.
- **Refactor walkthrough** (`F`): starts from the anti-pattern and applies the refactoring one move at a time (cut a dependency, extract an interface, rewire), with the coupling score dropping as you go.
- **When to use / avoid** tab next to the narrative: use cases, honest costs, and links to related patterns.
- **Split compare** (`S`): pattern and anti-pattern side by side, each with a coupling score (max fan-out + hard-wired dependencies). Click a half to focus it.
- **Quiz mode** (`Q`): before each call, click the node you think receives it. Score is tracked per run.
- **Code in Java, C++, Go, Python and Rust**, loaded lazily per pattern. Click any highlighted-able line to jump to the step that runs it; copy button in the header.
- **Record a run** (● button, Chromium/Firefox desktop): share this tab in the browser prompt, the run plays from the start and a `.webm` downloads when it ends.
- **Share State URL**: pattern, step, mode, speed, language and trigger config in the address bar.
- Light and dark themes (`T`, follows the OS by default), honours *reduce motion*, screen-reader narration of each step, responsive layout below 1024 px.

## Run

```bash
npm install
npm run dev
```

| Script | What it does |
| --- | --- |
| `npm run build` | type-check (`tsc -b`) and bundle to `dist/` |
| `npm test` | vitest: every pattern × every trigger variant × both modes is checked for missing code tags in all 5 languages, dangling edges, unknown nodes |
| `npm run lint` | oxlint |
| `npm run check:pattern -- <id…>` | the same consistency check for one pattern, with readable output |
| `npm run snippets -- [id…] [--lang=java,go]` | compiles **and runs** every code listing (pattern + anti-pattern) in each language whose toolchain is installed; missing toolchains are skipped |
| `npm run e2e` | Playwright smoke tests: every pattern plays to the end in both modes with no console errors, plus split, quiz, refactor, guide, code seek and the small-screen layout (uses your installed Chrome locally) |
| `npm run ci` | lint + typecheck + unit tests + build + e2e (also runs in GitHub Actions) |

The project deploys to Vercel with zero configuration (Vite preset).

## Keyboard

`↑` / `↓` switch pattern · `Space` play/pause · `←` / `→` step · `R` reset · `A` anti-pattern · `F` refactor walkthrough · `S` split compare · `Q` quiz · `T` light/dark

## Layout

```
src/
  patterns/            one file per pattern, Scene builder, types, dagre auto-layout, validator, coupling metrics
  patterns/snippets/   code listings per pattern (lazy-loaded chunks)
  components/flow/     React Flow stage, UML node, payload node, packet edge, dock, chips
  components/inspector code panel, tokenizer, narrative & heap card
  components/layout/   top bar, pattern drawer, mini previews
  hooks/               playback, Web Audio pulse, keyboard, URL state, recorder, media query, snippets
scripts/check-pattern.mjs
```

### How a pattern is defined

Each pattern exports a `PatternDefinition`. Its `build(config)` drives a `Scene` builder: mutate nodes, edges and heap, then call `step()` to freeze an immutable `SimStep` snapshot. Because every step is self-contained, stepping back, scrubbing and restoring from a shared URL are trivial.

Set `layout: "auto"` to ignore hand-placed coordinates and let dagre lay out the union of all steps left → right, so nodes never jump between steps. Long pipelines are folded into serpentine rows.

`guide` holds the use / avoid bullets and related patterns. `refactor` is a list of moves (`cut` anti-pattern nodes/edges, `add` pattern nodes, `wire` pattern edges, each pointing at a code tag); `src/patterns/refactor.ts` turns them into playable steps.

Code snippets (`snippets: () => import("./snippets/<id>")`) mark executable lines with a trailing `«tag»`. Steps reference tags instead of line numbers, so all five listings stay in sync with the animation. The markers are stripped before rendering.
