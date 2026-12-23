import type { Category, LessonInfo } from "./types";

/**
 * What the home page and the lesson menu need to know about every lesson, in menu order (also the ↑/↓ order).
 * Keep it small: everyone downloads all of it. The lessons themselves load one at a time (see index.ts).
 */
const CATALOG = {
  solid: {
    name: "SOLID Principles",
    category: "principles",
    tagline: "Five rules that keep code easy to change",
    preview: { nodes: [[10, 50], [36, 50], [64, 14], [64, 50], [64, 86], [90, 14], [90, 50]], edges: [[0, 1], [1, 2], [1, 3], [1, 4], [5, 2], [6, 3]] },
  },
  factory: {
    name: "Factory Method",
    category: "creational",
    tagline: "Each kitchen decides which dish to make",
    preview: { nodes: [[10, 50], [40, 50], [65, 20], [65, 80], [90, 50]], edges: [[0, 1], [2, 1], [3, 1], [2, 4], [3, 4]] },
  },
  abstractFactory: {
    name: "Abstract Factory",
    category: "creational",
    tagline: "One theme makes a matching button and checkbox",
    preview: { nodes: [[10, 50], [38, 50], [62, 25], [62, 75], [90, 30], [90, 70]], edges: [[0, 1], [2, 1], [3, 1], [2, 4], [2, 5]] },
  },
  builder: {
    name: "Builder",
    category: "creational",
    tagline: "Order a sandwich one choice at a time",
    preview: { nodes: [[12, 50], [50, 50], [88, 50]], edges: [[0, 1], [1, 2]] },
  },
  prototype: {
    name: "Prototype",
    category: "creational",
    tagline: "Design one invitation, then copy it for each guest",
    preview: { nodes: [[10, 50], [40, 50], [40, 85], [75, 25], [75, 70]], edges: [[0, 1], [1, 2], [1, 3], [1, 4]] },
  },
  singleton: {
    name: "Singleton",
    category: "creational",
    tagline: "One settings object the whole app shares",
    preview: { nodes: [[10, 10], [10, 30], [10, 50], [50, 30], [88, 30]], edges: [[0, 3], [1, 3], [2, 3], [3, 4]] },
  },
  decorator: {
    name: "Decorator",
    category: "structural",
    tagline: "Add-ons wrapped around a coffee",
    preview: { nodes: [[8, 30], [30, 30], [52, 30], [74, 30], [94, 30]], edges: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  },
  adapter: {
    name: "Adapter",
    category: "structural",
    tagline: "A travel plug adapter for your code",
    preview: { nodes: [[10, 30], [50, 10], [50, 30], [90, 30]], edges: [[0, 2], [2, 1], [2, 3]] },
  },
  bridge: {
    name: "Bridge",
    category: "structural",
    tagline: "Any remote works with any device",
    preview: { nodes: [[10, 30], [38, 18], [38, 46], [66, 30], [92, 14], [92, 46]], edges: [[0, 1], [2, 1], [1, 3], [4, 3], [5, 3]] },
  },
  composite: {
    name: "Composite",
    category: "structural",
    tagline: "Folders inside folders, one size() for all",
    preview: { nodes: [[8, 30], [36, 30], [64, 12], [64, 48], [92, 36], [92, 60]], edges: [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5]] },
  },
  proxy: {
    name: "Proxy",
    category: "structural",
    tagline: "A security guard in front of the apartment door",
    preview: { nodes: [[8, 30], [38, 30], [70, 8], [70, 52], [94, 30]], edges: [[0, 1], [1, 2], [1, 3], [1, 4]] },
  },
  facade: {
    name: "Facade",
    category: "structural",
    tagline: "One movie-night button instead of four remotes",
    preview: { nodes: [[10, 36], [40, 36], [76, 8], [76, 28], [76, 48], [76, 66]], edges: [[0, 1], [1, 2], [1, 3], [1, 4], [1, 5]] },
  },
  flyweight: {
    name: "Flyweight",
    category: "structural",
    tagline: "Thousands of letters, two shared fonts",
    preview: { nodes: [[8, 30], [40, 14], [76, 8], [76, 40], [40, 54]], edges: [[0, 1], [0, 4], [1, 2], [1, 3], [4, 3]] },
  },
  observer: {
    name: "Observer",
    category: "behavioral",
    tagline: "YouTube channel → subscribers get notified",
    preview: { nodes: [[20, 30], [80, 10], [80, 30], [80, 50]], edges: [[0, 1], [0, 2], [0, 3]] },
  },
  strategy: {
    name: "Strategy",
    category: "behavioral",
    tagline: "Car, bike or walk: swap how the route is worked out",
    preview: { nodes: [[10, 30], [36, 30], [62, 30], [88, 12], [88, 30], [88, 48]], edges: [[0, 1], [1, 2], [3, 2], [4, 2], [5, 2]] },
  },
  command: {
    name: "Command",
    category: "behavioral",
    tagline: "A waiter's order slips: queue them, cancel the last one",
    preview: { nodes: [[10, 50], [37, 50], [63, 50], [90, 50]], edges: [[0, 1], [1, 2], [2, 3]] },
  },
  interpreter: {
    name: "Interpreter",
    category: "behavioral",
    tagline: "A tiny calculator: 2 + 3 * 4 as a tree that evaluates itself",
    preview: { nodes: [[10, 50], [35, 50], [60, 25], [60, 75], [88, 60], [88, 88]], edges: [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5]] },
  },
  iterator: {
    name: "Iterator",
    category: "behavioral",
    tagline: "A music player walking a playlist with next()",
    preview: { nodes: [[12, 50], [50, 22], [88, 50]], edges: [[0, 1], [1, 2], [0, 2]] },
  },
  mediator: {
    name: "Mediator",
    category: "behavioral",
    tagline: "WhatsApp group → members talk through the chat",
    preview: { nodes: [[50, 30], [15, 10], [85, 10], [50, 55]], edges: [[0, 1], [0, 2], [0, 3]] },
  },
  memento: {
    name: "Memento",
    category: "behavioral",
    tagline: "Ctrl+Z in a notes app → sealed snapshots",
    preview: { nodes: [[20, 30], [80, 12], [80, 48]], edges: [[0, 1], [0, 2], [2, 1]] },
  },
  state: {
    name: "State",
    category: "behavioral",
    tagline: "Vending machine → each mode is its own class",
    preview: { nodes: [[10, 30], [40, 30], [80, 10], [80, 30], [80, 50]], edges: [[0, 1], [1, 2], [1, 3], [1, 4]] },
  },
  chain: {
    name: "Chain of Responsibility",
    category: "behavioral",
    tagline: "Customer support: bot → agent → manager",
    preview: { nodes: [[10, 50], [35, 50], [60, 50], [85, 50]], edges: [[0, 1], [1, 2], [2, 3]] },
  },
  templateMethod: {
    name: "Template Method",
    category: "behavioral",
    tagline: "One recipe for every hot drink; tea and coffee fill the gaps",
    preview: { nodes: [[10, 30], [40, 30], [72, 14], [72, 46], [40, 54]], edges: [[0, 1], [2, 1], [3, 1], [1, 4]] },
  },
  visitor: {
    name: "Visitor",
    category: "behavioral",
    tagline: "Price and ship a cart without touching the item classes",
    preview: { nodes: [[8, 30], [38, 12], [38, 30], [38, 48], [72, 18], [72, 42]], edges: [[0, 1], [0, 2], [0, 3], [1, 4], [2, 4], [3, 5]] },
  },
  circuitBreaker: {
    name: "Circuit Breaker",
    category: "distributed",
    tagline: "Trip like a home fuse; show the saved forecast instead of waiting",
    preview: { nodes: [[10, 30], [42, 30], [76, 16], [76, 46]], edges: [[0, 1], [1, 2], [1, 3]] },
  },
  retry: {
    name: "Retry with Backoff",
    category: "distributed",
    tagline: "Redial a busy friend, patiently",
    preview: { nodes: [[10, 30], [45, 30], [85, 15], [85, 50]], edges: [[0, 1], [1, 2], [1, 3]] },
  },
  saga: {
    name: "Saga",
    category: "distributed",
    tagline: "Book a trip; if one part fails, cancel the rest",
    preview: { nodes: [[10, 30], [80, 8], [80, 30], [80, 52]], edges: [[0, 1], [0, 2], [0, 3]] },
  },
  outbox: {
    name: "Transactional Outbox",
    category: "distributed",
    tagline: "Never lose the 'order confirmed' email",
    preview: { nodes: [[6, 30], [30, 30], [55, 30], [78, 52], [95, 30]], edges: [[0, 1], [1, 2], [3, 2], [3, 4]] },
  },
  cqrs: {
    name: "CQRS",
    category: "distributed",
    tagline: "A librarian's catalog for changes, a notice board for readers",
    preview: { nodes: [[6, 15], [32, 15], [58, 15], [84, 40], [58, 52]], edges: [[0, 1], [1, 2], [2, 3], [4, 3]] },
  },
  // System design
  loadBalancer: {
    name: "Load Balancer",
    category: "scaling",
    tagline: "One address, many servers sharing the work",
    preview: { nodes: [[10, 40], [42, 40], [82, 12], [82, 40], [82, 68]], edges: [[0, 1], [1, 2], [1, 3], [1, 4]] },
  },
  apiGateway: {
    name: "API Gateway",
    category: "traffic",
    tagline: "One front door that checks, limits and routes every request",
    preview: { nodes: [[10, 25], [10, 65], [45, 45], [85, 15], [85, 45], [85, 75]], edges: [[0, 2], [1, 2], [2, 3], [2, 4], [2, 5]] },
  },
  rateLimiter: {
    name: "Rate Limiter",
    category: "traffic",
    tagline: "Each client gets a fair share; extra requests get a polite 429",
    preview: { nodes: [[10, 40], [45, 40], [45, 80], [85, 40]], edges: [[0, 1], [1, 2], [1, 3]] },
  },
  cacheAside: {
    name: "Cache-Aside with Redis",
    category: "caching",
    tagline: "Check the fast cache first, fall back to the database",
    preview: { nodes: [[10, 40], [42, 40], [82, 15], [82, 65]], edges: [[0, 1], [1, 2], [1, 3]] },
  },
  cdn: {
    name: "CDN",
    category: "caching",
    tagline: "Copies of your files on servers near every user",
    preview: { nodes: [[10, 25], [10, 70], [48, 25], [48, 70], [88, 48]], edges: [[0, 2], [1, 3], [2, 4], [3, 4]] },
  },
  sqlVsNoSql: {
    name: "SQL vs NoSQL",
    category: "databases",
    tagline: "Split data into tables, or keep it together?",
    preview: { nodes: [[10, 50], [54, 12], [54, 37], [54, 63], [54, 88], [90, 50]], edges: [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5]] },
  },
  dbIndexes: {
    name: "Database Indexes",
    category: "databases",
    tagline: "Find one row in 10 million without reading them all",
    preview: { nodes: [[8, 50], [28, 50], [50, 22], [50, 78], [72, 58], [72, 92], [93, 58]], edges: [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5], [4, 6]] },
  },
  dbReplication: {
    name: "Database Replication",
    category: "databases",
    tagline: "One leader takes the writes, replicas share the reads",
    preview: { nodes: [[8, 45], [34, 45], [62, 15], [88, 45], [88, 80]], edges: [[0, 1], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4]] },
  },
  sharding: {
    name: "Sharding & Consistent Hashing",
    category: "databases",
    tagline: "Split one huge table across machines by a key",
    preview: { nodes: [[12, 50], [80, 12], [80, 37], [80, 62], [80, 87]], edges: [[0, 1], [0, 2], [0, 3], [0, 4]] },
  },
  capTheorem: {
    name: "CAP Theorem",
    category: "databases",
    tagline: "When copies can't talk: refuse, or answer and fix it later",
    preview: { nodes: [[10, 25], [10, 75], [55, 25], [55, 75]], edges: [[0, 2], [1, 3], [2, 3]] },
  },
  kafkaGroups: {
    name: "Kafka Consumer Groups",
    category: "messaging",
    tagline: "Split a stream into partitions, one owner each",
    preview: { nodes: [[10, 40], [45, 14], [45, 40], [45, 66], [82, 14], [82, 40], [82, 66]], edges: [[0, 1], [0, 2], [0, 3], [1, 4], [2, 5], [3, 6]] },
  },
  pubSub: {
    name: "Queue vs Pub/Sub",
    category: "messaging",
    tagline: "Share the work, or share the news",
    preview: { nodes: [[8, 40], [32, 40], [56, 40], [86, 14], [86, 40], [86, 66]], edges: [[0, 1], [1, 2], [2, 3], [2, 4], [2, 5]] },
  },
  idempotency: {
    name: "Idempotency Keys",
    category: "architecture",
    tagline: "Retry as often as you like, charge only once",
    preview: { nodes: [[10, 40], [45, 40], [82, 16], [82, 64]], edges: [[0, 1], [1, 2], [1, 3]] },
  },
  microservices: {
    name: "Monolith vs Microservices",
    category: "architecture",
    tagline: "Small services that deploy, fail and scale on their own",
    preview: { nodes: [[6, 40], [30, 40], [58, 12], [58, 40], [58, 68], [88, 12], [88, 40], [88, 68]], edges: [[0, 1], [1, 2], [1, 3], [1, 4], [2, 5], [3, 6], [4, 7]] },
  },
  authTokens: {
    name: "Login & Tokens",
    category: "security",
    tagline: "Show your password once, then use a key card",
    preview: { nodes: [[10, 50], [48, 25], [48, 75], [88, 12], [88, 50]], edges: [[0, 1], [0, 2], [1, 3], [1, 4]] },
  },
  distributedLock: {
    name: "Distributed Locks",
    category: "reliability",
    tagline: "Two servers, one job: only one may do it",
    preview: { nodes: [[14, 25], [14, 75], [60, 25], [60, 75]], edges: [[0, 2], [1, 2], [0, 3], [1, 3]] },
  },
  monitoring: {
    name: "Monitoring: Metrics, Logs & Traces",
    category: "reliability",
    tagline: "Know it's broken before your users tell you",
    preview: { nodes: [[8, 50], [34, 50], [64, 10], [64, 30], [64, 52], [64, 72], [64, 92], [93, 52]], edges: [[0, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [4, 7]] },
  },
  urlShortener: {
    name: "Design a URL Shortener",
    category: "caseStudies",
    tagline: "TinyURL: short codes, fast redirects, click counts",
    preview: { nodes: [[8, 45], [34, 45], [62, 10], [62, 34], [62, 58], [62, 84], [90, 84]], edges: [[0, 1], [1, 2], [1, 3], [1, 4], [1, 5], [5, 6]] },
  },
  newsFeed: {
    name: "Design a News Feed",
    category: "caseStudies",
    tagline: "Twitter / Instagram: build feeds before they're opened",
    preview: { nodes: [[8, 25], [8, 65], [32, 45], [58, 12], [58, 50], [82, 30], [82, 78]], edges: [[0, 2], [1, 2], [2, 3], [2, 4], [4, 5], [2, 6]] },
  },
  chatSystem: {
    name: "Design a Chat App",
    category: "caseStudies",
    tagline: "WhatsApp: instant delivery, ticks, offline catch-up",
    preview: { nodes: [[8, 48], [34, 48], [62, 10], [62, 36], [62, 62], [62, 88], [90, 75]], edges: [[0, 1], [1, 2], [1, 3], [1, 4], [1, 5], [4, 6], [5, 6]] },
  },
  rideSharing: {
    name: "Design a Ride-Sharing App",
    category: "caseStudies",
    tagline: "Uber: live locations, nearest driver, no double booking",
    preview: { nodes: [[7, 45], [29, 45], [52, 12], [52, 48], [52, 80], [75, 62], [94, 40]], edges: [[0, 1], [1, 2], [1, 3], [1, 4], [3, 5], [4, 5], [5, 6]] },
  },
  paymentSystem: {
    name: "Design a Payment System",
    category: "caseStudies",
    tagline: "Take the money once, and never lose track of it",
    preview: { nodes: [[8, 50], [32, 50], [58, 15], [58, 50], [58, 85], [78, 50], [94, 50]], edges: [[0, 1], [1, 2], [1, 3], [1, 4], [3, 5], [5, 6]] },
  },
  notificationSystem: {
    name: "Design a Notification System",
    category: "caseStudies",
    tagline: "The right message, once, and not at 3 a.m.",
    preview: { nodes: [[8, 50], [32, 50], [60, 18], [60, 50], [60, 82], [90, 18], [90, 50], [90, 82]], edges: [[0, 1], [1, 2], [1, 3], [1, 4], [2, 5], [3, 6], [4, 7]] },
  },
  // Infrastructure
  dockerLayers: {
    name: "Docker Image Layers",
    category: "containers",
    tagline: "Order your Dockerfile so the cache does the work",
    preview: { nodes: [[10, 45], [40, 45], [70, 25], [92, 60]], edges: [[0, 1], [1, 2], [2, 3]] },
  },
  containerVsVm: {
    name: "Containers vs Virtual Machines",
    category: "containers",
    tagline: "Ship the app with its libraries, share the kernel",
    preview: { nodes: [[12, 50], [62, 22], [62, 78]], edges: [[0, 1], [0, 2]] },
  },
  k8sBasics: {
    name: "Pods, Deployments & Services",
    category: "orchestration",
    tagline: "Say how many copies you want; Kubernetes keeps it true",
    preview: { nodes: [[8, 50], [32, 50], [32, 15], [68, 20], [68, 50], [68, 80]], edges: [[0, 1], [1, 3], [1, 4], [1, 5], [2, 3], [2, 4], [2, 5]] },
  },
  rollingUpdate: {
    name: "Rolling Updates",
    category: "orchestration",
    tagline: "Replace pods one by one, never dropping below capacity",
    preview: { nodes: [[8, 50], [34, 50], [34, 12], [72, 14], [72, 38], [72, 62], [72, 86]], edges: [[0, 1], [1, 3], [1, 4], [1, 5], [2, 6]] },
  },
  hpa: {
    name: "Autoscaling (HPA)",
    category: "orchestration",
    tagline: "Add pods when CPU climbs, remove them when it falls",
    preview: { nodes: [[8, 50], [34, 50], [34, 12], [72, 10], [72, 30], [72, 50], [72, 70], [72, 90]], edges: [[0, 1], [1, 3], [1, 4], [1, 5], [1, 6], [1, 7], [2, 3]] },
  },
  selfHealing: {
    name: "Self-Healing: Probes & Restarts",
    category: "orchestration",
    tagline: "Restart what's stuck, hide what isn't ready",
    preview: { nodes: [[8, 40], [32, 40], [55, 75], [80, 20], [80, 50], [80, 82]], edges: [[0, 1], [1, 3], [1, 4], [2, 3], [2, 4]] },
  },
} satisfies Record<string, Omit<LessonInfo, "id">>;

export type PatternId = keyof typeof CATALOG;

export function lessonInfo(id: PatternId): LessonInfo {
  return { id, ...CATALOG[id] };
}

export const LESSONS: LessonInfo[] = (Object.keys(CATALOG) as PatternId[]).map(lessonInfo);

export function isPatternId(value: string | null): value is PatternId {
  return value !== null && Object.hasOwn(CATALOG, value);
}

export const CATEGORIES: Category[] = [
  "principles",
  "creational",
  "structural",
  "behavioral",
  "distributed",
  "scaling",
  "traffic",
  "caching",
  "databases",
  "messaging",
  "architecture",
  "security",
  "reliability",
  "caseStudies",
  "containers",
  "orchestration",
];
