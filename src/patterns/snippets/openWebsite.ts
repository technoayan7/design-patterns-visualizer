import type { PatternSnippets } from "../types";

const code = {
  python: `
TRIP, WORK = 20, 60  # ms: one trip to the shop and back; app + database
book = {"www.shop.com": "203.0.113.10"}  # DNS
saved, clock = {}, 0  # everything the browser remembers


def spend(ms, what):
    global clock
    clock += ms
    print(f"{clock:4} ms  +{ms:<3} {what}")


def visit(url, app_up=True):
    global clock
    clock = 0
    scheme, _, host, path = url.split("/", 3)  # https: + www.shop.com + "" «enter»
    print(f"\\n{url}")
    if "ip" not in saved:
        saved["ip"] = book[host]
        spend(30, f"DNS: {host} is {saved['ip']}") «dns»
    if "connection" not in saved:
        spend(TRIP, "TCP: hello, hello back, let's talk") «tcp»
        spend(TRIP, "TLS: certificate checked, line locked") «tls»
        saved["connection"] = "open"
    spend(TRIP // 2, f"GET /{path}") «request»
    if not app_up:
        spend(TRIP // 2, "502 Bad Gateway: the app behind the door is down") «down»
        return
    spend(WORK, "load balancer -> app -> database") «server»
    spend(TRIP // 2, "200 OK + HTML") «response»
    if "files" in saved:
        spend(0, "CSS, JS, images: already saved") «cache»
    else:
        spend(90, "CSS, JS, images from the CDN") «files»
        saved["files"] = ["style.css", "app.js", "logo.png"]
    spend(60, "page drawn") «draw»


visit("https://www.shop.com/")
visit("https://www.shop.com/")  # a minute later
visit("https://www.shop.com/", app_up=False)
`,
  go: `
package main

import "fmt"

const trip, work = 20, 60 // ms: one trip to the shop and back; app + database

var book = map[string]string{"www.shop.com": "203.0.113.10"} // DNS
var saved = map[string]string{}                              // everything the browser remembers
var clock int

func spend(ms int, what string) {
	clock += ms
	fmt.Printf("%4d ms  +%-3d %s\\n", clock, ms, what)
}

func visit(host, path string, appUp bool) {
	clock = 0
	fmt.Printf("\\nhttps://%s%s\\n", host, path) «enter»
	if saved[host] == "" {
		saved[host] = book[host]
		spend(30, "DNS: "+host+" is "+saved[host]) «dns»
		spend(trip, "TCP: hello, hello back, let's talk") «tcp»
		spend(trip, "TLS: certificate checked, line locked") «tls»
	}
	spend(trip/2, "GET "+path) «request»
	if !appUp {
		spend(trip/2, "502 Bad Gateway: the app behind the door is down") «down»
		return
	}
	spend(work, "load balancer -> app -> database") «server»
	spend(trip/2, "200 OK + HTML") «response»
	if saved["files"] != "" {
		spend(0, "CSS, JS, images: already saved") «cache»
	} else {
		spend(90, "CSS, JS, images from the CDN") «files»
		saved["files"] = "style.css app.js logo.png"
	}
	spend(60, "page drawn") «draw»
}

func main() {
	visit("www.shop.com", "/", true)
	visit("www.shop.com", "/", true) // a minute later
	visit("www.shop.com", "/", false)
}
`,
  shell: `
# Where does the time go? Each number counts from the start, in seconds.
$ curl -s -o /dev/null https://www.shop.com/ -w '
dns         %{time_namelookup}
connected   %{time_connect}
locked      %{time_appconnect}
first byte  %{time_starttransfer}
done        %{time_total}
'
dns         0.030 «dns»
connected   0.050 «tcp»
locked      0.070 «tls»
first byte  0.150 «server»
done        0.151

# The conversation itself: > is what you send, < is what comes back
$ curl -sv -o /dev/null https://www.shop.com/ «enter»
* Host www.shop.com:443 was resolved.
* IPv4: 203.0.113.10
* Connected to www.shop.com (203.0.113.10) port 443
* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384
> GET / HTTP/2 «request»
> Host: www.shop.com
> User-Agent: curl/8.7.1
> Accept: */*
< HTTP/2 200 «response»
< content-type: text/html; charset=utf-8
< cache-control: no-cache

# A file with a version in its name may be kept for a year
$ curl -sI https://cdn.shop.com/app.3f9c.js | grep -i cache-control «files»
cache-control: public, max-age=31536000, immutable «cache»

# When the app behind the front door is down
$ curl -s -o /dev/null -w '%{http_code}\\n' https://www.shop.com/ «down»
502
`,
};

const anti = {
  python: `
TRIP, WORK = 200, 60  # ms: the only server is far away «one»
FILES, AT_ONCE = 30, 6  # the browser opens 6 connections at a time
CAPACITY = 10_000  # requests this one machine can finish before people give up


def visit():
    connections = 1
    ms = 3 * TRIP + WORK  # hello, lock, ask «html»
    print(f"  HTML after {ms} ms")
    for _ in range(FILES // AT_ONCE):
        ms += 3 * TRIP  # the server hung up: hello, lock, ask, again «reconnect»
        connections += AT_ONCE
    print(f"  page after {ms + 60} ms, {connections} connections")
    return connections


for day in ("first visit", "second visit"):
    print(day)
    requests = visit()  # Cache-Control: no-store, so nothing was kept «nocache»

load = 1000 * requests
print(f"1,000 people: {load:,} requests ->", "server down" if load > CAPACITY else "ok") «melt»
`,
  go: `
package main

import "fmt"

const trip, work = 200, 60  // ms: the only server is far away «one»
const files, atOnce = 30, 6 // the browser opens 6 connections at a time
const capacity = 10000      // requests this one machine can finish before people give up

func visit() int {
	connections, ms := 1, 3*trip+work // hello, lock, ask «html»
	fmt.Printf("  HTML after %d ms\\n", ms)
	for i := 0; i < files/atOnce; i++ {
		ms += 3 * trip // the server hung up: hello, lock, ask, again «reconnect»
		connections += atOnce
	}
	fmt.Printf("  page after %d ms, %d connections\\n", ms+60, connections)
	return connections
}

func main() {
	fmt.Println("first visit")
	visit()
	fmt.Println("second visit")
	load := 1000 * visit() // Cache-Control: no-store, so nothing was kept «nocache»
	if load > capacity {
		fmt.Printf("1,000 people: %d requests -> server down\\n", load) «melt»
	}
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
