import type { PatternSnippets } from "../types";

const code = {
  python: `
class LockServer:  # does what Redis does, with a clock we can move
    def __init__(self):
        self.now, self.holder, self.ends, self.ticket = 0, None, 0, 32

    def acquire(self, who, seconds):  # SET key who NX PX ... «acquire»
        if self.holder and self.now < self.ends:
            return None  # somebody has it «busy»
        self.ticket += 1  # each new lock gets a higher number
        self.holder, self.ends = who, self.now + seconds  # it ends by itself «expire»
        return self.ticket

    def release(self, who):
        if self.holder == who:  # delete it only if it's still mine «release»
            self.holder = None

class Bills:
    def __init__(self):
        self.last_ticket, self.sent = 0, set()

    def send(self, who, ticket, month):
        if ticket < self.last_ticket:  # an old holder woke up «fence»
            return f"{who}: ticket {ticket} is too old, refused"
        self.last_ticket = ticket
        if month in self.sent:  # unique rule: one bill per month «unique»
            return f"{who}: {month} was already sent"
        self.sent.add(month)
        return f"{who}: bills sent with ticket {ticket}"

lock, bills = LockServer(), Bills()
a = lock.acquire("A", 30)  # both servers wake up at 02:00 «job»
print("A got ticket", a, "| B got", lock.acquire("B", 30))
lock.now += 40  # A freezes for 40 seconds, and its lock runs out
b = lock.acquire("B", 30) «takeover»
print(bills.send("B", b, "June")) «work»
print(bills.send("A", a, "June"))
lock.release("A")  # does nothing: the lock is B's now
print("still held by", lock.holder)
lock.release("B")
`,
  go: `
package main

import "fmt"

type LockServer struct { // does what Redis does, with a clock we can move
	now, ends, ticket int
	holder            string
}

func (l *LockServer) Acquire(who string, seconds int) int { // SET key who NX PX ... «acquire»
	if l.holder != "" && l.now < l.ends { return 0 } // somebody has it «busy»
	l.ticket++ // each new lock gets a higher number
	l.holder, l.ends = who, l.now+seconds // it ends by itself «expire»
	return l.ticket
}

func (l *LockServer) Release(who string) {
	if l.holder == who { l.holder = "" } // delete it only if it's still mine «release»
}

type Bills struct { lastTicket int; sent map[string]bool }

func (b *Bills) Send(who string, ticket int, month string) string {
	if ticket < b.lastTicket { // an old holder woke up «fence»
		return fmt.Sprintf("%s: ticket %d is too old, refused", who, ticket)
	}
	b.lastTicket = ticket
	if b.sent[month] { return who + ": already sent" } // unique rule: one bill per month «unique»
	b.sent[month] = true
	return fmt.Sprintf("%s: bills sent with ticket %d", who, ticket)
}

func main() {
	lock, bills := &LockServer{ticket: 32}, &Bills{sent: map[string]bool{}}
	a := lock.Acquire("A", 30) // both servers wake up at 02:00 «job»
	fmt.Println("A got ticket", a, "| B got", lock.Acquire("B", 30))
	lock.now += 40 // A freezes for 40 seconds, and its lock runs out
	b := lock.Acquire("B", 30) «takeover»
	fmt.Println(bills.Send("B", b, "June")) «work»
	fmt.Println(bills.Send("A", a, "June"))
	lock.Release("A") // does nothing: the lock is B's now
	fmt.Println("still held by", lock.holder)
	lock.Release("B")
}
`,
  java: `
import java.util.*;

class LockServer { // does what Redis does, with a clock we can move
    int now = 0, ends = 0, ticket = 32;
    String holder;

    Integer acquire(String who, int seconds) { // SET key who NX PX ... «acquire»
        if (holder != null && now < ends) return null; // somebody has it «busy»
        holder = who;
        ends = now + seconds; // it ends by itself «expire»
        return ++ticket; // each new lock gets a higher number
    }

    void release(String who) {
        if (who.equals(holder)) holder = null; // delete it only if it's still mine «release»
    }
}

class Bills {
    int lastTicket = 0;
    Set<String> sent = new HashSet<>();

    String send(String who, int ticket, String month) {
        if (ticket < lastTicket) return who + ": ticket " + ticket + " is too old, refused"; «fence»
        lastTicket = ticket;
        if (!sent.add(month)) return who + ": already sent"; // unique rule: one bill per month «unique»
        return who + ": bills sent with ticket " + ticket;
    }
}

class Main {
    public static void main(String[] args) {
        LockServer lock = new LockServer();
        Bills bills = new Bills();
        int a = lock.acquire("A", 30); // both servers wake up at 02:00 «job»
        System.out.println("A got ticket " + a + " | B got " + lock.acquire("B", 30));
        lock.now += 40; // A freezes for 40 seconds, and its lock runs out
        int b = lock.acquire("B", 30); «takeover»
        System.out.println(bills.send("B", b, "June")); «work»
        System.out.println(bills.send("A", a, "June"));
        lock.release("A"); // does nothing: the lock is B's now
        System.out.println("still held by " + lock.holder);
        lock.release("B");
    }
}
`,
  redis: `
# Take the lock: only if empty (NX), gone after 30 s (PX) «acquire»
SET lock:monthly-bills server-a-7f3 NX PX 30000
# "OK" means you have it. (nil) means somebody else does. «busy»

# A rising ticket number for the database to check «work»
INCR ticket:monthly-bills

# Still working? Ask for more time, but only if it's still yours «expire»
EVAL "if redis.call('get', KEYS[1]) == ARGV[1] then
        return redis.call('pexpire', KEYS[1], ARGV[2]) else return 0 end" 1 lock:monthly-bills server-a-7f3 30000

# Give it back, but only if it's still yours «release»
EVAL "if redis.call('get', KEYS[1]) == ARGV[1] then
        return redis.call('del', KEYS[1]) else return 0 end" 1 lock:monthly-bills server-a-7f3
`,
  sql: `
-- The database refuses old tickets «fence»
UPDATE bill_runs SET status = 'sent', last_ticket = 34
WHERE month = '2030-06' AND last_ticket < 34;
-- 0 rows changed? Someone with a newer ticket was here.

-- And it refuses doubles, whatever the servers do «unique»
CREATE UNIQUE INDEX one_bill ON bills (customer_id, month);

-- No Redis? PostgreSQL has locks too. Freed when the connection closes «acquire»
SELECT pg_try_advisory_lock(hashtext('monthly-bills'));
`,
};

const anti = {
  python: `
bills = {"sent": False, "count": 0, "locked": False}


def look():
    return bills["sent"]


servers = ["A", "B"]  # the same timer rings on both «timer»
seen = {name: look() for name in servers}  # both look before anyone acts «check»
for name in servers:
    if not seen[name]:
        bills["sent"] = True
        bills["count"] += 1  # each one sends them all «twice»
print("bills per customer:", bills["count"])

bills["locked"] = True  # next month: A sets a flag, then crashes «stuck»
for hour in range(3):
    print(f"hour {hour}: B sees locked={bills['locked']}, does nothing")
`,
  go: `
package main

import "fmt"

func main() {
	sent, count, locked := false, 0, false
	servers := []string{"A", "B"} // the same timer rings on both «timer»

	seen := map[string]bool{}
	for _, name := range servers {
		seen[name] = sent // both look before anyone acts «check»
	}
	for _, name := range servers {
		if !seen[name] {
			sent = true
			count++ // each one sends them all «twice»
		}
	}
	fmt.Println("bills per customer:", count)

	locked = true // next month: A sets a flag, then crashes «stuck»
	for hour := range 3 {
		fmt.Printf("hour %d: B sees locked=%t, does nothing\\n", hour, locked)
	}
}
`,
};

export default { code, anti } satisfies PatternSnippets;
