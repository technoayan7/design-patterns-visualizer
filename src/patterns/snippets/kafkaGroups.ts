import type { PatternSnippets } from "../types";

const code = {
  python: `
PARTITIONS = 3
logs = [[] for _ in range(PARTITIONS)]  # topic "orders": one append-only log per partition «topic»
committed = [0] * PARTITIONS  # email-service's bookmark: next offset to read, per partition
owner = [None] * PARTITIONS  # which consumer in the group owns each partition
emailed = set()  # orders already emailed (a database table in real life)

def send(key, order):
    p = sum(key.encode()) % PARTITIONS  # hash(key) % 3 (real Kafka uses murmur2) «key»
    logs[p].append(order) «send»

def assign(*consumers):
    for p in range(PARTITIONS):
        owner[p] = consumers[p % len(consumers)]  # one owner per partition «assign»
    print("owners:", owner)

def poll(p):
    for order in logs[p][committed[p]:]:  # start at the bookmark «poll»
        if order in emailed:
            print(f"{owner[p]} skips {order} (already emailed)") «idempotent»
            continue
        emailed.add(order)
        print(f"{owner[p]} emails {order} from p{p}")

def commit(p):
    committed[p] = len(logs[p])  # "done up to here" «commit»

for order in ["ana#1", "ben#1", "eve#1", "ana#2"]:
    send(order[:3], order)
assign("email-1", "email-2", "email-3")
poll(0)
commit(0)
poll(1)  # email-2 emails ana's orders, then crashes before it commits «crash»
assign("email-1", "email-3")  # rebalance: p1 moves to a new owner «rebalance»
poll(1)  # the new owner starts again from the last committed offset
commit(1)
`,
  java: `
import java.util.*;

class Main {
    static final int PARTITIONS = 3;
    static List<List<String>> logs = List.of(new ArrayList<>(), new ArrayList<>(), new ArrayList<>()); // topic "orders" «topic»
    static int[] committed = new int[PARTITIONS]; // email-service's bookmark per partition
    static String[] owner = new String[PARTITIONS]; // which consumer owns each partition
    static Set<String> emailed = new HashSet<>(); // orders already emailed (a database table in real life)

    static void send(String key, String order) {
        int p = key.chars().sum() % PARTITIONS; // hash(key) % 3 (real Kafka uses murmur2) «key»
        logs.get(p).add(order); «send»
    }

    static void assign(String... consumers) {
        for (int p = 0; p < PARTITIONS; p++) owner[p] = consumers[p % consumers.length]; // one owner each «assign»
        System.out.println("owners: " + Arrays.toString(owner));
    }

    static void poll(int p) {
        for (String order : logs.get(p).subList(committed[p], logs.get(p).size())) { // start at the bookmark «poll»
            if (!emailed.add(order)) {
                System.out.println(owner[p] + " skips " + order + " (already emailed)"); «idempotent»
                continue;
            }
            System.out.println(owner[p] + " emails " + order + " from p" + p);
        }
    }

    static void commit(int p) { committed[p] = logs.get(p).size(); } // "done up to here" «commit»

    public static void main(String[] args) {
        for (String order : List.of("ana#1", "ben#1", "eve#1", "ana#2")) send(order.substring(0, 3), order);
        assign("email-1", "email-2", "email-3");
        poll(0);
        commit(0);
        poll(1); // email-2 emails ana's orders, then crashes before it commits «crash»
        assign("email-1", "email-3"); // rebalance: p1 moves to a new owner «rebalance»
        poll(1); // the new owner starts again from the last committed offset
        commit(1);
    }
}
`,
  go: `
package main

import "fmt"

var logs [3][]string           // topic "orders": one append-only log per partition «topic»
var committed [3]int           // email-service's bookmark: next offset to read
var owner [3]string            // which consumer in the group owns each partition
var emailed = map[string]bool{} // orders already emailed (a database table in real life)

func send(key, order string) {
	p := 0
	for _, b := range []byte(key) {
		p = (p + int(b)) % 3 // hash(key) % 3 (real Kafka uses murmur2) «key»
	}
	logs[p] = append(logs[p], order) «send»
}

func assign(consumers ...string) {
	for p := range owner {
		owner[p] = consumers[p%len(consumers)] // one owner per partition «assign»
	}
}

func poll(p int) {
	for _, order := range logs[p][committed[p]:] { // start at the bookmark «poll»
		if emailed[order] {
			fmt.Println(owner[p], "skips", order, "(already emailed)") «idempotent»
			continue
		}
		emailed[order] = true
		fmt.Printf("%s emails %s from p%d\\n", owner[p], order, p)
	}
}

func commit(p int) { committed[p] = len(logs[p]) } // "done up to here" «commit»

func main() {
	for _, order := range []string{"ana#1", "ben#1", "eve#1", "ana#2"} {
		send(order[:3], order)
	}
	assign("email-1", "email-2", "email-3")
	poll(0)
	commit(0)
	poll(1) // email-2 emails ana's orders, then crashes before it commits «crash»
	assign("email-1", "email-3") // rebalance: p1 moves to a new owner «rebalance»
	poll(1) // the new owner starts again from the last committed offset
}
`,
  kafka: `
# A topic with 3 partitions: at most 3 consumers of one group can work at once «topic»
kafka-topics.sh --create --topic orders --partitions 3 \\
  --replication-factor 3 --bootstrap-server localhost:9092

# Send keyed messages ("key:value"); the same key always lands in the same partition «key»
kafka-console-producer.sh --topic orders --bootstrap-server localhost:9092 \\
  --property parse.key=true --property key.separator=:
> ana:ana#1 «send»
> ben:ben#1
> ana:ana#2

# Run this in 3 terminals: same --group, so Kafka splits the partitions between them «assign»
kafka-console-consumer.sh --topic orders --group email-service \\
  --bootstrap-server localhost:9092 «poll»

# Who owns which partition, the committed offset, and how far behind each one is «commit»
kafka-consumer-groups.sh --describe --group email-service --bootstrap-server localhost:9092
# PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG  CONSUMER-ID
# 0          1               1               0    email-1-3f2a
# 1          2               4               2    email-2-91c0   ← behind: 2 orders unread
# 2          1               1               0    email-3-7d44
# Kill one consumer and run --describe again: its partition moves to another «rebalance»
`,
};

const anti = {
  python: `
orders = []  # one shared list: no partitions, no shared bookmark «list»
sent = []

class Worker:
    def __init__(self, name):
        self.name, self.pos = name, 0  # each worker keeps its own private position «second»

    def poll(self, batch=2):
        for order in orders[self.pos:self.pos + batch]:
            sent.append(order)
            print(f"{self.name} emails {order}") «dup»
        self.pos += batch

for i in range(1, 7):
    orders.append(f"order#{i}")  # lunch rush: 6 orders at once «burst»
w1 = Worker("worker-1")
w1.poll()
print("still waiting:", len(orders) - w1.pos) «slow»
w2 = Worker("worker-2")  # add a second worker to catch up...
w2.poll()  # ...but it starts from the top too
print("emailed twice:", sorted({o for o in sent if sent.count(o) > 1}))
`,
  java: `
import java.util.*;

class Worker {
    static List<String> orders = new ArrayList<>(); // one shared list: no partitions, no bookmark «list»
    static List<String> sent = new ArrayList<>();
    final String name;
    int pos = 0; // each worker keeps its own private position «second»
    Worker(String name) { this.name = name; }

    void poll() {
        for (String order : orders.subList(pos, Math.min(pos + 2, orders.size()))) {
            sent.add(order);
            System.out.println(name + " emails " + order); «dup»
        }
        pos += 2;
    }
}

class Main {
    public static void main(String[] args) {
        for (int i = 1; i <= 6; i++) Worker.orders.add("order#" + i); // lunch rush «burst»
        Worker w1 = new Worker("worker-1");
        w1.poll();
        System.out.println("still waiting: " + (Worker.orders.size() - w1.pos)); «slow»
        new Worker("worker-2").poll(); // a second worker starts from the top too
        System.out.println("emailed twice: " + Worker.sent.stream().filter(o -> Collections.frequency(Worker.sent, o) > 1).distinct().toList());
    }
}
`,
  go: `
package main

import "fmt"

var orders []string // one shared list: no partitions, no shared bookmark «list»
var sent = map[string]int{}

type Worker struct {
	Name string
	Pos  int // each worker keeps its own private position «second»
}

func (w *Worker) Poll() {
	for _, order := range orders[w.Pos : w.Pos+2] {
		sent[order]++
		fmt.Println(w.Name, "emails", order) «dup»
	}
	w.Pos += 2
}

func main() {
	for i := 1; i <= 6; i++ {
		orders = append(orders, fmt.Sprint("order#", i)) // lunch rush «burst»
	}
	w1 := &Worker{Name: "worker-1"}
	w1.Poll()
	fmt.Println("still waiting:", len(orders)-w1.Pos) «slow»
	(&Worker{Name: "worker-2"}).Poll() // a second worker starts from the top too
	fmt.Println("order#1 emailed", sent["order#1"], "times")
}
`,
  kafka: `
# The naive version: one partition, so only one reader can work on it «list»
kafka-topics.sh --create --topic orders --partitions 1 --bootstrap-server localhost:9092

# worker-1 reads with its own group id; after the lunch rush it is 4 behind «burst»
kafka-consumer-groups.sh --describe --group worker-1 --bootstrap-server localhost:9092
# PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
# 0          2               6               4 «slow»

# worker-2 gets a DIFFERENT group id, so Kafka treats it as a separate reader «second»
kafka-console-consumer.sh --topic orders --group worker-2 --from-beginning \\
  --bootstrap-server localhost:9092   # order#1, order#2 … again → duplicate emails «dup»
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
