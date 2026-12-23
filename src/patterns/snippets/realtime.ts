import type { PatternSnippets } from "../types";

const code = {
  python: `
class Bus:  # what Redis pub/sub does, plus a short history
    def __init__(self): self.servers, self.history = [], []
    def publish(self, text):  # say it once, all live servers hear it «publish»
        message = (len(self.history) + 1, text)
        self.history.append(message)
        for server in self.servers: server.push(message)

class LiveServer:
    def __init__(self, name, bus):
        self.name, self.bus, self.lines = name, bus, {}  # only its own phones «keep»
        bus.servers.append(self)

    def open(self, phone, last_seen=0):  # the phone opens the line, then it stays open «open»
        self.lines[phone.name] = phone
        for message in self.bus.history[last_seen:]: phone.hear(message)  # what it missed «resume»

    def push(self, message):  # the server speaks first «push»
        for phone in list(self.lines.values()): phone.hear(message)

    def ping(self):  # nobody answers? close the line «ping»
        self.lines = {name: p for name, p in self.lines.items() if p.online}

class Phone:
    def __init__(self, name): self.name, self.online, self.last = name, True, 0
    def hear(self, message):
        if self.online: self.last = message[0]; print(f"  {self.name} hears {message}")
    def cheer(self, server): print(f"  {self.name} -> {server.name}: cheer")  # same line, other way «send»

def long_poll(history, last_seen):  # answered when there is news, then ask again «again»
    return history[last_seen:] or "wait up to 30 s"

def pick(both_talk, may_be_late): «choose»
    return "polling" if may_be_late else "WebSocket" if both_talk else "SSE"

bus = Bus()
one, two, maya, leo = LiveServer("live-1", bus), LiveServer("live-2", bus), Phone("Maya"), Phone("Leo")
one.open(maya); two.open(leo)
bus.publish("goal! 2 : 0") «news»
maya.cheer(one)
maya.online = False; one.ping(); bus.publish("goal! 3 : 0")
maya.online = True; one.open(maya, maya.last)
print(long_poll(bus.history, 1), long_poll(bus.history, 2), "| live score:", pick(False, False))
`,
  go: `
package main

import "fmt"

type Message struct { id int; text string }
type Bus struct { servers []*LiveServer; history []Message } // what Redis pub/sub does, plus a history
func (b *Bus) Publish(text string) { // say it once, all live servers hear it «publish»
	m := Message{len(b.history) + 1, text}
	b.history = append(b.history, m)
	for _, s := range b.servers { s.Push(m) }
}
type Phone struct { name string; online bool; last int }
func (p *Phone) Hear(m Message) { if p.online { p.last = m.id; fmt.Println(" ", p.name, "hears", m) } }

type LiveServer struct { bus *Bus; lines map[string]*Phone } // only its own phones «keep»
func (s *LiveServer) Open(p *Phone) { // the phone opens the line, then it stays open «open»
	s.lines[p.name] = p
	for _, m := range s.bus.history[p.last:] { p.Hear(m) } // what it missed «resume»
}
func (s *LiveServer) Push(m Message) { for _, p := range s.lines { p.Hear(m) } } // the server speaks first «push»
func (s *LiveServer) Cheer(p *Phone) { fmt.Println(" ", p.name, "-> server: cheer") } // same line, other way «send»
func (s *LiveServer) Ping() {
	for name, p := range s.lines { if !p.online { delete(s.lines, name) } } // no answer? close the line «ping»
}
func longPoll(history []Message, lastSeen int) []Message { // empty: hold it, up to 30 s
	return history[lastSeen:] // answered when there is news, then ask again «again»
}
func pick(bothTalk, mayBeLate bool) string { «choose»
	if mayBeLate { return "polling" }
	if bothTalk { return "WebSocket" }
	return "SSE"
}
func main() {
	bus := &Bus{}
	one, two := &LiveServer{bus, map[string]*Phone{}}, &LiveServer{bus, map[string]*Phone{}}
	bus.servers = []*LiveServer{one, two}
	maya, leo := &Phone{"Maya", true, 0}, &Phone{"Leo", true, 0}
	one.Open(maya); two.Open(leo)
	bus.Publish("goal! 2 : 0") «news»
	one.Cheer(maya)
	maya.online = false; one.Ping(); bus.Publish("goal! 3 : 0"); maya.online = true; one.Open(maya)
	fmt.Println(longPoll(bus.history, 1), "| live score:", pick(false, false))
}
`,
  nginx: `
# Let the line through to the live servers, and keep it open «open»
upstream live {
  least_conn;                  # lines last for hours, so count them «keep»
  server live-1:8080;
  server live-2:8080;
}

server {
  location /ws {
    proxy_pass http://live;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;     # HTTP becomes a WebSocket
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 75s;    # longer than the ping, or it cuts the line «ping»
  }

  location /live {             # SSE
    proxy_pass http://live;
    proxy_buffering off;       # send each line at once, don't collect «push»
    proxy_read_timeout 75s;
  }
}
`,
  redis: `
# Every live server listens to the match «keep»
SUBSCRIBE match:12

# The score service says it once «publish»
PUBLISH match:12 "goal! 2 : 0"
# (integer) 2   <- two servers heard it

# Pub/sub forgets. Keep the last messages in a stream as well «news»
XADD match:12:log MAXLEN ~ 1000 * text "goal! 2 : 0"

# A phone comes back: everything after the last id it saw «resume»
XREAD STREAMS match:12:log 1718000000000-0
`,
};

const anti = {
  python: `
score, requests, useful = "1 : 0", 0, 0
seen = {"Maya": score, "Leo": score}

for second in range(5400):  # a match of 90 minutes
    if second == 3000:
        score = "2 : 0"
    for phone in seen:  # every phone asks every second «ask»
        requests += 1
        if score == seen[phone]:
            continue  # nothing new, again «nothing»
        seen[phone] = score
        useful += 1

print(requests, "requests,", useful, "useful answers")
print("with 100,000 phones:", 100_000, "requests a second") «load»
print("asking every 10 s:", 100_000 // 10, "a second, but up to 10 s late") «late»
`,
  go: `
package main

import "fmt"

func main() {
	score, requests, useful := "1 : 0", 0, 0
	seen := map[string]string{"Maya": score, "Leo": score}

	for second := range 5400 { // a match of 90 minutes
		if second == 3000 { score = "2 : 0" }
		for phone, last := range seen { // every phone asks every second «ask»
			requests++
			if score == last { continue } // nothing new, again «nothing»
			seen[phone] = score
			useful++
		}
	}
	fmt.Println(requests, "requests,", useful, "useful answers")

	phones := 100_000
	fmt.Println("with 100,000 phones:", phones, "requests a second") «load»
	fmt.Println("asking every 10 s:", phones/10, "a second, but up to 10 s late") «late»
}
`,
};

export default { code, anti } satisfies PatternSnippets;
