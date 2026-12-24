/** Simple meanings for hard words. Lesson text that uses one of them can be tapped to see its meaning. */
export interface GlossaryEntry {
  term: string;
  /** Other spellings to look for. A plural "s" is found without listing it. */
  forms?: string[];
  /** Set when the plural is another common word: "tries" is nearly always "he tries". */
  noPlural?: true;
  /** One or two short sentences, with no other hard words. */
  meaning: string;
}

export const GLOSSARY: GlossaryEntry[] = [
  // Data and consistency
  { term: "ACID", meaning: "Four promises a database makes about a transaction: all of it happens or none, the rules hold, users don't see half-done work, and saved means saved." },
  { term: "anycast", meaning: "Many servers around the world share one address, and the network sends you to a near one." },
  { term: "at least once", forms: ["at-least-once"], meaning: "A message is never lost, but it may arrive twice. The receiver must be ready for repeats." },
  { term: "atomic", forms: ["atomically"], meaning: "It happens fully or not at all, in one step. Nobody can get in the middle." },
  { term: "CDC", forms: ["change data capture"], meaning: "Change data capture: a tool watches the database's own log and tells others about every change." },
  { term: "B-tree", meaning: "A sorted list with short pages on top that say where to look next. Most database indexes work this way." },
  { term: "compaction", meaning: "Clean-up that keeps only the newest message for each key and drops the older ones." },
  { term: "compensating step", meaning: "An action that undoes an earlier one, such as a refund after a payment." },
  { term: "CRDT", meaning: "A kind of data, such as a counter or a set, built so that copies changed in different places can always be merged without a conflict." },
  { term: "cursor", meaning: "A bookmark in a long list: \"give me the next 20 after this one\"." },
  { term: "deadlock", meaning: "Two sides each hold something the other one needs, so both wait forever." },
  { term: "eventual consistency", meaning: "Copies may disagree for a moment, but they all show the same data soon after." },
  { term: "event sourcing", meaning: "Save every change as a list of events, and work out the current state from that list." },
  { term: "idempotent", meaning: "Doing it twice has the same effect as doing it once." },
  { term: "idempotency key", forms: ["Idempotency-Key"], meaning: "A unique id sent with a request, so the server can spot a repeat and not do the work twice." },
  { term: "isolation level", meaning: "How much one transaction may see of the work that others are doing at the same time." },
  { term: "last-write-wins", meaning: "If two changes clash, keep the newer one and drop the other." },
  { term: "leader election", meaning: "Several servers agree on which one of them is in charge. If it dies, they pick another." },
  { term: "linearizability", meaning: "The system acts as if there were only one copy of the data. Once a write is done, every later read sees it." },
  { term: "LSM tree", meaning: "A way to store data that collects new writes in memory and saves them as sorted files. Writing is very fast." },
  { term: "lost update", meaning: "Two people change the same value at once, and one of the changes disappears." },
  { term: "materialized view", meaning: "The saved answer to a query, kept like a table so it's quick to read." },
  { term: "monotonic reads", meaning: "Once you've seen new data, you never see older data after it." },
  { term: "PACELC", meaning: "An add-on to CAP: even when the network is fine, you choose between a fast answer and the very latest data." },
  { term: "MVCC", meaning: "The database keeps several versions of a row, so people can read while someone else writes." },
  { term: "network partition", meaning: "Machines are running but can't reach each other, because the network between them is broken." },
  { term: "quorum", meaning: "The smallest number of copies that must agree before an answer counts, often more than half." },
  { term: "read-your-writes", meaning: "After you save something, you always see your own change." },
  { term: "replica", meaning: "One of several identical copies, of a database or of an app." },
  { term: "replication lag", meaning: "How far a copy of the database is behind the main one." },
  { term: "source of truth", meaning: "The one place whose data is right when copies disagree." },
  { term: "split brain", meaning: "Two servers both think they are in charge, so both accept changes." },
  { term: "two-phase commit", meaning: "First ask every system \"are you ready?\", then tell all of them to save. Everyone waits until all have answered." },
  { term: "version vector", meaning: "A small list of counters, one per copy. It shows whether one change came after another or both happened at the same time." },


  // Login and security
  { term: "CSRF", meaning: "Another website makes your browser send a request to a site where you are logged in." },
  { term: "JWT", meaning: "A small signed note that says who the user is and until when it counts. Anyone who has it can read it, but nobody can change it." },
  { term: "mTLS", meaning: "Both sides of a connection show a certificate, so each one knows who the other is." },
  { term: "OAuth", meaning: "A standard way to let one app act for you at another, without giving it your password." },
  { term: "PKCE", meaning: "A one-time secret that ties a login to the app that started it, so a stolen code is useless." },
  { term: "salt", forms: ["salted"], meaning: "A random value added to each password before it is hashed, so equal passwords look different." },
  { term: "webhook", meaning: "Another company's server calls yours when something happens, so you don't have to keep asking." },
  { term: "XSS", meaning: "An attacker gets their own script to run on your page, where it can read what the page can read." },

  // Caching and scale
  { term: "backpressure", meaning: "A way for a slow receiver to tell a fast sender to slow down." },
  { term: "cache stampede", forms: ["thundering herd"], meaning: "Many requests miss the cache at the same moment and all hit the database together." },
  { term: "consistent hashing", forms: ["hash ring"], meaning: "A way to place data on machines so that adding or removing one moves only a small part of the data." },
  { term: "debounce", meaning: "Waiting for a short pause before you act, so ten quick key presses cause only one request." },
  { term: "eviction policy", meaning: "The rule for what a full cache throws away first." },
  { term: "fan-out", forms: ["fan out"], meaning: "One item is sent or copied to many places." },
  { term: "foreign key", meaning: "A column that points to a row in another table, such as the customer id in an order." },
  { term: "geohash", meaning: "A short code for a square on the map. Places close together usually share the first letters." },
  { term: "hot key", forms: ["hot shard", "hot partition"], meaning: "One key, or one machine, that gets far more traffic than the others." },
  { term: "latency", meaning: "How long you wait for an answer." },
  { term: "load shedding", meaning: "Refusing some requests early, so the rest can still be answered well." },
  { term: "LRU", forms: ["least recently used", "allkeys-lru"], meaning: "Least recently used: when the cache is full, throw away what nobody has read for the longest time." },
  { term: "request coalescing", meaning: "Many people ask for the same thing at once, so ask the database once and share the answer." },
  { term: "object storage", meaning: "A cheap service for keeping huge numbers of files, such as Amazon S3. Each file is saved and read as a whole, by its name." },
  { term: "scatter-gather", meaning: "Send the question to every machine, wait for all answers, then combine them." },
  { term: "shard", meaning: "One slice of a big table, kept on its own machine." },
  { term: "stateless", meaning: "The server remembers nothing between requests, so any server can answer any request." },
  { term: "sticky session", meaning: "Always sending the same user to the same server." },
  { term: "trie", noPlural: true, meaning: "A tree with one letter per step. All words that start the same way sit on the same branch." },
  { term: "TTL", meaning: "Time to live: how long a saved copy is kept before it's thrown away." },

  // Messaging and failures
  { term: "blue-green", meaning: "Run the old and the new version side by side, then switch everyone over at once." },
  { term: "canary", forms: ["canaries"], meaning: "Give the new version to a small part of the users first, and watch for problems." },
  { term: "cascading failure", meaning: "One part fails, its work lands on the others, and they fail too." },
  { term: "circuit breaker", meaning: "A guard that stops calling a broken service for a while and answers at once with something else." },
  { term: "correlation id", meaning: "One id that travels with a request through every service, so you can find all its log lines." },
  { term: "dead-letter queue", forms: ["DLQ"], meaning: "A separate place for messages that keep failing, so they don't block the rest and someone can look at them." },
  { term: "distributed tracing", meaning: "Following one request through all the services it touches, with the time spent in each." },
  { term: "error budget", meaning: "How much may go wrong before you break your goal. With a goal of 99.9%, it is 0.1%." },
  { term: "exponential backoff", meaning: "Wait longer after each failed try, such as 1, 2, then 4 seconds." },
  { term: "failover", meaning: "Moving the work to a spare machine when the main one dies." },
  { term: "fallback", meaning: "What you show or do when the normal way doesn't work." },
  { term: "feature flag", meaning: "A switch that turns a feature on or off without a new release." },
  { term: "fencing token", meaning: "A number that goes up with each new lock. Old numbers are refused, so a late server can't do damage." },
  { term: "heartbeat", meaning: "A small \"I'm alive\" message sent every few seconds." },
  { term: "high cardinality", meaning: "A label with a huge number of different values, such as a user id. It makes metrics slow and expensive." },
  { term: "jitter", meaning: "A small random wait, so that many clients don't all try again at the same moment." },
  { term: "message broker", forms: ["broker"], meaning: "A server that takes messages from senders and passes them on to receivers, such as Kafka or RabbitMQ." },
  { term: "offset", meaning: "A reader's place in a list of messages, like a bookmark." },
  { term: "outbox", meaning: "A table of messages to send, saved together with the data, so none gets lost." },
  { term: "p95", meaning: "95 of 100 requests are faster than this number. It shows what the slow 5 have to wait." },
  { term: "long polling", meaning: "You ask for news, and the server waits with its answer until there is some." },
  { term: "polling", meaning: "Asking again and again: \"anything new?\"" },
  { term: "rebalance", meaning: "Sharing the work out again when a worker joins or leaves." },
  { term: "SLO", meaning: "The goal you set for a service, such as \"99.9% of checkouts work\"." },
  { term: "rollback", meaning: "Going back to how things were before, for example by throwing away the changes that were just made." },
  { term: "saga", meaning: "A big job done as small steps, each with an undo for when a later step fails." },
  { term: "single point of failure", meaning: "One part that stops the whole system if it breaks." },
  { term: "strangler fig", meaning: "Replacing an old system piece by piece, until nothing of it is left." },

  // Network and infrastructure
  { term: "BFF", meaning: "Backend for frontend: a small server made for one kind of app, such as the phone app." },
  { term: "cgroup", meaning: "The part of Linux that limits how much CPU and memory a program may use." },
  { term: "declarative", meaning: "You describe the result you want, and the system works out the steps." },
  { term: "distroless", meaning: "A base image with only what the app needs to run: no shell and no extra tools." },
  { term: "gRPC", meaning: "A fast way for services to call each other over the network, with a fixed format for each message." },
  { term: "hypervisor", meaning: "The software that runs several virtual machines on one real machine." },
  { term: "kernel", meaning: "The core of the operating system. It shares out the CPU, memory and disks." },
  { term: "kubelet", meaning: "The Kubernetes helper that runs on every machine and starts, checks and restarts containers." },
  { term: "namespace", meaning: "A fenced-off part. In Linux, a program inside one can't see other programs. In Kubernetes, it groups things that belong together." },
  { term: "network hop", meaning: "One stop on the way through the network. Each one adds a little time." },
  { term: "OOMKilled", forms: ["OOMKill"], meaning: "Out of memory: the container used more memory than allowed, so it was stopped." },
  { term: "pod", meaning: "The smallest thing Kubernetes runs: one container, or a few that belong together." },
  { term: "readiness probe", meaning: "A regular check that asks a container: \"can you take traffic now?\"" },
  { term: "service discovery", meaning: "How one service finds the current address of another." },
  { term: "SIGKILL", meaning: "The system stops the program at once. The program can't clean up first." },
  { term: "SIGTERM", meaning: "The system asks the program to stop, so it can finish its work first." },
  { term: "sidecar", meaning: "A small helper program that runs next to your app and handles things like security or logs." },
  { term: "SSE", meaning: "Server-Sent Events: a normal web request whose answer never ends, so the server can keep adding news." },
  { term: "TLS", meaning: "The encryption behind https. It keeps others from reading or changing the traffic." },
  { term: "WebSocket", meaning: "A connection that stays open, so the server can send you things at any time." },

  // AI
  { term: "context window", meaning: "The most tokens an AI model can read at once: your question, the chat so far and its own answer together." },
  { term: "continuous batching", meaning: "The AI server answers many people at once, and lets a new one join as soon as another is finished." },
  { term: "cosine similarity", meaning: "A score for how much two lists of numbers point the same way. Close to 1 means the texts mean nearly the same." },
  { term: "embedding", meaning: "A list of numbers that stands for the meaning of a text. Texts with a similar meaning get similar numbers." },
  { term: "few-shot", meaning: "Showing an AI model a few worked examples in the prompt, so it copies the pattern." },
  { term: "fine-tuning", forms: ["fine-tune", "fine-tuned"], meaning: "Training a ready-made AI model a little more on your own examples, so it learns your style or task." },
  { term: "hallucination", meaning: "An AI model says something that sounds right but isn't true." },
  { term: "HNSW", meaning: "A map of near neighbours that finds similar items fast. It jumps far first, then takes smaller and smaller steps." },
  { term: "JSON-RPC", meaning: "A simple way to call a function on another program by sending its name and inputs as JSON." },
  { term: "LoRA", meaning: "A cheap way to train an AI model: leave it as it is, and train only a small add-on." },
  { term: "overfitting", meaning: "The model learned its examples by heart, so it does badly on anything new." },
  { term: "prompt caching", forms: ["prompt cache"], meaning: "The AI server remembers the start of a prompt it has read before, so it doesn't pay to read it again." },
  { term: "prompt injection", meaning: "Text from outside tricks an AI model into following the attacker's orders instead of yours." },
  { term: "RAG", meaning: "Look up the right pages first, then give them to the AI model along with the question." },
  { term: "reranker", meaning: "A second, slower check that reads each search result with the question and puts the best ones first." },
  { term: "structured output", meaning: "The AI model must answer in a fixed shape, such as JSON with certain fields, so code can read it." },
  { term: "system message", forms: ["system prompt"], meaning: "Standing instructions for an AI model, sent before anything the user writes." },
  { term: "temperature", meaning: "How much chance is used when an AI model picks the next word. Low gives steady answers, high gives varied ones." },

  // The internet
  { term: "ACME", meaning: "The standard way for a server to get and renew its https certificate without a person." },
  { term: "certificate authority", forms: ["certificate authorities"], meaning: "A company that browsers trust. It checks who owns a website and signs its certificate." },
  { term: "CNAME", meaning: "A DNS record that says: this name is another name for that one, look there." },
  { term: "CORS", meaning: "Rules a server sends to say which other websites may read its answers in a browser." },
  { term: "forward secrecy", meaning: "Each visit uses its own throwaway key, so a key stolen later can't open old traffic." },
  { term: "GraphQL", meaning: "A way to ask a server for exactly the fields you want, all in one request." },
  { term: "name server", meaning: "The server that holds the real DNS records of a website's name." },
  { term: "N+1 problem", forms: ["N+1"], meaning: "One query gets a list, then one more query runs for every item in it. Many small trips instead of one." },
  { term: "Protocol Buffers", forms: ["protobuf"], meaning: "A compact way to write data as numbers and bytes, using a shared file that says what each field is." },
  { term: "reverse proxy", forms: ["reverse proxies"], meaning: "A server that stands in front of your apps, takes every request and passes it to the right one." },

  // Cloud and delivery
  { term: "base64", meaning: "A way to write any data as plain letters. It hides nothing: anyone can turn it back." },
  { term: "expand and contract", meaning: "Change a database in small steps: add the new part, move everyone over, then remove the old part." },
  { term: "GitOps", meaning: "Git holds how the system should look, and a tool keeps the real system the same as Git." },
  { term: "lifecycle rule", meaning: "A rule that moves old files to cheaper storage or deletes them after some days." },
  { term: "multipart upload", meaning: "Send a big file in pieces, so a failed piece can be sent again alone." },
  { term: "OIDC", meaning: "A standard way for one system to prove to another who it is, with a short-lived signed note." },
  { term: "presigned URL", meaning: "A link that lets anyone who has it read or upload one file, for a short time." },
  { term: "service account", meaning: "An identity for a program instead of a person, so you can say what it may do." },
  { term: "smoke test", meaning: "A quick check right after a release: does it start, and do the main things work?" },
  { term: "StatefulSet", meaning: "A way to run copies in Kubernetes where each one keeps its own name and its own disk." },
  { term: "state file", meaning: "Terraform's own list of what it has made, used to work out what must change." },

  // Watching a live system
  { term: "golden signals", forms: ["four golden signals"], meaning: "The four numbers to watch first: how slow, how many requests, how many errors, and how full." },
  { term: "histogram", meaning: "Counts how many values fell into each range, such as under 0.1 s and under 0.5 s." },
  { term: "runbook", meaning: "Written steps for a problem, so whoever is woken at night knows what to do." },
  { term: "scrape", forms: ["scraped", "scraping"], meaning: "Prometheus visits each app every few seconds and copies its current numbers." },
  { term: "time series", meaning: "One number written down again and again over time, each with its time." },

  // Code
  { term: "bulkhead", meaning: "Separate pools for separate jobs, so one slow job can't use up everything." },
  { term: "compare-and-set", forms: ["compare-and-swap"], meaning: "Change a value only if it is still what you last saw. Otherwise read it again and retry." },
  { term: "context switch", forms: ["context switches"], meaning: "The CPU puts one thread aside and picks up another. It costs a little time each time." },
  { term: "critical section", meaning: "A piece of code that only one thread may run at a time." },
  { term: "event loop", meaning: "One thread that goes round and round, running whichever small piece of work is ready next." },
  { term: "GIL", meaning: "A lock in standard Python that lets only one thread run Python code at a time." },
  { term: "graceful shutdown", meaning: "Stop taking new work, finish what has begun, then exit." },
  { term: "livelock", meaning: "Everyone keeps moving out of each other's way, so all are busy and nothing gets done." },
  { term: "starvation", meaning: "One thread never gets its turn, because others always go first." },
  { term: "thread dump", meaning: "A list of every thread and what it is doing or waiting for at this moment." },
  { term: "composition", meaning: "Building an object by giving it other objects to use, instead of inheriting from a parent class." },
  { term: "copy-on-write", meaning: "Share one copy until someone wants to change it. Only then make a separate one." },
  { term: "deep copy", meaning: "A copy that also copies everything inside, so nothing is shared with the original." },
  { term: "shallow copy", meaning: "A copy whose inner lists and objects are still shared with the original." },
  { term: "dependency injection", meaning: "Giving an object the things it needs from outside, instead of letting it create them itself." },
  { term: "immutable", meaning: "It can't be changed after it's made." },
  { term: "memory leak", meaning: "Memory that is no longer needed but never given back, so the program slowly uses more and more." },
  { term: "middleware", meaning: "Code that runs between receiving a request and handling it, such as a login check." },
  { term: "minimax", meaning: "A way to pick a move in a game: try each one, expect the other side to answer as well as it can, and take the best result." },
  { term: "mutable", meaning: "It can be changed after it's made." },
  { term: "mutex", meaning: "A lock inside one program. Only one thread can hold it at a time." },
  { term: "object pool", meaning: "A set of ready-made objects that are borrowed and given back, instead of made new each time." },
  { term: "operational transformation", meaning: "Adjusting each person's edit for what others changed, so everyone ends up with the same document." },
  { term: "ORM", meaning: "A library that turns database rows into objects, so you write less SQL." },
  { term: "parser", meaning: "Code that reads text and turns it into a structure the program can use." },
  { term: "race condition", meaning: "A bug where the result depends on who gets there first." },
  { term: "recursion", meaning: "A function that calls itself on a smaller piece of the problem." },
  { term: "thread", meaning: "One line of work inside a program. Several can run at the same time and share data." },
  { term: "weak reference", meaning: "A link that doesn't stop the object from being cleaned up." },
];

/** Lowercase forms also match at the start of a sentence; forms with capitals (LRU) match exactly. */
function pattern(form: string): string {
  const escaped = form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return /[A-Z]/.test(form) ? escaped : `[${form[0]}${form[0].toUpperCase()}]${escaped.slice(1)}`;
}

const FORMS = GLOSSARY.flatMap((entry) => [entry.term, ...(entry.forms ?? [])].map((form) => ({ form, entry })));
const BY_FORM = new Map(FORMS.map(({ form, entry }) => [form.toLowerCase(), entry]));
// Longest first, so "network partition" wins over a shorter word inside it.
const ALTERNATIVES = FORMS.toSorted((a, b) => b.form.length - a.form.length).map(({ form, entry }) => pattern(form) + (entry.noPlural ? "" : "s?"));
const TERMS = new RegExp(`(?<![\\w-])(${ALTERNATIVES.join("|")})(?![\\w-])`, "g");

export type TextPiece = { text: string; entry?: GlossaryEntry };

/** Cuts plain text into pieces; pieces that are glossary words carry their entry. */
export function splitTerms(text: string): TextPiece[] {
  return text
    .split(TERMS)
    .map((piece, i) => (i % 2 ? { text: piece, entry: BY_FORM.get(piece.toLowerCase()) ?? BY_FORM.get(piece.toLowerCase().slice(0, -1)) } : { text: piece }))
    .filter((piece) => piece.text !== "");
}
