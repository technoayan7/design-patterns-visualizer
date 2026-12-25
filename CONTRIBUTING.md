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
| LLD (object design case study) | `parkingLot` |
| HLD (system design) | `cacheAside`, or `urlShortener` for a case study |
| Infra (Docker, Kubernetes) | `dockerLayers` |

1. Add the lesson's name, category, one-line summary and small preview to `src/patterns/catalog.ts`. That order is the menu order.
2. Write the lesson in `src/patterns/<id>.ts`. `build()` returns the animated steps and `anti.build()` returns the version without the pattern.
3. Write the code listings in `src/patterns/snippets/<id>.ts`.
4. Add it to `LOADERS` in `src/patterns/index.ts`, so it loads when someone opens it.
5. Add it to the learning paths it fits in `src/lib/paths.ts`. The path "Everything, in order" needs every lesson.
6. Draw the picture that shared links show: `npm run previews -- <id>`.
7. Add it to the lesson table in `README.md`.

The README explains [how a pattern is defined](README.md#how-a-pattern-is-defined).

### Writing the story

- Use a situation anyone recognises, and explain it for someone with a year of experience.
- One idea per step: one or two short sentences for what happened, and one for why it matters.
- Aim for 6–10 steps in the main run and 4–6 in the version without the pattern.
- Give it 2–3 triggers that each change the run in a way worth seeing, such as a crash or a traffic spike.
- Keep it to about 8 boxes.

### Writing the interview card

Every lesson needs an `interview` card, and the tests check it.

- **Pitch:** what to say in the first 60 seconds, using the lesson's own story.
- **Follow-ups:** at least one question for each `level`:
  - `beginner`: what it is and why it helps.
  - `experienced`: using it in real code, common bugs, and how it differs from similar ideas.
  - `senior`: scale, failures, changing it safely, and when *not* to use it.
- **Trade-offs:** at least two, each with a good side and a cost.
- **Numbers** (optional): only ones worth remembering.

Use short sentences and everyday words, at every level. If you need a hard word, such as *quorum*, check that `src/lib/glossary.ts` has it, and add it with a one-sentence meaning if not. Lesson text then shows the meaning when a reader taps the word. Words inside `` `code` `` are left alone.

### Writing the code

- Every listing is a complete program that uses only the standard library and prints what happens.
- Keep it under 40 non-empty lines, or 28 for the version without the pattern.
- LLD lessons need Java, C++, Go, Python and Rust. HLD, AI and Infra lessons need at least two of those, and can add a tab such as Redis, SQL, YAML or Terraform.
- Mark the line each step runs with a trailing `«tag»`, using the same tags in every language. The markers are removed before the code is shown.

## Add to a course

A course (`/courses/<id>`) is a list of short topics. `src/courses/catalog.ts` holds the names, and `src/courses/content/<id>.ts` holds the texts. `content/redis.ts` is a good example of all of this.

- **Points first.** Two to five, each one or two short sentences. Everyday words, and explain a technical word the first time you use it. No idioms.
- **Add only what helps.** Most topics need one or two of these, not all:
  - `mixup`: what people really get wrong. Start with the wrong idea in bold, then say what is true.
  - `compare`: a small table, when two or more things look alike.
  - `ask`: a question an interviewer or a colleague would ask, with an answer of two to five sentences. Don't repeat the points.
  - `code`: one example in one language, at most about 20 lines. Leave it out when the topic isn't about code.
  - `diagram`: when something moves, waits, breaks or is hard to picture. Not for lists or settings.
- **Diagrams** use `sketch()`: `box(id, title, caption, icon, rows)`, `line(from, to, label?)`, then `show(title, text, { send, lit })` for each step. Two to four steps, two to six boxes, at most about 20 characters per label and 24 per row. Change a row with `prop(id, key, value, tone)` *before* the `show` where it happened. Messages in `send` wait for the one that caused them. Tell a small story: normal, then trouble, then the fix.
- **Be right.** Check versions, defaults and commands in the official documents. Say so when something changed, because readers will find old advice elsewhere.

`npx vitest run src/courses` checks the lengths, the lines and the names.

## Check your work

```bash
npm run check:pattern -- <id>   # steps, tags, listing sizes, guide and interview card
npm run snippets -- <id>        # compiles and runs every listing
npm run ci                      # lint, types, unit tests, build and browser tests
```

`npm run snippets` skips languages you don't have installed. The pull request's CI runs all five.
