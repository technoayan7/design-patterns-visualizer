import { sketch } from "../sketch";
import type { CourseContent } from "../types";

export const content: CourseContent = {
  "what-is-redis": {
    points: [
      "Redis is a **data store that keeps everything in memory**. Reading from memory is far faster than reading from a disk, so an answer often takes less than 1 ms, plus the trip over the network.",
      "It's usually a helper next to your main database, not a replacement: the database keeps the truth, Redis keeps what you need *right now*.",
      "Typical jobs: cache, login sessions, counters, rate limits, leaderboards, simple queues.",
      "Memory costs more than disk and is smaller, so you choose what goes in and how long it stays.",
    ],
    diagram: sketch((s) => {
      s.box("app", "Shop app", "Server", "server", { needs: "product 7" });
      s.box("redis", "Redis", "In memory", "memory", { "product 7": "—" });
      s.box("db", "MySQL", "On disk", "database", { "product 7": "Blue mug, 9 €" });
      s.line("app", "redis").line("app", "db");
      s.show("First time: Redis doesn't have it", "The app asks Redis, gets nothing, and has to ask the slower database.", { send: [["app", "redis", "product 7?"], ["redis", "app", "nothing", "warning"], ["app", "db", "product 7?"], ["db", "app", "Blue mug"]] });
      s.prop("redis", "product 7", "Blue mug, 9 €", "success");
      s.show("Keep a copy", "The app saves the answer in Redis, with an end time, so old data goes away by itself.", { send: [["app", "redis", "keep for 5 min", "success"]] });
      s.show("Every time after that", "Redis answers from memory. The database does nothing.", { send: [["app", "redis", "product 7?"], ["redis", "app", "Blue mug", "success"]] });
    }),
    ask: { q: "Everything in Redis is lost. What happens to your shop?", a: "If Redis is only a cache, the shop gets slower for a while, because every question goes to the database until the cache is full again. If Redis was the only place with some data, such as carts, that data is gone. So decide for each kind of data whether you can afford to lose it." },
  },
  "key-value": {
    points: [
      "Redis is one big list of **names and values**: you ask for a key and get its value. There are no tables and no joins.",
      "You need to know the key. There's no quick way to ask \"which users live in Pune?\" unless you build that list yourself.",
      "Teams name keys with colons: `user:42`, `cart:42`, `product:7:price`. The colons mean nothing to Redis, but they help people.",
      "Every key can have an end time (**TTL**). After it, the key disappears by itself.",
    ],
    code: { lang: "redis", text: `SET user:42:name "Asha" EX 3600   # gone after one hour
GET user:42:name                  # "Asha"
TTL user:42:name                  # 3598 (seconds left)
GET user:99:name                  # (nil): no such key` },
    mixup: "`user:42` isn't a folder with things inside. `user:42` and `user:42:name` are two keys that have nothing to do with each other, and deleting the first leaves the second.",
  },
  "data-types": {
    points: [
      "The value doesn't have to be text. Redis knows several **types**, and each has its own fast commands.",
      "Pick the type by the question you'll ask later, not by how the data looks today.",
      "A counter is a **string** that holds a number: `INCR` adds 1 in one step.",
    ],
    compare: {
      heads: ["What it holds", "Good for"],
      rows: [
        ["String", "One text or number", "Cached page, counter, lock"],
        ["Hash", "Fields with values", "One user or product"],
        ["List", "Items in order, added at either end", "Simple queue, last 10 messages"],
        ["Set", "Each item once, no order", "Who liked this post?"],
        ["Sorted set", "Each item once, sorted by a score", "Leaderboard, next jobs by time"],
      ],
    },
    mixup: "**Set or sorted set?** Both keep each item once. Only the sorted set gives every item a score, so only it can answer \"who are the top 10?\".",
    ask: { q: "You store a user as one JSON string. Why could a hash be better?", a: "To change one field of a JSON string, the app reads the whole text, changes it and writes it all back. Two apps doing that at once can lose a change. With a hash, `HSET user:42 city Pune` changes that one field and leaves the others alone. If you always read the whole user at once, JSON is fine too." },
  },
  "single-thread": {
    points: [
      "Redis runs commands **one at a time**, on one thread, like a very fast cashier with a single line.",
      "That's still quick, because each command only touches memory and takes a few microseconds.",
      "The gift: a single command is **atomic**. Nobody can get in the middle of an `INCR`.",
      "The price: one slow command makes *everybody* wait.",
      "Newer versions use more threads to read and write network data, but your commands still run one after another.",
    ],
    diagram: sketch((s) => {
      s.box("a", "App 1", "Client", "server").box("b", "App 2", "Client", "server").box("c", "Report script", "Client", "code");
      s.box("redis", "Redis", "One thread", "cpu", { "working on": "—", waiting: "0" });
      s.line("a", "redis").line("b", "redis").line("c", "redis");
      s.prop("redis", "working on", "INCR visits", "success");
      s.show("Short commands: no real waiting", "Two apps add 1 at the same time. Redis does one, then the other, so no visit is lost.", { send: [["a", "redis", "INCR visits"], ["b", "redis", "INCR visits"], ["redis", "a", "101", "success"], ["redis", "b", "102", "success"]] });
      s.prop("redis", "working on", "KEYS *", "danger");
      s.show("Then someone runs KEYS *", "It looks at every key. With millions of keys, that takes seconds.", { send: [["c", "redis", "KEYS *", "danger"]] });
      s.prop("redis", "waiting", "2 apps", "danger");
      s.show("Now everybody waits", "The other apps only want one tiny thing, but the cashier is busy.", { send: [["a", "redis", "GET cart:7", "warning"], ["b", "redis", "GET cart:8", "warning"]], lit: ["a", "b", "redis"] });
    }),
    mixup: "**One command is atomic, two are not.** Between your `GET` and your `SET`, another app can change the value. Use one command that does both (`INCR`, `SET … NX`), or a small Lua script, which also runs in one go.",
  },
  install: {
    points: [
      "The quickest way is Docker: one line, nothing to clean up afterwards.",
      "Redis listens on port **6379**.",
      "On a laptop you don't need a password. On a server you do, and its port must never be open to the internet: bots look for it all day.",
    ],
    code: { lang: "shell", text: `docker run -d --name redis -p 6379:6379 redis:8
docker exec -it redis redis-cli ping   # PONG

# or without Docker, on a Mac:
brew install redis && brew services start redis` },
  },
  "redis-cli": {
    points: [
      "`redis-cli` is the command line for Redis. Type a command, see the answer.",
      "`INFO memory` shows how full it is, and `INFO stats` shows hits and misses.",
      "`--bigkeys` finds keys that are too large, and `SLOWLOG GET 10` shows the slowest commands.",
      "`MONITOR` prints every command that arrives. Good on your laptop, too heavy for a busy server.",
    ],
    code: { lang: "shell", text: `redis-cli -h localhost -p 6379     # start a session
redis-cli GET user:42:name         # or run just one command
redis-cli --scan --pattern 'cart:*' | head
redis-cli --bigkeys` },
  },
  "basic-commands": {
    points: [
      "`SET` writes, `GET` reads, `DEL` deletes, `EXPIRE` sets an end time, and `TTL` shows how long is left.",
      "`SET key value NX EX 10` writes only if the key isn't there yet, and lets it end after 10 seconds. That's a simple lock.",
      "`KEYS pattern` lists keys, but reads **all** of them first. On a real server, use `SCAN`, which goes in small steps.",
    ],
    code: { lang: "redis", text: `SET stock:mug 5
DECR stock:mug              # 4
EXPIRE stock:mug 60         # ends in 60 seconds
TTL stock:mug               # 60; -1 = no end time, -2 = no such key
SCAN 0 MATCH stock:* COUNT 100
DEL stock:mug` },
    mixup: "**A new `SET` removes the end time.** If you set a key with 60 seconds left again, it stays forever, unless you give a new `EX` or add `KEEPTTL`. This is a common reason why Redis slowly fills up.",
  },
  "type-commands": {
    points: [
      "The first letters tell you the type: `H` for hashes, `L` and `R` for the left and right end of a list, `S` for sets, `Z` for sorted sets.",
      "`LPUSH` with `RPOP` gives a queue: in on the left, out on the right.",
      "Using a command on the wrong type gives a `WRONGTYPE` error. The type is fixed by the command that created the key.",
    ],
    code: { lang: "redis", text: `HSET user:42 name Asha city Pune    # hash
HGET user:42 city                   # "Pune"

LPUSH jobs mail-1 mail-2            # list
RPOP jobs                           # "mail-1": first in, first out

SADD likes:7 asha ben asha          # set: asha counts once
SCARD likes:7                       # 2

ZADD top 120 asha 95 ben            # sorted set
ZRANGE top 0 9 REV WITHSCORES       # top 10, best first` },
  },
  caching: {
    points: [
      "The usual way is **cache-aside**: look in Redis, and if it's not there, read the database and keep a copy.",
      "When the data changes, change the database first, then **delete** the key. The next reader fetches the new value.",
      "Always set an end time. It repairs the cases you forgot.",
      "When memory is full, Redis can throw old keys out, but you have to say so: set `maxmemory` and a policy such as `allkeys-lru`.",
    ],
    compare: {
      heads: ["How it works", "Watch out for"],
      rows: [
        ["Cache-aside", "The app fills the cache when something is missing", "The first reader waits"],
        ["Write-through", "Each write goes to the cache and the database", "Writes are slower, and unread data fills the cache"],
        ["Write-behind", "Write to the cache now, to the database a bit later", "A crash can lose the last changes"],
      ],
    },
    mixup: "**Delete the key or update it?** Deleting is safer. If two apps update the cache at the same time, the older value can arrive last and stay.",
    ask: { q: "A popular key ends, and 5,000 people ask for it in the same second. What happens?", a: "All of them miss, and all of them ask the database at once. This is a **cache stampede**. Let only one of them fetch it while the others wait for a moment or get the old value. Also give similar keys slightly different end times, so they don't all end together." },
  },
  sessions: {
    points: [
      "After login, the server remembers who you are. That note is the **session**.",
      "If each server keeps sessions in its own memory, you're logged out as soon as another server answers you.",
      "Put them in Redis, and **every server can look them up**. A restart doesn't log anyone out either.",
      "The browser only holds a random id in a cookie. The end time in Redis is the automatic logout.",
    ],
    diagram: sketch((s) => {
      s.box("maya", "Maya", "Browser", "user", { cookie: "—" });
      s.box("s1", "Server 1", "Shop app", "server").box("s2", "Server 2", "Shop app", "server");
      s.box("redis", "Redis", "All sessions", "memory", { "session:9f2": "—" });
      s.line("maya", "s1").line("maya", "s2").line("s1", "redis").line("s2", "redis");
      s.prop("maya", "cookie", "9f2", "accent").prop("redis", "session:9f2", "Maya, 30 min", "success");
      s.show("Maya logs in on server 1", "The server writes a session to Redis and gives her browser its id.", { send: [["maya", "s1", "name + password"], ["s1", "redis", "save session 9f2", "success"], ["s1", "maya", "cookie 9f2"]] });
      s.show("Her next click lands on server 2", "It has never seen her. It looks up the id in Redis, and she's still logged in.", { send: [["maya", "s2", "cookie 9f2"], ["s2", "redis", "session 9f2?"], ["redis", "s2", "it's Maya", "success"]] });
    }),
    ask: { q: "How do you log someone out of all devices?", a: "Delete their sessions in Redis. The next request finds nothing and has to log in again. That's the strength of sessions compared to a signed token such as a JWT, which stays good until its end time." },
  },
  "pub-sub": {
    points: [
      "One side **publishes** a message to a channel, and everyone who is **subscribed** right now gets it.",
      "Nothing is stored. If nobody listens, the message is gone.",
      "Good for \"tell all chat servers\" or \"clear this from your cache\". Not good for orders or payments.",
      "If messages must wait for a reader, use a **Redis Stream** or Kafka.",
    ],
    diagram: sketch((s) => {
      s.box("a", "Chat server 1", "Publisher", "server");
      s.box("ch", "Channel room:5", "Redis Pub/Sub", "radio", { stored: "nothing" });
      s.box("b", "Chat server 2", "Subscriber", "server", { got: "—" }).box("c", "Chat server 3", "Subscriber", "server", { got: "—" });
      s.line("a", "ch").line("ch", "b").line("ch", "c");
      s.prop("b", "got", "hello", "success").prop("c", "got", "hello", "success");
      s.show("Everyone who listens gets it", "One message goes in, and a copy comes out for each subscriber.", { send: [["a", "ch", "hello"], ["ch", "b", "hello"], ["ch", "c", "hello"]] });
      s.patchInfra("c", { status: "down" }).prop("c", "got", "—").prop("b", "got", "how are you?", "success");
      s.show("Server 3 restarts at the wrong moment", "The message goes out while it's away, and Redis doesn't keep it.", { send: [["a", "ch", "how are you?"], ["ch", "b", "how are you?"]] });
      s.patchInfra("c", { status: undefined }).prop("c", "got", "missed one", "danger");
      s.show("It's back, but the message is gone", "Pub/Sub can't repeat anything. A stream could.", { lit: ["c", "ch"] });
    }),
  },
  "rate-limiting": {
    points: [
      "The aim: at most 100 requests per minute for each user.",
      "The simple way: one counter per user and minute. `INCR` it, and refuse when it goes over 100.",
      "Give the counter an end time, so old minutes clean themselves up.",
      "It works across many servers, because all of them count in the same place.",
    ],
    code: { lang: "redis", text: `INCR rate:user42:12:05        # 1, 2, 3 … refuse above 100
EXPIRE rate:user42:12:05 60 NX   # set the end time once` },
    mixup: "**\"100 per minute\" can let 200 through.** With a counter per clock minute, someone can send 100 at 12:05:59 and 100 more at 12:06:00. A sliding window or a token bucket closes that gap.",
    ask: { q: "The app crashes between INCR and EXPIRE. What goes wrong?", a: "The counter never ends. If the key has no minute in its name, that user stays blocked for good. Put both commands into one Lua script or a `MULTI` transaction, so both happen or neither does." },
  },
  "spring-dependency": {
    points: [
      "One starter brings everything: the client (**Lettuce**), the connection setup and the templates.",
      "Spring Boot chooses matching versions, so you don't write a version number.",
      "Add the cache starter too if you want `@Cacheable`.",
    ],
    code: { lang: "text", text: `// build.gradle
implementation 'org.springframework.boot:spring-boot-starter-data-redis'
implementation 'org.springframework.boot:spring-boot-starter-cache'` },
  },
  "spring-config": {
    points: [
      "Without settings, Spring Boot tries `localhost:6379`.",
      "Set a short **timeout**. If Redis hangs, your app should go on without it instead of hanging too.",
      "Take the password from the environment, never from a file in Git.",
    ],
    code: { lang: "yaml", text: `spring:
  data:
    redis:
      host: \${REDIS_HOST:localhost}
      port: 6379
      password: \${REDIS_PASSWORD:}
      timeout: 500ms          # how long to wait for an answer
      connect-timeout: 500ms` },
    mixup: "The settings start with `spring.data.redis`. Older examples say `spring.redis`: that was Spring Boot 2, and newer versions ignore it.",
  },
  "redis-template": {
    points: [
      "`RedisTemplate` is how your code talks to Redis: `opsForValue()` for strings, `opsForHash()` for hashes, and so on.",
      "For plain text and counters, take **`StringRedisTemplate`**. Keys and values stay readable.",
      "It opens, uses and gives back the connection for you.",
    ],
    code: { lang: "java", text: `@Service
class VisitCounter {
    private final StringRedisTemplate redis;

    VisitCounter(StringRedisTemplate redis) { this.redis = redis; }

    long visit(String page) {
        return redis.opsForValue().increment("visits:" + page);
    }

    void remember(String userId, String name) {
        redis.opsForValue().set("user:" + userId + ":name", name, Duration.ofHours(1));
    }
}` },
    mixup: "**\"My key isn't there!\"** The normal `RedisTemplate` turns keys into Java's own byte format, so in `redis-cli` they look like `\\xac\\xed\\x00\\x05t…`. Use `StringRedisTemplate`, or set a string serializer for the keys and a JSON one for the values.",
  },
  cacheable: {
    points: [
      "`@EnableCaching` switches it on. `@Cacheable` on a method means: look in the cache first, and run the method only if nothing is there.",
      "`@CacheEvict` deletes the entry when the data changes.",
      "Set an end time for all entries. By default they stay **forever**.",
    ],
    code: { lang: "java", text: `@Service
class ProductService {
    @Cacheable(cacheNames = "products", key = "#id")
    public Product find(long id) {          // runs only on a miss
        return repository.findById(id).orElseThrow();
    }

    @CacheEvict(cacheNames = "products", key = "#product.id")
    public void save(Product product) {     // the next read is fresh
        repository.save(product);
    }
}
// application.yaml:  spring.cache.redis.time-to-live: 10m` },
    diagram: sketch((s) => {
      s.box("web", "Controller", "Your code", "code");
      s.box("proxy", "Proxy", "Made by Spring", "shield");
      s.box("svc", "ProductService", "Your code", "box");
      s.box("redis", "Redis", "Cache products", "memory", { "7": "—" });
      s.line("web", "proxy").line("proxy", "redis").line("proxy", "svc");
      s.prop("redis", "7", "Blue mug", "success");
      s.show("A miss: the method runs", "Spring puts a stand-in in front of your class. It asks Redis first, then calls your method and keeps the answer.", { send: [["web", "proxy", "find(7)"], ["proxy", "redis", "7?"], ["redis", "proxy", "nothing", "warning"], ["proxy", "svc", "find(7)"], ["svc", "proxy", "Blue mug"], ["proxy", "redis", "keep it", "success"]] });
      s.show("A hit: your method isn't called at all", "The stand-in answers from Redis.", { send: [["web", "proxy", "find(7)"], ["proxy", "redis", "7?"], ["redis", "proxy", "Blue mug", "success"], ["proxy", "web", "Blue mug", "success"]] });
    }),
    mixup: "**It does nothing when you call it from the same class.** `this.find(7)` goes straight to the method, past Spring's stand-in, so the cache is never asked. Call it from another bean.",
  },
  persistence: {
    points: [
      "Memory is empty after a restart, so Redis can also write to disk. There are two ways, and you can use both.",
      "**RDB**: a photo of all data every few minutes. Small file, fast restart.",
      "**AOF**: a diary of every change. With the usual setting it's saved to disk once a second.",
      "If Redis is only a cache, you may need neither.",
    ],
    compare: {
      heads: ["RDB (photo)", "AOF (diary)"],
      rows: [
        ["You can lose", "Everything since the last photo: minutes", "About 1 second"],
        ["Restart", "Fast", "Slower, it replays the changes"],
        ["File", "Small, good for backups", "Larger, tidied up now and then"],
        ["On by default", "Yes", "No: `appendonly yes`"],
      ],
    },
    diagram: sketch((s) => {
      s.box("app", "Shop app", "Client", "server");
      s.box("redis", "Redis", "In memory", "memory", { carts: "0" });
      s.box("rdb", "RDB file", "Photo", "disk", { carts: "0" }).box("aof", "AOF file", "Diary", "doc", { changes: "0" });
      s.line("app", "redis").line("redis", "rdb").line("redis", "aof");
      s.prop("redis", "carts", "100").prop("rdb", "carts", "100", "success").prop("aof", "changes", "100", "success");
      s.show("12:00, a photo is taken", "Both files know all 100 carts.", { send: [["redis", "rdb", "photo of all", "success"]], lit: ["redis", "rdb", "aof"] });
      s.prop("redis", "carts", "130").prop("aof", "changes", "130", "success");
      s.show("30 more carts", "The diary notes each one. The photo doesn't change until next time.", { send: [["app", "redis", "+30 carts"], ["redis", "aof", "+30 changes", "success"]] });
      s.patchInfra("redis", { status: "down" }).prop("redis", "carts", "gone", "danger").prop("rdb", "carts", "100", "warning");
      s.show("12:04, the power fails", "Memory is empty. From the photo you get 100 carts back, from the diary all 130.", { lit: ["redis", "rdb", "aof"] });
    }),
  },
  sentinel: {
    points: [
      "One Redis takes the writes (the **master**), and copies (**replicas**) follow it.",
      "**Sentinels** are small watchers beside them. When the master stops answering, they agree that it's dead, choose a replica as the new master, and tell the apps.",
      "Run at least **three** sentinels on different machines, so a majority can still decide when one is gone.",
      "All data must fit on one server. Sentinel gives you safety, not more room.",
    ],
    diagram: sketch((s) => {
      s.box("app", "Shop app", "Client", "server", { "writes to": "redis-1" });
      s.box("sen", "3 sentinels", "The watchers", "eye", { agree: "all fine" });
      s.box("r1", "redis-1", "Master", "memory").box("r2", "redis-2", "Replica", "memory");
      s.line("app", "r1").line("app", "sen").line("app", "r2").line("sen", "r1").line("sen", "r2");
      s.show("A normal day", "The app writes to the master. The sentinels ping every server each second.", { send: [["app", "r1", "SET cart:7"], ["sen", "r1", "alive?"], ["r1", "sen", "yes", "success"]] });
      s.patchInfra("r1", { status: "down" }).prop("sen", "agree", "2 of 3: it's dead", "danger");
      s.show("The master stops answering", "One sentinel could be wrong, so they vote. Two out of three say it's dead.", { send: [["sen", "r1", "alive?", "danger"]] });
      s.patchInfra("r2", { caption: "New master" }).prop("sen", "agree", "redis-2 leads", "success");
      s.show("A replica takes over", "It becomes the new master. With the usual settings, all of this takes about half a minute, and nobody had to wake up.", { send: [["sen", "r2", "you lead now", "success"]] });
      s.prop("app", "writes to", "redis-2", "success");
      s.show("The app is told the new address", "It asks the sentinels who leads, and goes on writing.", { send: [["app", "sen", "who leads?"], ["sen", "app", "redis-2"], ["app", "r2", "SET cart:8", "success"]] });
    }),
    mixup: "**Failover can lose a little.** Copies follow a moment later, so the last writes may not have reached the new master. For a cache that's fine. For money it isn't.",
  },
  cluster: {
    points: [
      "When the data no longer fits on one server, **Redis Cluster** spreads it over several.",
      "There are 16,384 **slots**. Redis works out a slot from the key's name, and each server owns a part of the slots.",
      "Every master has its own replicas and the cluster replaces a dead master itself, so you don't need Sentinel.",
      "Commands with several keys only work if all of them are in the same slot. `{…}` in the name takes care of that.",
    ],
    diagram: sketch((s) => {
      s.box("app", "Shop app", "Cluster client", "server", { knows: "who has which slot" });
      s.box("a", "Server A", "Slots 0–5460", "memory").box("b", "Server B", "Slots 5461–10922", "memory").box("c", "Server C", "Slots 10923–16383", "memory");
      s.line("app", "a").line("app", "b").line("app", "c");
      s.show("The name decides the server", "`cart:7` gives slot 9546. That's in server B's part, so the app goes straight there.", { send: [["app", "b", "GET cart:7"], ["b", "app", "2 mugs", "success"]] });
      s.show("Other keys land elsewhere", "`cart:8` gives slot 5285, on A. `user:42` gives slot 15880, on C. The work spreads out by itself.", { send: [["app", "a", "GET cart:8"], ["app", "c", "GET user:42"]] });
      s.show("Two keys, two servers: refused", "`user:42:name` is on B and `user:42:cart` on C, so one command for both fails with `CROSSSLOT`.", { send: [["app", "b", "MGET name + cart", "danger"], ["b", "app", "CROSSSLOT", "danger"]] });
      s.show("Curly brackets keep them together", "Only the part in `{…}` counts. `{user:42}:name` and `{user:42}:cart` both give slot 15880.", { send: [["app", "c", "MGET name + cart", "success"], ["c", "app", "both", "success"]] });
    }),
    compare: {
      heads: ["Sentinel", "Cluster"],
      rows: [
        ["Solves", "The master dies", "Too much data or traffic for one server"],
        ["Data", "All of it on every server", "Each server has a part"],
        ["Commands with several keys", "Always work", "Only in the same slot"],
      ],
    },
  },
};
