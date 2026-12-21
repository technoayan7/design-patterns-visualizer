import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.ArrayList;
import java.util.List;

class Chef {
    void cook(String dish) { System.out.println("Chef cooks " + dish); } «cook»
}

interface Command { void execute(); }

record OrderSlip(Chef chef, String dish) implements Command { «slip»
    public void execute() { chef.cook(dish); }
}

class Waiter {
    private final List<Command> slips = new ArrayList<>();
    void takeOrder(Command slip) { slips.add(slip); } «take»
    void cancelLast() { slips.remove(slips.size() - 1); } «cancel»
    void sendToKitchen() {
        for (Command slip : slips) slip.execute(); «kitchen»
        slips.clear(); «send»
    }
}

class Main {
    public static void main(String[] args) {
        Chef chef = new Chef(); «new»
        Waiter waiter = new Waiter();
        waiter.takeOrder(new OrderSlip(chef, "Pizza")); «order»
        waiter.takeOrder(new OrderSlip(chef, "Pasta"));
        waiter.takeOrder(new OrderSlip(chef, "Dosa"));
        // the guest changed their mind about the Dosa
        waiter.cancelLast(); «undo»
        waiter.sendToKitchen();
    }
}
`,
  cpp: `
#include <iostream>
#include <memory>
#include <string>
#include <vector>
using namespace std;

struct Chef {
    void cook(const string& dish) { cout << "Chef cooks " << dish << "\\n"; } «cook»
};

struct Command { virtual ~Command() = default; virtual void execute() = 0; };

struct OrderSlip : Command { «slip»
    Chef& chef; string dish;
    OrderSlip(Chef& c, string d) : chef(c), dish(move(d)) {}
    void execute() override { chef.cook(dish); }
};

struct Waiter {
    vector<unique_ptr<Command>> slips;
    void takeOrder(unique_ptr<Command> slip) { slips.push_back(move(slip)); } «take»
    void cancelLast() { slips.pop_back(); } «cancel»
    void sendToKitchen() {
        for (auto& slip : slips) slip->execute(); «kitchen»
        slips.clear(); «send»
    }
};

int main() {
    Chef chef; «new»
    Waiter waiter;
    waiter.takeOrder(make_unique<OrderSlip>(chef, "Pizza")); «order»
    waiter.takeOrder(make_unique<OrderSlip>(chef, "Pasta"));
    waiter.takeOrder(make_unique<OrderSlip>(chef, "Dosa"));
    // the guest changed their mind about the Dosa
    waiter.cancelLast(); «undo»
    waiter.sendToKitchen();
}
`,
  go: `
package main

import "fmt"

type Chef struct{}

func (c *Chef) Cook(dish string) { fmt.Println("Chef cooks", dish) } «cook»

type Command interface{ Execute() }

type OrderSlip struct { «slip»
	chef *Chef
	dish string
}

func (o OrderSlip) Execute() { o.chef.Cook(o.dish) }

type Waiter struct{ slips []Command }

func (w *Waiter) TakeOrder(slip Command) { w.slips = append(w.slips, slip) } «take»
func (w *Waiter) CancelLast()            { w.slips = w.slips[:len(w.slips)-1] } «cancel»
func (w *Waiter) SendToKitchen() {
	for _, slip := range w.slips { «kitchen»
		slip.Execute()
	}
	w.slips = nil «send»
}

func main() {
	chef := &Chef{} «new»
	waiter := &Waiter{}
	waiter.TakeOrder(OrderSlip{chef, "Pizza"}) «order»
	waiter.TakeOrder(OrderSlip{chef, "Pasta"})
	waiter.TakeOrder(OrderSlip{chef, "Dosa"})
	// the guest changed their mind about the Dosa
	waiter.CancelLast() «undo»
	waiter.SendToKitchen()
}
`,
  python: `
class Chef:
    def cook(self, dish):
        print("Chef cooks", dish) «cook»


class OrderSlip:  # the command «slip»
    def __init__(self, chef, dish):
        self.chef, self.dish = chef, dish

    def execute(self):
        self.chef.cook(self.dish)


class Waiter:
    def __init__(self):
        self.slips = []

    def take_order(self, slip):
        self.slips.append(slip) «take»

    def cancel_last(self):
        self.slips.pop() «cancel»

    def send_to_kitchen(self):
        for slip in self.slips: «kitchen»
            slip.execute()
        self.slips.clear() «send»


chef = Chef() «new»
waiter = Waiter()
waiter.take_order(OrderSlip(chef, "Pizza")) «order»
waiter.take_order(OrderSlip(chef, "Pasta"))
waiter.take_order(OrderSlip(chef, "Dosa"))
# the guest changed their mind about the Dosa
waiter.cancel_last() «undo»
waiter.send_to_kitchen()
`,
  rust: `
#[derive(Clone, Copy)]
struct Chef;

impl Chef {
    fn cook(&self, dish: &str) { println!("Chef cooks {}", dish); } «cook»
}

trait Command { fn execute(&self); }

struct OrderSlip { chef: Chef, dish: String } «slip»

impl Command for OrderSlip {
    fn execute(&self) { self.chef.cook(&self.dish); }
}

struct Waiter { slips: Vec<Box<dyn Command>> }

impl Waiter {
    fn take_order(&mut self, slip: Box<dyn Command>) { self.slips.push(slip); } «take»
    fn cancel_last(&mut self) { self.slips.pop(); } «cancel»
    fn send_to_kitchen(&mut self) {
        for slip in &self.slips { slip.execute(); } «kitchen»
        self.slips.clear(); «send»
    }
}

fn main() {
    let chef = Chef; «new»
    let mut waiter = Waiter { slips: Vec::new() };
    waiter.take_order(Box::new(OrderSlip { chef, dish: "Pizza".into() })); «order»
    waiter.take_order(Box::new(OrderSlip { chef, dish: "Pasta".into() }));
    waiter.take_order(Box::new(OrderSlip { chef, dish: "Dosa".into() }));
    // the guest changed their mind about the Dosa
    waiter.cancel_last(); «undo»
    waiter.send_to_kitchen();
}
`,

  antiJava: `
class Chef {
    void cook(String dish) { System.out.println("Chef cooks " + dish); }
}

class Waiter {
    private final Chef chef = new Chef(); «hard»
    void takeOrder(String dish) { chef.cook(dish); } «shout»
}

class Main {
    public static void main(String[] args) {
        Waiter waiter = new Waiter();
        waiter.takeOrder("Pizza"); «order»
        waiter.takeOrder("Pasta");
        // Guest: "Cancel the Pasta!" -- there is no slip to remove.
        System.out.println("Too late: Pasta is already cooking"); «broken»
    }
}
`,
  antiCpp: `
#include <iostream>
#include <string>
using namespace std;

struct Chef {
    void cook(const string& dish) { cout << "Chef cooks " << dish << "\\n"; }
};

struct Waiter {
    Chef chef; «hard»
    void takeOrder(const string& dish) { chef.cook(dish); } «shout»
};

int main() {
    Waiter waiter;
    waiter.takeOrder("Pizza"); «order»
    waiter.takeOrder("Pasta");
    // Guest: "Cancel the Pasta!" -- there is no slip to remove.
    cout << "Too late: Pasta is already cooking\\n"; «broken»
}
`,
  antiGo: `
package main

import "fmt"

type Chef struct{}

func (c *Chef) Cook(dish string) { fmt.Println("Chef cooks", dish) }

type Waiter struct{ chef Chef } «hard»

func (w *Waiter) TakeOrder(dish string) { w.chef.Cook(dish) } «shout»

func main() {
	waiter := &Waiter{}
	waiter.TakeOrder("Pizza") «order»
	waiter.TakeOrder("Pasta")
	// Guest: "Cancel the Pasta!" -- there is no slip to remove.
	fmt.Println("Too late: Pasta is already cooking") «broken»
}
`,
  antiPython: `
class Chef:
    def cook(self, dish):
        print("Chef cooks", dish)


class Waiter:
    def __init__(self):
        self.chef = Chef() «hard»

    def take_order(self, dish):
        self.chef.cook(dish) «shout»


waiter = Waiter()
waiter.take_order("Pizza") «order»
waiter.take_order("Pasta")
# Guest: "Cancel the Pasta!" -- there is no slip to remove.
print("Too late: Pasta is already cooking") «broken»
`,
  antiRust: `
struct Chef;

impl Chef {
    fn cook(&self, dish: &str) { println!("Chef cooks {}", dish); }
}

struct Waiter { chef: Chef } «hard»

impl Waiter {
    fn take_order(&self, dish: &str) { self.chef.cook(dish); } «shout»
}

fn main() {
    let waiter = Waiter { chef: Chef };
    waiter.take_order("Pizza"); «order»
    waiter.take_order("Pasta");
    // Guest: "Cancel the Pasta!" -- there is no slip to remove.
    println!("Too late: Pasta is already cooking"); «broken»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
