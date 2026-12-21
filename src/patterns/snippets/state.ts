import type { PatternSnippets } from "../types";

const s = {
  java: `
interface State {
    void insertCoin(VendingMachine m);
    void pressButton(VendingMachine m);
}

class Idle implements State {
    public void insertCoin(VendingMachine m) { System.out.println("Coin accepted"); m.setState(new HasCoin()); } «idle-coin»
    public void pressButton(VendingMachine m) { System.out.println("Insert a coin first"); } «idle-press»
}

class HasCoin implements State {
    public void insertCoin(VendingMachine m) { System.out.println("Already have a coin"); }
    public void pressButton(VendingMachine m) {
        m.cans--;
        System.out.println("Here is your drink"); «dispense»
        m.setState(m.cans > 0 ? new Idle() : new SoldOut()); «next»
    }
}

class SoldOut implements State {
    public void insertCoin(VendingMachine m) { System.out.println("Sold out, coin returned"); } «soldout-coin»
    public void pressButton(VendingMachine m) { System.out.println("Sold out"); }
}

class VendingMachine {
    private State state = new Idle();
    int cans;
    VendingMachine(int cans) { this.cans = cans; }
    void setState(State next) { state = next; } «set-state»
    void insertCoin() { state.insertCoin(this); } «delegate-coin»
    void pressButton() { state.pressButton(this); } «delegate-press»
}

class Main {
    public static void main(String[] args) {
        VendingMachine machine = new VendingMachine(1); «new»
        machine.pressButton();  // Insert a coin first
        machine.insertCoin();   // Coin accepted
        machine.pressButton();  // Here is your drink
        machine.insertCoin();   // Sold out, coin returned
    }
}
`,

  cpp: `
#include <iostream>
#include <memory>

struct VendingMachine;

struct State {
    virtual ~State() = default;
    virtual void insertCoin(VendingMachine& m) = 0;
    virtual void pressButton(VendingMachine& m) = 0;
};

struct VendingMachine {
    std::unique_ptr<State> state;
    int cans;
    void setState(std::unique_ptr<State> next) { state = std::move(next); } «set-state»
    void insertCoin() { state->insertCoin(*this); } «delegate-coin»
    void pressButton() { state->pressButton(*this); } «delegate-press»
};

struct SoldOut : State {
    void insertCoin(VendingMachine&) override { std::cout << "Sold out, coin returned\\n"; } «soldout-coin»
    void pressButton(VendingMachine&) override { std::cout << "Sold out\\n"; }
};
struct Idle : State {
    void insertCoin(VendingMachine& m) override;
    void pressButton(VendingMachine&) override { std::cout << "Insert a coin first\\n"; } «idle-press»
};
struct HasCoin : State {
    void insertCoin(VendingMachine&) override { std::cout << "Already have a coin\\n"; }
    void pressButton(VendingMachine& m) override {
        m.cans--;
        std::cout << "Here is your drink\\n"; «dispense»
        if (m.cans > 0) m.setState(std::make_unique<Idle>()); else m.setState(std::make_unique<SoldOut>()); «next»
    }
};
void Idle::insertCoin(VendingMachine& m) { std::cout << "Coin accepted\\n"; m.setState(std::make_unique<HasCoin>()); } «idle-coin»

int main() {
    VendingMachine machine{std::make_unique<Idle>(), 1}; «new»
    machine.pressButton();
    machine.insertCoin();
    machine.pressButton();
    machine.insertCoin();
}
`,

  go: `
package main

import "fmt"

type State interface {
	InsertCoin(m *VendingMachine)
	PressButton(m *VendingMachine)
}

type Idle struct{}
type HasCoin struct{}
type SoldOut struct{}

func (Idle) InsertCoin(m *VendingMachine)  { fmt.Println("Coin accepted"); m.SetState(HasCoin{}) } «idle-coin»
func (Idle) PressButton(m *VendingMachine) { fmt.Println("Insert a coin first") } «idle-press»

func (HasCoin) InsertCoin(m *VendingMachine) { fmt.Println("Already have a coin") }
func (HasCoin) PressButton(m *VendingMachine) {
	m.cans--
	fmt.Println("Here is your drink") «dispense»
	if m.cans > 0 { «next»
		m.SetState(Idle{})
	} else {
		m.SetState(SoldOut{})
	}
}

func (SoldOut) InsertCoin(m *VendingMachine)  { fmt.Println("Sold out, coin returned") } «soldout-coin»
func (SoldOut) PressButton(m *VendingMachine) { fmt.Println("Sold out") }

type VendingMachine struct {
	state State
	cans  int
}

func (m *VendingMachine) SetState(s State) { m.state = s } «set-state»
func (m *VendingMachine) InsertCoin()      { m.state.InsertCoin(m) } «delegate-coin»
func (m *VendingMachine) PressButton()     { m.state.PressButton(m) } «delegate-press»

func main() {
	machine := &VendingMachine{state: Idle{}, cans: 1} «new»
	machine.PressButton()
	machine.InsertCoin()
	machine.PressButton()
	machine.InsertCoin()
}
`,

  python: `
class Idle:
    def insert_coin(self, m):
        print("Coin accepted")  «idle-coin»
        m.set_state(HasCoin())

    def press_button(self, m):
        print("Insert a coin first")  «idle-press»


class HasCoin:
    def insert_coin(self, m):
        print("Already have a coin")

    def press_button(self, m):
        m.cans -= 1
        print("Here is your drink")  «dispense»
        m.set_state(Idle() if m.cans > 0 else SoldOut())  «next»


class SoldOut:
    def insert_coin(self, m):
        print("Sold out, coin returned")  «soldout-coin»

    def press_button(self, m):
        print("Sold out")


class VendingMachine:
    def __init__(self, cans):
        self.state, self.cans = Idle(), cans

    def set_state(self, state):
        self.state = state  «set-state»

    def insert_coin(self):
        self.state.insert_coin(self)  «delegate-coin»

    def press_button(self):
        self.state.press_button(self)  «delegate-press»


machine = VendingMachine(cans=1)  «new»
machine.press_button()
machine.insert_coin()
machine.press_button()
machine.insert_coin()
`,

  rust: `
// Each state handles the buttons and returns the next state.
trait State {
    fn insert_coin(&self, cans: &mut u32) -> Box<dyn State>;
    fn press_button(&self, cans: &mut u32) -> Box<dyn State>;
}

struct Idle;
struct HasCoin;
struct SoldOut;

impl State for Idle {
    fn insert_coin(&self, _: &mut u32) -> Box<dyn State> { println!("Coin accepted"); Box::new(HasCoin) } «idle-coin»
    fn press_button(&self, _: &mut u32) -> Box<dyn State> { println!("Insert a coin first"); Box::new(Idle) } «idle-press»
}

impl State for HasCoin {
    fn insert_coin(&self, _: &mut u32) -> Box<dyn State> { println!("Already have a coin"); Box::new(HasCoin) }
    fn press_button(&self, cans: &mut u32) -> Box<dyn State> {
        *cans -= 1;
        println!("Here is your drink"); «dispense»
        if *cans > 0 { Box::new(Idle) } else { Box::new(SoldOut) } «next»
    }
}

impl State for SoldOut {
    fn insert_coin(&self, _: &mut u32) -> Box<dyn State> { println!("Sold out, coin returned"); Box::new(SoldOut) } «soldout-coin»
    fn press_button(&self, _: &mut u32) -> Box<dyn State> { println!("Sold out"); Box::new(SoldOut) }
}

struct VendingMachine {
    state: Box<dyn State>,
    cans: u32,
}

impl VendingMachine {
    fn set_state(&mut self, next: Box<dyn State>) { self.state = next; } «set-state»
    fn insert_coin(&mut self) { let next = self.state.insert_coin(&mut self.cans); self.set_state(next); } «delegate-coin»
    fn press_button(&mut self) { let next = self.state.press_button(&mut self.cans); self.set_state(next); } «delegate-press»
}

fn main() {
    let mut machine = VendingMachine { state: Box::new(Idle), cans: 1 }; «new»
    machine.press_button();
    machine.insert_coin();
    machine.press_button();
    machine.insert_coin();
}
`,

  antiJava: `
class VendingMachine {
    String status = "IDLE"; «fields»
    int cans = 1;

    void insertCoin() {
        switch (status) { «coin»
            case "IDLE" -> { System.out.println("Coin accepted"); status = "HAS_COIN"; }
            case "HAS_COIN" -> System.out.println("Already have a coin");
            default -> System.out.println("Sold out, coin returned");
        }
    }

    void pressButton() {
        switch (status) { «press»
            case "HAS_COIN" -> { cans--; System.out.println("Here is your drink"); status = cans > 0 ? "IDLE" : "SOLD_OUT"; }
            case "IDLE" -> System.out.println("Insert a coin first");
            default -> System.out.println("Sold out");
        }
    }
    // A "MAINTENANCE" mode? Add a case to every switch above. «edit»
}

class Main {
    public static void main(String[] args) {
        VendingMachine m = new VendingMachine();
        m.insertCoin(); «run»
        m.pressButton();
        m.insertCoin();
    }
}
`,

  antiCpp: `
#include <iostream>
#include <string>

struct VendingMachine {
    std::string status = "IDLE"; «fields»
    int cans = 1;

    void insertCoin() {
        if (status == "IDLE") { std::cout << "Coin accepted\\n"; status = "HAS_COIN"; } «coin»
        else if (status == "HAS_COIN") std::cout << "Already have a coin\\n";
        else std::cout << "Sold out, coin returned\\n";
    }

    void pressButton() {
        if (status == "HAS_COIN") { «press»
            cans--; std::cout << "Here is your drink\\n";
            status = cans > 0 ? "IDLE" : "SOLD_OUT";
        } else if (status == "IDLE") std::cout << "Insert a coin first\\n";
        else std::cout << "Sold out\\n";
    }
    // A "MAINTENANCE" mode? Add a branch to every method above. «edit»
};

int main() {
    VendingMachine m;
    m.insertCoin(); «run»
    m.pressButton();
    m.insertCoin();
}
`,

  antiGo: `
package main

import "fmt"

type VendingMachine struct{ status string; cans int } «fields»

func (m *VendingMachine) InsertCoin() {
	switch m.status { «coin»
	case "IDLE": fmt.Println("Coin accepted"); m.status = "HAS_COIN"
	case "HAS_COIN": fmt.Println("Already have a coin")
	default: fmt.Println("Sold out, coin returned")
	}
}

func (m *VendingMachine) PressButton() {
	switch m.status { «press»
	case "HAS_COIN":
		m.cans--
		fmt.Println("Here is your drink")
		if m.status = "IDLE"; m.cans == 0 { m.status = "SOLD_OUT" }
	case "IDLE": fmt.Println("Insert a coin first")
	default: fmt.Println("Sold out")
	}
	// A "MAINTENANCE" mode? Add a case to every switch. «edit»
}

func main() {
	m := &VendingMachine{status: "IDLE", cans: 1}
	m.InsertCoin() «run»
	m.PressButton()
	m.InsertCoin()
}
`,

  antiPython: `
class VendingMachine:
    def __init__(self):
        self.status, self.cans = "IDLE", 1  «fields»

    def insert_coin(self):
        if self.status == "IDLE":  «coin»
            print("Coin accepted")
            self.status = "HAS_COIN"
        elif self.status == "HAS_COIN":
            print("Already have a coin")
        else:
            print("Sold out, coin returned")

    def press_button(self):
        if self.status == "HAS_COIN":  «press»
            self.cans -= 1
            print("Here is your drink")
            self.status = "IDLE" if self.cans > 0 else "SOLD_OUT"
        elif self.status == "IDLE":
            print("Insert a coin first")
        else:
            print("Sold out")
        # A "MAINTENANCE" mode? Add a branch to every method.  «edit»


m = VendingMachine()
m.insert_coin()  «run»
m.press_button()
m.insert_coin()
`,

  antiRust: `
struct VendingMachine {
    status: String, «fields»
    cans: u32,
}

impl VendingMachine {
    fn insert_coin(&mut self) {
        match self.status.as_str() { «coin»
            "IDLE" => { println!("Coin accepted"); self.status = "HAS_COIN".to_string(); }
            "HAS_COIN" => println!("Already have a coin"),
            _ => println!("Sold out, coin returned"),
        }
    }
    fn press_button(&mut self) {
        match self.status.as_str() { «press»
            "HAS_COIN" => { self.cans -= 1; println!("Here is your drink"); self.status = (if self.cans > 0 { "IDLE" } else { "SOLD_OUT" }).to_string(); }
            "IDLE" => println!("Insert a coin first"),
            _ => println!("Sold out"),
        }
    }
    // A "MAINTENANCE" mode? Add an arm to every match. «edit»
}

fn main() {
    let mut m = VendingMachine { status: "IDLE".to_string(), cans: 1 };
    m.insert_coin(); «run»
    m.press_button();
    m.insert_coin();
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
