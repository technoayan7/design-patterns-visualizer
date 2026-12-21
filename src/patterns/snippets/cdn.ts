import type { PatternSnippets } from "../types";

const code = {
  python: `
TRIP_MS = {"Mumbai": 250, "London": 80}  # round trip from the edge to the origin in Virginia «origin»
origin = {"/app.3f9c.js": "v1 code", "/account": "Asha's orders"}
max_age = {"/app.3f9c.js": 31536000, "/account": 0}  # 0 = Cache-Control: private, no-store
origin_requests = 0

class Edge:
    def __init__(self, city):
        self.city, self.cache = city, {}  # path → (body, expires at)

    def get(self, path, now=0):
        global origin_requests
        if path in self.cache and now < self.cache[path][1]:
            return f"{self.city} HIT  {path} in 10 ms" «hit»
        origin_requests += 1  # MISS: go all the way to the origin «miss»
        body = origin[path] «fetch»
        if max_age[path] == 0:
            return f"{self.city} PASS {path} in {TRIP_MS[self.city]} ms (never stored)" «private»
        self.cache[path] = (body, now + max_age[path]) «store»
        return f"{self.city} MISS {path} in {TRIP_MS[self.city]} ms"

mumbai, london = Edge("Mumbai"), Edge("London")
for _ in range(3):
    print(mumbai.get("/app.3f9c.js"))
print(london.get("/app.3f9c.js"))
origin["/app.8a1d.js"], max_age["/app.8a1d.js"] = "v2 code", 31536000  # deploy = new name «version»
print(mumbai.get("/app.8a1d.js"))
print(mumbai.get("/account"))
print(mumbai.get("/account"))
print("origin requests:", origin_requests, "of 7")
`,
  java: `
import java.util.*;

class Edge {
    static final Map<String, Integer> TRIP_MS = Map.of("Mumbai", 250, "London", 80); // to the origin in Virginia «origin»
    static final Map<String, String> origin = new HashMap<>(Map.of("/app.3f9c.js", "v1 code", "/account", "Asha's orders"));
    static final Map<String, Long> maxAge = new HashMap<>(Map.of("/app.3f9c.js", 31536000L, "/account", 0L)); // 0 = private
    static int originRequests = 0;

    record Entry(String body, long expiresAt) {}
    final String city;
    final Map<String, Entry> cache = new HashMap<>();
    Edge(String city) { this.city = city; }

    String get(String path, long now) {
        Entry e = cache.get(path);
        if (e != null && now < e.expiresAt()) return city + " HIT  " + path + " in 10 ms"; «hit»
        originRequests++; // MISS: go all the way to the origin «miss»
        String body = origin.get(path); «fetch»
        String took = " in " + TRIP_MS.get(city) + " ms";
        if (maxAge.get(path) == 0) return city + " PASS " + path + took + " (never stored)"; «private»
        cache.put(path, new Entry(body, now + maxAge.get(path))); «store»
        return city + " MISS " + path + took;
    }
}

class Main {
    public static void main(String[] args) {
        Edge mumbai = new Edge("Mumbai"), london = new Edge("London");
        for (int i = 0; i < 3; i++) System.out.println(mumbai.get("/app.3f9c.js", 0));
        System.out.println(london.get("/app.3f9c.js", 0));
        Edge.origin.put("/app.8a1d.js", "v2 code"); // deploy = new name «version»
        Edge.maxAge.put("/app.8a1d.js", 31536000L);
        System.out.println(mumbai.get("/app.8a1d.js", 0));
        System.out.println(mumbai.get("/account", 0));
        System.out.println(mumbai.get("/account", 0));
        System.out.println("origin requests: " + Edge.originRequests + " of 7");
    }
}
`,
  go: `
package main

import "fmt"

var tripMs = map[string]int{"Mumbai": 250, "London": 80} // edge → origin in Virginia «origin»
var origin = map[string]string{"/app.3f9c.js": "v1 code", "/account": "Asha's orders"}
var maxAge = map[string]int{"/app.3f9c.js": 31536000, "/account": 0} // 0 = private, no-store
var originRequests = 0

type Entry struct {
	Body      string
	ExpiresAt int
}

type Edge struct {
	City  string
	Cache map[string]Entry
}

func (e *Edge) Get(path string, now int) string {
	if c, ok := e.Cache[path]; ok && now < c.ExpiresAt {
		return e.City + " HIT  " + path + " in 10 ms" «hit»
	}
	originRequests++ // MISS: go all the way to the origin «miss»
	body := origin[path] «fetch»
	took := fmt.Sprintf(" in %d ms", tripMs[e.City])
	if maxAge[path] == 0 {
		return e.City + " PASS " + path + took + " (never stored)" «private»
	}
	e.Cache[path] = Entry{body, now + maxAge[path]} «store»
	return e.City + " MISS " + path + took
}

func main() {
	mumbai, london := &Edge{"Mumbai", map[string]Entry{}}, &Edge{"London", map[string]Entry{}}
	for i := 0; i < 3; i++ {
		fmt.Println(mumbai.Get("/app.3f9c.js", 0))
	}
	fmt.Println(london.Get("/app.3f9c.js", 0))
	origin["/app.8a1d.js"], maxAge["/app.8a1d.js"] = "v2 code", 31536000 // deploy = new name «version»
	for _, path := range []string{"/app.8a1d.js", "/account", "/account"} {
		fmt.Println(mumbai.Get(path, 0))
	}
	fmt.Println("origin requests:", originRequests, "of 7")
}
`,
  shell: `
# First visitor in Mumbai: the edge has no copy yet
$ curl -sI https://cdn.shop.com/app.3f9c.js «miss»
HTTP/2 200
cache-control: public, max-age=31536000, immutable «store»
age: 0
x-cache: MISS from bom-edge-12       # fetched from Virginia

# The next visitor, same edge, 42 seconds later
$ curl -sI https://cdn.shop.com/app.3f9c.js «hit»
HTTP/2 200
cache-control: public, max-age=31536000, immutable
age: 42                              # seconds this copy has been cached
x-cache: HIT from bom-edge-12

# A personal page: the edge passes it through and keeps nothing
$ curl -sI https://www.shop.com/account -H "Cookie: session=…" «private»
HTTP/2 200
cache-control: private, no-store
x-cache: MISS from bom-edge-12

# Can't rename a file? Purge it from every edge (CloudFront example)
$ aws cloudfront create-invalidation --distribution-id E123 --paths "/logo.png" «version»
`,
};

const anti = {
  python: `
TRIP_MS = {"Mumbai": 250, "London": 80, "Virginia": 5}  # all bytes come from Virginia «origin»
BANDWIDTH = 1000  # downloads per second the origin's network can carry
active = 0

def download(city, path):
    global active
    active += 1 «spike»
    if active > BANDWIDTH:
        return f"{city}: timeout, origin out of bandwidth" «melt»
    return f"{city}: {path} in {TRIP_MS[city]} ms" «far»

print(download("London", "/app.js"))
print(download("Mumbai", "/app.js"))
for _ in range(5000):  # a sale starts: everyone at once
    last = download("Mumbai", "/app.js")
print(last)
`,
  java: `
import java.util.*;

class Main {
    static final Map<String, Integer> TRIP_MS = Map.of("Mumbai", 250, "London", 80, "Virginia", 5); // all from Virginia «origin»
    static final int BANDWIDTH = 1000; // downloads per second the origin's network can carry
    static int active = 0;

    static String download(String city, String path) {
        active++; «spike»
        if (active > BANDWIDTH) return city + ": timeout, origin out of bandwidth"; «melt»
        return city + ": " + path + " in " + TRIP_MS.get(city) + " ms"; «far»
    }

    public static void main(String[] args) {
        System.out.println(download("London", "/app.js"));
        System.out.println(download("Mumbai", "/app.js"));
        String last = "";
        for (int i = 0; i < 5000; i++) last = download("Mumbai", "/app.js"); // a sale starts
        System.out.println(last);
    }
}
`,
  go: `
package main

import "fmt"

var tripMs = map[string]int{"Mumbai": 250, "London": 80, "Virginia": 5} // all bytes come from Virginia «origin»

const bandwidth = 1000 // downloads per second the origin's network can carry

var active = 0

func download(city, path string) string {
	active++ «spike»
	if active > bandwidth {
		return city + ": timeout, origin out of bandwidth" «melt»
	}
	return fmt.Sprintf("%s: %s in %d ms", city, path, tripMs[city]) «far»
}

func main() {
	fmt.Println(download("London", "/app.js"))
	fmt.Println(download("Mumbai", "/app.js"))
	last := ""
	for i := 0; i < 5000; i++ { // a sale starts: everyone at once
		last = download("Mumbai", "/app.js")
	}
	fmt.Println(last)
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
