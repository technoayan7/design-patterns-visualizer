import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

interface Door { String enter(String visitor); } «door»

class Apartment implements Door {
    public String enter(String visitor) { return visitor + " is inside. Welcome!"; } «real»
}

// Same Door, but the guard checks and logs before opening the real one.
class SecurityGuard implements Door {
    private final Apartment apartment = new Apartment();
    private final Set<String> guestList = Set.of("Riya", "Sam"); «list»
    final List<String> logbook = new ArrayList<>();

    public String enter(String visitor) {
        if (!guestList.contains(visitor)) { «check»
            logbook.add(visitor + ": turned away"); «log-deny»
            return visitor + " is not on the list. Sorry!"; «deny»
        }
        logbook.add(visitor + ": let in"); «log»
        return apartment.enter(visitor); «delegate»
    }
}

class Main {
    public static void main(String[] args) {
        SecurityGuard guard = new SecurityGuard(); «create»
        Door door = guard; // visitors just see a Door
        System.out.println(door.enter("Riya")); «friend»
        System.out.println(door.enter("Max")); «stranger»
        for (String line : guard.logbook) System.out.println("Logbook: " + line); «logbook»
    }
}
`,
  cpp: `
#include <iostream>
#include <set>
#include <string>
#include <vector>

struct Door { «door»
  virtual ~Door() = default;
  virtual std::string enter(const std::string& visitor) = 0;
};

struct Apartment : Door {
  std::string enter(const std::string& visitor) override { return visitor + " is inside. Welcome!"; } «real»
};

// Same Door, but the guard checks and logs before opening the real one.
struct SecurityGuard : Door {
  Apartment apartment;
  std::set<std::string> guestList{"Riya", "Sam"}; «list»
  std::vector<std::string> logbook;

  std::string enter(const std::string& visitor) override {
    if (!guestList.count(visitor)) { «check»
      logbook.push_back(visitor + ": turned away"); «log-deny»
      return visitor + " is not on the list. Sorry!"; «deny»
    }
    logbook.push_back(visitor + ": let in"); «log»
    return apartment.enter(visitor); «delegate»
  }
};

int main() {
  SecurityGuard guard; «create»
  Door& door = guard; // visitors just see a Door
  std::cout << door.enter("Riya") << "\\n"; «friend»
  std::cout << door.enter("Max") << "\\n"; «stranger»
  for (const auto& line : guard.logbook) std::cout << "Logbook: " << line << "\\n"; «logbook»
}
`,
  go: `
package main

import "fmt"

type Door interface{ Enter(visitor string) string } «door»

type Apartment struct{}

func (Apartment) Enter(visitor string) string { return visitor + " is inside. Welcome!" } «real»

// Same Door, but the guard checks and logs before opening the real one.
type SecurityGuard struct {
	apartment Apartment
	guestList map[string]bool «list»
	logbook   []string
}

func (g *SecurityGuard) Enter(visitor string) string {
	if !g.guestList[visitor] { «check»
		g.logbook = append(g.logbook, visitor+": turned away") «log-deny»
		return visitor + " is not on the list. Sorry!" «deny»
	}
	g.logbook = append(g.logbook, visitor+": let in") «log»
	return g.apartment.Enter(visitor) «delegate»
}

func main() {
	guard := &SecurityGuard{guestList: map[string]bool{"Riya": true, "Sam": true}} «create»
	var door Door = guard // visitors just see a Door
	fmt.Println(door.Enter("Riya")) «friend»
	fmt.Println(door.Enter("Max")) «stranger»
	for _, line := range guard.logbook {
		fmt.Println("Logbook:", line) «logbook»
	}
}
`,
  python: `
class Door:  «door»
    def enter(self, visitor: str) -> str: ...


class Apartment(Door):
    def enter(self, visitor):
        return f"{visitor} is inside. Welcome!"  «real»


# Same Door, but the guard checks and logs before opening the real one.
class SecurityGuard(Door):
    def __init__(self):
        self.apartment = Apartment()
        self.guest_list = {"Riya", "Sam"}  «list»
        self.logbook = []

    def enter(self, visitor):
        if visitor not in self.guest_list:  «check»
            self.logbook.append(f"{visitor}: turned away")  «log-deny»
            return f"{visitor} is not on the list. Sorry!"  «deny»
        self.logbook.append(f"{visitor}: let in")  «log»
        return self.apartment.enter(visitor)  «delegate»


guard = SecurityGuard()  «create»
door: Door = guard  # visitors just see a Door
print(door.enter("Riya"))  «friend»
print(door.enter("Max"))  «stranger»
for line in guard.logbook:
    print("Logbook:", line)  «logbook»
`,
  rust: `
use std::collections::HashSet;

trait Door { «door»
    fn enter(&mut self, visitor: &str) -> String;
}

struct Apartment;

impl Door for Apartment {
    fn enter(&mut self, visitor: &str) -> String { format!("{} is inside. Welcome!", visitor) } «real»
}

// Same Door, but the guard checks and logs before opening the real one.
struct SecurityGuard {
    apartment: Apartment,
    guest_list: HashSet<String>, «list»
    logbook: Vec<String>,
}

impl Door for SecurityGuard {
    fn enter(&mut self, visitor: &str) -> String {
        if !self.guest_list.contains(visitor) { «check»
            self.logbook.push(format!("{}: turned away", visitor)); «log-deny»
            return format!("{} is not on the list. Sorry!", visitor); «deny»
        }
        self.logbook.push(format!("{}: let in", visitor)); «log»
        self.apartment.enter(visitor) «delegate»
    }
}

fn main() {
    let guests = ["Riya", "Sam"].iter().map(|s| s.to_string()).collect();
    let mut guard = SecurityGuard { apartment: Apartment, guest_list: guests, logbook: vec![] }; «create»
    println!("{}", guard.enter("Riya")); «friend»
    println!("{}", guard.enter("Max")); «stranger»
    for line in &guard.logbook {
        println!("Logbook: {}", line); «logbook»
    }
}
`,
  antiJava: `
import java.util.Set;

class Apartment {
    Set<String> guestList = Set.of("Riya", "Sam"); // nobody checks this «unused-list»
    String enter(String visitor) {
        return visitor + " is inside."; // the door is wide open «open»
    }
}

class Main {
    public static void main(String[] args) {
        Apartment apartment = new Apartment();
        System.out.println(apartment.enter("Riya")); «a-friend»
        System.out.println(apartment.enter("Max")); «a-stranger»
        // Who came in today? No logbook, no idea. «no-log»
    }
}
`,
  antiCpp: `
#include <iostream>
#include <set>
#include <string>

struct Apartment {
  std::set<std::string> guestList{"Riya", "Sam"}; // nobody checks this «unused-list»
  std::string enter(const std::string& visitor) {
    return visitor + " is inside."; // the door is wide open «open»
  }
};

int main() {
  Apartment apartment;
  std::cout << apartment.enter("Riya") << "\\n"; «a-friend»
  std::cout << apartment.enter("Max") << "\\n"; «a-stranger»
  // Who came in today? No logbook, no idea. «no-log»
}
`,
  antiGo: `
package main

import "fmt"

type Apartment struct {
	guestList map[string]bool // nobody checks this «unused-list»
}

func (a Apartment) Enter(visitor string) string {
	return visitor + " is inside." // the door is wide open «open»
}

func main() {
	apartment := Apartment{guestList: map[string]bool{"Riya": true, "Sam": true}}
	fmt.Println(apartment.Enter("Riya")) «a-friend»
	fmt.Println(apartment.Enter("Max")) «a-stranger»
	// Who came in today? No logbook, no idea. «no-log»
}
`,
  antiPython: `
class Apartment:
    def __init__(self):
        self.guest_list = {"Riya", "Sam"}  # nobody checks this  «unused-list»

    def enter(self, visitor):
        return f"{visitor} is inside."  # the door is wide open  «open»


apartment = Apartment()
print(apartment.enter("Riya"))  «a-friend»
print(apartment.enter("Max"))  «a-stranger»
# Who came in today? No logbook, no idea.  «no-log»
`,
  antiRust: `
use std::collections::HashSet;

struct Apartment {
    guest_list: HashSet<String>, // nobody checks this «unused-list»
}

impl Apartment {
    fn enter(&self, visitor: &str) -> String {
        format!("{} is inside.", visitor) // the door is wide open «open»
    }
}

fn main() {
    let apartment = Apartment { guest_list: ["Riya", "Sam"].iter().map(|s| s.to_string()).collect() };
    println!("{}", apartment.enter("Riya")); «a-friend»
    println!("{}", apartment.enter("Max")); «a-stranger»
    // Who came in today? No logbook, no idea. «no-log»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
