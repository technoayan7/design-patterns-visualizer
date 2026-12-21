import type { PatternSnippets } from "../types";

const code = {
  python: `
import string

ALPHABET = string.digits + string.ascii_lowercase + string.ascii_uppercase  # 62 characters
WRITES_PER_SEC = 100_000_000 // (30 * 86_400)  # about 40; reads are 100x that «size»
db, redis, clicks, totals = {}, {}, [], {}  # links, cache, Kafka topic, stats table
next_block = 125_000_001  # lives in the shared counter
my_ids = iter(())  # ids this server may use

def next_id():
    global next_block, my_ids
    n = next(my_ids, None)
    if n is None:  # block used up: reserve 1,000 more «block»
        my_ids = iter(range(next_block, next_block + 1000))
        next_block += 1000
        n = next(my_ids)
    return n

def base62(n):
    out = ""
    while n:
        n, r = divmod(n, 62)
        out = ALPHABET[r] + out  # 125000001 -> 8sud3 «encode»
    return out

def shorten(url):
    code = base62(next_id())
    db[code] = url  # no "is it taken?" check needed «save»
    return code

def open_link(code):
    source = "redis" if code in redis else "db" «hit»
    if code not in redis:
        redis[code] = db[code]  # first visit only «miss»
    clicks.append(code)  # queue the event, don't count now «click»
    return f"302 -> {redis[code]} (from {source})" «redirect»

code = shorten("https://bigshop.com/sale?id=981") «create»
for _ in range(4):
    print("sho.rt/" + code, open_link(code))
totals[code] = totals.get(code, 0) + len(clicks)  # one write per batch «count»
print("writes/s:", WRITES_PER_SEC, "| clicks:", totals)
`,
  java: `
import java.util.*;

class Main {
    static final String ABC = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    static final long WRITES_PER_SEC = 100_000_000 / (30 * 86_400); // about 40; reads are 100x that «size»
    static Map<String, String> db = new HashMap<>(), redis = new HashMap<>();
    static List<String> clicks = new ArrayList<>(); // Kafka topic
    static long nextBlock = 125_000_001; // lives in the shared counter
    static long id = 0, blockEnd = 0; // ids this server may use

    static long nextId() {
        if (id == blockEnd) { // block used up: reserve 1,000 more «block»
            id = nextBlock;
            blockEnd = nextBlock += 1000;
        }
        return id++;
    }

    static String base62(long n) {
        String out = "";
        for (; n > 0; n /= 62) out = ABC.charAt((int) (n % 62)) + out; // 125000001 -> 8sud3 «encode»
        return out;
    }

    static String shorten(String url) {
        String code = base62(nextId());
        db.put(code, url); // no "is it taken?" check needed «save»
        return code;
    }

    static String open(String code) {
        String source = redis.containsKey(code) ? "redis" : "db"; «hit»
        redis.computeIfAbsent(code, db::get); // reads the db on the first visit only «miss»
        clicks.add(code); // queue the event, don't count now «click»
        return "302 -> " + redis.get(code) + " (from " + source + ")"; «redirect»
    }

    public static void main(String[] args) {
        String code = shorten("https://bigshop.com/sale?id=981"); «create»
        for (int i = 0; i < 4; i++) System.out.println("sho.rt/" + code + " " + open(code));
        Map<String, Integer> totals = new HashMap<>(Map.of(code, clicks.size())); // one write per batch «count»
        System.out.println("writes/s: " + WRITES_PER_SEC + " | clicks: " + totals);
    }
}
`,
  go: `
package main

import "fmt"

const abc = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
const writesPerSec = 100_000_000 / (30 * 86_400) // about 40; reads are 100x that «size»

var db, redis = map[string]string{}, map[string]string{}
var clicks []string                             // Kafka topic
var nextBlock, id, blockEnd = 125_000_001, 0, 0 // shared counter, then the ids this server may use

func nextID() int {
	if id == blockEnd { // block used up: reserve 1,000 more «block»
		id, blockEnd = nextBlock, nextBlock+1000
		nextBlock += 1000
	}
	id++
	return id - 1
}

func shorten(url string) string {
	code := ""
	for n := nextID(); n > 0; n /= 62 {
		code = string(abc[n%62]) + code // 125000001 -> 8sud3 «encode»
	}
	db[code] = url // no "is it taken?" check needed «save»
	return code
}

func open(code string) string {
	url, source := redis[code], "redis" «hit»
	if url == "" {
		url, source = db[code], "db" // first visit only «miss»
		redis[code] = url
	}
	clicks = append(clicks, code) // queue the event, don't count now «click»
	return "302 -> " + url + " (from " + source + ")" «redirect»
}

func main() {
	code := shorten("https://bigshop.com/sale?id=981") «create»
	for i := 0; i < 4; i++ {
		fmt.Println("sho.rt/"+code, open(code))
	}
	totals := map[string]int{code: len(clicks)} // one write per batch «count»
	fmt.Println("writes/s:", writesPerSec, "| clicks:", totals)
}
`,
  redis: `
# Reserve a block of 1,000 ids: atomic, so no two servers get the same one «block»
127.0.0.1:6379> INCRBY link:next_id 1000
(integer) 125001000

# First visit: not cached, so read the database and keep the answer for a day «miss»
127.0.0.1:6379> GET link:8sud3
(nil)
127.0.0.1:6379> SET link:8sud3 "https://bigshop.com/sale?id=981" EX 86400
OK

# Every visit after that «hit»
127.0.0.1:6379> GET link:8sud3
"https://bigshop.com/sale?id=981"

# The worker adds a whole batch of clicks with one command «count»
127.0.0.1:6379> HINCRBY clicks 8sud3 4
(integer) 4
`,
};

const anti = {
  python: `
import random

random.seed(4)
db = {}  # code -> [url, clicks]
queries = 0

def shorten(url):
    global queries
    while True:
        code = random.choice("abc")  # tiny alphabet so clashes show up «random»
        queries += 1  # ask the database every time «check»
        if code not in db:
            db[code] = [url, 0]
            return code

def open_link(code, waiting):
    if waiting > 3:
        raise RuntimeError("500 too many connections") «overload»
    db[code][1] += 1  # UPDATE ... SET clicks = clicks + 1 «update»
    return f"{db[code][0]} after {40 * (waiting + 1)} ms"  # same row: one at a time «lock»

codes = [shorten(f"site-{i}.com") for i in range(3)]
print("3 links took", queries, "database checks")
for waiting in range(5):  # five people click at once
    try:
        print(open_link(codes[0], waiting))
    except RuntimeError as e:
        print(e)
`,
  java: `
import java.util.*;

class Main {
    static Random random = new Random(1);
    static Map<String, Integer> db = new HashMap<>(); // code -> clicks
    static int queries = 0;

    static String shorten() {
        while (true) {
            String code = "" + "abc".charAt(random.nextInt(3)); // tiny alphabet so clashes show up «random»
            queries++; // ask the database every time «check»
            if (db.putIfAbsent(code, 0) == null) return code;
        }
    }

    static String open(String code, int waiting) {
        if (waiting > 3) return "500 too many connections"; «overload»
        db.merge(code, 1, Integer::sum); // UPDATE ... SET clicks = clicks + 1 «update»
        return "redirect after " + 40 * (waiting + 1) + " ms"; // same row: one at a time «lock»
    }

    public static void main(String[] args) {
        String code = shorten();
        shorten();
        shorten();
        System.out.println("3 links took " + queries + " database checks");
        for (int waiting = 0; waiting < 5; waiting++) System.out.println(open(code, waiting));
    }
}
`,
  go: `
package main

import "fmt"

var guesses = []string{"a", "b", "a", "b", "c"} // what a random generator might return
var db, queries = map[string]int{}, 0           // db: code -> clicks

func shorten() string {
	for {
		code := guesses[queries] // looks random, may be taken «random»
		queries++                // ask the database every time «check»
		if _, taken := db[code]; !taken {
			db[code] = 0
			return code
		}
	}
}

func open(code string, waiting int) string {
	if waiting > 3 {
		return "500 too many connections" «overload»
	}
	db[code]++ «update»
	return fmt.Sprintf("redirect after %d ms", 40*(waiting+1)) // same row: one at a time «lock»
}

func main() {
	code, _, _ := shorten(), shorten(), shorten()
	fmt.Println("3 links took", queries, "database checks")
	for waiting := 0; waiting < 5; waiting++ { // five people click at once
		fmt.Println(open(code, waiting))
	}
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
