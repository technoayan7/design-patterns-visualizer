import type { PatternSnippets } from "../types";

const code = {
  python: `
import os, sqlite3, tempfile

path = os.path.join(tempfile.mkdtemp(), "bank.db")
a, b = [sqlite3.connect(path, isolation_level=None, timeout=0) for _ in range(2)]  # two servers
a.execute("CREATE TABLE accounts (name TEXT PRIMARY KEY, balance INT CHECK (balance >= 0))") «check»
a.execute("INSERT INTO accounts VALUES ('Maya', 2000), ('Leo', 100)")

def change(db, name, by):
    db.execute("UPDATE accounts SET balance = balance + ? WHERE name = ?", (by, name))

def balances(db):  # you never see somebody's unfinished work «level»
    return dict(db.execute("SELECT name, balance FROM accounts ORDER BY name"))

def transfer(db, sender, receiver, amount, crash=False):
    db.execute("BEGIN IMMEDIATE") «begin»
    try:
        change(db, sender, -amount)  # still a draft «debit»
        if crash: raise RuntimeError("server died")
        change(db, receiver, amount) «credit»
        db.execute("COMMIT")  # both, at once «commit»
        return "done"
    except Exception as e:
        db.execute("ROLLBACK")  # neither «rollback»
        return f"rolled back: {e}"

print(transfer(a, "Maya", "Leo", 500, crash=True), balances(b))

a.execute("BEGIN IMMEDIATE")
change(a, "Maya", -500)
print("B sees", balances(b))
try:
    transfer(b, "Maya", "Leo", 1800)  # A has the lock, so B can't start «lock»
except sqlite3.OperationalError as e:
    print("B must wait:", e)
change(a, "Leo", 500)
a.execute("COMMIT")
print(balances(b), transfer(b, "Maya", "Leo", 1800))

for pair in [("Maya", "Leo"), ("Leo", "Maya")]:  # with row locks, always take them in one order «deadlock»
    print(pair, "locks", sorted(pair))
`,
  go: `
package main

import ("errors"; "fmt")

type DB struct { // a tiny database: rows, who locked them, and a log
	rows  map[string]int
	locks map[string]string
	log   []string
}
type Tx struct { db *DB; name string; draft map[string]int }

func (db *DB) Begin(name string) *Tx { return &Tx{db, name, map[string]int{}} } «begin»
func (db *DB) Read(who string) int { return db.rows[who] } // only finished work, no drafts «level»

func (t *Tx) Add(who string, by int) error {
	if owner := t.db.locks[who]; owner != "" && owner != t.name { return fmt.Errorf("%s waits for %s", t.name, owner) } «lock»
	t.db.locks[who] = t.name
	if t.db.rows[who]+t.draft[who]+by < 0 { return errors.New("not enough money") } «check»
	t.draft[who] += by // nobody else can see this yet
	return nil
}
func (t *Tx) Commit() {
	t.db.log = append(t.db.log, fmt.Sprint(t.draft)) // first the log, then the rows «commit»
	for who, by := range t.draft { t.db.rows[who] += by }
	t.Rollback()
}
func (t *Tx) Rollback() { // throw the draft away and unlock «rollback»
	t.draft = map[string]int{}
	for who, owner := range t.db.locks { if owner == t.name { delete(t.db.locks, who) } }
}
func main() {
	db := &DB{rows: map[string]int{"Maya": 2000, "Leo": 100}, locks: map[string]string{}}
	a, b := db.Begin("A"), db.Begin("B")
	a.Add("Maya", -500) «debit»
	fmt.Println("others see", db.Read("Maya"), "|", b.Add("Maya", -1800))
	a.Add("Leo", 500) «credit»
	a.Commit()
	fmt.Println(db.rows, "| B:", b.Add("Maya", -1800))
	b.Rollback()
	a.Add("Maya", -1); b.Add("Leo", -1) // each has one row and wants the other «deadlock»
	fmt.Println(a.Add("Leo", 1), "|", b.Add("Maya", 1))
}
`,
  sql: `
-- One unit: both changes, or none «begin»
BEGIN;
UPDATE accounts SET balance = balance - 500 WHERE name = 'Maya'; «debit»
UPDATE accounts SET balance = balance + 500 WHERE name = 'Leo'; «credit»
COMMIT; «commit»
-- Changed your mind? ROLLBACK; instead of COMMIT; «rollback»

-- The rule lives in the table, so no app can forget it «check»
ALTER TABLE accounts ADD CHECK (balance >= 0);

-- Need to look before you write? Lock the rows while you read,
-- always in the same order, so two transfers can't block each other «deadlock»
BEGIN;
SELECT name, balance FROM accounts
WHERE name IN ('Leo', 'Maya') ORDER BY name FOR UPDATE; «lock»
COMMIT;

-- No lock: write only if nobody was faster
UPDATE accounts SET balance = 1500, version = 8
WHERE name = 'Maya' AND version = 7;   -- 0 rows? Read again.

-- The strictest level. Be ready to try again «level»
BEGIN ISOLATION LEVEL SERIALIZABLE;
`,
};

const anti = {
  python: `
balance = {"Maya": 2000, "Leo": 100}


def transfer(amount, crash):
    balance["Maya"] -= amount  # saved at once «two»
    if crash:
        raise RuntimeError("server died")  # Leo gets nothing «crash»
    balance["Leo"] += amount


try:
    transfer(500, crash=True)
except RuntimeError as e:
    print(e, balance, "in the bank:", sum(balance.values()))

a = balance["Maya"]  # both servers read the same number «read»
b = balance["Maya"]
balance["Maya"] = a - 200
balance["Maya"] = b - 300  # the first change is overwritten «lost»
print("Maya has", balance["Maya"], "and should have 1000")
`,
  go: `
package main

import "fmt"

var balance = map[string]int{"Maya": 2000, "Leo": 100}

func transfer(amount int, crash bool) error {
	balance["Maya"] -= amount // saved at once «two»
	if crash {
		return fmt.Errorf("server died") // Leo gets nothing «crash»
	}
	balance["Leo"] += amount
	return nil
}

func main() {
	err := transfer(500, true)
	fmt.Println(err, balance, "in the bank:", balance["Maya"]+balance["Leo"])

	a := balance["Maya"] // both servers read the same number «read»
	b := balance["Maya"]
	balance["Maya"] = a - 200
	balance["Maya"] = b - 300 // the first change is overwritten «lost»
	fmt.Println("Maya has", balance["Maya"], "and should have 1000")
}
`,
};

export default { code, anti } satisfies PatternSnippets;
