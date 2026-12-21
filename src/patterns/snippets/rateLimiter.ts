import type { PatternSnippets } from "../types";

const code = {
  python: `
class TokenBucket:
    def __init__(self, capacity=5, per_second=1):
        self.capacity, self.rate = capacity, per_second
        self.tokens, self.last = capacity, 0.0 «bucket»

    def allow(self, now):
        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate) «refill»
        self.last = now
        if self.tokens >= 1:
            self.tokens -= 1 «take»
            return True
        return False

class FixedWindow:
    def __init__(self, limit=5, seconds=5):
        self.limit, self.seconds, self.counts = limit, seconds, {}

    def allow(self, now):
        window = int(now // self.seconds) «window»
        self.counts[window] = self.counts.get(window, 0) + 1 «count»
        return self.counts[window] <= self.limit  # each new window starts at 0 «reset»

limiters = {}  # one per user (or API key), never one shared by everyone «perUser»

def handle(user, now, make=TokenBucket):
    limiter = limiters.setdefault(user, make())
    return "200 OK" if limiter.allow(now) else "429 Too Many Requests, Retry-After: 1" «reject»

ok = [handle("asha", 0.0) for _ in range(7)].count("200 OK") «burst»
print("burst of 7:", ok, "passed,", 7 - ok, "got 429")
print("3 s later:", handle("asha", 3.0))
for _ in range(1000):
    handle("bot", 3.0)
print("bot:", handle("bot", 3.0), "| ravi:", handle("ravi", 3.0))
edge = [handle("eve", t, FixedWindow) for t in [4.9] * 5 + [5.0] * 5]
print("fixed window, 0.1 s:", edge.count("200 OK"), "allowed (limit 5 per 5 s)")
`,
  java: `
import java.util.*;

interface Limiter { boolean allow(double now); }

class TokenBucket implements Limiter {
    final double capacity = 5, perSecond = 1;
    double tokens = capacity, last = 0; «bucket»

    public boolean allow(double now) {
        tokens = Math.min(capacity, tokens + (now - last) * perSecond); «refill»
        last = now;
        if (tokens < 1) return false;
        tokens -= 1; return true; «take»
    }
}

class FixedWindow implements Limiter {
    final int limit = 5, seconds = 5;
    final Map<Long, Integer> counts = new HashMap<>();

    public boolean allow(double now) {
        long window = (long) (now / seconds); «window»
        int count = counts.merge(window, 1, Integer::sum); «count»
        return count <= limit; // each new window starts at 0 «reset»
    }
}

class Main {
    static final Map<String, Limiter> limiters = new HashMap<>(); // one per user, never shared «perUser»

    static String handle(String user, double now, boolean fixed) {
        Limiter l = limiters.computeIfAbsent(user, u -> fixed ? new FixedWindow() : new TokenBucket());
        return l.allow(now) ? "200 OK" : "429 Too Many Requests, Retry-After: 1"; «reject»
    }

    public static void main(String[] args) {
        int ok = 0;
        for (int i = 0; i < 7; i++) if (handle("asha", 0.0, false).startsWith("200")) ok++; «burst»
        System.out.println("burst of 7: " + ok + " passed, " + (7 - ok) + " got 429");
        System.out.println("3 s later: " + handle("asha", 3.0, false));
        for (int i = 0; i < 1000; i++) handle("bot", 3.0, false);
        System.out.println("bot: " + handle("bot", 3.0, false) + " | ravi: " + handle("ravi", 3.0, false));
        int edge = 0;
        for (double t : new double[] {4.9, 4.9, 4.9, 4.9, 4.9, 5.0, 5.0, 5.0, 5.0, 5.0})
            if (handle("eve", t, true).startsWith("200")) edge++;
        System.out.println("fixed window, 0.1 s: " + edge + " allowed (limit 5 per 5 s)");
    }
}
`,
  go: `
package main

import "fmt"

type TokenBucket struct{ tokens, last float64 }

func (b *TokenBucket) Allow(now float64) bool {
	b.tokens, b.last = min(5, b.tokens+(now-b.last)*1), now // capacity 5, +1 token per second «refill»
	if b.tokens < 1 {
		return false
	}
	b.tokens-- «take»
	return true
}

type FixedWindow map[int]int // window number → requests seen

func (w FixedWindow) Allow(now float64) bool {
	window := int(now / 5) // 5-second windows «window»
	w[window]++ «count»
	return w[window] <= 5 // each new window starts at 0 «reset»
}

var buckets = map[string]*TokenBucket{} // one per user, never shared «perUser»

func handle(user string, now float64) string {
	if buckets[user] == nil {
		buckets[user] = &TokenBucket{tokens: 5} «bucket»
	}
	if !buckets[user].Allow(now) {
		return "429 Too Many Requests, Retry-After: 1" «reject»
	}
	return "200 OK"
}

func main() {
	for i := 1; i <= 7; i++ {
		fmt.Println("asha req", i, handle("asha", 0)) «burst»
	}
	fmt.Println("3 s later:", handle("asha", 3), "| ravi (own bucket):", handle("ravi", 3))
	eve, allowed := FixedWindow{}, 0
	for i := 0; i < 10; i++ {
		if eve.Allow([]float64{4.9, 5}[i/5]) {
			allowed++
		}
	}
	fmt.Println("fixed window, 0.1 s:", allowed, "allowed (limit 5 per 5 s)")
}
`,
  redis: `
# Fixed window: one counter per user per 5-second window (window = now / 5)
127.0.0.1:6379> INCR rl:asha:345600              # count this request «count»
(integer) 1
127.0.0.1:6379> EXPIRE rl:asha:345600 5 NX       # first hit sets the window's lifetime «window»
(integer) 1
127.0.0.1:6379> INCR rl:asha:345600              # …requests 2 to 6
(integer) 6                                      # > 5 → answer 429 «reject»

# Token bucket: read, refill and take must happen in ONE step, or two servers
# can both spend the last token. A Lua script runs atomically inside Redis:
127.0.0.1:6379> EVAL "
  local b = redis.call('HMGET', KEYS[1], 'tokens', 'last')
  local now, cap, rate = tonumber(ARGV[1]), 5, 1
  local tokens = math.min(cap, (tonumber(b[1]) or cap) + (now - (tonumber(b[2]) or now)) * rate)
  local ok = tokens >= 1 and 1 or 0
  redis.call('HSET', KEYS[1], 'tokens', tokens - ok, 'last', now)
  redis.call('EXPIRE', KEYS[1], 60)
  return ok" 1 bucket:asha 1735000000             # 1 = allowed, 0 = 429 «take»
(integer) 1
`,
};

const anti = {
  python: `
class Server:
    capacity = 100  # requests per second it can really handle

    def __init__(self):
        self.load = 0

    def handle(self, user):
        self.load += 1  # no limit: everyone gets in «open»
        if self.load > self.capacity * 3:
            return "503 Service Unavailable" «down»
        if self.load > self.capacity:
            return "200 OK after 4.2 s" «overload»
        return "200 OK in 60 ms"

server = Server()
print("asha:", server.handle("asha"))
for _ in range(1000):  # a bot floods the API «flood»
    server.handle("bot")
print("asha:", server.handle("asha"))
`,
  java: `
class Server {
    static final int CAPACITY = 100; // requests per second it can really handle
    int load = 0;

    String handle(String user) {
        load++; // no limit: everyone gets in «open»
        if (load > CAPACITY * 3) return "503 Service Unavailable"; «down»
        if (load > CAPACITY) return "200 OK after 4.2 s"; «overload»
        return "200 OK in 60 ms";
    }
}

class Main {
    public static void main(String[] args) {
        Server server = new Server();
        System.out.println("asha: " + server.handle("asha"));
        for (int i = 0; i < 1000; i++) server.handle("bot"); // a bot floods the API «flood»
        System.out.println("asha: " + server.handle("asha"));
    }
}
`,
  go: `
package main

import "fmt"

const capacity = 100 // requests per second it can really handle

type Server struct{ load int }

func (s *Server) Handle(user string) string {
	s.load++ // no limit: everyone gets in «open»
	if s.load > capacity*3 {
		return "503 Service Unavailable" «down»
	}
	if s.load > capacity {
		return "200 OK after 4.2 s" «overload»
	}
	return "200 OK in 60 ms"
}

func main() {
	server := &Server{}
	fmt.Println("asha:", server.Handle("asha"))
	for i := 0; i < 1000; i++ {
		server.Handle("bot") // a bot floods the API «flood»
	}
	fmt.Println("asha:", server.Handle("asha"))
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
