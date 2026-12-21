# Contributing

Bug reports, wording fixes and new lessons are all welcome. For a new lesson, open an issue first so two people don't build the same one.

## Set up

You need Node 22 or newer.

```bash
npm install
npm run dev
```

## Add a lesson

A lesson is two files. The quickest start is to copy an existing pair:

| Track | Good example to copy |
| --- | --- |
| LLD (design patterns) | `observer` |
| HLD (system design) | `cacheAside`, or `urlShortener` for a case study |
| Infra (Docker, Kubernetes) | `dockerLayers` |

1. Add the id to `ALL_PATTERN_IDS` in `src/patterns/types.ts`.
2. Write the lesson in `src/patterns/<id>.ts`. `build()` returns the animated steps and `anti.build()` returns the version without the pattern.
3. Write the code listings in `src/patterns/snippets/<id>.ts`.
4. Import it and add it to `PATTERNS` in `src/patterns/index.ts`. That order is the menu order.
5. Add it to the lesson table in `README.md`.

The README explains [how a pattern is defined](README.md#how-a-pattern-is-defined).

### Writing the story

- Use a situation anyone recognises, and explain it for someone with a year of experience.
- One idea per step: one or two short sentences for what happened, and one for why it matters.
- Aim for 6–10 steps in the main run and 4–6 in the version without the pattern.
- Give it 2–3 triggers that each change the run in a way worth seeing, such as a crash or a traffic spike.
- Keep it to about 8 boxes.

### Writing the code

- Every listing is a complete program that uses only the standard library and prints what happens.
- Keep it under 40 non-empty lines, or 28 for the version without the pattern.
- LLD lessons need Java, C++, Go, Python and Rust. HLD and Infra lessons need at least two of those, and can add a tab such as Redis, SQL or YAML.
- Mark the line each step runs with a trailing `«tag»`, using the same tags in every language. The markers are removed before the code is shown.

## Check your work

```bash
npm run check:pattern -- <id>   # steps, tags, listing sizes, guide and interview card
npm run snippets -- <id>        # compiles and runs every listing
npm run ci                      # lint, types, unit tests, build and browser tests
```

`npm run snippets` skips languages you don't have installed. The pull request's CI runs all five.
