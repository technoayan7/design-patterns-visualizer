import type { PatternSnippets } from "../types";

const code = {
  python: `
class Server:
    def __init__(self, name):
        self.name = name
        self.alive = True
        self.active = 0  # open connections

class LoadBalancer:
    def __init__(self, servers, algo="round-robin"):
        self.servers = servers
        self.algo = algo
        self.turn = 0

    def pick(self):
        healthy = [s for s in self.servers if s.alive]  # real LBs ping /health «health»
        if self.algo == "least":
            return min(healthy, key=lambda s: s.active) «least»
        server = healthy[self.turn % len(healthy)] «pick»
        self.turn += 1
        return server

    def route(self, req):
        return f"{self.pick().name} served {req}" «forward»

servers = [Server("server-1"), Server("server-2"), Server("server-3")]
lb = LoadBalancer(servers) «pool»
for i in range(1, 7):
    print(lb.route(f"req-{i}")) «requests»

servers[1].alive = False  # server-2 crashes «crash»
for i in range(7, 10):
    print(lb.route(f"req-{i}")) «skip»

lb.algo = "least"
servers[0].active = 3  # server-1 is busy with slow uploads
print(lb.route("upload"))
`,
  java: `
import java.util.*;

class Server {
    final String name;
    boolean alive = true;
    int active = 0; // open connections
    Server(String name) { this.name = name; }
}

class LoadBalancer {
    final List<Server> servers;
    String algo = "round-robin";
    int turn = 0;
    LoadBalancer(List<Server> servers) { this.servers = servers; }

    Server pick() {
        List<Server> healthy = servers.stream().filter(s -> s.alive).toList(); «health»
        if (algo.equals("least"))
            return Collections.min(healthy, Comparator.comparingInt(s -> s.active)); «least»
        return healthy.get(turn++ % healthy.size()); «pick»
    }

    String route(String req) { return pick().name + " served " + req; } «forward»
}

class Main {
    public static void main(String[] args) {
        var servers = List.of(new Server("server-1"), new Server("server-2"), new Server("server-3"));
        var lb = new LoadBalancer(servers); «pool»
        for (int i = 1; i <= 6; i++) System.out.println(lb.route("req-" + i)); «requests»

        servers.get(1).alive = false; // server-2 crashes «crash»
        for (int i = 7; i <= 9; i++) System.out.println(lb.route("req-" + i)); «skip»

        lb.algo = "least";
        servers.get(0).active = 3; // server-1 is busy with slow uploads
        System.out.println(lb.route("upload"));
    }
}
`,
  go: `
package main

import (
	"fmt"
	"slices"
)

type Server struct {
	Name   string
	Alive  bool
	Active int // open connections
}

type LoadBalancer struct {
	Servers []*Server
	Algo    string
	turn    int
}

func (lb *LoadBalancer) Pick() *Server {
	healthy := slices.DeleteFunc(slices.Clone(lb.Servers), func(s *Server) bool { return !s.Alive }) «health»
	if lb.Algo == "least" {
		return slices.MinFunc(healthy, func(a, b *Server) int { return a.Active - b.Active }) «least»
	}
	s := healthy[lb.turn%len(healthy)] «pick»
	lb.turn++
	return s
}

func (lb *LoadBalancer) Route(req string) string { return lb.Pick().Name + " served " + req } «forward»

func main() {
	lb := &LoadBalancer{Servers: []*Server{{"server-1", true, 0}, {"server-2", true, 0}, {"server-3", true, 0}}} «pool»
	for i := 1; i <= 6; i++ {
		fmt.Println(lb.Route(fmt.Sprint("req-", i))) «requests»
	}
	lb.Servers[1].Alive = false // server-2 crashes «crash»
	for i := 7; i <= 9; i++ {
		fmt.Println(lb.Route(fmt.Sprint("req-", i))) «skip»
	}
	lb.Algo, lb.Servers[0].Active = "least", 3 // server-1 is busy with slow uploads
	fmt.Println(lb.Route("upload"))
}
`,
  nginx: `
# The pool: three identical copies of the app
upstream app {
    # least_conn;   # uncomment for least connections «least»
    server 10.0.0.1:8080 max_fails=3 fail_timeout=10s; «pool»
    server 10.0.0.2:8080 max_fails=3 fail_timeout=10s;
    server 10.0.0.3:8080 max_fails=3 fail_timeout=10s;
    # 3 failed requests in 10s → server is skipped for 10s «health»
}

server {
    listen 443 ssl;                  # the one address users know «requests»
    server_name app.example.com;

    location / {
        proxy_pass http://app;       # round robin by default «pick»
        proxy_next_upstream error timeout;  # dead server? try the next «skip»
    }
}
`,
};

const anti = {
  python: `
class Server:
    def __init__(self):
        self.queue = 0
        self.alive = True

    def handle(self, req):
        if not self.alive:
            raise ConnectionError(f"{req}: connection refused") «crash»
        self.queue += 1 «burst»
        return f"{req} served in {80 * self.queue} ms" «slow»

server = Server()  # one machine is the whole site «one»
for i in range(1, 7):
    print(server.handle(f"req-{i}"))

server.alive = False  # out of memory
try:
    server.handle("req-7")
except ConnectionError as e:
    print(e)
`,
  java: `
class Server {
    int queue = 0;
    boolean alive = true;

    String handle(String req) {
        if (!alive) throw new IllegalStateException(req + ": connection refused"); «crash»
        queue++; «burst»
        return req + " served in " + (80 * queue) + " ms"; «slow»
    }
}

class Main {
    public static void main(String[] args) {
        Server server = new Server(); // one machine is the whole site «one»
        for (int i = 1; i <= 6; i++) System.out.println(server.handle("req-" + i));

        server.alive = false; // out of memory
        try {
            server.handle("req-7");
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage());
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

type Server struct {
	Queue int
	Alive bool
}

func (s *Server) Handle(req string) (string, error) {
	if !s.Alive {
		return "", errors.New(req + ": connection refused") «crash»
	}
	s.Queue++ «burst»
	return fmt.Sprintf("%s served in %d ms", req, 80*s.Queue), nil «slow»
}

func main() {
	server := &Server{Alive: true} // one machine is the whole site «one»
	for i := 1; i <= 6; i++ {
		out, _ := server.Handle(fmt.Sprint("req-", i))
		fmt.Println(out)
	}
	server.Alive = false // out of memory
	_, err := server.Handle("req-7")
	fmt.Println(err)
}
`,
  nginx: `
server {
    listen 443 ssl;
    server_name app.example.com;

    location / {
        proxy_pass http://10.0.0.1:8080;  # one server, no backup «one»
    }
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
