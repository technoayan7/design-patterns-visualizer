import type { PatternSnippets } from "../types";

const code = {
  python: `
import uuid

keys = {}  # idempotency_keys table: key -> saved response «table»
charges = []  # what the card network actually did

def pay(key, amount):
    saved = keys.get(key)
    if saved == "in progress":
        return "409 still working, retry soon" «conflict»
    if saved:
        return saved + " (saved answer, no new charge)" «replay»
    keys[key] = "in progress"  # real DB: INSERT ... ON CONFLICT DO NOTHING «claim»
    charges.append(amount)  # charge the card, exactly once «charge»
    keys[key] = f"200 paid Rs {amount}" «save»
    return keys[key] «reply»

key = uuid.uuid4().hex[:8]  # one key per payment, made by the app «key»
pay(key, 500)  # POST /pay with header Idempotency-Key «send»
print("app: no reply after 10 s")  # the reply was lost on the way back «lost»
print(pay(key, 500))  # retry with the SAME key «retry»

keys["k-race"] = "in progress"  # request A claimed this key a moment ago
print(pay("k-race", 500))  # request B, same key, same moment
print("card charged", len(charges), "time(s)")
`,
  java: `
import java.util.*;

class PaymentApi {
    final Map<String, String> keys = new HashMap<>(); // idempotency_keys table: key -> saved response «table»
    final List<Integer> charges = new ArrayList<>(); // what the card network actually did

    String pay(String key, int amount) {
        String saved = keys.putIfAbsent(key, "in progress"); // like INSERT ... ON CONFLICT DO NOTHING «claim»
        if ("in progress".equals(saved)) return "409 still working, retry soon"; «conflict»
        if (saved != null) return saved + " (saved answer, no new charge)"; «replay»
        charges.add(amount); // charge the card, exactly once «charge»
        keys.put(key, "200 paid Rs " + amount); «save»
        return keys.get(key); «reply»
    }
}

class Main {
    public static void main(String[] args) {
        PaymentApi api = new PaymentApi();
        String key = UUID.randomUUID().toString().substring(0, 8); // one key per payment, made by the app «key»
        api.pay(key, 500); // POST /pay with header Idempotency-Key «send»
        System.out.println("app: no reply after 10 s"); // the reply was lost on the way back «lost»
        System.out.println(api.pay(key, 500)); // retry with the SAME key «retry»

        api.keys.put("k-race", "in progress"); // request A claimed this key a moment ago
        System.out.println(api.pay("k-race", 500)); // request B, same key, same moment
        System.out.println("card charged " + api.charges.size() + " time(s)");
    }
}
`,
  go: `
package main

import (
	"fmt"
	"time"
)

var keys = map[string]string{} // idempotency_keys table: key -> saved response «table»
var charges []int              // what the card network actually did

func pay(key string, amount int) string {
	saved, found := keys[key]
	if saved == "in progress" {
		return "409 still working, retry soon" «conflict»
	}
	if found {
		return saved + " (saved answer, no new charge)" «replay»
	}
	keys[key] = "in progress"         // real DB: INSERT ... ON CONFLICT DO NOTHING «claim»
	charges = append(charges, amount) // charge the card, exactly once «charge»
	keys[key] = fmt.Sprintf("200 paid Rs %d", amount) «save»
	return keys[key] «reply»
}

func main() {
	key := fmt.Sprint("pay-", time.Now().UnixNano()%1e6) // one key per payment, made by the app «key»
	pay(key, 500)                           // POST /pay with header Idempotency-Key «send»
	fmt.Println("app: no reply after 10 s") // the reply was lost on the way back «lost»
	fmt.Println(pay(key, 500))              // retry with the SAME key «retry»

	keys["k-race"] = "in progress"  // request A claimed this key a moment ago
	fmt.Println(pay("k-race", 500)) // request B, same key, same moment
	fmt.Println("card charged", len(charges), "time(s)")
}
`,
  sql: `
-- One row per payment key. The PRIMARY KEY makes each key unique.
CREATE TABLE idempotency_keys (
  key       TEXT PRIMARY KEY,                  «table»
  status    TEXT NOT NULL,                     -- 'in_progress' or 'done'
  response  TEXT,
  created_at TIMESTAMPTZ DEFAULT now()         -- delete rows after ~24 h
);

-- 1. Claim the key. Two requests at once? Only one row gets inserted.
INSERT INTO idempotency_keys (key, status) VALUES ('k-7f3a', 'in_progress')
ON CONFLICT (key) DO NOTHING;                  «claim»

-- 0 rows inserted: someone already has this key, so read their answer
SELECT status, response FROM idempotency_keys WHERE key = 'k-7f3a';   «replay»

-- 2. 1 row inserted: we own it. Charge the card (a call to the provider). «charge»

-- 3. Save the answer, so every retry gets the same one
UPDATE idempotency_keys SET status = 'done', response = '200 paid 500'
WHERE key = 'k-7f3a';                          «save»
`,
};

const anti = {
  python: `
charges = []

def pay(amount):
    charges.append(amount)  # no key: every call is a brand-new payment «charge»
    return f"200 paid Rs {amount}"

pay(500)  # the app sends POST /pay «send»
print("app: no reply after 10 s")  # the reply was lost on a flaky network «lost»
print(pay(500))  # the app retries «retry»
print(f"customer charged {len(charges)} times: Rs {sum(charges)}") «twice»
`,
  java: `
import java.util.*;

class Main {
    static List<Integer> charges = new ArrayList<>();

    static String pay(int amount) {
        charges.add(amount); // no key: every call is a brand-new payment «charge»
        return "200 paid Rs " + amount;
    }

    public static void main(String[] args) {
        pay(500); // the app sends POST /pay «send»
        System.out.println("app: no reply after 10 s"); // the reply was lost on a flaky network «lost»
        System.out.println(pay(500)); // the app retries «retry»
        int total = charges.stream().mapToInt(Integer::intValue).sum();
        System.out.println("customer charged " + charges.size() + " times: Rs " + total); «twice»
    }
}
`,
  go: `
package main

import "fmt"

var charges []int

func pay(amount int) string {
	charges = append(charges, amount) // no key: every call is a brand-new payment «charge»
	return fmt.Sprintf("200 paid Rs %d", amount)
}

func main() {
	pay(500)                                // the app sends POST /pay «send»
	fmt.Println("app: no reply after 10 s") // the reply was lost on a flaky network «lost»
	fmt.Println(pay(500))                   // the app retries «retry»
	fmt.Printf("customer charged %d times: Rs %d\\n", len(charges), charges[0]+charges[1]) «twice»
}
`,
  sql: `
-- No key: the server can't tell a retry from a new payment
INSERT INTO payments (customer, amount) VALUES ('asha', 500);   «charge»
-- the reply is lost, the app retries...
INSERT INTO payments (customer, amount) VALUES ('asha', 500);   «retry»
SELECT count(*), sum(amount) FROM payments WHERE customer = 'asha';   -- 2 | 1000 «twice»
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
