import type { PatternSnippets } from "../types";

const s = {
  java: `
interface RoundPlug {
    String power(); «target»
}

class PhoneCharger implements RoundPlug {
    public String power() { return "Phone charging"; } «phone»
}

class UsLaptopCharger {
    String flatPinPower() { return "Laptop charging"; } «adaptee»
}

class PlugAdapter implements RoundPlug {
    private final UsLaptopCharger charger;
    PlugAdapter(UsLaptopCharger charger) { this.charger = charger; }
    public String power() { return charger.flatPinPower(); } «translate»
}

class IndianSocket {
    void plugIn(RoundPlug plug) { System.out.println(plug.power()); } «plug-in»
}

class Main {
    public static void main(String[] args) {
        IndianSocket socket = new IndianSocket();
        socket.plugIn(new PhoneCharger()); «fits»
        socket.plugIn(new PlugAdapter(new UsLaptopCharger())); «wrap»
    }
}
`,
  cpp: `
#include <iostream>
#include <string>

struct RoundPlug {
    virtual ~RoundPlug() = default;
    virtual std::string power() const = 0; «target»
};

struct PhoneCharger : RoundPlug {
    std::string power() const override { return "Phone charging"; } «phone»
};

struct UsLaptopCharger {
    std::string flatPinPower() const { return "Laptop charging"; } «adaptee»
};

struct PlugAdapter : RoundPlug {
    UsLaptopCharger charger;
    explicit PlugAdapter(UsLaptopCharger c) : charger(c) {}
    std::string power() const override { return charger.flatPinPower(); } «translate»
};

struct IndianSocket {
    void plugIn(const RoundPlug& plug) { std::cout << plug.power() << "\\n"; } «plug-in»
};

int main() {
    IndianSocket socket;
    socket.plugIn(PhoneCharger()); «fits»
    socket.plugIn(PlugAdapter(UsLaptopCharger())); «wrap»
}
`,
  go: `
package main

import "fmt"

type RoundPlug interface {
	Power() string «target»
}

type PhoneCharger struct{}

func (PhoneCharger) Power() string { return "Phone charging" } «phone»

type UsLaptopCharger struct{}

func (UsLaptopCharger) FlatPinPower() string { return "Laptop charging" } «adaptee»

type PlugAdapter struct{ Charger UsLaptopCharger }

func (a PlugAdapter) Power() string { return a.Charger.FlatPinPower() } «translate»

type IndianSocket struct{}

func (IndianSocket) PlugIn(plug RoundPlug) { fmt.Println(plug.Power()) } «plug-in»

func main() {
	socket := IndianSocket{}
	socket.PlugIn(PhoneCharger{}) «fits»
	socket.PlugIn(PlugAdapter{Charger: UsLaptopCharger{}}) «wrap»
}
`,
  python: `
class RoundPlug:
    def power(self) -> str: «target»
        raise NotImplementedError


class PhoneCharger(RoundPlug):
    def power(self):
        return "Phone charging" «phone»


class UsLaptopCharger:
    def flat_pin_power(self):
        return "Laptop charging" «adaptee»


class PlugAdapter(RoundPlug):
    def __init__(self, charger: UsLaptopCharger):
        self.charger = charger

    def power(self):
        return self.charger.flat_pin_power() «translate»


class IndianSocket:
    def plug_in(self, plug: RoundPlug):
        print(plug.power()) «plug-in»


socket = IndianSocket()
socket.plug_in(PhoneCharger()) «fits»
socket.plug_in(PlugAdapter(UsLaptopCharger())) «wrap»
`,
  rust: `
trait RoundPlug {
    fn power(&self) -> String; «target»
}

struct PhoneCharger;
impl RoundPlug for PhoneCharger {
    fn power(&self) -> String { "Phone charging".to_string() } «phone»
}

struct UsLaptopCharger;
impl UsLaptopCharger {
    fn flat_pin_power(&self) -> String { "Laptop charging".to_string() } «adaptee»
}

struct PlugAdapter {
    charger: UsLaptopCharger,
}
impl RoundPlug for PlugAdapter {
    fn power(&self) -> String { self.charger.flat_pin_power() } «translate»
}

struct IndianSocket;
impl IndianSocket {
    fn plug_in(&self, plug: &dyn RoundPlug) { println!("{}", plug.power()); } «plug-in»
}

fn main() {
    let socket = IndianSocket;
    socket.plug_in(&PhoneCharger); «fits»
    socket.plug_in(&PlugAdapter { charger: UsLaptopCharger }); «wrap»
}
`,
  antiJava: `
class PhoneCharger { String power() { return "Phone charging"; } }
class UsLaptopCharger { String flatPinPower() { return "Laptop charging"; } }
class UkKettle { String threePinPower() { return "Kettle boiling"; } }

class IndianSocket {
    void plugIn(Object device) {
        if (device instanceof PhoneCharger p) System.out.println(p.power()); «phone-case»
        else if (device instanceof UsLaptopCharger l) System.out.println(l.flatPinPower()); «special-case»
        else if (device instanceof UkKettle k) System.out.println(k.threePinPower()); «another-case»
        else System.out.println("Doesn't fit!"); «broken»
    }
}

class Main {
    public static void main(String[] args) {
        IndianSocket socket = new IndianSocket();
        socket.plugIn(new PhoneCharger());
        socket.plugIn(new UsLaptopCharger());
        socket.plugIn(new UkKettle());
        socket.plugIn("Japanese camera");
    }
}
`,
  antiCpp: `
#include <iostream>
#include <string>

struct PhoneCharger { std::string power() const { return "Phone charging"; } };
struct UsLaptopCharger { std::string flatPinPower() const { return "Laptop charging"; } };
struct UkKettle { std::string threePinPower() const { return "Kettle boiling"; } };

struct IndianSocket {
    void plugIn(const PhoneCharger& p) { std::cout << p.power() << "\\n"; } «phone-case»
    void plugIn(const UsLaptopCharger& l) { std::cout << l.flatPinPower() << "\\n"; } «special-case»
    void plugIn(const UkKettle& k) { std::cout << k.threePinPower() << "\\n"; } «another-case»
    template <typename T> void plugIn(const T&) { std::cout << "Doesn't fit!\\n"; } «broken»
};

int main() {
    IndianSocket socket;
    socket.plugIn(PhoneCharger());
    socket.plugIn(UsLaptopCharger());
    socket.plugIn(UkKettle());
    socket.plugIn(std::string("Japanese camera"));
}
`,
  antiGo: `
package main

import "fmt"

type PhoneCharger struct{}
type UsLaptopCharger struct{}
type UkKettle struct{}

func (PhoneCharger) Power() string           { return "Phone charging" }
func (UsLaptopCharger) FlatPinPower() string { return "Laptop charging" }
func (UkKettle) ThreePinPower() string       { return "Kettle boiling" }

func PlugIn(device any) {
	switch d := device.(type) {
	case PhoneCharger: «phone-case»
		fmt.Println(d.Power())
	case UsLaptopCharger: «special-case»
		fmt.Println(d.FlatPinPower())
	case UkKettle: «another-case»
		fmt.Println(d.ThreePinPower())
	default: «broken»
		fmt.Println("Doesn't fit!")
	}
}

func main() {
	PlugIn(PhoneCharger{})
	PlugIn(UsLaptopCharger{})
	PlugIn(UkKettle{})
	PlugIn("Japanese camera")
}
`,
  antiPython: `
class PhoneCharger:
    def power(self): return "Phone charging"
class UsLaptopCharger:
    def flat_pin_power(self): return "Laptop charging"
class UkKettle:
    def three_pin_power(self): return "Kettle boiling"


def plug_in(device):
    if isinstance(device, PhoneCharger): «phone-case»
        print(device.power())
    elif isinstance(device, UsLaptopCharger): «special-case»
        print(device.flat_pin_power())
    elif isinstance(device, UkKettle): «another-case»
        print(device.three_pin_power())
    else: «broken»
        print("Doesn't fit!")


for gadget in [PhoneCharger(), UsLaptopCharger(), UkKettle(), "Japanese camera"]:
    plug_in(gadget)
`,
  antiRust: `
enum Gadget {
    Phone,
    UsLaptop,
    UkKettle,
    Other(String),
}

fn plug_in(gadget: &Gadget) {
    match gadget {
        Gadget::Phone => println!("Phone charging"), «phone-case»
        Gadget::UsLaptop => println!("Laptop charging"), «special-case»
        Gadget::UkKettle => println!("Kettle boiling"), «another-case»
        Gadget::Other(name) => println!("{}: Doesn't fit!", name), «broken»
    }
}

fn main() {
    plug_in(&Gadget::Phone);
    plug_in(&Gadget::UsLaptop);
    plug_in(&Gadget::UkKettle);
    plug_in(&Gadget::Other("Japanese camera".to_string()));
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
