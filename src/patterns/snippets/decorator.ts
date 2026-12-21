import type { PatternSnippets } from "../types";

const s = {
  java: `
interface Drink {
    String name();
    int cost();
}

class Coffee implements Drink {
    public String name() { return "Coffee"; }
    public int cost() { return 100; } «base»
}

abstract class AddOn implements Drink {
    protected final Drink inner;
    AddOn(Drink inner) { this.inner = inner; }
}

class Milk extends AddOn {
    Milk(Drink d) { super(d); }
    public String name() { return inner.name() + " + Milk"; }
    public int cost() { return inner.cost() + 20; } «milk»
}

class Sugar extends AddOn {
    Sugar(Drink d) { super(d); }
    public String name() { return inner.name() + " + Sugar"; }
    public int cost() { return inner.cost() + 5; } «sugar»
}

class WhippedCream extends AddOn {
    WhippedCream(Drink d) { super(d); }
    public String name() { return inner.name() + " + Whipped cream"; }
    public int cost() { return inner.cost() + 30; } «cream»
}

class Main {
    public static void main(String[] args) {
        Drink order = new WhippedCream(new Sugar(new Milk(new Coffee()))); «compose»
        int total = order.cost(); «ask»
        System.out.println(order.name() + " = ₹" + total); «print»
    }
}
`,
  cpp: `
#include <iostream>
#include <memory>
#include <string>

struct Drink {
    virtual ~Drink() = default;
    virtual std::string name() const = 0;
    virtual int cost() const = 0;
};

struct Coffee : Drink {
    std::string name() const override { return "Coffee"; }
    int cost() const override { return 100; } «base»
};

struct AddOn : Drink {
    std::unique_ptr<Drink> inner;
    explicit AddOn(std::unique_ptr<Drink> d) : inner(std::move(d)) {}
};

struct Milk : AddOn {
    using AddOn::AddOn;
    std::string name() const override { return inner->name() + " + Milk"; }
    int cost() const override { return inner->cost() + 20; } «milk»
};

struct Sugar : AddOn {
    using AddOn::AddOn;
    std::string name() const override { return inner->name() + " + Sugar"; }
    int cost() const override { return inner->cost() + 5; } «sugar»
};

struct WhippedCream : AddOn {
    using AddOn::AddOn;
    std::string name() const override { return inner->name() + " + Whipped cream"; }
    int cost() const override { return inner->cost() + 30; } «cream»
};

int main() {
    std::unique_ptr<Drink> order = std::make_unique<Coffee>(); «compose»
    order = std::make_unique<Milk>(std::move(order));
    order = std::make_unique<Sugar>(std::move(order));
    order = std::make_unique<WhippedCream>(std::move(order));
    int total = order->cost(); «ask»
    std::cout << order->name() << " = ₹" << total << "\\n"; «print»
}
`,
  go: `
package main

import "fmt"

type Drink interface {
	Name() string
	Cost() int
}

type Coffee struct{}

func (Coffee) Name() string { return "Coffee" }
func (Coffee) Cost() int    { return 100 } «base»

type Milk struct{ Inner Drink }

func (m Milk) Name() string { return m.Inner.Name() + " + Milk" }
func (m Milk) Cost() int    { return m.Inner.Cost() + 20 } «milk»

type Sugar struct{ Inner Drink }

func (s Sugar) Name() string { return s.Inner.Name() + " + Sugar" }
func (s Sugar) Cost() int    { return s.Inner.Cost() + 5 } «sugar»

type WhippedCream struct{ Inner Drink }

func (w WhippedCream) Name() string { return w.Inner.Name() + " + Whipped cream" }
func (w WhippedCream) Cost() int    { return w.Inner.Cost() + 30 } «cream»

func main() {
	var order Drink = WhippedCream{Sugar{Milk{Coffee{}}}} «compose»
	total := order.Cost() «ask»
	fmt.Printf("%s = ₹%d\\n", order.Name(), total) «print»
}
`,
  python: `
class Coffee:
    def name(self):
        return "Coffee"

    def cost(self):
        return 100 «base»


class AddOn:
    def __init__(self, inner):
        self.inner = inner


class Milk(AddOn):
    def name(self):
        return self.inner.name() + " + Milk"

    def cost(self):
        return self.inner.cost() + 20 «milk»


class Sugar(AddOn):
    def name(self):
        return self.inner.name() + " + Sugar"

    def cost(self):
        return self.inner.cost() + 5 «sugar»


class WhippedCream(AddOn):
    def name(self):
        return self.inner.name() + " + Whipped cream"

    def cost(self):
        return self.inner.cost() + 30 «cream»


order = WhippedCream(Sugar(Milk(Coffee()))) «compose»
total = order.cost() «ask»
print(f"{order.name()} = ₹{total}") «print»
`,
  rust: `
trait Drink {
    fn name(&self) -> String;
    fn cost(&self) -> u32;
}

struct Coffee;
impl Drink for Coffee {
    fn name(&self) -> String { "Coffee".to_string() }
    fn cost(&self) -> u32 { 100 } «base»
}

struct Milk(Box<dyn Drink>);
impl Drink for Milk {
    fn name(&self) -> String { self.0.name() + " + Milk" }
    fn cost(&self) -> u32 { self.0.cost() + 20 } «milk»
}

struct Sugar(Box<dyn Drink>);
impl Drink for Sugar {
    fn name(&self) -> String { self.0.name() + " + Sugar" }
    fn cost(&self) -> u32 { self.0.cost() + 5 } «sugar»
}

struct WhippedCream(Box<dyn Drink>);
impl Drink for WhippedCream {
    fn name(&self) -> String { self.0.name() + " + Whipped cream" }
    fn cost(&self) -> u32 { self.0.cost() + 30 } «cream»
}

fn main() {
    let order = WhippedCream(Box::new(Sugar(Box::new(Milk(Box::new(Coffee)))))); «compose»
    let total = order.cost(); «ask»
    println!("{} = ₹{}", order.name(), total); «print»
}
`,
  antiJava: `
class Coffee { int cost() { return 100; } } «explode»
class CoffeeWithMilk extends Coffee { int cost() { return 100 + 20; } }
class CoffeeWithSugar extends Coffee { int cost() { return 100 + 5; } }
class CoffeeWithMilkAndSugar extends Coffee { int cost() { return 100 + 20 + 5; } } «price-change»
class CoffeeWithEverything extends Coffee { int cost() { return 100 + 20 + 5 + 30; } }
// Caramel? Write 8 more classes... «new-topping»

class Main {
    public static void main(String[] args) {
        Coffee order = new CoffeeWithMilkAndSugar(); «pick»
        System.out.println("Milk and sugar = ₹" + order.cost());
        System.out.println("Everything = ₹" + new CoffeeWithEverything().cost());
    }
}
`,
  antiCpp: `
#include <iostream>

struct Coffee { virtual ~Coffee() = default; virtual int cost() const { return 100; } }; «explode»
struct CoffeeWithMilk : Coffee { int cost() const override { return 100 + 20; } };
struct CoffeeWithSugar : Coffee { int cost() const override { return 100 + 5; } };
struct CoffeeWithMilkAndSugar : Coffee { int cost() const override { return 100 + 20 + 5; } }; «price-change»
struct CoffeeWithEverything : Coffee { int cost() const override { return 100 + 20 + 5 + 30; } };
// Caramel? Write 8 more classes... «new-topping»

int main() {
    CoffeeWithMilkAndSugar order; «pick»
    std::cout << "Milk and sugar = ₹" << order.cost() << "\\n";
    std::cout << "Everything = ₹" << CoffeeWithEverything().cost() << "\\n";
}
`,
  antiGo: `
package main

import "fmt"

type Coffee struct{} «explode»
type CoffeeWithMilk struct{}
type CoffeeWithSugar struct{}
type CoffeeWithMilkAndSugar struct{}
type CoffeeWithEverything struct{}

func (Coffee) Cost() int                 { return 100 }
func (CoffeeWithMilk) Cost() int         { return 100 + 20 }
func (CoffeeWithSugar) Cost() int        { return 100 + 5 }
func (CoffeeWithMilkAndSugar) Cost() int { return 100 + 20 + 5 } «price-change»
func (CoffeeWithEverything) Cost() int   { return 100 + 20 + 5 + 30 }

// Caramel? Write 8 more types... «new-topping»

func main() {
	order := CoffeeWithMilkAndSugar{} «pick»
	fmt.Printf("Milk and sugar = ₹%d\\n", order.Cost())
	fmt.Printf("Everything = ₹%d\\n", CoffeeWithEverything{}.Cost())
}
`,
  antiPython: `
class Coffee:  «explode»
    def cost(self): return 100
class CoffeeWithMilk(Coffee):
    def cost(self): return 100 + 20
class CoffeeWithSugar(Coffee):
    def cost(self): return 100 + 5
class CoffeeWithMilkAndSugar(Coffee):
    def cost(self): return 100 + 20 + 5 «price-change»
class CoffeeWithEverything(Coffee):
    def cost(self): return 100 + 20 + 5 + 30
# Caramel? Write 8 more classes... «new-topping»


order = CoffeeWithMilkAndSugar() «pick»
print(f"Milk and sugar = ₹{order.cost()}")
print(f"Everything = ₹{CoffeeWithEverything().cost()}")
`,
  antiRust: `
struct CoffeeWithMilk; «explode»
struct CoffeeWithSugar;
struct CoffeeWithMilkAndSugar;
struct CoffeeWithEverything;

impl CoffeeWithMilk { fn cost(&self) -> u32 { 100 + 20 } }
impl CoffeeWithSugar { fn cost(&self) -> u32 { 100 + 5 } }
impl CoffeeWithMilkAndSugar { fn cost(&self) -> u32 { 100 + 20 + 5 } } «price-change»
impl CoffeeWithEverything { fn cost(&self) -> u32 { 100 + 20 + 5 + 30 } }
// Caramel? Write 8 more structs... «new-topping»

fn main() {
    let order = CoffeeWithMilkAndSugar; «pick»
    println!("Milk and sugar = ₹{}", order.cost());
    println!("Everything = ₹{}", CoffeeWithEverything.cost());
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
