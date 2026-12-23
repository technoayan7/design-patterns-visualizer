import type { CodeSource } from "../patterns/types";

/** One small, complete program per room. `«tag»` marks the line that a step runs, as in the lessons. */
export const stateCode: CodeSource = {
  python: `
class State:  # says no to everything, unless a state allows it
    def charge(self, payment):
        raise ValueError(f"already {payment.state.name}") «refuse»
    def paid(self, payment): pass
    def declined(self, payment): pass  # too late: nothing changes «late»

class Created(State):
    name = "Created"
    def charge(self, payment): payment.state = Pending() «charge»

class Pending(State):
    name = "Pending"
    def paid(self, payment): payment.state = Succeeded() «paid»
    def declined(self, payment): payment.state = Failed()

class Succeeded(State): name = "Succeeded"
class Failed(State): name = "Failed"

class Payment:  # asks its state, decides nothing itself
    def __init__(self): self.state = Created() «start»
    def charge(self): self.state.charge(self)
    def paid(self): self.state.paid(self)
    def declined(self): self.state.declined(self)

payment = Payment()
payment.charge()
try: payment.charge()
except ValueError as error: print("second charge refused:", error)
payment.paid()
payment.declined()
print("at the end:", payment.state.name)
`,
  java: `
abstract class State { // says no to everything, unless a state allows it
    void charge(Payment p) {
        throw new IllegalStateException("already " + this); «refuse»
    }
    void paid(Payment p) {}
    void declined(Payment p) {} // too late: nothing changes «late»
    public String toString() { return getClass().getSimpleName(); }
}
class Created extends State {
    void charge(Payment p) { p.state = new Pending(); } «charge»
}
class Pending extends State {
    void paid(Payment p) { p.state = new Succeeded(); } «paid»
    void declined(Payment p) { p.state = new Failed(); }
}
class Succeeded extends State {}
class Failed extends State {}

class Payment { // asks its state, decides nothing itself
    State state = new Created(); «start»
    void charge() { state.charge(this); }
    void paid() { state.paid(this); }
    void declined() { state.declined(this); }

    public static void main(String[] args) {
        Payment payment = new Payment();
        payment.charge();
        try { payment.charge(); }
        catch (IllegalStateException e) { System.out.println("second charge refused: " + e.getMessage()); }
        payment.paid();
        payment.declined();
        System.out.println("at the end: " + payment.state);
    }
}
`,
  go: `
package main

import "fmt"

type State interface {
	Charge(p *Payment) error
	Paid(p *Payment)
	Declined(p *Payment)
}

type no struct{} // says no to everything, unless a state allows it
func (no) Charge(p *Payment) error { return fmt.Errorf("already %T", p.state) } «refuse»
func (no) Paid(*Payment)           {}
func (no) Declined(*Payment)       {} // too late: nothing changes «late»

type Created struct{ no }
type Pending struct{ no }
type Succeeded struct{ no }
type Failed struct{ no }

func (Created) Charge(p *Payment) error { p.state = Pending{}; return nil } «charge»
func (Pending) Paid(p *Payment)         { p.state = Succeeded{} } «paid»
func (Pending) Declined(p *Payment)     { p.state = Failed{} }

type Payment struct{ state State } // asks its state, decides nothing itself

func main() {
	p := &Payment{state: Created{}} «start»
	p.state.Charge(p)
	fmt.Println("second charge refused:", p.state.Charge(p))
	p.state.Paid(p)
	p.state.Declined(p)
	fmt.Printf("at the end: %T\\n", p.state)
}
`,
};

export const onceCode: CodeSource = {
  python: `
class Provider:  # the card company
    def __init__(self):
        self.answers = {}  # key -> saved answer
        self.taken = 0

    def charge(self, key, amount):
        if key in self.answers:
            return self.answers[key]  # seen before: take nothing «again»
        self.taken += amount
        self.answers[key] = "paid"  # saved together with the money «take»
        return self.answers[key]

class Network:
    def __init__(self, provider): self.provider, self.tries = provider, 0
    def charge(self, key, amount):
        answer = self.provider.charge(key, amount)
        self.tries += 1
        if self.tries == 1: raise TimeoutError  # the answer is lost «lost»
        return answer

provider = Provider()
network = Network(provider)
key = "pay_7"  # made once, before the first try
answer = None
while answer is None:
    try: answer = network.charge(key, 2000) «ask»
    except TimeoutError: print("no answer, ask again with", key)
print(answer, "| tries:", network.tries, "| taken:", provider.taken) «done»
`,
  java: `
import java.util.*;

class Provider { // the card company
    final Map<String, String> answers = new HashMap<>(); // key -> saved answer
    int taken = 0;

    String charge(String key, int amount) {
        if (answers.containsKey(key)) return answers.get(key); // seen before: take nothing «again»
        taken += amount;
        answers.put(key, "paid"); // saved together with the money «take»
        return answers.get(key);
    }
}

class Network {
    final Provider provider = new Provider();
    int tries = 0;

    Optional<String> charge(String key, int amount) {
        String answer = provider.charge(key, amount);
        return ++tries == 1 ? Optional.empty() : Optional.of(answer); // the first answer is lost «lost»
    }

    public static void main(String[] args) {
        Network network = new Network();
        String key = "pay_7"; // made once, before the first try
        Optional<String> answer = Optional.empty();
        while (answer.isEmpty()) {
            answer = network.charge(key, 2000); «ask»
            if (answer.isEmpty()) System.out.println("no answer, ask again with " + key);
        }
        System.out.println(answer.get() + " | tries: " + network.tries + " | taken: " + network.provider.taken); «done»
    }
}
`,
  go: `
package main

import (
	"errors"
	"fmt"
)

type Provider struct { // the card company
	answers map[string]string // key -> saved answer
	taken   int
}

func (p *Provider) Charge(key string, amount int) string {
	if answer, seen := p.answers[key]; seen { return answer } // seen before: take nothing «again»
	p.taken += amount
	p.answers[key] = "paid" // saved together with the money «take»
	return p.answers[key]
}

type Network struct { provider *Provider; tries int }

func (n *Network) Charge(key string, amount int) (string, error) {
	answer := n.provider.Charge(key, amount)
	n.tries++
	if n.tries == 1 { return "", errors.New("no answer") } // the answer is lost «lost»
	return answer, nil
}

func main() {
	network := &Network{provider: &Provider{answers: map[string]string{}}}
	key := "pay_7" // made once, before the first try
	answer, err := network.Charge(key, 2000) «ask»
	for err != nil {
		fmt.Println(err, "- ask again with", key)
		answer, err = network.Charge(key, 2000)
	}
	fmt.Println(answer, "| tries:", network.tries, "| taken:", network.provider.taken) «done»
}
`,
};

export const outboxCode: CodeSource = {
  python: `
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE payments (id TEXT PRIMARY KEY, state TEXT)")
db.execute("CREATE TABLE outbox (id INTEGER PRIMARY KEY, news TEXT, sent INTEGER DEFAULT 0)")
db.execute("INSERT INTO payments VALUES ('pay_7', 'PENDING')")
queue = []  # lives outside the database: no shared transaction «gap»

def succeed(pay_id):
    with db:  # one transaction: both rows, or none «save»
        db.execute("UPDATE payments SET state = 'SUCCEEDED' WHERE id = ?", (pay_id,))
        db.execute("INSERT INTO outbox (news) VALUES (?)", (f"{pay_id} paid",))

def send_news():  # its own small program, runs all the time
    for row, news in db.execute("SELECT id, news FROM outbox WHERE sent = 0").fetchall():
        queue.append(news)  # first send... «send»
        with db: db.execute("UPDATE outbox SET sent = 1 WHERE id = ?", (row,))  # ...then tick off «tick»

succeed("pay_7")
print("server crashed, queue:", queue)  # nothing sent yet, but nothing lost «crash»
send_news()
send_news()  # nothing new: sends nothing
print("queue:", queue)
`,
  java: `
import java.util.*;

class News {
    final String text;
    boolean sent = false;
    News(String text) { this.text = text; }
}

class Shop {
    final Map<String, String> payments = new HashMap<>(Map.of("pay_7", "PENDING"));
    final List<News> outbox = new ArrayList<>(); // a table in the same database
    static final List<String> queue = new ArrayList<>(); // lives outside the database «gap»

    synchronized void succeed(String id) { // stands for one transaction: both, or none «save»
        payments.put(id, "SUCCEEDED");
        outbox.add(new News(id + " paid"));
    }

    void sendNews() { // its own small program, runs all the time
        for (News news : outbox) {
            if (news.sent) continue;
            queue.add(news.text); // first send... «send»
            news.sent = true; // ...then tick off «tick»
        }
    }

    public static void main(String[] args) {
        Shop shop = new Shop();
        shop.succeed("pay_7");
        System.out.println("server crashed, queue: " + queue); // nothing sent yet, nothing lost «crash»
        shop.sendNews();
        shop.sendNews(); // nothing new: sends nothing
        System.out.println("queue: " + queue);
    }
}
`,
  go: `
package main

import (
	"fmt"
	"sync"
)

type News struct { text string; sent bool }

type DB struct {
	sync.Mutex
	payments map[string]string
	outbox   []News // a table in the same database
}

var queue []string // lives outside the database: no shared transaction «gap»

func (db *DB) Succeed(id string) {
	db.Lock() // stands for one transaction: both, or none «save»
	defer db.Unlock()
	db.payments[id] = "SUCCEEDED"
	db.outbox = append(db.outbox, News{text: id + " paid"})
}

func (db *DB) SendNews() { // its own small program, runs all the time
	for i := range db.outbox {
		if db.outbox[i].sent { continue }
		queue = append(queue, db.outbox[i].text) // first send... «send»
		db.outbox[i].sent = true // ...then tick off «tick»
	}
}

func main() {
	db := &DB{payments: map[string]string{"pay_7": "PENDING"}}
	db.Succeed("pay_7")
	fmt.Println("server crashed, queue:", queue) // nothing sent yet, nothing lost «crash»
	db.SendNews()
	db.SendNews() // nothing new: sends nothing
	fmt.Println("queue:", queue)
}
`,
};

export const ledgerCode: CodeSource = {
  python: `
lines = []  # only grows: (payment, account, amount) «start»

def move(payment, frm, to, amount):
    """Money moves from one account to another: always two lines."""
    lines.extend([(payment, to, +amount), (payment, frm, -amount)])

def balance(account):
    return sum(amount for _, name, amount in lines if name == account)

def check():
    total = sum(amount for _, _, amount in lines) «sum»
    print("books are right" if total == 0 else f"ALARM: {total} too much")

move("pay_7", "shop", "provider", 2000) «pay»
print("provider:", balance("provider"), "shop:", balance("shop"))
check()

move("refund of pay_7", "provider", "shop", 2000)  # nothing is deleted «refund»
print("provider:", balance("provider"), "lines:", len(lines))
check()

lines.append(("pay_8", "provider", 500))  # a bug: the second line is missing «alarm»
check()
`,
  java: `
import java.util.*;

record Line(String payment, String account, int amount) {}

class Ledger {
    final List<Line> lines = new ArrayList<>(); // only grows «start»

    void move(String payment, String from, String to, int amount) { // always two lines
        lines.add(new Line(payment, to, +amount));
        lines.add(new Line(payment, from, -amount));
    }
    int balance(String account) {
        return lines.stream().filter(l -> l.account().equals(account)).mapToInt(Line::amount).sum();
    }
    void check() {
        int total = lines.stream().mapToInt(Line::amount).sum(); «sum»
        System.out.println(total == 0 ? "books are right" : "ALARM: " + total + " too much");
    }

    public static void main(String[] args) {
        Ledger ledger = new Ledger();
        ledger.move("pay_7", "shop", "provider", 2000); «pay»
        System.out.println("provider: " + ledger.balance("provider") + " shop: " + ledger.balance("shop"));
        ledger.check();
        ledger.move("refund of pay_7", "provider", "shop", 2000); // nothing is deleted «refund»
        System.out.println("provider: " + ledger.balance("provider") + " lines: " + ledger.lines.size());
        ledger.check();
        ledger.lines.add(new Line("pay_8", "provider", 500)); // a bug: the second line is missing «alarm»
        ledger.check();
    }
}
`,
  go: `
package main

import "fmt"

type Line struct { payment, account string; amount int }

var lines []Line // only grows «start»

func move(payment, from, to string, amount int) { // always two lines
	lines = append(lines, Line{payment, to, +amount}, Line{payment, from, -amount})
}

func balance(account string) (total int) {
	for _, l := range lines { if l.account == account { total += l.amount } }
	return
}

func check() {
	total := 0
	for _, l := range lines { total += l.amount } «sum»
	if total == 0 { fmt.Println("books are right") } else { fmt.Println("ALARM:", total, "too much") }
}

func main() {
	move("pay_7", "shop", "provider", 2000) «pay»
	fmt.Println("provider:", balance("provider"), "shop:", balance("shop"))
	check()
	move("refund of pay_7", "provider", "shop", 2000) // nothing is deleted «refund»
	fmt.Println("provider:", balance("provider"), "lines:", len(lines))
	check()
	lines = append(lines, Line{"pay_8", "provider", 500}) // a bug: the second line is missing «alarm»
	check()
}
`,
};

export const sagaCode: CodeSource = {
  python: `
class NoShoes(Exception): pass

money = {"pay_7": "paid"}
shoes_left = 0

def keep_shoes():
    if shoes_left == 0:
        raise NoShoes  # the last pair is gone «fail»

def refund(pay_id):
    money[pay_id] = "refunded"

def ship(order, pay_id):
    undo = [lambda: refund(pay_id)]  # how to undo what is already done «start»
    try:
        keep_shoes() «reserve»
        return f"order {order}: on its way"
    except NoShoes:
        for step in reversed(undo): step()  # the last step is undone first «undo»
        return f"order {order}: cancelled" «end»

print(ship(91, "pay_7"), "| money:", money["pay_7"])
`,
  java: `
import java.util.*;

class Orders {
    static final Map<String, String> money = new HashMap<>(Map.of("pay_7", "paid"));
    static int shoesLeft = 0;

    static void keepShoes() {
        if (shoesLeft == 0) throw new IllegalStateException("no shoes left"); «fail»
        shoesLeft--;
    }

    static String ship(int order, String payId) {
        Deque<Runnable> undo = new ArrayDeque<>();
        undo.push(() -> money.put(payId, "refunded")); // how to undo what is already done «start»
        try {
            keepShoes(); «reserve»
            return "order " + order + ": on its way";
        } catch (IllegalStateException e) {
            while (!undo.isEmpty()) undo.pop().run(); // the last step is undone first «undo»
            return "order " + order + ": cancelled, " + e.getMessage(); «end»
        }
    }

    public static void main(String[] args) {
        System.out.println(ship(91, "pay_7") + " | money: " + money.get("pay_7"));
    }
}
`,
  go: `
package main

import (
	"errors"
	"fmt"
)

var money = map[string]string{"pay_7": "paid"}
var shoesLeft = 0

func keepShoes() error {
	if shoesLeft == 0 { return errors.New("no shoes left") } «fail»
	shoesLeft--
	return nil
}

func ship(order int, payID string) string {
	undo := []func(){func() { money[payID] = "refunded" }} // how to undo what is already done «start»
	err := keepShoes() «reserve»
	if err == nil {
		return fmt.Sprintf("order %d: on its way", order)
	}
	for i := len(undo) - 1; i >= 0; i-- { undo[i]() } // the last step is undone first «undo»
	return fmt.Sprintf("order %d: cancelled, %v", order, err) «end»
}

func main() {
	fmt.Println(ship(91, "pay_7"), "| money:", money["pay_7"])
}
`,
};
