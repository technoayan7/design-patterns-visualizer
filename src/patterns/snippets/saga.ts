import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.*;

record Booking(String name, boolean available) {
    boolean book() {
        System.out.println("  " + (available ? "booked " : "FAILED ") + name);
        return available;
    }
    void cancel() { System.out.println("  cancelled " + name); }
}

class TripPlanner {
    String plan(List<Booking> trip) {
        Deque<Booking> done = new ArrayDeque<>();
        for (Booking b : trip) {
            if (!b.book()) { «book»
                while (!done.isEmpty()) // undo in reverse order «undo»
                    done.pop().cancel(); «cancel»
                return "trip cancelled, nothing left half-booked"; «rolled-back»
            }
            done.push(b); «remember»
        }
        return "trip booked!"; «success»
    }
}

class Main {
    public static void main(String[] args) {
        var trip = List.of(new Booking("flight", true), new Booking("hotel", true), new Booking("cab", false)); «trip»
        System.out.println(new TripPlanner().plan(trip)); «plan»
    }
}
`,
  cpp: `
#include <iostream>
#include <string>
#include <vector>
using namespace std;

struct Booking {
    string name;
    bool available;
    bool book() const {
        cout << "  " << (available ? "booked " : "FAILED ") << name << endl;
        return available;
    }
    void cancel() const { cout << "  cancelled " << name << endl; }
};

struct TripPlanner {
    string plan(const vector<Booking>& trip) {
        vector<Booking> done;
        for (const Booking& b : trip) {
            if (!b.book()) { «book»
                for (auto it = done.rbegin(); it != done.rend(); ++it) // undo in reverse order «undo»
                    it->cancel(); «cancel»
                return "trip cancelled, nothing left half-booked"; «rolled-back»
            }
            done.push_back(b); «remember»
        }
        return "trip booked!"; «success»
    }
};

int main() {
    vector<Booking> trip = {{"flight", true}, {"hotel", true}, {"cab", false}}; «trip»
    cout << TripPlanner().plan(trip) << endl; «plan»
}
`,
  go: `
package main

import "fmt"

type Booking struct {
	name      string
	available bool
}

func (b Booking) Book() bool {
	if b.available {
		fmt.Println("  booked", b.name)
	} else {
		fmt.Println("  FAILED", b.name)
	}
	return b.available
}

func (b Booking) Cancel() { fmt.Println("  cancelled", b.name) }

func plan(trip []Booking) string {
	done := []Booking{}
	for _, b := range trip {
		if !b.Book() { «book»
			for i := len(done) - 1; i >= 0; i-- { // undo in reverse order «undo»
				done[i].Cancel() «cancel»
			}
			return "trip cancelled, nothing left half-booked" «rolled-back»
		}
		done = append(done, b) «remember»
	}
	return "trip booked!" «success»
}

func main() {
	trip := []Booking{{"flight", true}, {"hotel", true}, {"cab", false}} «trip»
	fmt.Println(plan(trip)) «plan»
}
`,
  python: `
class Booking:
    def __init__(self, name, available=True):
        self.name, self.available = name, available

    def book(self):
        print(f"  {'booked' if self.available else 'FAILED'} {self.name}")
        return self.available

    def cancel(self):
        print(f"  cancelled {self.name}")


class TripPlanner:
    def plan(self, trip):
        done = []
        for b in trip:
            if not b.book():  «book»
                for d in reversed(done):  # undo in reverse order  «undo»
                    d.cancel()  «cancel»
                return "trip cancelled, nothing left half-booked"  «rolled-back»
            done.append(b)  «remember»
        return "trip booked!"  «success»


trip = [Booking("flight"), Booking("hotel"), Booking("cab", available=False)]  «trip»
print(TripPlanner().plan(trip))  «plan»
`,
  rust: `
struct Booking {
    name: String,
    available: bool,
}

impl Booking {
    fn new(name: &str, available: bool) -> Booking {
        Booking { name: name.to_string(), available }
    }
    fn book(&self) -> bool {
        println!("  {} {}", if self.available { "booked" } else { "FAILED" }, self.name);
        self.available
    }
    fn cancel(&self) {
        println!("  cancelled {}", self.name);
    }
}

fn plan(trip: Vec<Booking>) -> String {
    let mut done: Vec<Booking> = Vec::new();
    for b in trip {
        if !b.book() { «book»
            for d in done.iter().rev() { // undo in reverse order «undo»
                d.cancel(); «cancel»
            }
            return "trip cancelled, nothing left half-booked".to_string(); «rolled-back»
        }
        done.push(b); «remember»
    }
    "trip booked!".to_string() «success»
}

fn main() {
    let trip = vec![Booking::new("flight", true), Booking::new("hotel", true), Booking::new("cab", false)]; «trip»
    println!("{}", plan(trip)); «plan»
}
`,
  antiJava: `
record Booking(String name, boolean available) {
    boolean book() {
        System.out.println("  " + (available ? "booked " : "FAILED ") + name);
        return available;
    }
}

class Main {
    public static void main(String[] args) {
        Booking flight = new Booking("flight", true);
        Booking hotel = new Booking("hotel", true);
        Booking cab = new Booking("cab", false);
        flight.book(); «flight»
        hotel.book(); «hotel»
        if (!cab.book()) «cab»
            System.out.println("no cab... but flight and hotel are still booked and paid for"); «stuck»
    }
}
`,
  antiCpp: `
#include <iostream>
#include <string>
using namespace std;

struct Booking {
    string name;
    bool available;
    bool book() const {
        cout << "  " << (available ? "booked " : "FAILED ") << name << endl;
        return available;
    }
};

int main() {
    Booking flight{"flight", true}, hotel{"hotel", true}, cab{"cab", false};
    flight.book(); «flight»
    hotel.book(); «hotel»
    if (!cab.book()) «cab»
        cout << "no cab... but flight and hotel are still booked and paid for" << endl; «stuck»
}
`,
  antiGo: `
package main

import "fmt"

type Booking struct {
	name      string
	available bool
}

func (b Booking) Book() bool {
	if b.available {
		fmt.Println("  booked", b.name)
	} else {
		fmt.Println("  FAILED", b.name)
	}
	return b.available
}

func main() {
	flight, hotel, cab := Booking{"flight", true}, Booking{"hotel", true}, Booking{"cab", false}
	flight.Book() «flight»
	hotel.Book() «hotel»
	if !cab.Book() { «cab»
		fmt.Println("no cab... but flight and hotel are still booked and paid for") «stuck»
	}
}
`,
  antiPython: `
class Booking:
    def __init__(self, name, available=True):
        self.name, self.available = name, available

    def book(self):
        print(f"  {'booked' if self.available else 'FAILED'} {self.name}")
        return self.available


flight, hotel, cab = Booking("flight"), Booking("hotel"), Booking("cab", available=False)
flight.book()  «flight»
hotel.book()  «hotel»
if not cab.book():  «cab»
    print("no cab... but flight and hotel are still booked and paid for")  «stuck»
`,
  antiRust: `
struct Booking {
    name: String,
    available: bool,
}

impl Booking {
    fn book(&self) -> bool {
        println!("  {} {}", if self.available { "booked" } else { "FAILED" }, self.name);
        self.available
    }
}

fn main() {
    let flight = Booking { name: "flight".to_string(), available: true };
    let hotel = Booking { name: "hotel".to_string(), available: true };
    let cab = Booking { name: "cab".to_string(), available: false };
    flight.book(); «flight»
    hotel.book(); «hotel»
    if !cab.book() { «cab»
        println!("no cab... but flight and hotel are still booked and paid for"); «stuck»
    }
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
