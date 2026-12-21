import type { PatternSnippets } from "../types";

const code = {
  python: `
cache = {}  # key -> (value, expires_at): stands in for Redis «cache»
db = {42: "Asha"}
redis_up = True
db_reads = 0

def db_get_user(user_id):
    global db_reads
    db_reads += 1
    return db[user_id]  # a real query takes ~50 ms «db»

def get_user(user_id, now):
    key = f"user:{user_id}"
    if not redis_up:
        return db_get_user(user_id) + " (50 ms, no cache)"  # cache is only a speed-up «fallback»
    entry = cache.get(key) «lookup»
    if entry and entry[1] > now:  # still within its TTL «ttl»
        return entry[0] + " (HIT, 1 ms)" «hit»
    user = db_get_user(user_id)  # MISS: go to the database «miss»
    cache[key] = (user, now + 60)  # SET user:42 ... EX 60 «fill»
    return user + " (MISS, 51 ms)" «return»

def update_user(user_id, name):
    db[user_id] = name  # 1. write the source of truth «write»
    cache.pop(f"user:{user_id}", None)  # 2. DEL the key, don't rewrite it «invalidate»

print("first: ", get_user(42, now=0)) «request»
for t in (1, 2, 3):
    print("again: ", get_user(42, now=t)) «burst»
print("t=61s: ", get_user(42, now=61)) «expire»
update_user(42, "Asha K")
print("update:", get_user(42, now=62))
redis_up = False  # Redis crashes «down»
print("down:  ", get_user(42, now=63))
print("database reads:", db_reads)
`,
  java: `
import java.util.*;

class Main {
    record Entry(String value, int expiresAt) {}
    static Map<String, Entry> cache = new HashMap<>(); // stands in for Redis «cache»
    static Map<Integer, String> db = new HashMap<>(Map.of(42, "Asha"));
    static boolean redisUp = true;
    static int dbReads = 0;

    static String dbGetUser(int id) {
        dbReads++;
        return db.get(id); // a real query takes ~50 ms «db»
    }

    static String getUser(int id, int now) {
        String key = "user:" + id;
        if (!redisUp) return dbGetUser(id) + " (50 ms, no cache)"; // cache is only a speed-up «fallback»
        Entry e = cache.get(key); «lookup»
        if (e != null && e.expiresAt() > now) // still within its TTL «ttl»
            return e.value() + " (HIT, 1 ms)"; «hit»
        String user = dbGetUser(id); // MISS: go to the database «miss»
        cache.put(key, new Entry(user, now + 60)); // SET user:42 ... EX 60 «fill»
        return user + " (MISS, 51 ms)"; «return»
    }

    static void updateUser(int id, String name) {
        db.put(id, name); // 1. write the source of truth «write»
        cache.remove("user:" + id); // 2. DEL the key, don't rewrite it «invalidate»
    }

    public static void main(String[] args) {
        System.out.println("first:  " + getUser(42, 0)); «request»
        for (int t = 1; t <= 3; t++) System.out.println("again:  " + getUser(42, t)); «burst»
        System.out.println("t=61s:  " + getUser(42, 61)); «expire»
        updateUser(42, "Asha K");
        System.out.println("update: " + getUser(42, 62));
        redisUp = false; // Redis crashes «down»
        System.out.println("down:   " + getUser(42, 63));
        System.out.println("database reads: " + dbReads);
    }
}
`,
  go: `
package main

import "fmt"

var cache = map[string]string{} // stands in for Redis «cache»
var expires = map[string]int{} // key → expiry time (the TTL)
var db = map[int]string{42: "Asha"}
var redisUp, dbReads = true, 0

func dbGetUser(id int) string {
	dbReads++
	return db[id] // a real query takes ~50 ms «db»
}

func getUser(id, now int) string {
	key := fmt.Sprint("user:", id)
	if !redisUp {
		return dbGetUser(id) + " (50 ms, no cache)" // cache is only a speed-up «fallback»
	}
	value, ok := cache[key] «lookup»
	if ok && expires[key] > now { // still within its TTL «ttl»
		return value + " (HIT, 1 ms)" «hit»
	}
	user := dbGetUser(id) // MISS: go to the database «miss»
	cache[key], expires[key] = user, now+60 // SET user:42 ... EX 60 «fill»
	return user + " (MISS, 51 ms)" «return»
}

func updateUser(id int, name string) {
	db[id] = name // 1. write the source of truth «write»
	delete(cache, fmt.Sprint("user:", id)) // 2. DEL the key, don't rewrite it «invalidate»
}

func main() {
	fmt.Println("first: ", getUser(42, 0)) «request»
	for t := 1; t <= 3; t++ {
		fmt.Println("again: ", getUser(42, t)) «burst»
	}
	fmt.Println("t=61s: ", getUser(42, 61)) «expire»
	updateUser(42, "Asha K")
	fmt.Println("update:", getUser(42, 62))
	redisUp = false // Redis crashes «down»
	fmt.Println("down:  ", getUser(42, 63))
	fmt.Println("database reads:", dbReads)
}
`,
  redis: `
# Cache-aside by hand in redis-cli (the app does exactly this)
127.0.0.1:6379> GET user:42                    # first visit: not cached yet «lookup»
(nil)                                             «miss»
127.0.0.1:6379> SET user:42 '{"id":42,"name":"Asha"}' EX 60   # keep it 60 s «fill»
OK
127.0.0.1:6379> GET user:42                    # next visit: straight from memory «hit»
"{\\"id\\":42,\\"name\\":\\"Asha\\"}"
127.0.0.1:6379> TTL user:42                    # seconds left before it expires «ttl»
(integer) 57
127.0.0.1:6379> DEL user:42                    # profile changed: drop the old copy «invalidate»
(integer) 1

# When memory is full, evict the least recently used keys
127.0.0.1:6379> CONFIG SET maxmemory 256mb
127.0.0.1:6379> CONFIG SET maxmemory-policy allkeys-lru
`,
};

const anti = {
  python: `
db = {42: "Asha"}
running = 0  # queries the database is working on right now

def get_user(user_id):
    global running
    running += 1 «burst»
    ms = 50 * running  # each query waits for the ones before it «slow»
    if running > 4:
        raise RuntimeError("database: too many connections") «overload»
    return f"{db[user_id]} in {ms} ms"  # no cache: every read is a query «db»

for i in range(1, 7):  # six people open the same profile at once «same»
    try:
        print(f"req-{i}:", get_user(42))
    except RuntimeError as e:
        print(f"req-{i}:", e)
`,
  java: `
import java.util.Map;

class Main {
    static Map<Integer, String> db = Map.of(42, "Asha");
    static int running = 0; // queries the database is working on right now

    static String getUser(int id) {
        running++; «burst»
        int ms = 50 * running; // each query waits for the ones before it «slow»
        if (running > 4) throw new IllegalStateException("database: too many connections"); «overload»
        return db.get(id) + " in " + ms + " ms"; // no cache: every read is a query «db»
    }

    public static void main(String[] args) {
        for (int i = 1; i <= 6; i++) { // six people open the same profile at once «same»
            try {
                System.out.println("req-" + i + ": " + getUser(42));
            } catch (IllegalStateException e) {
                System.out.println("req-" + i + ": " + e.getMessage());
            }
        }
    }
}
`,
  go: `
package main

import (
	"errors"
	"fmt"
)

var db = map[int]string{42: "Asha"}
var running = 0 // queries the database is working on right now

func getUser(id int) (string, error) {
	running++ «burst»
	ms := 50 * running // each query waits for the ones before it «slow»
	if running > 4 {
		return "", errors.New("database: too many connections") «overload»
	}
	return fmt.Sprintf("%s in %d ms", db[id], ms), nil // no cache: every read is a query «db»
}

func main() {
	for i := 1; i <= 6; i++ { // six people open the same profile at once «same»
		user, err := getUser(42)
		if err != nil {
			fmt.Printf("req-%d: %v\\n", i, err)
			continue
		}
		fmt.Printf("req-%d: %s\\n", i, user)
	}
}
`,
  redis: `
# No cache: Redis is never asked, so it holds nothing
127.0.0.1:6379> DBSIZE                         # zero cached keys «db»
(integer) 0
127.0.0.1:6379> INFO stats                     # no hits, no misses: all reads skip Redis «same»
keyspace_hits:0
keyspace_misses:0
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
