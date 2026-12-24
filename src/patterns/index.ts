import type { PatternId } from "./catalog";
import { applyAutoLayout, fitGroups, type LayoutDirection } from "./layout";
import type { PatternConfig, PatternDefinition, PatternSnippets, SimStep } from "./types";

/** Each lesson is its own download, fetched when somebody opens it. */
const LOADERS: Record<PatternId, () => Promise<PatternDefinition>> = {
  solid: () => import("./solid").then((m) => m.solid),
  factory: () => import("./factory").then((m) => m.factory),
  abstractFactory: () => import("./abstractFactory").then((m) => m.abstractFactory),
  builder: () => import("./builder").then((m) => m.builder),
  prototype: () => import("./prototype").then((m) => m.prototype),
  singleton: () => import("./singleton").then((m) => m.singleton),
  decorator: () => import("./decorator").then((m) => m.decorator),
  adapter: () => import("./adapter").then((m) => m.adapter),
  bridge: () => import("./bridge").then((m) => m.bridge),
  composite: () => import("./composite").then((m) => m.composite),
  proxy: () => import("./proxy").then((m) => m.proxy),
  facade: () => import("./facade").then((m) => m.facade),
  flyweight: () => import("./flyweight").then((m) => m.flyweight),
  observer: () => import("./observer").then((m) => m.observer),
  strategy: () => import("./strategy").then((m) => m.strategy),
  command: () => import("./command").then((m) => m.command),
  interpreter: () => import("./interpreter").then((m) => m.interpreter),
  iterator: () => import("./iterator").then((m) => m.iterator),
  mediator: () => import("./mediator").then((m) => m.mediator),
  memento: () => import("./memento").then((m) => m.memento),
  state: () => import("./state").then((m) => m.state),
  chain: () => import("./chain").then((m) => m.chain),
  templateMethod: () => import("./templateMethod").then((m) => m.templateMethod),
  visitor: () => import("./visitor").then((m) => m.visitor),
  circuitBreaker: () => import("./circuitBreaker").then((m) => m.circuitBreaker),
  retry: () => import("./retry").then((m) => m.retry),
  saga: () => import("./saga").then((m) => m.saga),
  outbox: () => import("./outbox").then((m) => m.outbox),
  cqrs: () => import("./cqrs").then((m) => m.cqrs),
  parkingLot: () => import("./parkingLot").then((m) => m.parkingLot),
  elevator: () => import("./elevator").then((m) => m.elevator),
  splitwise: () => import("./splitwise").then((m) => m.splitwise),
  ticTacToe: () => import("./ticTacToe").then((m) => m.ticTacToe),
  loadBalancer: () => import("./loadBalancer").then((m) => m.loadBalancer),
  apiGateway: () => import("./apiGateway").then((m) => m.apiGateway),
  rateLimiter: () => import("./rateLimiter").then((m) => m.rateLimiter),
  cacheAside: () => import("./cacheAside").then((m) => m.cacheAside),
  cdn: () => import("./cdn").then((m) => m.cdn),
  sqlVsNoSql: () => import("./sqlVsNoSql").then((m) => m.sqlVsNoSql),
  dbIndexes: () => import("./dbIndexes").then((m) => m.dbIndexes),
  transactions: () => import("./transactions").then((m) => m.transactions),
  dbReplication: () => import("./dbReplication").then((m) => m.dbReplication),
  sharding: () => import("./sharding").then((m) => m.sharding),
  capTheorem: () => import("./capTheorem").then((m) => m.capTheorem),
  kafkaGroups: () => import("./kafkaGroups").then((m) => m.kafkaGroups),
  pubSub: () => import("./pubSub").then((m) => m.pubSub),
  realtime: () => import("./realtime").then((m) => m.realtime),
  idempotency: () => import("./idempotency").then((m) => m.idempotency),
  microservices: () => import("./microservices").then((m) => m.microservices),
  authTokens: () => import("./authTokens").then((m) => m.authTokens),
  distributedLock: () => import("./distributedLock").then((m) => m.distributedLock),
  monitoring: () => import("./monitoring").then((m) => m.monitoring),
  urlShortener: () => import("./urlShortener").then((m) => m.urlShortener),
  newsFeed: () => import("./newsFeed").then((m) => m.newsFeed),
  chatSystem: () => import("./chatSystem").then((m) => m.chatSystem),
  rideSharing: () => import("./rideSharing").then((m) => m.rideSharing),
  paymentSystem: () => import("./paymentSystem").then((m) => m.paymentSystem),
  notificationSystem: () => import("./notificationSystem").then((m) => m.notificationSystem),
  searchAutocomplete: () => import("./searchAutocomplete").then((m) => m.searchAutocomplete),
  fileStorage: () => import("./fileStorage").then((m) => m.fileStorage),
  dockerLayers: () => import("./dockerLayers").then((m) => m.dockerLayers),
  containerVsVm: () => import("./containerVsVm").then((m) => m.containerVsVm),
  k8sBasics: () => import("./k8sBasics").then((m) => m.k8sBasics),
  rollingUpdate: () => import("./rollingUpdate").then((m) => m.rollingUpdate),
  hpa: () => import("./hpa").then((m) => m.hpa),
  selfHealing: () => import("./selfHealing").then((m) => m.selfHealing),
  openWebsite: () => import("./openWebsite").then((m) => m.openWebsite),
  dns: () => import("./dns").then((m) => m.dns),
  https: () => import("./https").then((m) => m.https),
  apiStyles: () => import("./apiStyles").then((m) => m.apiStyles),
  threads: () => import("./threads").then((m) => m.threads),
  raceCondition: () => import("./raceCondition").then((m) => m.raceCondition),
  deadlock: () => import("./deadlock").then((m) => m.deadlock),
  threadPool: () => import("./threadPool").then((m) => m.threadPool),
  asyncTasks: () => import("./asyncTasks").then((m) => m.asyncTasks),
  tokens: () => import("./tokens").then((m) => m.tokens),
  embeddings: () => import("./embeddings").then((m) => m.embeddings),
  llm: () => import("./llm").then((m) => m.llm),
  fineTuning: () => import("./fineTuning").then((m) => m.fineTuning),
  prompts: () => import("./prompts").then((m) => m.prompts),
  vectorDb: () => import("./vectorDb").then((m) => m.vectorDb),
  rag: () => import("./rag").then((m) => m.rag),
  aiAgents: () => import("./aiAgents").then((m) => m.aiAgents),
  mcp: () => import("./mcp").then((m) => m.mcp),
  guardrails: () => import("./guardrails").then((m) => m.guardrails),
  aiChat: () => import("./aiChat").then((m) => m.aiChat),
  ingress: () => import("./ingress").then((m) => m.ingress),
  helm: () => import("./helm").then((m) => m.helm),
  k8sVolumes: () => import("./k8sVolumes").then((m) => m.k8sVolumes),
  vault: () => import("./vault").then((m) => m.vault),
  terraform: () => import("./terraform").then((m) => m.terraform),
  s3: () => import("./s3").then((m) => m.s3),
  ecr: () => import("./ecr").then((m) => m.ecr),
  cicd: () => import("./cicd").then((m) => m.cicd),
  argoCd: () => import("./argoCd").then((m) => m.argoCd),
  blueGreen: () => import("./blueGreen").then((m) => m.blueGreen),
  canary: () => import("./canary").then((m) => m.canary),
  liveService: () => import("./liveService").then((m) => m.liveService),
  prometheus: () => import("./prometheus").then((m) => m.prometheus),
  promql: () => import("./promql").then((m) => m.promql),
  grafana: () => import("./grafana").then((m) => m.grafana),
};

/** Remembers each download, but not a failed one, so it can be tried again. */
function loadOnce<T>(cache: Map<PatternId, Promise<T>>, id: PatternId, load: () => Promise<T>): Promise<T> {
  let hit = cache.get(id);
  if (!hit) {
    hit = load();
    hit.catch(() => cache.delete(id));
    cache.set(id, hit);
  }
  return hit;
}

const lessons = new Map<PatternId, Promise<PatternDefinition>>();
export const loadLesson = (id: PatternId) => loadOnce(lessons, id, LOADERS[id]);

const snippets = new Map<PatternId, Promise<PatternSnippets>>();
export const loadSnippets = (pattern: PatternDefinition) => loadOnce(snippets, pattern.id, () => pattern.snippets().then((m) => m.default));

/** Runs the scene builder and, for `layout: "auto"` patterns, the dagre pass. */
export function buildSteps(pattern: PatternDefinition, config: PatternConfig, anti: boolean, direction?: LayoutDirection): SimStep[] {
  const steps = anti ? pattern.anti.build(config) : pattern.build(config);
  return pattern.layout === "auto" ? applyAutoLayout(steps, direction) : fitGroups(steps);
}
