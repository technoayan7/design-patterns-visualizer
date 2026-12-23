import type { PatternSnippets } from "../types";

const code = {
  python: `
class Provider:  # the card company: remembers our payment ids
    def __init__(self): self.charged = {}
    def charge(self, pay_id, amount, lose_answer=False):
        self.charged.setdefault(pay_id, amount)  # the same id is charged only once «charge»
        if lose_answer:
            raise TimeoutError  # it was charged, but we don't hear about it «lost»
    def status(self, pay_id): return "SUCCEEDED" if pay_id in self.charged else "FAILED"

class Payments:
    def __init__(self, provider):
        self.provider, self.by_key, self.state = provider, {}, {}
        self.ledger, self.outbox = [], []

    def pay(self, key, amount, **options):
        if key in self.by_key:
            return self.by_key[key]  # second tap: give back the first payment «twice»
        pay_id = self.by_key[key] = f"pay_{len(self.by_key) + 1}"
        self.state[pay_id] = ("CREATED", amount)  # written down before any money moves «create»
        try:
            self.state[pay_id] = ("PENDING", amount)
            self.provider.charge(pay_id, amount, **options)
            self.settle(pay_id)
        except TimeoutError:
            pass  # unknown is not failed: leave it PENDING
        return pay_id

    def settle(self, pay_id):  # also run by a job for old PENDING payments
        state, amount = self.state[pay_id]
        if state == "PENDING" and self.provider.status(pay_id) == "SUCCEEDED": «ask»
            self.state[pay_id] = ("SUCCEEDED", amount)  # a real system saves these 3 in one transaction
            self.ledger += [(pay_id, "provider", amount), (pay_id, "shop", -amount)] «ledger»
            self.outbox.append(("payment succeeded", pay_id)) «outbox»

print("1M a day =", round(1_000_000 / 86_400), "per second") «size»
bank = Provider(); shop = Payments(bank)
print(shop.pay("k-91", 200_000), shop.pay("k-91", 200_000), "charges:", len(bank.charged))
late = shop.pay("k-92", 50_000, lose_answer=True)
shop.settle(late); print(late, shop.state[late], "ledger sum:", sum(line[2] for line in shop.ledger))
for event in shop.outbox: print("orders service got", event) «ship»
bank.charge("pay_3", 9_900)  # charged there, unknown here
missing = bank.charged.keys() - {line[0] for line in shop.ledger}  # the nightly check «recon»
print("refund:", missing) «repair»
`,
  go: `
package main

import "fmt"

type Provider struct{ charged map[string]int } // the card company: remembers our payment ids

func (p Provider) Charge(id string, amount int, loseAnswer bool) (answered bool) {
	if _, seen := p.charged[id]; !seen { p.charged[id] = amount } // same id: charged only once «charge»
	return !loseAnswer // it was charged, but we may not hear about it «lost»
}

type Line struct { ID, Account string; Amount int }
type Shop struct {
	bank          Provider
	byKey, state  map[string]string
	ledger        []Line
	outbox        []string
}

func (s *Shop) Pay(key string, amount int, loseAnswer bool) string {
	if id, ok := s.byKey[key]; ok { return id } // second tap: give back the first payment «twice»
	id := fmt.Sprint("pay_", len(s.byKey)+1)
	s.byKey[key], s.state[id] = id, "CREATED" // written down before any money moves «create»
	s.state[id] = "PENDING"
	if s.bank.Charge(id, amount, loseAnswer) { s.Settle(id) } // no answer: leave it PENDING
	return id
}

func (s *Shop) Settle(id string) { // also run by a job for old PENDING payments
	amount, paid := s.bank.charged[id] // ask the provider what happened «ask»
	if s.state[id] != "PENDING" || !paid { return }
	s.state[id] = "SUCCEEDED" // a real system saves these 3 in one transaction
	s.ledger = append(s.ledger, Line{id, "provider", amount}, Line{id, "shop", -amount}) «ledger»
	s.outbox = append(s.outbox, "payment succeeded: "+id) «outbox»
}

func main() {
	fmt.Printf("1M a day = %.0f per second\\n", 1_000_000/86_400.0) «size»
	s := Shop{bank: Provider{map[string]int{}}, byKey: map[string]string{}, state: map[string]string{}}
	fmt.Println(s.Pay("k-91", 200_000, false), s.Pay("k-91", 200_000, false), "charges:", len(s.bank.charged))
	late := s.Pay("k-92", 50_000, true); s.Settle(late)
	fmt.Println(late, s.state[late], "| orders service got", s.outbox) «ship»
	s.bank.Charge("pay_3", 9_900, true) // charged there, unknown here
	for id := range s.bank.charged { // the nightly check «recon»
		if s.state[id] != "SUCCEEDED" { fmt.Println("refund:", id) } «repair»
	}
}
`,
  sql: `
-- The key is unique, so a second tap can't make a second payment «create»
CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT UNIQUE NOT NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0), -- whole numbers only
  state TEXT NOT NULL CHECK (state IN ('CREATED', 'PENDING', 'SUCCEEDED', 'FAILED'))
);

-- Money lines are only added, never changed
CREATE TABLE ledger (payment_id TEXT REFERENCES payments, account TEXT, amount_paise BIGINT);
CREATE TABLE outbox (id BIGSERIAL PRIMARY KEY, event TEXT, payment_id TEXT, sent_at TIMESTAMPTZ);

BEGIN; -- state, ledger and event together, or not at all
UPDATE payments SET state = 'SUCCEEDED' WHERE id = 'pay_7' AND state = 'PENDING';
-- 0 rows changed? It was settled already: ROLLBACK and stop.
INSERT INTO ledger VALUES ('pay_7', 'provider', 200000), ('pay_7', 'shop', -200000); «ledger»
INSERT INTO outbox (event, payment_id) VALUES ('payment.succeeded', 'pay_7'); «outbox»
COMMIT;

-- Must always be empty «recon»
SELECT payment_id, sum(amount_paise) FROM ledger GROUP BY payment_id HAVING sum(amount_paise) <> 0;
`,
};

const anti = {
  python: `
charges = []  # what the card company really took
orders = {}
balance = {"shop": 10_000.0}


def pay(order, amount, crash=False):
    charges.append(amount)  # money first... «charge»
    if crash:
        raise RuntimeError("server died")  # ...and nothing was saved «crash»
    orders[order] = "paid"
    balance["shop"] = balance["shop"] + amount  # overwritten, no history «balance»


try:
    pay(91, 2000.0, crash=True)
except RuntimeError as e:
    print(e, "| orders:", orders, "| charged:", charges)

pay(91, 2000.0)  # the user tries again, and pays again «again»
print("orders:", orders, "| charged:", charges)
print("shop balance:", balance["shop"], "| card company says:", 10_000 + sum(charges))
print("and 0.1 + 0.2 =", 0.1 + 0.2)
`,
  go: `
package main

import (
	"errors"
	"fmt"
)

var charges []float64 // what the card company really took
var orders = map[int]string{}
var balance = 10_000.0

func pay(order int, amount float64, crash bool) error {
	charges = append(charges, amount) // money first... «charge»
	if crash {
		return errors.New("server died") // ...and nothing was saved «crash»
	}
	orders[order] = "paid"
	balance = balance + amount // overwritten, no history «balance»
	return nil
}

func main() {
	fmt.Println(pay(91, 2000, true), "| orders:", orders, "| charged:", charges)
	pay(91, 2000, false) // the user tries again, and pays again «again»
	fmt.Println("orders:", orders, "| charged:", charges)
	fmt.Println("shop balance:", balance, "| card company took:", charges[0]+charges[1])
}
`,
};

export default { code, anti } satisfies PatternSnippets;
