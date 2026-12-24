import type { PatternSnippets } from "../types";

const code = {
  python: `
books = {  # who knows what. NS: "ask them instead", A: a number, CNAME: another name
    "root": {"com": ("NS", "com-servers", 0), "net": ("NS", "net-servers", 0)}, «root»
    "com-servers": {"shop.com": ("NS", "ns1.shop.com", 0)}, «tld»
    "net-servers": {"cdn.net": ("NS", "ns.cdn.net", 0)},
    "ns.cdn.net": {"shop.cdn.net": ("A", "198.51.100.7", 60)},
    "ns1.shop.com": {
        "www.shop.com": ("A", "203.0.113.10", 300), «address»
        "img.shop.com": ("CNAME", "shop.cdn.net", 300), «cname»
        "shop.com": ("A", "203.0.113.10", 300),  # the bare name can't be a CNAME «apex»
    },
}
notes = {}  # what the resolver remembers: name -> (answer, good until) «cache»


def find(server, name):  # the exact name, or somebody who knows more
    book = books[server]
    return next((book[k] for k in book if name == k or (book[k][0] == "NS" and name.endswith("." + k))), None)


def resolve(name, now):
    if name in notes and now < notes[name][1]:
        return f"{notes[name][0]} (from notes)" «hit»
    kind, value, ttl = "NS", "root", 0
    while kind == "NS":
        print(f"    ask {value}: {name}?") «ask»
        kind, value, ttl = find(value, name) or ("NONE", "no such name", 300) «missing»
    if kind == "CNAME":
        value = resolve(value, now)
    notes[name] = (value, now + ttl) «store»
    return value


print("0 s   www ->", resolve("www.shop.com", 0)) «connect»
print("0 s   img ->", resolve("img.shop.com", 0))
print("0 s   ww  ->", resolve("ww.shop.com", 0))
books["ns1.shop.com"]["www.shop.com"] = ("A", "203.0.113.99", 300)  # the shop moves «change»
print("200 s www ->", resolve("www.shop.com", 200)) «stale»
print("300 s www ->", resolve("www.shop.com", 300)) «expire»
`,
  java: `
import java.util.*;

class Main {
    // NS: "ask them instead", A: a number, CNAME: another name
    record Row(String name, String kind, String value, int ttl) {}
    record Note(String value, int until) {}

    static final Map<String, List<Row>> books = new HashMap<>(Map.of( // who knows what
        "root", List.of(new Row("com", "NS", "com-servers", 0), new Row("net", "NS", "net-servers", 0)), «root»
        "com-servers", List.of(new Row("shop.com", "NS", "ns1.shop.com", 0)), «tld»
        "net-servers", List.of(new Row("cdn.net", "NS", "ns.cdn.net", 0)),
        "ns.cdn.net", List.of(new Row("shop.cdn.net", "A", "198.51.100.7", 60)),
        "ns1.shop.com", List.of(new Row("www.shop.com", "A", "203.0.113.10", 300), «address»
            new Row("img.shop.com", "CNAME", "shop.cdn.net", 300), «cname»
            new Row("shop.com", "A", "203.0.113.10", 300)))); // the bare name can't be a CNAME «apex»
    static final Map<String, Note> notes = new HashMap<>(); // what the resolver remembers «cache»

    static String resolve(String name, int now) {
        Note note = notes.get(name);
        if (note != null && now < note.until()) return note.value() + " (from notes)"; «hit»
        Row row = new Row("", "NS", "root", 0);
        while (row.kind().equals("NS")) {
            System.out.println("    ask " + row.value() + ": " + name + "?"); «ask»
            row = books.get(row.value()).stream()
                .filter(r -> name.equals(r.name()) || r.kind().equals("NS") && name.endsWith("." + r.name()))
                .findFirst().orElse(new Row(name, "NONE", "no such name", 300)); «missing»
        }
        String value = row.kind().equals("CNAME") ? resolve(row.value(), now) : row.value();
        notes.put(name, new Note(value, now + row.ttl())); «store»
        return value;
    }

    public static void main(String[] args) {
        System.out.println("0 s   www -> " + resolve("www.shop.com", 0)); «connect»
        System.out.println("0 s   img -> " + resolve("img.shop.com", 0));
        System.out.println("0 s   ww  -> " + resolve("ww.shop.com", 0));
        books.put("ns1.shop.com", List.of(new Row("www.shop.com", "A", "203.0.113.99", 300))); // the shop moves «change»
        System.out.println("200 s www -> " + resolve("www.shop.com", 200)); «stale»
        System.out.println("300 s www -> " + resolve("www.shop.com", 300)); «expire»
    }
}
`,
  shell: `
# Name, seconds left, class, type, answer
$ dig +noall +answer www.shop.com «ask»
www.shop.com.     300   IN  A      203.0.113.10
$ sleep 60; dig +noall +answer www.shop.com «hit»
www.shop.com.     240   IN  A      203.0.113.10

# The whole walk, from the top
$ dig +trace +nodnssec www.shop.com «root»
.                 518400  IN  NS   a.root-servers.net.
com.              172800  IN  NS   a.gtld-servers.net.
shop.com.         172800  IN  NS   ns1.shop.com. «tld»
www.shop.com.     300     IN  A    203.0.113.10 «address»

# An alias: first the other name, then its number
$ dig +noall +answer img.shop.com «cname»
img.shop.com.     300   IN  CNAME  shop.cdn.net.
shop.cdn.net.     60    IN  A      198.51.100.7

# A name that doesn't exist. The last number of the SOA line: remember "no" for 300 s
$ dig ww.shop.com | grep -E 'status|SOA' «missing»
;; ->>HEADER<<- opcode: QUERY, status: NXDOMAIN, id: 41207
shop.com.   300  IN  SOA  ns1.shop.com. admin.shop.com. 2026010101 7200 3600 1209600 300

# After a change: ask the name server itself, then a public resolver
$ dig +short @ns1.shop.com www.shop.com «change»
203.0.113.99
$ dig +noall +answer @1.1.1.1 www.shop.com «stale»
www.shop.com.     87    IN  A      203.0.113.10

# The zone file on ns1.shop.com, where all of this is written down
shop.com.   300  IN  A      203.0.113.10 «apex»
www         300  IN  A      203.0.113.99
www         300  IN  AAAA   2001:db8::99
img         300  IN  CNAME  shop.cdn.net.
`,
};

const anti = {
  python: `
running = {"203.0.113.10": "the shop"}  # address -> who picks up
clients = {name: "203.0.113.10" for name in ("app", "laptop", "partner")} «hardcode»


def call_all(when):
    print(when)
    for name, address in clients.items():
        print(f"  {name:8} calls {address}: {running.get(address, 'nobody answers')}")


call_all("day 1") «works»
running = {"203.0.113.99": "the shop"}
call_all("the shop moved") «moved»
clients["laptop"] = "203.0.113.99"  # one by one, by hand «byhand»
running["203.0.113.10"] = "a stranger's server"  # addresses are used again
call_all("a month later") «stranger»
`,
  java: `
import java.util.*;

class Main {
    static Map<String, String> running = Map.of("203.0.113.10", "the shop"); // address -> who picks up
    static final Map<String, String> clients = new TreeMap<>(Map.of(
        "app", "203.0.113.10", "laptop", "203.0.113.10", "partner", "203.0.113.10")); «hardcode»

    static void callAll(String when) {
        System.out.println(when);
        clients.forEach((name, address) ->
            System.out.println("  " + name + " calls " + address + ": " + running.getOrDefault(address, "nobody answers")));
    }

    public static void main(String[] args) {
        callAll("day 1"); «works»
        running = Map.of("203.0.113.99", "the shop");
        callAll("the shop moved"); «moved»
        clients.put("laptop", "203.0.113.99"); // one by one, by hand «byhand»
        running = Map.of("203.0.113.99", "the shop", "203.0.113.10", "a stranger's server"); // addresses are used again
        callAll("a month later"); «stranger»
    }
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
