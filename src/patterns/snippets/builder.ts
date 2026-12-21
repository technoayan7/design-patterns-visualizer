import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.ArrayList;
import java.util.List;

record Sandwich(String bread, List<String> fillings, boolean toasted, int price) {}

class SandwichBuilder {
    private final String bread;
    private final List<String> fillings = new ArrayList<>();
    private boolean toasted = false;
    private int price = 60;

    SandwichBuilder(String bread) { this.bread = bread; } «start»

    SandwichBuilder filling(String item) { fillings.add(item); price += 40; return this; } «filling»
    SandwichBuilder sauce(String name) { fillings.add(name + " sauce"); return this; } «sauce»
    SandwichBuilder cheese() { fillings.add("cheese"); price += 20; return this; } «cheese»
    SandwichBuilder toast() { toasted = true; price += 10; return this; } «toast»

    Sandwich build() { return new Sandwich(bread, List.copyOf(fillings), toasted, price); } «build»
}

class Main {
    public static void main(String[] args) {
        Sandwich lunch = new SandwichBuilder("brown bread") «chain»
            .filling("paneer")
            .sauce("mint")
            .cheese()
            .build();
        Sandwich snack = new SandwichBuilder("white bread").toast().build();
        System.out.println(lunch); «print»
        System.out.println(snack);
    }
}
`,
  cpp: `
#include <iostream>
#include <string>

struct Sandwich {
  std::string bread, fillings;
  bool toasted;
  int price;
};

class SandwichBuilder {
  std::string bread_, fillings_;
  bool toasted_ = false;
  int price_ = 60;

 public:
  explicit SandwichBuilder(std::string bread) : bread_(std::move(bread)) {} «start»

  SandwichBuilder& filling(const std::string& item) { fillings_ += item + " "; price_ += 40; return *this; } «filling»
  SandwichBuilder& sauce(const std::string& name) { fillings_ += name + "-sauce "; return *this; } «sauce»
  SandwichBuilder& cheese() { fillings_ += "cheese "; price_ += 20; return *this; } «cheese»
  SandwichBuilder& toast() { toasted_ = true; price_ += 10; return *this; } «toast»

  Sandwich build() const { return {bread_, fillings_, toasted_, price_}; } «build»
};

void print(const Sandwich& s) {
  std::cout << s.bread << ": " << s.fillings << (s.toasted ? "(toasted) " : "") << "₹" << s.price << "\\n";
}

int main() {
  Sandwich lunch = SandwichBuilder("brown bread") «chain»
                       .filling("paneer")
                       .sauce("mint")
                       .cheese()
                       .build();
  Sandwich snack = SandwichBuilder("white bread").toast().build();
  print(lunch); «print»
  print(snack);
}
`,
  go: `
package main

import "fmt"

type Sandwich struct {
	Bread    string
	Fillings []string
	Toasted  bool
	Price    int
}

type SandwichBuilder struct{ s Sandwich }

func NewSandwichBuilder(bread string) *SandwichBuilder { «start»
	return &SandwichBuilder{Sandwich{Bread: bread, Price: 60}}
}

func (b *SandwichBuilder) add(item string, cost int) *SandwichBuilder {
	b.s.Fillings = append(b.s.Fillings, item)
	b.s.Price += cost
	return b
}

func (b *SandwichBuilder) Filling(item string) *SandwichBuilder { return b.add(item, 40) } «filling»
func (b *SandwichBuilder) Sauce(name string) *SandwichBuilder   { return b.add(name+" sauce", 0) } «sauce»
func (b *SandwichBuilder) Cheese() *SandwichBuilder             { return b.add("cheese", 20) } «cheese»

func (b *SandwichBuilder) Toast() *SandwichBuilder { «toast»
	b.s.Toasted = true
	b.s.Price += 10
	return b
}

func (b *SandwichBuilder) Build() Sandwich { return b.s } «build»

func main() {
	lunch := NewSandwichBuilder("brown bread"). «chain»
		Filling("paneer").
		Sauce("mint").
		Cheese().
		Build()
	snack := NewSandwichBuilder("white bread").Toast().Build()
	fmt.Printf("%+v\\n", lunch) «print»
	fmt.Printf("%+v\\n", snack)
}
`,
  python: `
from dataclasses import dataclass


@dataclass(frozen=True)
class Sandwich:
    bread: str
    fillings: tuple
    toasted: bool
    price: int


class SandwichBuilder:
    def __init__(self, bread: str): «start»
        self.bread = bread
        self.fillings = []
        self.toasted = False
        self.price = 60

    def _add(self, item, cost):
        self.fillings.append(item)
        self.price += cost
        return self

    def filling(self, item): «filling»
        return self._add(item, 40)

    def sauce(self, name): «sauce»
        return self._add(f"{name} sauce", 0)

    def cheese(self): «cheese»
        return self._add("cheese", 20)

    def toast(self): «toast»
        self.toasted = True
        self.price += 10
        return self

    def build(self) -> Sandwich: «build»
        return Sandwich(self.bread, tuple(self.fillings), self.toasted, self.price)


lunch = (SandwichBuilder("brown bread") «chain»
         .filling("paneer")
         .sauce("mint")
         .cheese()
         .build())
snack = SandwichBuilder("white bread").toast().build()
print(lunch) «print»
print(snack)
`,
  rust: `
#[derive(Debug)]
struct Sandwich {
    bread: String,
    fillings: Vec<String>,
    toasted: bool,
    price: u32,
}

struct SandwichBuilder {
    s: Sandwich,
}

impl SandwichBuilder {
    fn new(bread: &str) -> Self { «start»
        SandwichBuilder { s: Sandwich { bread: bread.to_string(), fillings: vec![], toasted: false, price: 60 } }
    }
    fn filling(mut self, item: &str) -> Self { self.s.fillings.push(item.to_string()); self.s.price += 40; self } «filling»
    fn sauce(mut self, name: &str) -> Self { self.s.fillings.push(format!("{} sauce", name)); self } «sauce»
    fn cheese(mut self) -> Self { self.s.fillings.push("cheese".to_string()); self.s.price += 20; self } «cheese»
    fn toast(mut self) -> Self { self.s.toasted = true; self.s.price += 10; self } «toast»
    fn build(self) -> Sandwich { self.s } «build»
}

fn main() {
    let lunch = SandwichBuilder::new("brown bread") «chain»
        .filling("paneer")
        .sauce("mint")
        .cheese()
        .build();
    let snack = SandwichBuilder::new("white bread").toast().build();
    println!("{:?}", lunch); «print»
    println!("{:?}", snack);
}
`,
  antiJava: `
class Sandwich {
    // Five positional parameters: which boolean is which?
    Sandwich(String bread, String filling, String sauce, boolean cheese, boolean toasted) { «ctor»
        System.out.println(bread + " + " + filling + " + " + sauce
            + (cheese ? " + cheese" : "") + (toasted ? ", toasted" : ""));
    }
}

class Main {
    public static void main(String[] args) {
        new Sandwich("brown", "paneer", "mint", true, false); // cheese, not toasted «call»
        new Sandwich("brown", "paneer", "mint", false, true); // oops, meant cheese! «swap»
        // Extra veggies? Add a 6th parameter and fix every call. «todo»
    }
}
`,
  antiCpp: `
#include <iostream>
#include <string>

// Five positional parameters: which bool is which?
void makeSandwich(std::string bread, std::string filling, std::string sauce, bool cheese, bool toasted) { «ctor»
  std::cout << bread << " + " << filling << " + " << sauce
            << (cheese ? " + cheese" : "") << (toasted ? ", toasted" : "") << "\\n";
}

int main() {
  makeSandwich("brown", "paneer", "mint", true, false);  // cheese, not toasted «call»
  makeSandwich("brown", "paneer", "mint", false, true);  // oops, meant cheese! «swap»
  // Extra veggies? Add a 6th parameter and fix every call. «todo»
}
`,
  antiGo: `
package main

import "fmt"

// Five positional parameters: which bool is which?
func makeSandwich(bread, filling, sauce string, cheese, toasted bool) { «ctor»
	fmt.Println(bread, "+", filling, "+", sauce, "| cheese:", cheese, "| toasted:", toasted)
}

func main() {
	makeSandwich("brown", "paneer", "mint", true, false) // cheese, not toasted «call»
	makeSandwich("brown", "paneer", "mint", false, true) // oops, meant cheese! «swap»
	// Extra veggies? Add a 6th parameter and fix every call. «todo»
}
`,
  antiPython: `
# Five positional parameters: which bool is which?
def make_sandwich(bread, filling, sauce, cheese, toasted): «ctor»
    extras = (" + cheese" if cheese else "") + (", toasted" if toasted else "")
    print(f"{bread} + {filling} + {sauce}{extras}")


make_sandwich("brown", "paneer", "mint", True, False)  # cheese, not toasted «call»
make_sandwich("brown", "paneer", "mint", False, True)  # oops, meant cheese! «swap»
# Extra veggies? Add a 6th parameter and fix every call. «todo»
`,
  antiRust: `
// Five positional parameters: which bool is which?
fn make_sandwich(bread: &str, filling: &str, sauce: &str, cheese: bool, toasted: bool) { «ctor»
    let extras = format!("{}{}", if cheese { " + cheese" } else { "" }, if toasted { ", toasted" } else { "" });
    println!("{} + {} + {}{}", bread, filling, sauce, extras);
}

fn main() {
    make_sandwich("brown", "paneer", "mint", true, false); // cheese, not toasted «call»
    make_sandwich("brown", "paneer", "mint", false, true); // oops, meant cheese! «swap»
    // Extra veggies? Add a 6th parameter and fix every call. «todo»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
