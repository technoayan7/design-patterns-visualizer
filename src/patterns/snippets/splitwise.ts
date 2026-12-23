import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.*;

interface SplitRule { int shareOf(String person); } // a new way to split = a new class «split»
class EqualParts implements SplitRule { public int shareOf(String person) { return 1; } } «equal»
record ByNights(Map<String, Integer> nights) implements SplitRule { «nights»
    public int shareOf(String person) { return nights.getOrDefault(person, 0); }
}
record Expense(String payer, int amount, SplitRule rule) {} // a note that never changes «expense»

class Trip { «trip»
    final List<String> people;
    final Map<String, Integer> balance = new TreeMap<>(); // plus: gets money back, minus: owes
    Trip(String... names) { people = List.of(names); for (String p : names) balance.put(p, 0); }

    void add(Expense e) {
        int total = people.stream().mapToInt(e.rule()::shareOf).sum(), upTo = 0, given = 0;
        for (String p : people) {
            upTo += e.rule().shareOf(p);
            int part = e.amount() * upTo / total - given; // the parts add up to the amount «round»
            given += part;
            balance.merge(p, -part, Integer::sum); // everyone owes their part «balance»
        }
        balance.merge(e.payer(), e.amount(), Integer::sum); // plus and minus: the sum is zero «zero»
    }
    void settle() {
        var byBalance = Map.Entry.<String, Integer>comparingByValue();
        while (true) {
            var from = Collections.min(balance.entrySet(), byBalance); // biggest minus pays biggest plus «settle»
            var to = Collections.max(balance.entrySet(), byBalance);
            int pay = Math.min(-from.getValue(), to.getValue());
            if (pay == 0) return; // everyone is at zero «done»
            System.out.println(from.getKey() + " pays " + to.getKey() + " " + pay);
            from.setValue(from.getValue() + pay);
            to.setValue(to.getValue() - pay);
        }
    }
}
class Main {
    public static void main(String[] args) {
        Trip trip = new Trip("Maya", "Leo", "Zoe");
        trip.add(new Expense("Maya", 900, new EqualParts()));
        trip.add(new Expense("Leo", 600, new ByNights(Map.of("Maya", 1, "Leo", 2, "Zoe", 3)))); «second»
        System.out.println(trip.balance); trip.settle(); } }
`,
  antiJava: `
import java.util.*;

class Trip {
    List<String> people = List.of("Maya", "Leo", "Zoe");
    Map<String, Double> debts = new TreeMap<>(); // one entry for every pair «pairs»

    void add(String payer, double amount, String type) {
        for (String p : people) {
            if (p.equals(payer)) continue;
            double part = 0; // decimal numbers for money «float»
            if (type.equals("equal")) part = amount / people.size(); // edited for every new way «ifs»
            else if (type.equals("percent")) part = amount * 0.1;
            debts.merge(p + " -> " + payer, part, Double::sum);
        }
    }
}
class Main {
    public static void main(String[] args) {
        Trip trip = new Trip();
        trip.add("Maya", 900, "equal");
        trip.add("Leo", 600, "equal");
        System.out.println(trip.debts.size() + " payments: " + trip.debts); // back and forth «many»
        System.out.println("0.1 + 0.2 = " + (0.1 + 0.2));
    }
}
`,
  cpp: `
#include <algorithm>
#include <iostream>
#include <map>
#include <vector>
using namespace std;

struct SplitRule { virtual int shareOf(const string& person) const = 0; }; // new way = new class «split»
struct EqualParts : SplitRule { int shareOf(const string&) const override { return 1; } }; «equal»
struct ByNights : SplitRule { «nights»
    map<string, int> nights;
    ByNights(map<string, int> n) : nights(n) {}
    int shareOf(const string& p) const override { return nights.count(p) ? nights.at(p) : 0; }
};
struct Expense { string payer; int amount; const SplitRule& rule; }; // a note that never changes «expense»

struct Trip { «trip»
    vector<string> people;
    map<string, int> balance; // plus: gets money back, minus: owes
    void add(const Expense& e) {
        int total = 0, upTo = 0, given = 0;
        for (auto& p : people) total += e.rule.shareOf(p);
        for (auto& p : people) {
            upTo += e.rule.shareOf(p);
            int part = e.amount * upTo / total - given; // the parts add up to the amount «round»
            given += part;
            balance[p] -= part; // everyone owes their part «balance»
        }
        balance[e.payer] += e.amount; // plus and minus: the sum is zero «zero»
    }
    void settle() {
        auto less = [](auto& a, auto& b) { return a.second < b.second; };
        while (true) {
            auto [from, to] = minmax_element(balance.begin(), balance.end(), less); // biggest minus, biggest plus «settle»
            int pay = min(-from->second, to->second);
            if (pay == 0) return; // everyone is at zero «done»
            cout << from->first << " pays " << to->first << " " << pay << "\\n";
            from->second += pay; to->second -= pay; } } };
int main() {
    Trip trip{{"Maya", "Leo", "Zoe"}, {}};
    trip.add({"Maya", 900, EqualParts{}});
    trip.add({"Leo", 600, ByNights({{"Maya", 1}, {"Leo", 2}, {"Zoe", 3}})}); «second»
    trip.settle(); }
`,
  antiCpp: `
#include <iostream>
#include <map>
#include <string>
#include <vector>
using namespace std;

struct Trip {
    vector<string> people{"Maya", "Leo", "Zoe"};
    map<string, double> debts; // one entry for every pair «pairs»

    void add(string payer, double amount, string type) {
        for (auto& p : people) {
            if (p == payer) continue;
            double part = 0; // decimal numbers for money «float»
            if (type == "equal") part = amount / people.size(); // edited for every new way «ifs»
            else if (type == "percent") part = amount * 0.1;
            debts[p + " -> " + payer] += part;
        }
    }
};
int main() {
    Trip trip;
    trip.add("Maya", 900, "equal");
    trip.add("Leo", 600, "equal");
    for (auto& [pair, amount] : trip.debts) cout << pair << " " << amount << "\\n"; // back and forth «many»
    cout << "is 0.1 + 0.2 equal to 0.3? " << (0.1 + 0.2 == 0.3) << "\\n";
}
`,
  go: `
package main

import "fmt"

type SplitRule interface{ ShareOf(person string) int } // a new way to split = a new type «split»
type (EqualParts struct{}; ByNights map[string]int)
func (EqualParts) ShareOf(string) int { return 1 } «equal»
func (n ByNights) ShareOf(person string) int { return n[person] } «nights»

type Expense struct { payer string; amount int; rule SplitRule } // a note that never changes «expense»

type Trip struct { «trip»
	people  []string
	balance map[string]int // plus: gets money back, minus: owes
}
func (t *Trip) Add(e Expense) {
	total, upTo, given := 0, 0, 0
	for _, p := range t.people { total += e.rule.ShareOf(p) }
	for _, p := range t.people {
		upTo += e.rule.ShareOf(p)
		part := e.amount*upTo/total - given // the parts add up to the amount «round»
		given += part
		t.balance[p] -= part // everyone owes their part «balance»
	}
	t.balance[e.payer] += e.amount // plus and minus: the sum is zero «zero»
}
func (t *Trip) Settle() {
	for {
		from, to := t.people[0], t.people[0] // biggest minus pays biggest plus «settle»
		for _, p := range t.people {
			if t.balance[p] < t.balance[from] { from = p }
			if t.balance[p] > t.balance[to] { to = p }
		}
		pay := min(-t.balance[from], t.balance[to])
		if pay == 0 { return } // everyone is at zero «done»
		fmt.Println(from, "pays", to, pay)
		t.balance[from], t.balance[to] = t.balance[from]+pay, t.balance[to]-pay
	}
}
func main() {
	trip := &Trip{[]string{"Maya", "Leo", "Zoe"}, map[string]int{}}
	trip.Add(Expense{"Maya", 900, EqualParts{}})
	trip.Add(Expense{"Leo", 600, ByNights{"Maya": 1, "Leo": 2, "Zoe": 3}}) «second»
	trip.Settle() }
`,
  antiGo: `
package main

import "fmt"

type Trip struct {
	people []string
	debts  map[string]float64 // one entry for every pair «pairs»
}

func (t *Trip) Add(payer string, amount float64, kind string) {
	for _, p := range t.people {
		if p == payer { continue }
		part := 0.0 // decimal numbers for money «float»
		if kind == "equal" { // edited for every new way «ifs»
			part = amount / float64(len(t.people))
		} else if kind == "percent" {
			part = amount * 0.1
		}
		t.debts[p+" -> "+payer] += part
	}
}

func main() {
	trip := &Trip{[]string{"Maya", "Leo", "Zoe"}, map[string]float64{}}
	trip.Add("Maya", 900, "equal")
	trip.Add("Leo", 600, "equal")
	fmt.Println(len(trip.debts), "payments:", trip.debts) // back and forth «many»
	a, b := 0.1, 0.2
	fmt.Println("0.1 + 0.2 =", a+b)
}
`,
  python: `
from dataclasses import dataclass
from typing import Protocol

class SplitRule(Protocol):  # a new way to split = a new class «split»
    def share_of(self, person: str) -> int: ...
class EqualParts:
    def share_of(self, person): return 1 «equal»
@dataclass
class ByNights:
    nights: dict
    def share_of(self, person): return self.nights.get(person, 0) «nights»

@dataclass(frozen=True)
class Expense:  # a note that never changes «expense»
    payer: str
    amount: int
    rule: SplitRule

class Trip: «trip»
    def __init__(self, *people):
        self.balance = dict.fromkeys(people, 0)  # plus: gets money back, minus: owes

    def add(self, e):
        total, up_to, given = sum(map(e.rule.share_of, self.balance)), 0, 0
        for p in self.balance:
            up_to += e.rule.share_of(p)
            part = e.amount * up_to // total - given  # the parts add up to the amount «round»
            given += part
            self.balance[p] -= part  # everyone owes their part «balance»
        self.balance[e.payer] += e.amount
        assert sum(self.balance.values()) == 0  # always «zero»

    def settle(self):
        b = self.balance
        while any(b.values()):  # until everyone is at zero «done»
            debtor, creditor = min(b, key=b.get), max(b, key=b.get)  # biggest minus pays biggest plus «settle»
            pay = min(-b[debtor], b[creditor])
            print(debtor, "pays", creditor, pay)
            b[debtor] += pay
            b[creditor] -= pay

trip = Trip("Maya", "Leo", "Zoe")
trip.add(Expense("Maya", 900, EqualParts()))
trip.add(Expense("Leo", 600, ByNights({"Maya": 1, "Leo": 2, "Zoe": 3}))) «second»
trip.settle()
`,
  antiPython: `
from collections import defaultdict


class Trip:
    def __init__(self):
        self.people = ["Maya", "Leo", "Zoe"]
        self.debts = defaultdict(float)  # one entry for every pair «pairs»

    def add(self, payer, amount, kind):
        for p in self.people:
            if p == payer:
                continue
            part = 0.0  # decimal numbers for money «float»
            if kind == "equal":  # edited for every new way «ifs»
                part = amount / len(self.people)
            elif kind == "percent":
                part = amount * 0.1
            self.debts[f"{p} -> {payer}"] += part


trip = Trip()
trip.add("Maya", 900, "equal")
trip.add("Leo", 600, "equal")
print(len(trip.debts), "payments:", dict(trip.debts))  # back and forth «many»
print("0.1 + 0.2 =", 0.1 + 0.2)
`,
  rust: `
use std::collections::BTreeMap;

trait SplitRule { fn share_of(&self, person: &str) -> i32; } // a new way to split = a new type «split»
struct EqualParts;
struct ByNights(BTreeMap<&'static str, i32>);
impl SplitRule for EqualParts { fn share_of(&self, _: &str) -> i32 { 1 } } «equal»
impl SplitRule for ByNights { fn share_of(&self, p: &str) -> i32 { *self.0.get(p).unwrap_or(&0) } } «nights»

struct Expense<'a> { payer: &'static str, amount: i32, rule: &'a dyn SplitRule } // never changes «expense»

struct Trip { balance: BTreeMap<&'static str, i32> } // plus: gets money back, minus: owes «trip»

impl Trip {
    fn add(&mut self, e: Expense) {
        let total: i32 = self.balance.keys().map(|p| e.rule.share_of(p)).sum();
        let (mut up_to, mut given) = (0, 0);
        for (person, balance) in self.balance.iter_mut() {
            up_to += e.rule.share_of(person);
            let part = e.amount * up_to / total - given; // the parts add up to the amount «round»
            given += part;
            *balance -= part; // everyone owes their part «balance»
        }
        *self.balance.get_mut(e.payer).unwrap() += e.amount; // plus and minus: the sum is zero «zero»
    }
    fn settle(&mut self) {
        loop {
            let (from, owes) = self.balance.iter().min_by_key(|x| *x.1).map(|(p, b)| (*p, -*b)).unwrap();
            let (to, gets) = self.balance.iter().max_by_key(|x| *x.1).map(|(p, b)| (*p, *b)).unwrap();
            let pay = owes.min(gets); // biggest minus pays biggest plus «settle»
            if pay == 0 { return; } // everyone is at zero «done»
            println!("{from} pays {to} {pay}");
            *self.balance.get_mut(from).unwrap() += pay;
            *self.balance.get_mut(to).unwrap() -= pay;
        }
    }
}
fn main() {
    let mut trip = Trip { balance: BTreeMap::from([("Maya", 0), ("Leo", 0), ("Zoe", 0)]) };
    trip.add(Expense { payer: "Maya", amount: 900, rule: &EqualParts });
    let nights = ByNights(BTreeMap::from([("Maya", 1), ("Leo", 2), ("Zoe", 3)]));
    trip.add(Expense { payer: "Leo", amount: 600, rule: &nights }); «second»
    trip.settle(); }
`,
  antiRust: `
use std::collections::BTreeMap;

struct Trip {
    people: [&'static str; 3],
    debts: BTreeMap<String, f64>, // one entry for every pair «pairs»
}

impl Trip {
    fn add(&mut self, payer: &str, amount: f64, kind: &str) {
        for p in self.people {
            if p == payer { continue; }
            let part: f64 = match kind { // edited for every new way «ifs»
                "equal" => amount / 3.0, // decimal numbers for money «float»
                "percent" => amount * 0.1,
                _ => 0.0,
            };
            *self.debts.entry(format!("{p} -> {payer}")).or_insert(0.0) += part;
        }
    }
}

fn main() {
    let mut trip = Trip { people: ["Maya", "Leo", "Zoe"], debts: BTreeMap::new() };
    trip.add("Maya", 900.0, "equal");
    trip.add("Leo", 600.0, "equal");
    println!("{} payments: {:?}", trip.debts.len(), trip.debts); // back and forth «many»
    println!("0.1 + 0.2 = {}", 0.1_f64 + 0.2);
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
