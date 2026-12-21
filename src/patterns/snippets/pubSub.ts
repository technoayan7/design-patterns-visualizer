import type { PatternSnippets } from "../types";

const code = {
  python: `
from collections import deque

class Broker:
    def __init__(self):
        self.jobs = deque()  # work queue: each job is taken by ONE worker «queue»
        self.mailboxes = {}  # pub/sub: one mailbox per subscriber «topic»

    def push(self, job):
        self.jobs.append(job) «push»

    def take(self):
        return self.jobs.popleft()  # gone from the queue: nobody else gets it «deliver»

    def subscribe(self, name):
        self.mailboxes[name] = deque()  # durable: kept even while offline «subscribe»

    def publish(self, event):
        for box in self.mailboxes.values():
            box.append(event)  # every subscriber gets its own copy «fanout»

    def read(self, name):
        return self.mailboxes[name].popleft()

broker = Broker()
for n in range(1, 7):
    broker.push(f"email-job #{n}")
print("checkout: 200 OK, receipts will follow") «ack»
for n in range(6):
    print(f"worker-{n % 3 + 1} does {broker.take()}") «consume»

for name in ["email", "inventory", "analytics"]:
    broker.subscribe(name)
broker.publish("order#42 placed") «publish»
for name in ["email", "inventory"]:  # analytics is offline right now
    print(f"{name} handles {broker.read(name)}") «handle»
print(f"analytics, back later, reads {broker.read('analytics')}") «durable»
`,
  java: `
import java.util.*;

class Broker {
    final Deque<String> jobs = new ArrayDeque<>(); // work queue: each job is taken by ONE worker «queue»
    final Map<String, Deque<String>> mailboxes = new HashMap<>(); // pub/sub: one mailbox per subscriber «topic»

    void push(String job) { jobs.addLast(job); } «push»

    String take() { return jobs.pollFirst(); } // gone from the queue: nobody else gets it «deliver»

    void subscribe(String name) { mailboxes.put(name, new ArrayDeque<>()); } // durable: kept while offline «subscribe»

    void publish(String event) {
        for (Deque<String> box : mailboxes.values()) box.addLast(event); // everyone gets their own copy «fanout»
    }

    String read(String name) { return mailboxes.get(name).pollFirst(); }
}

class Main {
    public static void main(String[] args) {
        Broker broker = new Broker();
        for (int n = 1; n <= 6; n++) broker.push("email-job #" + n);
        System.out.println("checkout: 200 OK, receipts will follow"); «ack»
        for (int n = 0; n < 6; n++) System.out.println("worker-" + (n % 3 + 1) + " does " + broker.take()); «consume»

        for (String name : List.of("email", "inventory", "analytics")) broker.subscribe(name);
        broker.publish("order#42 placed"); «publish»
        for (String name : List.of("email", "inventory")) // analytics is offline right now
            System.out.println(name + " handles " + broker.read(name)); «handle»
        System.out.println("analytics, back later, reads " + broker.read("analytics")); «durable»
    }
}
`,
  go: `
package main

import "fmt"

type Broker struct {
	jobs      []string            // work queue: each job is taken by ONE worker «queue»
	mailboxes map[string][]string // pub/sub: one mailbox per subscriber «topic»
}

func (b *Broker) Push(job string) { b.jobs = append(b.jobs, job) } «push»

func (b *Broker) Take() (job string) {
	job, b.jobs = b.jobs[0], b.jobs[1:] // gone from the queue: nobody else gets it «deliver»
	return
}

func (b *Broker) Subscribe(name string) { b.mailboxes[name] = nil } // durable: kept while offline «subscribe»

func (b *Broker) Publish(event string) {
	for name := range b.mailboxes {
		b.mailboxes[name] = append(b.mailboxes[name], event) // everyone gets their own copy «fanout»
	}
}

func (b *Broker) Read(name string) (msg string) {
	msg, b.mailboxes[name] = b.mailboxes[name][0], b.mailboxes[name][1:]
	return
}

func main() {
	b := &Broker{mailboxes: map[string][]string{}}
	for n := 1; n <= 6; n++ {
		b.Push(fmt.Sprint("email-job #", n))
	}
	fmt.Println("checkout: 200 OK, receipts will follow") «ack»
	for n := 0; n < 6; n++ {
		fmt.Printf("worker-%d does %s\\n", n%3+1, b.Take()) «consume»
	}
	for _, name := range []string{"email", "inventory", "analytics"} {
		b.Subscribe(name)
	}
	b.Publish("order#42 placed") «publish»
	for _, name := range []string{"email", "inventory"} { // analytics is offline right now
		fmt.Println(name, "handles", b.Read(name)) «handle»
	}
	fmt.Println("analytics, back later, reads", b.Read("analytics")) «durable»
}
`,
  redis: `
# Work queue: a Redis list. LPUSH adds jobs, BRPOP takes one (and waits if empty)
127.0.0.1:6379> LPUSH email-jobs "order#1" "order#2" "order#3"   «push»
(integer) 3
127.0.0.1:6379> BRPOP email-jobs 0             # worker-1 asks for the next job «consume»
1) "email-jobs"
2) "order#1"                                   # only worker-1 gets it «deliver»

# Pub/sub: PUBLISH sends to everyone subscribed right now
127.0.0.1:6379> SUBSCRIBE order-placed         # email, inventory and analytics each run this «subscribe»
127.0.0.1:6379> PUBLISH order-placed "order#42"   «publish»
(integer) 2                                    # 2 copies sent; offline analytics MISSED it «fanout»

# Plain pub/sub is fire-and-forget. Streams (or Kafka) keep messages for offline readers:
127.0.0.1:6379> XADD order-placed * order 42   «topic»
127.0.0.1:6379> XGROUP CREATE order-placed analytics 0          # analytics' own bookmark «durable»
127.0.0.1:6379> XREADGROUP GROUP analytics a-1 STREAMS order-placed >   # catches up after a restart
`,
};

const anti = {
  python: `
latency = {"email": 50, "inventory": 80, "analytics": 70}  # ms per call
up = {"email": True, "inventory": True, "analytics": True}

def call(service):
    if not up[service]:
        raise ConnectionError(f"{service} is down")
    return latency[service]

def checkout(order):
    services = ["email", "inventory", "analytics"]  # a new service? edit this and redeploy «change»
    total = 0
    for service in services:
        total += call(service)  # wait for each one, one by one «direct»
    return f"{order}: 200 OK after {total} ms" «wait»

print(checkout("order#1"))
latency["analytics"] = 3000  # analytics is having a bad day «slow»
print(checkout("order#2"))
up["analytics"] = False  # analytics crashes «down»
try:
    print(checkout("order#3"))
except ConnectionError as e:
    print(f"order#3: checkout FAILED, {e}")
`,
  java: `
import java.util.*;

class Main {
    static Map<String, Integer> latency = new HashMap<>(Map.of("email", 50, "inventory", 80, "analytics", 70));
    static Set<String> down = new HashSet<>();

    static String checkout(String order) {
        List<String> services = List.of("email", "inventory", "analytics"); // a new service? edit and redeploy «change»
        int total = 0;
        for (String service : services) {
            if (down.contains(service)) throw new IllegalStateException(service + " is down");
            total += latency.get(service); // wait for each one, one by one «direct»
        }
        return order + ": 200 OK after " + total + " ms"; «wait»
    }

    public static void main(String[] args) {
        System.out.println(checkout("order#1"));
        latency.put("analytics", 3000); // analytics is having a bad day «slow»
        System.out.println(checkout("order#2"));
        down.add("analytics"); // analytics crashes «down»
        try {
            System.out.println(checkout("order#3"));
        } catch (IllegalStateException e) {
            System.out.println("order#3: checkout FAILED, " + e.getMessage());
        }
    }
}
`,
  go: `
package main

import "fmt"

var latency = map[string]int{"email": 50, "inventory": 80, "analytics": 70}
var down = map[string]bool{}

func checkout(order string) string {
	services := []string{"email", "inventory", "analytics"} // a new service? edit and redeploy «change»
	total := 0
	for _, s := range services {
		if down[s] {
			return fmt.Sprintf("%s: checkout FAILED, %s is down", order, s)
		}
		total += latency[s] // wait for each one, one by one «direct»
	}
	return fmt.Sprintf("%s: 200 OK after %d ms", order, total) «wait»
}

func main() {
	fmt.Println(checkout("order#1"))
	latency["analytics"] = 3000 // analytics is having a bad day «slow»
	fmt.Println(checkout("order#2"))
	down["analytics"] = true // analytics crashes «down»
	fmt.Println(checkout("order#3"))
}
`,
  redis: `
# No broker at all: Redis is never used.
# order-service makes three HTTP calls in a row and waits for each one:
#   POST email/receipt      50 ms   «direct»
#   POST inventory/reserve  80 ms
#   POST analytics/sale     70 ms → 3 s on a bad day «slow»
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
