# Software Design Visualizer

An animated, step-through playground for software design, built with React 19, TypeScript, Tailwind CSS v4, React Flow (`@xyflow/react`), framer-motion and Lucide. It has 101 lessons in four tracks:

- **LLD (low-level design):** 38 lessons: the SOLID principles, the 23 Gang-of-Four patterns, 5 distributed-systems patterns, 5 lessons about threads and concurrency, and 4 object design case studies.
- **HLD (system design):** 23 building blocks shown as live infrastructure, with traffic, failures and metrics, plus 8 case studies that combine them into whole systems.
- **AI systems:** 11 lessons, from what a token is to a whole ChatGPT-like app.
- **Infra (Docker, Kubernetes and the cloud):** 21 lessons, with image and machine layers drawn as tilted 2.5D stacks and clusters drawn as nested boxes (cluster → node → pod).

Every lesson has an interview card with questions for beginners, experienced engineers and senior or staff engineers.

### LLD track

| Category | Patterns |
| --- | --- |
| Principles | SOLID Principles |
| Creational | Factory Method, Abstract Factory, Builder, Prototype, Singleton |
| Structural | Adapter, Bridge, Composite, Decorator, Facade, Flyweight, Proxy |
| Behavioral | Chain of Responsibility, Command, Interpreter, Iterator, Mediator, Memento, Observer, State, Strategy, Template Method, Visitor |
| Distributed | Circuit Breaker, Retry with Backoff, Saga, Transactional Outbox, CQRS |
| Concurrency | Threads & Processes, Race Conditions, Deadlocks, Thread Pools, Async & the Event Loop |
| Object design | Design a Parking Lot, Design an Elevator, Design Splitwise, Design Tic-Tac-Toe |

### HLD track

| Category | Lessons |
| --- | --- |
| Internet | What Happens When You Open a Website (address, connection, page), DNS (who knows the address, A records and CNAMEs, TTL), HTTPS & Certificates (who signs them, the handshake, expired ones), REST vs GraphQL vs gRPC (one screen fetched three ways) |
| Scaling | Load Balancer (round robin vs least connections, health checks, crash a server) |
| Traffic control | API Gateway (one front door: auth, rate limits, routing, request ids), Rate Limiter (token bucket vs fixed window, 429s) |
| Caching | Cache-Aside with Redis (hit / miss, TTL, invalidation, Redis down), CDN (edge hits vs origin trips, new deploys, personal pages that must not be cached) |
| Databases | SQL vs NoSQL (one order as tables or as a document, joins, transactions), Database Indexes (a B-tree step by step, ranges, covering indexes, the cost of writes), Database Transactions (all or nothing, rollback, two people at the same moment, deadlocks), Database Replication (read replicas, lag, failover), Sharding & Consistent Hashing (`hash % N` vs a ring, hot keys), CAP Theorem (CP vs AP during a network split) |
| Messaging | Kafka Consumer Groups (partitions, keys and ordering, rebalancing, idle consumers), Queue vs Pub/Sub (one worker vs every subscriber, offline catch-up), WebSockets vs Polling (asking again and again vs one open line, many servers) |
| Architecture | Idempotency Keys (safe retries, no double charges), Monolith vs Microservices (failure isolation, scaling one service) |
| Security | Login & Tokens (password hashes, sessions vs JWTs, refresh, a stolen token) |
| Reliability | Distributed Locks (end times, a crashed or frozen holder, fencing tokens), Monitoring (metrics, logs and traces, alerts people trust) |
| Case studies | Design a URL Shortener (id blocks, base62, 301 vs 302, click counts), Design a News Feed (fan-out on write, celebrities), Design a Chat App (WebSockets, ticks, offline catch-up), Design a Ride-Sharing App (map cells, driver locks, throwaway positions), Design a Payment System (no double charges, unknown answers, a ledger, nightly checks), Design a Notification System (user settings, a queue per channel, quiet hours, a second SMS company), Design Search Autocomplete (answers worked out ahead, hot prefixes), Design File Storage (blocks, sending only what changed, two edits at once) |

### AI systems track

| Category | Lessons |
| --- | --- |
| Language models | Tokens (text in pieces, cost, the context window), Embeddings (meaning as numbers), How an LLM Answers (one token at a time, temperature, made-up facts), Prompt, RAG or Fine-Tuning? (which one to try first) |
| AI apps | Prompts That Work (role, facts, examples, output format), Vector Databases (near neighbours among millions), RAG (look it up, then answer), AI Agents (tools in a loop, with limits), MCP (one plug for every tool), Guardrails & Prompt Injection (text that gives orders), Design a ChatGPT-Like App (streaming, batching, cost) |

### Infra track

| Category | Lessons |
| --- | --- |
| Containers | Docker Image Layers (layer cache, ordering, `.dockerignore`), Containers vs Virtual Machines (shared kernel, start time, density) |
| Kubernetes | Pods, Deployments & Services (desired state, scheduling, a pod or node dies), Rolling Updates (maxSurge, readiness, rollback), Autoscaling (HPA) (the formula, maxReplicas, CPU requests), Self-Healing (liveness, OOMKilled, CrashLoopBackOff), Ingress (one front door, hosts and paths, TLS), Helm Charts (templates, values, rollback), Volumes & Lasting Storage (claims, disks, StatefulSets), Secrets & HashiCorp Vault (short-lived passwords, a log of who read what) |
| Cloud | Terraform (plan, apply, state, drift), S3 Buckets (keys, versions, signed links), Container Registry (ECR) (tags, digests, scans) |
| Delivery | CI/CD Pipeline (test, pack, ship), GitOps with Argo CD (Git as the truth, drift, rollback), Blue-Green Deployment (two copies, one switch), Canary Release (a few people first), From Code to a Live URL (everything above, end to end) |
| Observability | Prometheus (scraping, labels, alerts), PromQL (`rate`, `increase`, p95), Grafana Dashboards & Alerts (from an alert to the cause) |

Each pattern tells an everyday story — coffee add-ons for Decorator, a travel plug for Adapter, a vending machine for State, a YouTube channel for Observer, redialling a busy friend for Retry — with trigger chips that change the run. Every listing is a short (≈20–35 line), complete program with a tiny `main` that compiles and runs with only the standard library.

### Courses

`/courses` has ten short courses for the first weeks at work, 183 topics in all: Go, Java and Spring Boot, Kafka, Prometheus, Grafana, AWS, MySQL, Redis, Docker and Kubernetes. A topic has two to five points and, where it helps, the part people mix up, a small table, a question with its answer, one code example and a small animated diagram. Topics link to the full lessons.

## Features

- **A camera that follows the story**: when a diagram is too big to read whole, each step zooms in on the boxes it is about (`src/lib/camera.ts`). **Whole diagram** in the player zooms back out. Phones lay diagrams out top to bottom.
- **Landing page** at `/`: a real lesson that plays by itself and that you can break, the zoom and the map, the food order journey, goals to pick from, three ways to practise, and every lesson by track. Lessons open at `/lessons/<name>`, such as `/lessons/url-shortener`.
- **See it without the pattern** (`A`): the tightly coupled anti-pattern, or for system design the naive setup (one server, no cache, one worker).
- **Fix it step by step** (`F`): starts from the anti-pattern and applies the refactoring one move at a time (cut a dependency, extract an interface, rewire), with the tangle score dropping as you go. On the HLD, AI and Infra tracks the same mode is **Build it up**: the naive setup grows one piece at a time, each added for a reason.
- **Interview tab**: a 60-second answer, follow-up questions grouped by level (Beginner, Experienced, Senior / Staff) with short answers, trade-offs to name and, for many lessons, numbers worth remembering.
- **Hard words explained in place**: tap a word with a dashed underline, or move to it with `Tab`, to see a simple meaning. The words live in `src/lib/glossary.ts`.
- **One look for every diagram**: a window into the night, in every theme. A light with a tail carries each message, a box lights up and changes only when the light reaches it, lines that were used stay lit, and each kind of part has its own colour and its own way to work. The colours live in `src/lib/night.ts`, the shared pieces in `src/components/night/`.
- **Live system view** (HLD): bursts of requests in flight at once, server health and load bars, metric tiles (hit rate, latency, lag), and "Try it" switches that crash things.
- **When to use / avoid** tab next to the narrative: use cases, honest costs, and links to related patterns.
- **Side by side** (`S`): pattern and anti-pattern side by side, each with a tangle score (max fan-out + hard-wired dependencies). Click a half to focus it.
- **Food order journey** (`/journeys/food-order`): one order, from the phone to the kitchen and back, through seven parts that you can see working. Play it, drag through it, or switch the kitchen off. Drawn on a plain canvas, only from the time on its clock. The story lives in `src/journey/`.
- **Zoom** (`/zoom`): fly from a whole payment system into one box, see the pattern inside it, then fly on into its code. The camera moves; nothing is 3D. The content lives in `src/zoom/`.
- **Map** (`/map`): all lessons as one graph on five levels, from whole systems down to machines. A lesson lights up when you finish it and fades over 7, 30, then 90 days; playing it again or knowing one of its interview questions lights it up again. Pick a goal, and its path glows.
- **Roadmap** (`/roadmap`): how software gets made as an animated loop, how to study a lesson, six learning paths drawn as a graph from the first lesson to the interview, and what to do on interview day.
- **Interview practice** (`/practice`): random questions for your level. Answer out loud and compare. Your answers are saved: missed questions come back the next day, the others after 7, 30 and 90 days.
- **Mock interview** (`/mock-interview`): one case study in 45 minutes, in six timed parts. Write notes on the way, and compare them with the lesson at the end.
- **Draw it, then defend it** (`/draw`): pick the boxes and join them with lines. Then your drawing runs, step by step, and stops where a line is missing. Whole systems get three bad days each ("the SMS company goes down. What happens now?"), and what you drew decides if your design survives. The questions live in `src/patterns/challenges.ts`.
- **Search** (`/` or `Ctrl`/`⌘` `K`): find a lesson by its name or by words such as "lock" or "JWT".
- **Saved progress**: finished lessons get a tick and the home page offers to continue. All of this, and your answers and notes, stays in your browser (`localStorage`); there is no account.
- **Quiz** (`Q`): before each call, pick the box you think receives it, with the mouse or with `Tab` and `Enter`. Score is tracked per run.
- **Code in Java, C++, Go, Python and Rust** for every pattern; HLD, AI and Infra lessons ship runnable programs (Go and Python, often Java) plus the real thing (`nginx.conf`, a `redis-cli` session, Kafka CLI, SQL, a `Dockerfile`, Kubernetes YAML, Terraform, PromQL, GraphQL, a prompt, shell sessions). Loaded lazily per lesson. Click any highlighted-able line to jump to the step that runs it; copy button in the header.
- **Record a run** (● button, Chromium/Firefox desktop): share this tab in the browser prompt, the run plays from the start and a `.webm` downloads when it ends.
- **Share**: pattern, step, mode, speed, language and trigger config in the address bar.
- **Six themes**: Light, Charcoal, Graphite, Midnight, Nebula and Black, picked from the palette button (on phones, in the **…** menu). `T` switches between light and the dark theme used last; light or dark follows the OS until one is picked. Each theme is one block in `src/index.css`. Diagrams are always at night.
- Honours *reduce motion*, screen-reader narration of each step, a layout for phones, upright and sideways.

## Run

```bash
npm install
npm run dev
```

| Script | What it does |
| --- | --- |
| `npm run build` | type-check (`tsc -b`) and bundle to `dist/` |
| `npm test` | vitest: every lesson × every trigger variant × both modes is checked for missing code tags in every language it ships, dangling edges, unknown nodes, group members and traffic edges; every lesson must have an interview card with a question for each level. `layout.test.ts` also lays out every lesson with its option combinations, for wide screens and phones, and fails if boxes overlap, a line runs through a box, or a label hides a box or another label |
| `npm run lint` | oxlint |
| `npm run check:pattern -- <id…>` | the same consistency check for one pattern, with readable output |
| `npm run snippets -- [id…] [--lang=java,go]` | compiles **and runs** every code listing (pattern + anti-pattern, and `zoom` for the zoom page) in each language whose toolchain is installed; missing toolchains are skipped |
| `npm run previews -- [id…]` | draws the pictures that shared links show (`public/og/`), from the last step of each lesson; uses your installed Chrome |
| `npm run e2e` | Playwright smoke tests: every pattern plays to the end in both modes with no console errors, plus split, quiz, refactor, guide, code seek, interview levels, the glossary and the small-screen layout (uses your installed Chrome locally) |
| `npm run ci` | lint + typecheck + unit tests + build + e2e (also runs in GitHub Actions) |

### Publishing

The project deploys to Vercel with zero configuration (Vite preset). `npm run build` writes one HTML file per page, each with its own title, description and preview picture, so shared links and search engines see the right lesson. It also writes `404.html`, `robots.txt` and `sitemap.xml`.

The sitemap and the preview pictures need the site's full address. Vercel supplies it at build time; on other hosts, build with `SITE_URL=https://your.site`. Without it, there is no sitemap.

## Keyboard

`/` search · `↑` / `↓` switch lesson · `Space` play/pause · `←` / `→` step · `R` reset · `A` without the pattern · `F` fix it / build it step by step · `S` side by side · `Q` quiz · `T` light/dark

After you click in the notes or the code, `↑` / `↓` scroll that text instead. Auto-play stays on each step long enough to read it.

## Layout

```
src/
  patterns/            one file per pattern (each loads when it is opened), catalog of all lessons, Scene builder, types, dagre auto-layout, validator, coupling metrics
  patterns/snippets/   code listings per pattern (lazy-loaded chunks)
  courses/             the list of all courses and topics, their texts (one download per course), and a short way to write small diagrams
  components/courses/  the course pages and their diagram player
  components/flow/     React Flow stage, UML / infra / group / payload nodes, packet edge, dock, chips
  components/night/    what every diagram shares: the night window, star dust, the light with a tail, the working icon
  components/inspector code panel, tokenizer, narrative & heap card
  components/home/     landing page
  components/journey/  the food order journey: its world, camera, seven scenes and page
  components/zoom/     the zoom page: camera flights between a system, a room and its code
  components/map/      the lesson map and its layout
  components/roadmap/  software cycle, study steps and the learning-path graph
  components/practice/ interview questions, mock interview, draw and defend a design
  components/layout/   top bar, pattern drawer, mini previews
  journey/             the story of the food order: chapters, and when each light moves
  zoom/                what you see when you zoom into the payment system
  hooks/               playback, Web Audio pulse, keyboard, URL state, recorder, media query, snippets
scripts/check-pattern.mjs
```

Want to add a lesson or a course topic? See [CONTRIBUTING.md](CONTRIBUTING.md).

### How a pattern is defined

Each pattern exports a `PatternDefinition`. Its name, category, summary and preview come from `src/patterns/catalog.ts`, the only lesson data the home page needs to list them (the one lesson that plays there loads just after the page). Its `build(config)` drives a `Scene` builder: mutate nodes, edges and heap, then call `step()` to freeze an immutable `SimStep` snapshot. Because every step is self-contained, stepping back, scrubbing and restoring from a shared URL are trivial.

Set `layout: "auto"` to ignore hand-placed coordinates and let dagre lay out the union of all steps left → right, so nodes never jump between steps. Long pipelines are folded into serpentine rows. Lines pick their sides, go around other boxes and find a free spot for their label on their own (`patterns/route.ts`), so a lesson never sets these by hand.

System-design lessons use `s.infra()` boxes (status `up` / `busy` / `down`, a `load` bar and key/value readouts) and `s.group()` boxes drawn around their members (a Kafka topic around its partitions). Groups can contain groups, so a Kubernetes cluster wraps its nodes and each node wraps its pods. A step can send a `traffic` burst (several packets, each with a `delay`) next to its main `packet`, and `s.metric()` sets the tiles shown above the system state. `s.stack()` draws a 2.5D layer stack (layers listed bottom first, each `cached` / `rebuilt` / `new` / `removed`); `spread` (0–1) pulls the planes apart and `focus` lifts one, and `s.layer()` / `s.patchStack()` change them between steps. The track comes from the category (`CATEGORY_META` in `src/lib/theme.ts`).

`guide` holds the use / avoid bullets and related patterns. `interview` holds the pitch, follow-ups, trade-offs and numbers. Every lesson needs one, and each follow-up has a `level` (`beginner`, `experienced` or `senior`), with at least one question per level. `refactor` is a list of moves (`cut` anti-pattern nodes/edges, `add` pattern nodes, `wire` pattern edges, each pointing at a code tag); `src/patterns/refactor.ts` turns them into playable steps.

Code snippets (`snippets: () => import("./snippets/<id>")`) mark executable lines with a trailing `«tag»`. Steps reference tags instead of line numbers, so every listing stays in sync with the animation. The markers are stripped before rendering. LLD patterns must ship all five program languages; HLD, AI and Infra lessons ship at least two, plus optional reference tabs (`nginx`, `redis`, `kafka`, `sql`, `dockerfile`, `yaml`, `shell`, `hcl`, `promql`, `graphql`, `prompt`) whose tags are optional.

## License

[MIT](LICENSE)
