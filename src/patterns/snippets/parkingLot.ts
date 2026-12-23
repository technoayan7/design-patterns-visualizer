import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.*;

record Spot(int id, int size) {} // 1 small, 2 medium, 3 large «spot»
record Ticket(Spot spot, int start) {}

interface FeeRule { int fee(int hours); } // a new price = a new class «rule»
class HourlyFee implements FeeRule { public int fee(int hours) { return hours * 40; } } «hourly»
class FlatFee implements FeeRule { public int fee(int hours) { return 100; } } «flat»

class ParkingLot { // knows the spots, and nothing about prices «lot»
    private final List<Spot> free; // sorted from small to large
    private final FeeRule rule;
    ParkingLot(FeeRule rule, Spot... spots) { this.rule = rule; free = new ArrayList<>(List.of(spots)); }

    synchronized Spot take(int size) { // one gate at a time «lock»
        for (Spot s : free)
            if (s.size() >= size) { free.remove(s); return s; } // the first that fits «fits»
        return null; // no spot is big enough «full»
    }
    synchronized void giveBack(Spot s) { «free»
        free.add(s);
        free.sort(Comparator.comparingInt(Spot::size));
    }
    Ticket park(int size, int now) { «park»
        Spot s = take(size);
        return s == null ? null : new Ticket(s, now); «ticket»
    }
    int leave(Ticket t, int now) { «leave»
        int fee = rule.fee(now - t.start());
        giveBack(t.spot());
        return fee;
    }
}
class Main {
    public static void main(String[] args) {
        ParkingLot lot = new ParkingLot(new HourlyFee(), new Spot(1, 1), new Spot(2, 2), new Spot(3, 3));
        Ticket first = lot.park(2, 9), second = lot.park(2, 9); // two cars at 09:00
        System.out.println("cars in spots " + first.spot().id() + " and " + second.spot().id());
        System.out.println("a third car: " + (lot.park(2, 9) == null ? "full" : "parked"));
        System.out.println("pay " + lot.leave(first, 12) + ", next car: spot " + lot.park(2, 12).spot().id());
    }
}
`,
  antiJava: `
class ParkingLot { // spots, times and prices in one class «all»
    int freeBikes = 1, freeCars = 1, freeTrucks = 1;

    boolean look(String type) {
        if (type.equals("bike")) return freeBikes > 0; // edited for every new type «ifs»
        if (type.equals("car")) return freeCars > 0;
        return type.equals("truck") && freeTrucks > 0;
    }
    void park(String type) {
        if (type.equals("bike")) freeBikes--;
        else if (type.equals("car")) freeCars--;
        else freeTrucks--;
    }
    int leave(String type, int hours, boolean weekend) {
        if (type.equals("bike")) freeBikes++; else if (type.equals("car")) freeCars++; else freeTrucks++;
        return weekend ? 100 : type.equals("truck") ? hours * 60 : hours * 40; // hidden here «price»
    }
}
class Main {
    public static void main(String[] args) {
        ParkingLot lot = new ParkingLot();
        boolean north = lot.look("car"), south = lot.look("car"); // both see 1 free «race»
        if (north) lot.park("car");
        if (south) lot.park("car");
        System.out.println("free car spots: " + lot.freeCars);
        System.out.println("electric car: " + lot.look("electric"));
        System.out.println("pay " + lot.leave("car", 3, false));
    }
}
`,
  cpp: `
#include <algorithm>
#include <iostream>
#include <mutex>
#include <optional>
#include <vector>
using namespace std;

struct Spot { int id, size; }; // 1 small, 2 medium, 3 large «spot»
struct Ticket { Spot spot; int start; };

struct FeeRule { virtual int fee(int hours) = 0; virtual ~FeeRule() = default; }; // new price = new class «rule»
struct HourlyFee : FeeRule { int fee(int hours) override { return hours * 40; } }; «hourly»
struct FlatFee : FeeRule { int fee(int) override { return 100; } }; «flat»

class ParkingLot { // knows the spots, and nothing about prices «lot»
    FeeRule& rule; vector<Spot> spots; mutex m; // spots: free ones, small to large
    optional<Spot> take(int size) {
        lock_guard<mutex> lock(m); // one gate at a time «lock»
        for (auto it = spots.begin(); it != spots.end(); ++it)
            if (it->size >= size) { Spot s = *it; spots.erase(it); return s; } // the first that fits «fits»
        return nullopt; // no spot is big enough «full»
    }
    void giveBack(Spot s) { «free»
        lock_guard<mutex> lock(m);
        spots.push_back(s);
        sort(spots.begin(), spots.end(), [](Spot a, Spot b) { return a.size < b.size; });
    }
public:
    ParkingLot(FeeRule& r, vector<Spot> s) : rule(r), spots(s) {}
    optional<Ticket> park(int size, int now) { «park»
        auto s = take(size);
        return s ? optional<Ticket>({*s, now}) : nullopt; «ticket»
    }
    int leave(Ticket t, int now) { giveBack(t.spot); return rule.fee(now - t.start); } «leave»
};
int main() {
    HourlyFee hourly;
    ParkingLot lot(hourly, {{1, 1}, {2, 2}, {3, 3}});
    auto first = lot.park(2, 9), second = lot.park(2, 9); // two cars at 09:00
    cout << "cars in spots " << first->spot.id << " and " << second->spot.id << "\\n";
    cout << "a third car: " << (lot.park(2, 9) ? "parked" : "full") << "\\npay " << lot.leave(*first, 12) << "\\n";
}
`,
  antiCpp: `
#include <iostream>
#include <string>
using namespace std;

struct ParkingLot { // spots, times and prices in one class «all»
    int freeBikes = 1, freeCars = 1, freeTrucks = 1;

    bool look(string type) {
        if (type == "bike") return freeBikes > 0; // edited for every new type «ifs»
        if (type == "car") return freeCars > 0;
        return type == "truck" && freeTrucks > 0;
    }
    void park(string type) {
        if (type == "bike") freeBikes--; else if (type == "car") freeCars--; else freeTrucks--;
    }
    int leave(string type, int hours, bool weekend) {
        if (type == "bike") freeBikes++; else if (type == "car") freeCars++; else freeTrucks++;
        return weekend ? 100 : type == "truck" ? hours * 60 : hours * 40; // hidden here «price»
    }
};
int main() {
    ParkingLot lot;
    bool north = lot.look("car"), south = lot.look("car"); // both see 1 free «race»
    if (north) lot.park("car");
    if (south) lot.park("car");
    cout << "free car spots: " << lot.freeCars << "\\nelectric car: " << lot.look("electric") << "\\n";
    cout << "pay " << lot.leave("car", 3, false) << "\\n";
}
`,
  go: `
package main

import ("fmt"; "sort"; "sync")

type Spot struct{ id, size int } // 1 small, 2 medium, 3 large «spot»
type Ticket struct { spot Spot; start int }

type FeeRule interface{ Fee(hours int) int } // a new price = a new type «rule»
type HourlyFee struct{}
type FlatFee struct{}
func (HourlyFee) Fee(hours int) int { return hours * 40 } «hourly»
func (FlatFee) Fee(int) int { return 100 } «flat»

type ParkingLot struct { // knows the spots, and nothing about prices «lot»
	mu   sync.Mutex
	free []Spot // sorted from small to large
	rule FeeRule
}
func (l *ParkingLot) take(size int) (Spot, bool) {
	l.mu.Lock() // one gate at a time «lock»
	defer l.mu.Unlock()
	for i, s := range l.free {
		if s.size >= size { l.free = append(l.free[:i], l.free[i+1:]...); return s, true } // the first that fits «fits»
	}
	return Spot{}, false // no spot is big enough «full»
}
func (l *ParkingLot) giveBack(s Spot) { «free»
	l.mu.Lock()
	defer l.mu.Unlock()
	l.free = append(l.free, s)
	sort.Slice(l.free, func(a, b int) bool { return l.free[a].size < l.free[b].size })
}
func (l *ParkingLot) Park(size, now int) (Ticket, bool) { «park»
	s, ok := l.take(size)
	return Ticket{s, now}, ok «ticket»
}
func (l *ParkingLot) Leave(t Ticket, now int) int { l.giveBack(t.spot); return l.rule.Fee(now - t.start) } «leave»

func main() {
	lot := &ParkingLot{free: []Spot{{1, 1}, {2, 2}, {3, 3}}, rule: HourlyFee{}}
	first, _ := lot.Park(2, 9) // two cars at 09:00
	second, _ := lot.Park(2, 9)
	_, ok := lot.Park(2, 9)
	fmt.Println("cars in spots", first.spot.id, second.spot.id, "| a third car parked:", ok, "| pay", lot.Leave(first, 12))
}
`,
  antiGo: `
package main

import "fmt"

type ParkingLot struct{ bikes, cars, trucks int } // spots, times and prices in one type «all»

func (l *ParkingLot) count(kind string) *int {
	switch kind { // edited for every new type «ifs»
	case "bike": return &l.bikes
	case "car": return &l.cars
	case "truck": return &l.trucks
	}
	return new(int)
}

func (l *ParkingLot) Leave(kind string, hours int, weekend bool) int {
	*l.count(kind)++
	if weekend { return 100 } // hidden here «price»
	if kind == "truck" { return hours * 60 }
	return hours * 40
}

func main() {
	lot := &ParkingLot{1, 1, 1}
	north, south := *lot.count("car") > 0, *lot.count("car") > 0 // both see 1 free «race»
	if north { *lot.count("car")-- }
	if south { *lot.count("car")-- }
	fmt.Println("free car spots:", lot.cars)
	fmt.Println("electric car:", *lot.count("electric") > 0)
	fmt.Println("pay", lot.Leave("car", 3, false))
}
`,
  python: `
from dataclasses import dataclass
from threading import Lock
from typing import Protocol

@dataclass(frozen=True)
class Spot:  # size: 1 small, 2 medium, 3 large «spot»
    id: int
    size: int

@dataclass(frozen=True)
class Ticket:
    spot: Spot
    start: int

class FeeRule(Protocol):  # a new price = a new class «rule»
    def fee(self, hours: int) -> int: ...
class HourlyFee:
    def fee(self, hours): return hours * 40 «hourly»
class FlatFee:
    def fee(self, hours): return 100 «flat»

class ParkingLot:  # knows the spots, and nothing about prices «lot»
    def __init__(self, rule: FeeRule, spots):
        self.rule, self.free, self.lock = rule, sorted(spots, key=lambda s: s.size), Lock()

    def park(self, size, now): «park»
        with self.lock:  # one gate at a time «lock»
            spot = next((s for s in self.free if s.size >= size), None)  # the first that fits «fits»
            if spot is None:
                return None  # no spot is big enough «full»
            self.free.remove(spot)
        return Ticket(spot, now) «ticket»

    def leave(self, ticket, now): «leave»
        with self.lock:
            self.free = sorted([*self.free, ticket.spot], key=lambda s: s.size) «free»
        return self.rule.fee(now - ticket.start)

lot = ParkingLot(HourlyFee(), [Spot(1, 1), Spot(2, 2), Spot(3, 3)])
first, second = lot.park(2, 9), lot.park(2, 9)  # two cars at 09:00
print("cars in spots", first.spot.id, "and", second.spot.id, "| a third car:", lot.park(2, 9) or "full")
print("pay", lot.leave(first, 12), "| next car: spot", lot.park(2, 12).spot.id)
`,
  antiPython: `
class ParkingLot:  # spots, times and prices in one class «all»
    def __init__(self):
        self.bikes = self.cars = self.trucks = 1

    def look(self, kind):
        if kind == "bike": return self.bikes > 0  # edited for every new type «ifs»
        if kind == "car": return self.cars > 0
        return kind == "truck" and self.trucks > 0

    def change(self, kind, by):
        if kind == "bike": self.bikes += by
        elif kind == "car": self.cars += by
        else: self.trucks += by

    def leave(self, kind, hours, weekend=False):
        self.change(kind, 1)
        if weekend: return 100  # hidden here «price»
        return hours * 60 if kind == "truck" else hours * 40


lot = ParkingLot()
north, south = lot.look("car"), lot.look("car")  # both see 1 free «race»
if north: lot.change("car", -1)
if south: lot.change("car", -1)
print("free car spots:", lot.cars)
print("electric car:", lot.look("electric"))
print("pay", lot.leave("car", 3))
`,
  rust: `
use std::sync::Mutex;

#[derive(Clone, Copy)]
struct Spot { id: u32, size: u32 } // 1 small, 2 medium, 3 large «spot»
struct Ticket { spot: Spot, start: u32 }

trait FeeRule { fn fee(&self, hours: u32) -> u32; } // a new price = a new type «rule»
struct HourlyFee;
struct FlatFee;
impl FeeRule for HourlyFee { fn fee(&self, hours: u32) -> u32 { hours * 40 } } «hourly»
impl FeeRule for FlatFee { fn fee(&self, _: u32) -> u32 { 100 } } «flat»

struct ParkingLot { free: Mutex<Vec<Spot>>, rule: Box<dyn FeeRule> } // knows nothing about prices «lot»

impl ParkingLot {
    fn take(&self, size: u32) -> Option<Spot> {
        let mut free = self.free.lock().unwrap(); // one gate at a time «lock»
        let at = free.iter().position(|s| s.size >= size)?; // None: no spot is big enough «full»
        Some(free.remove(at)) // sorted, so this is the smallest that fits «fits»
    }
    fn give_back(&self, spot: Spot) { «free»
        let mut free = self.free.lock().unwrap();
        free.push(spot);
        free.sort_by_key(|s| s.size);
    }
    fn park(&self, size: u32, now: u32) -> Option<Ticket> { «park»
        self.take(size).map(|spot| Ticket { spot, start: now }) «ticket»
    }
    fn leave(&self, t: Ticket, now: u32) -> u32 { «leave»
        self.give_back(t.spot);
        self.rule.fee(now - t.start)
    }
}
fn main() {
    let spots = vec![Spot { id: 1, size: 1 }, Spot { id: 2, size: 2 }, Spot { id: 3, size: 3 }];
    let lot = ParkingLot { free: Mutex::new(spots), rule: Box::new(HourlyFee) };
    let (first, second) = (lot.park(2, 9).unwrap(), lot.park(2, 9).unwrap()); // two cars at 09:00
    println!("cars in spots {} and {}", first.spot.id, second.spot.id);
    println!("a third car: {}", if lot.park(2, 9).is_none() { "full" } else { "parked" });
    println!("pay {}, weekend price {}", lot.leave(first, 12), FlatFee.fee(3));
}
`,
  antiRust: `
struct ParkingLot { bikes: i32, cars: i32, trucks: i32 } // spots, times and prices in one type «all»

impl ParkingLot {
    fn count(&mut self, kind: &str) -> Option<&mut i32> {
        match kind { // edited for every new type «ifs»
            "bike" => Some(&mut self.bikes),
            "car" => Some(&mut self.cars),
            "truck" => Some(&mut self.trucks),
            _ => None,
        }
    }
    fn leave(&mut self, kind: &str, hours: i32, weekend: bool) -> i32 {
        if let Some(n) = self.count(kind) { *n += 1; }
        if weekend { 100 } else if kind == "truck" { hours * 60 } else { hours * 40 } // hidden here «price»
    }
}

fn main() {
    let mut lot = ParkingLot { bikes: 1, cars: 1, trucks: 1 };
    let (north, south) = (lot.cars > 0, lot.cars > 0); // both see 1 free «race»
    if north { lot.cars -= 1; }
    if south { lot.cars -= 1; }
    println!("free car spots: {}", lot.cars);
    println!("electric car: {}", lot.count("electric").is_some());
    println!("pay {}", lot.leave("car", 3, false));
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
