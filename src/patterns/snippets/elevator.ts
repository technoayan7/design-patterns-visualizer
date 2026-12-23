import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.*;

class Elevator { // a floor, a direction and its stops «car»
    final String name; int floor, dir = 0; boolean works = true; // dir: 1 up, -1 down, 0 waiting
    final TreeSet<Integer> stops = new TreeSet<>(); // always sorted
    Elevator(String name, int floor, int stop) { this.name = name; this.floor = floor; add(stop); }

    void add(int stop) { «add»
        if (dir == 0) dir = stop > floor ? 1 : -1;
        stops.add(stop);
    }
    Integer ahead() { return dir > 0 ? stops.higher(floor) : stops.lower(floor); }
    void move() {
        if (ahead() == null) dir = -dir; // nothing left this way «turn»
        if (stops.isEmpty()) { dir = 0; return; } // wait for a call «idle»
        floor = ahead() == null ? floor : ahead();
        stops.remove(floor); // arrived: open the doors «open»
    }
    int floorsTo(int call, int way) {
        if (dir == 0 || (dir == way && (call - floor) * dir > 0)) return Math.abs(call - floor); // on the way
        int end = dir > 0 ? stops.last() : stops.first();
        return Math.abs(end - floor) + Math.abs(end - call); // finish first, then come back
    }
}
interface PickRule { Elevator pick(List<Elevator> cars, int floor, int dir); } «rule»
class FewestFloors implements PickRule {
    public Elevator pick(List<Elevator> cars, int floor, int dir) { return cars.stream()
            .filter(c -> c.works) // leave out broken cars «skip»
            .min(Comparator.comparingInt(c -> c.floorsTo(floor, dir))).orElseThrow(); } «pick»
}
record ElevatorSystem(List<Elevator> cars, PickRule rule) { // only chooses a car «system»
    Elevator call(int floor, int dir) { Elevator c = rule.pick(cars, floor, dir); c.add(floor); return c; } «call»
}
class Main {
    public static void main(String[] args) {
        var system = new ElevatorSystem(List.of(new Elevator("A", 2, 8), new Elevator("B", 7, 1)), new FewestFloors());
        Elevator car = system.call(6, 1); // floor 6, going up
        car.move();
        car.add(9); // at 6, a button inside the car «inside»
        for (car.move(); car.dir != 0; car.move()) System.out.println(car.name + " opens at " + car.floor);
    }
}
`,
  antiJava: `
import java.util.*;

class Car {
    int floor;
    boolean moving, doorsOpen; // two flags, four combinations «flags»
    Car(int floor) { this.floor = floor; }
}

class ElevatorSystem {
    List<Car> cars = List.of(new Car(2), new Car(7));
    Queue<Integer> calls = new ArrayDeque<>(List.of(8, 3, 9)); // first come, first served «queue»

    int run() {
        int travelled = 0;
        while (!calls.isEmpty()) {
            Car car = cars.get(0); // always the same car «first»
            int next = calls.remove(); // even if it drives past someone «past»
            car.moving = true;
            travelled += Math.abs(next - car.floor); car.floor = next;
            car.doorsOpen = true; // moving was never set back
        }
        return travelled;
    }
}
class Main {
    public static void main(String[] args) {
        var system = new ElevatorSystem();
        System.out.println("travelled " + system.run() + " floors, car B is still on " + system.cars.get(1).floor
            + ", open while moving: " + system.cars.get(0).doorsOpen);
    }
}
`,
  cpp: `
#include <algorithm>
#include <iostream>
#include <set>
#include <vector>
using namespace std;

struct Elevator { // a floor, a direction and its stops «car»
    char name; int floor, dir = 0; bool works = true; // dir: 1 up, -1 down, 0 waiting
    set<int> stops; // always sorted
    Elevator(char n, int f, int stop) : name(n), floor(f) { add(stop); }
    void add(int stop) { stops.insert(stop); if (dir == 0) dir = stop > floor ? 1 : -1; } «add»
    int ahead() { // the next stop this way, or -1
        for (int i = floor + dir; dir && i >= 0 && i < 99; i += dir) if (stops.count(i)) return i;
        return -1; }
    void move() {
        if (ahead() < 0) dir = -dir; // nothing left this way «turn»
        if (stops.empty()) dir = 0; // wait for a call «idle»
        if (ahead() >= 0) floor = ahead();
        stops.erase(floor); // arrived: open the doors «open»
    }
    int floorsTo(int call, int way) {
        if (dir == 0 || (dir == way && (call - floor) * dir > 0)) return abs(call - floor); // on the way
        int end = dir > 0 ? *stops.rbegin() : *stops.begin(); // finish first, then come back
        return abs(end - floor) + abs(end - call); }
};
struct PickRule { virtual Elevator* pick(vector<Elevator>& cars, int floor, int dir) = 0; }; «rule»
struct FewestFloors : PickRule {
    Elevator* pick(vector<Elevator>& cars, int floor, int dir) override {
        auto far = [&](Elevator& c) { return c.works ? c.floorsTo(floor, dir) : 999; }; // not a broken one «skip»
        return &*min_element(cars.begin(), cars.end(), [&](auto& a, auto& b) { return far(a) < far(b); }); } }; «pick»
struct ElevatorSystem { vector<Elevator> cars; PickRule& rule; // only chooses a car «system»
    Elevator& call(int floor, int dir) { auto* c = rule.pick(cars, floor, dir); c->add(floor); return *c; } }; «call»
int main() {
    FewestFloors rule;
    ElevatorSystem system{{{'A', 2, 8}, {'B', 7, 1}}, rule};
    auto& car = system.call(6, 1); // floor 6, going up
    car.move();
    car.add(9); // at 6, a button inside the car «inside»
    for (car.move(); car.dir; car.move()) cout << car.name << " opens at " << car.floor << "\\n"; }
`,
  antiCpp: `
#include <cstdlib>
#include <iostream>
#include <queue>
#include <vector>
using namespace std;

struct Car { int floor; bool moving = false, doorsOpen = false; }; // two flags, four combinations «flags»

struct ElevatorSystem {
    vector<Car> cars{{2}, {7}};
    queue<int> calls; // first come, first served «queue»

    int run() {
        int travelled = 0;
        while (!calls.empty()) {
            Car& car = cars[0]; // always the same car «first»
            int next = calls.front(); // even if it drives past someone «past»
            calls.pop(); car.moving = true;
            travelled += abs(next - car.floor);
            car.floor = next;
            car.doorsOpen = true; // moving was never set back
        }
        return travelled;
    }
};
int main() {
    ElevatorSystem system;
    for (int floor : {8, 3, 9}) system.calls.push(floor);
    cout << "travelled " << system.run() << " floors, car B is still on " << system.cars[1].floor << "\\n";
    cout << "open while moving: " << (system.cars[0].moving && system.cars[0].doorsOpen) << "\\n";
}
`,
  go: `
package main

import ("fmt"; "slices")

type Elevator struct { // a floor, a direction and its stops «car»
	name string; floor, dir int; stops []int; broken bool // dir: 1 up, -1 down, 0 waiting
}
func (e *Elevator) Add(stop int) { «add»
	if !slices.Contains(e.stops, stop) { e.stops = append(e.stops, stop); slices.Sort(e.stops) }
	if e.dir == 0 { if stop > e.floor { e.dir = 1 } else { e.dir = -1 } }
}
func (e *Elevator) ahead() (stop int, ok bool) { // the next stop this way
	for _, s := range e.stops { // sorted: going up take the first, going down the last
		if (s-e.floor)*e.dir > 0 && (!ok || e.dir < 0) { stop, ok = s, true }
	}
	return }
func (e *Elevator) Move() {
	if _, ok := e.ahead(); !ok { e.dir = -e.dir } // nothing left this way «turn»
	if len(e.stops) == 0 { e.dir = 0; return } // wait for a call «idle»
	if next, ok := e.ahead(); ok { e.floor = next }
	e.stops = slices.DeleteFunc(e.stops, func(s int) bool { return s == e.floor }) // open the doors «open»
}
func (e *Elevator) floorsTo(call, way int) int {
	if e.dir == 0 || e.dir == way && (call-e.floor)*e.dir > 0 { return abs(call - e.floor) } // on the way
	end := e.stops[0]
	if e.dir > 0 { end = e.stops[len(e.stops)-1] }
	return abs(end-e.floor) + abs(end-call) } // finish first, then come back
type PickRule func(cars []*Elevator, floor, dir int) *Elevator «rule»
func FewestFloors(cars []*Elevator, floor, dir int) (best *Elevator) {
	for _, c := range cars {
		if c.broken { continue } // leave out broken cars «skip»
		if best == nil || c.floorsTo(floor, dir) < best.floorsTo(floor, dir) { best = c } «pick»
	}
	return }
type ElevatorSystem struct { cars []*Elevator; rule PickRule } // only chooses a car «system»
func (s ElevatorSystem) Call(floor, dir int) *Elevator { c := s.rule(s.cars, floor, dir); c.Add(floor); return c } «call»
func abs(n int) int { return max(n, -n) }
func main() {
	system := ElevatorSystem{[]*Elevator{{name: "A", floor: 2, dir: 1, stops: []int{8}}, {name: "B", floor: 7, dir: -1, stops: []int{1}}}, FewestFloors}
	car := system.Call(6, 1); car.Move() // floor 6, going up
	car.Add(9) // at 6, a button inside the car «inside»
	for car.Move(); car.dir != 0; car.Move() { fmt.Println(car.name, "opens at", car.floor) } }
`,
  antiGo: `
package main

import "fmt"

type Car struct {
	floor             int
	moving, doorsOpen bool // two flags, four combinations «flags»
}

type ElevatorSystem struct {
	cars  []*Car
	calls []int // first come, first served «queue»
}

func (s *ElevatorSystem) Run() (travelled int) {
	for _, next := range s.calls { // even if it drives past someone «past»
		car := s.cars[0] // always the same car «first»
		car.moving = true
		travelled += max(next-car.floor, car.floor-next)
		car.floor = next
		car.doorsOpen = true // moving was never set back
	}
	return travelled
}

func main() {
	s := &ElevatorSystem{cars: []*Car{{floor: 2}, {floor: 7}}, calls: []int{8, 3, 9}}
	fmt.Println("travelled", s.Run(), "floors, car B is still on", s.cars[1].floor)
	fmt.Println("open while moving:", s.cars[0].moving && s.cars[0].doorsOpen)
}
`,
  python: `
class Elevator:  # a floor, a direction and its stops «car»
    def __init__(self, name, floor, stop):
        self.name, self.floor, self.works = name, floor, True
        self.dir, self.stops = 0, set()  # 1 up, -1 down, 0 waiting
        self.add(stop)

    def add(self, stop): «add»
        self.stops.add(stop)
        if self.dir == 0: self.dir = 1 if stop > self.floor else -1

    def ahead(self):  # the stops in this direction
        return [s for s in self.stops if (s - self.floor) * self.dir > 0]

    def move(self):
        if not self.ahead(): self.dir = -self.dir  # nothing left this way «turn»
        if not self.stops: self.dir = 0; return  # wait for a call «idle»
        self.floor = min(self.ahead(), key=lambda s: abs(s - self.floor), default=self.floor)
        self.stops.discard(self.floor)  # arrived: open the doors «open»

    def floors_to(self, call, way):
        if self.dir == 0 or (self.dir == way and (call - self.floor) * self.dir > 0):
            return abs(call - self.floor)  # on the way
        end = max(self.stops) if self.dir > 0 else min(self.stops)
        return abs(end - self.floor) + abs(end - call)  # finish first, then come back

def fewest_floors(cars, floor, way):  # one rule for picking a car «rule»
    working = [c for c in cars if c.works]  # leave out broken cars «skip»
    return min(working, key=lambda c: c.floors_to(floor, way)) «pick»

class ElevatorSystem:  # only chooses a car «system»
    def __init__(self, cars, rule): self.cars, self.rule = cars, rule
    def call(self, floor, way): «call»
        car = self.rule(self.cars, floor, way)
        car.add(floor)
        return car

car = ElevatorSystem([Elevator("A", 2, 8), Elevator("B", 7, 1)], fewest_floors).call(6, 1)
car.move(); print(car.name, "opens at", car.floor)
car.add(9)  # a button inside the car «inside»
while car.move() or car.dir: print(car.name, "opens at", car.floor)
`,
  antiPython: `
class Car:
    def __init__(self, floor):
        self.floor = floor
        self.moving = self.doors_open = False  # two flags, four combinations «flags»


class ElevatorSystem:
    def __init__(self):
        self.cars = [Car(2), Car(7)]
        self.calls = []  # first come, first served «queue»

    def run(self):
        travelled = 0
        for floor in self.calls:  # even if it drives past someone «past»
            car = self.cars[0]  # always the same car «first»
            car.moving = True
            travelled += abs(floor - car.floor)
            car.floor = floor
            car.doors_open = True  # moving was never set back
        return travelled


system = ElevatorSystem()
system.calls = [8, 3, 9]
print("travelled", system.run(), "floors, car B is still on", system.cars[1].floor)
print("open while moving:", system.cars[0].moving and system.cars[0].doors_open)
`,
  rust: `
use std::collections::BTreeSet;

struct Elevator { name: char, floor: i32, dir: i32, stops: BTreeSet<i32>, works: bool } // dir: 1, -1 or 0 «car»
impl Elevator {
    fn new(name: char, floor: i32, stop: i32) -> Self {
        let mut car = Elevator { name, floor, dir: 0, stops: BTreeSet::new(), works: true };
        car.add(stop); car }
    fn add(&mut self, stop: i32) { «add»
        self.stops.insert(stop);
        if self.dir == 0 { self.dir = if stop > self.floor { 1 } else { -1 }; }
    }
    fn ahead(&self) -> Option<i32> { // the next stop this way
        self.stops.iter().copied().filter(|s| (s - self.floor) * self.dir > 0).min_by_key(|s| (s - self.floor).abs())
    }
    fn go(&mut self) {
        if self.ahead().is_none() { self.dir = -self.dir; } // nothing left this way «turn»
        if self.stops.is_empty() { self.dir = 0; return; } // wait for a call «idle»
        self.floor = self.ahead().unwrap_or(self.floor);
        self.stops.remove(&self.floor); // arrived: open the doors «open»
    }
    fn floors_to(&self, call: i32, way: i32) -> i32 {
        let on_the_way = self.dir == way && (call - self.floor) * self.dir > 0;
        if self.dir == 0 || on_the_way { return (call - self.floor).abs(); }
        let end = if self.dir > 0 { *self.stops.last().unwrap() } else { *self.stops.first().unwrap() };
        (end - self.floor).abs() + (end - call).abs() // finish first, then come back
    }
}
type PickRule = fn(&mut [Elevator], i32, i32) -> &mut Elevator; «rule»
fn fewest_floors(cars: &mut [Elevator], floor: i32, way: i32) -> &mut Elevator {
    let working = cars.iter_mut().filter(|c| c.works); // leave out broken cars «skip»
    working.min_by_key(|c| c.floors_to(floor, way)).unwrap() «pick»
}
struct ElevatorSystem { cars: Vec<Elevator>, rule: PickRule } // only chooses a car «system»
impl ElevatorSystem {
    fn call(&mut self, floor: i32, way: i32) -> &mut Elevator { let c = (self.rule)(&mut self.cars, floor, way); c.add(floor); c } «call»
}
fn main() {
    let mut system = ElevatorSystem { cars: vec![Elevator::new('A', 2, 8), Elevator::new('B', 7, 1)], rule: fewest_floors };
    let car = system.call(6, 1); car.go(); println!("{} opens at {}", car.name, car.floor);
    car.add(9); car.go(); // a button inside the car «inside»
    while car.dir != 0 { println!("{} opens at {}", car.name, car.floor); car.go(); } }
`,
  antiRust: `
struct Car { floor: i32, moving: bool, doors_open: bool } // two flags, four combinations «flags»

struct ElevatorSystem {
    cars: Vec<Car>,
    calls: Vec<i32>, // first come, first served «queue»
}

impl ElevatorSystem {
    fn run(&mut self) -> i32 {
        let mut travelled = 0;
        for next in &self.calls { // even if it drives past someone «past»
            let car = &mut self.cars[0]; // always the same car «first»
            car.moving = true;
            travelled += (next - car.floor).abs();
            car.floor = *next;
            car.doors_open = true; // moving was never set back
        }
        travelled
    }
}

fn main() {
    let new_car = |floor| Car { floor, moving: false, doors_open: false };
    let mut system = ElevatorSystem { cars: vec![new_car(2), new_car(7)], calls: vec![8, 3, 9] };
    println!("travelled {} floors, car B is still on {}", system.run(), system.cars[1].floor);
    println!("open while moving: {}", system.cars[0].moving && system.cars[0].doors_open);
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
