import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.List;

interface Visitor {
    int visitBook(Book b);
    int visitFruit(Fruit f);
    int visitPhone(Phone p);
}

interface Item { int accept(Visitor v); } «accept»

record Book(int price) implements Item {
    public int accept(Visitor v) { return v.visitBook(this); }
}
record Fruit(int kg, int perKg) implements Item {
    public int accept(Visitor v) { return v.visitFruit(this); }
}
record Phone(int price) implements Item {
    public int accept(Visitor v) { return v.visitPhone(this); }
}

class PriceVisitor implements Visitor {
    public int visitBook(Book b) { return b.price(); } «price-book»
    public int visitFruit(Fruit f) { return f.kg() * f.perKg(); } «price-fruit»
    public int visitPhone(Phone p) { return p.price(); } «price-phone»
}

class ShippingVisitor implements Visitor {
    public int visitBook(Book b) { return 40; } «ship-book»
    public int visitFruit(Fruit f) { return f.kg() * 30; } «ship-fruit»
    public int visitPhone(Phone p) { return 100; } «ship-phone»
}

class Main {
    static int total(List<Item> cart, Visitor v) {
        int sum = 0;
        for (Item item : cart) sum += item.accept(v); «loop»
        return sum;
    }

    public static void main(String[] args) {
        List<Item> cart = List.of(new Book(500), new Fruit(2, 100), new Phone(15000)); «cart»
        System.out.println("Price:    ₹" + total(cart, new PriceVisitor())); «price-total»
        System.out.println("Shipping: ₹" + total(cart, new ShippingVisitor())); «ship-total»
    }
}
`,
  antiJava: `
import java.util.List;

record Book(int price) {}
record Fruit(int kg, int perKg) {}
record Phone(int price) {}

class Main {
    static int price(List<Object> cart) {
        int sum = 0;
        for (Object o : cart) { «price-check»
            if (o instanceof Book b) sum += b.price();
            else if (o instanceof Fruit f) sum += f.kg() * f.perKg();
            else if (o instanceof Phone p) sum += p.price();
        }
        return sum;
    }

    static int shipping(List<Object> cart) {
        int sum = 0;
        for (Object o : cart) { «ship-check»
            if (o instanceof Book) sum += 40;
            else if (o instanceof Fruit f) sum += f.kg() * 30;
            // Phone forgotten: no error, it ships free «forgot»
        }
        return sum;
    }

    public static void main(String[] args) {
        List<Object> cart = List.of(new Book(500), new Fruit(2, 100), new Phone(15000)); «cart»
        System.out.println("Price ₹" + price(cart) + ", shipping ₹" + shipping(cart)); «ship»
    }
}
`,
  cpp: `
#include <iostream>
#include <vector>

struct Book; struct Fruit; struct Phone;

struct Visitor {
  virtual int visit(const Book& b) = 0;
  virtual int visit(const Fruit& f) = 0;
  virtual int visit(const Phone& p) = 0;
};

struct Item { virtual int accept(Visitor& v) const = 0; }; «accept»

struct Book : Item { int price = 500;
  int accept(Visitor& v) const override { return v.visit(*this); } };
struct Fruit : Item { int kg = 2, perKg = 100;
  int accept(Visitor& v) const override { return v.visit(*this); } };
struct Phone : Item { int price = 15000;
  int accept(Visitor& v) const override { return v.visit(*this); } };

struct PriceVisitor : Visitor {
  int visit(const Book& b) override { return b.price; } «price-book»
  int visit(const Fruit& f) override { return f.kg * f.perKg; } «price-fruit»
  int visit(const Phone& p) override { return p.price; } «price-phone»
};

struct ShippingVisitor : Visitor {
  int visit(const Book&) override { return 40; } «ship-book»
  int visit(const Fruit& f) override { return f.kg * 30; } «ship-fruit»
  int visit(const Phone&) override { return 100; } «ship-phone»
};

int total(const std::vector<const Item*>& cart, Visitor&& v) {
  int sum = 0;
  for (const Item* item : cart) sum += item->accept(v); «loop»
  return sum;
}

int main() {
  Book book; Fruit fruit; Phone phone;
  std::vector<const Item*> cart{&book, &fruit, &phone}; «cart»
  std::cout << "Price:    ₹" << total(cart, PriceVisitor{}) << '\\n'; «price-total»
  std::cout << "Shipping: ₹" << total(cart, ShippingVisitor{}) << '\\n'; «ship-total»
}
`,
  antiCpp: `
#include <iostream>
#include <string>
#include <vector>

struct Item { std::string type; int price, kg; };

int price(const std::vector<Item>& cart) {
  int sum = 0;
  for (const Item& i : cart) { «price-check»
    if (i.type == "book") sum += i.price;
    else if (i.type == "fruit") sum += i.kg * i.price;
    else if (i.type == "phone") sum += i.price;
  }
  return sum;
}

int shipping(const std::vector<Item>& cart) {
  int sum = 0;
  for (const Item& i : cart) { «ship-check»
    if (i.type == "book") sum += 40;
    else if (i.type == "fruit") sum += i.kg * 30;
    // "phone" forgotten: no error, it ships free «forgot»
  }
  return sum;
}

int main() {
  std::vector<Item> cart{{"book", 500, 0}, {"fruit", 100, 2}, {"phone", 15000, 0}}; «cart»
  std::cout << "Price:    ₹" << price(cart) << '\\n';
  std::cout << "Shipping: ₹" << shipping(cart) << '\\n'; «ship»
}
`,
  go: `
package main

import "fmt"

type Visitor interface {
	VisitBook(b Book) int
	VisitFruit(f Fruit) int
	VisitPhone(p Phone) int
}

type Item interface{ Accept(v Visitor) int } «accept»

type Book struct{ Price int }
type Fruit struct{ Kg, PerKg int }
type Phone struct{ Price int }

func (b Book) Accept(v Visitor) int  { return v.VisitBook(b) }
func (f Fruit) Accept(v Visitor) int { return v.VisitFruit(f) }
func (p Phone) Accept(v Visitor) int { return v.VisitPhone(p) }

type PriceVisitor struct{}

func (PriceVisitor) VisitBook(b Book) int   { return b.Price } «price-book»
func (PriceVisitor) VisitFruit(f Fruit) int { return f.Kg * f.PerKg } «price-fruit»
func (PriceVisitor) VisitPhone(p Phone) int { return p.Price } «price-phone»

type ShippingVisitor struct{}

func (ShippingVisitor) VisitBook(b Book) int   { return 40 } «ship-book»
func (ShippingVisitor) VisitFruit(f Fruit) int { return f.Kg * 30 } «ship-fruit»
func (ShippingVisitor) VisitPhone(p Phone) int { return 100 } «ship-phone»

func total(cart []Item, v Visitor) int {
	sum := 0
	for _, item := range cart {
		sum += item.Accept(v) «loop»
	}
	return sum
}

func main() {
	cart := []Item{Book{500}, Fruit{2, 100}, Phone{15000}} «cart»
	fmt.Printf("Price:    ₹%d\\n", total(cart, PriceVisitor{})) «price-total»
	fmt.Printf("Shipping: ₹%d\\n", total(cart, ShippingVisitor{})) «ship-total»
}
`,
  antiGo: `
package main

import "fmt"

type Item struct{ Type string; Price, Kg int }

func price(cart []Item) int {
	sum := 0
	for _, i := range cart { «price-check»
		switch i.Type {
		case "book", "phone": sum += i.Price
		case "fruit": sum += i.Kg * i.Price
		}
	}
	return sum
}

func shipping(cart []Item) int {
	sum := 0
	for _, i := range cart { «ship-check»
		switch i.Type {
		case "book": sum += 40
		case "fruit": sum += i.Kg * 30
		} // "phone" forgotten: no error, it ships free «forgot»
	}
	return sum
}

func main() {
	cart := []Item{{"book", 500, 0}, {"fruit", 100, 2}, {"phone", 15000, 0}} «cart»
	fmt.Printf("Price:    ₹%d\\n", price(cart))
	fmt.Printf("Shipping: ₹%d\\n", shipping(cart)) «ship»
}
`,
  python: `
class Book:
    def __init__(self, price): self.price = price
    def accept(self, v): return v.visit_book(self) «accept»


class Fruit:
    def __init__(self, kg, per_kg): self.kg, self.per_kg = kg, per_kg
    def accept(self, v): return v.visit_fruit(self)


class Phone:
    def __init__(self, price): self.price = price
    def accept(self, v): return v.visit_phone(self)


class PriceVisitor:
    def visit_book(self, b): return b.price «price-book»
    def visit_fruit(self, f): return f.kg * f.per_kg «price-fruit»
    def visit_phone(self, p): return p.price «price-phone»


class ShippingVisitor:
    def visit_book(self, b): return 40 «ship-book»
    def visit_fruit(self, f): return f.kg * 30 «ship-fruit»
    def visit_phone(self, p): return 100 «ship-phone»


def total(cart, visitor):
    return sum(item.accept(visitor) for item in cart) «loop»


cart = [Book(500), Fruit(2, 100), Phone(15000)] «cart»
print(f"Price:    ₹{total(cart, PriceVisitor())}") «price-total»
print(f"Shipping: ₹{total(cart, ShippingVisitor())}") «ship-total»
`,
  antiPython: `
class Book:
    def __init__(self, price): self.price = price


class Fruit:
    def __init__(self, kg, per_kg): self.kg, self.per_kg = kg, per_kg


class Phone:
    def __init__(self, price): self.price = price


def price(cart):
    total = 0
    for item in cart: «price-check»
        if isinstance(item, (Book, Phone)): total += item.price
        elif isinstance(item, Fruit): total += item.kg * item.per_kg
    return total


def shipping(cart):
    total = 0
    for item in cart: «ship-check»
        if isinstance(item, Book): total += 40
        elif isinstance(item, Fruit): total += item.kg * 30
        # Phone forgotten: no error, it ships free «forgot»
    return total


cart = [Book(500), Fruit(2, 100), Phone(15000)] «cart»
print(f"Price:    ₹{price(cart)}")
print(f"Shipping: ₹{shipping(cart)}") «ship»
`,
  rust: `
trait Visitor {
    fn visit_book(&self, b: &Book) -> u32;
    fn visit_fruit(&self, f: &Fruit) -> u32;
    fn visit_phone(&self, p: &Phone) -> u32;
}

trait Item { fn accept(&self, v: &dyn Visitor) -> u32; } «accept»

struct Book { price: u32 }
struct Fruit { kg: u32, per_kg: u32 }
struct Phone { price: u32 }

impl Item for Book { fn accept(&self, v: &dyn Visitor) -> u32 { v.visit_book(self) } }
impl Item for Fruit { fn accept(&self, v: &dyn Visitor) -> u32 { v.visit_fruit(self) } }
impl Item for Phone { fn accept(&self, v: &dyn Visitor) -> u32 { v.visit_phone(self) } }

struct PriceVisitor;
impl Visitor for PriceVisitor {
    fn visit_book(&self, b: &Book) -> u32 { b.price } «price-book»
    fn visit_fruit(&self, f: &Fruit) -> u32 { f.kg * f.per_kg } «price-fruit»
    fn visit_phone(&self, p: &Phone) -> u32 { p.price } «price-phone»
}

struct ShippingVisitor;
impl Visitor for ShippingVisitor {
    fn visit_book(&self, _: &Book) -> u32 { 40 } «ship-book»
    fn visit_fruit(&self, f: &Fruit) -> u32 { f.kg * 30 } «ship-fruit»
    fn visit_phone(&self, _: &Phone) -> u32 { 100 } «ship-phone»
}

fn total(cart: &[Box<dyn Item>], v: &dyn Visitor) -> u32 {
    cart.iter().map(|item| item.accept(v)).sum() «loop»
}

fn main() {
    let cart: Vec<Box<dyn Item>> = vec![Box::new(Book { price: 500 }), Box::new(Fruit { kg: 2, per_kg: 100 }), Box::new(Phone { price: 15000 })]; «cart»
    println!("Price:    ₹{}", total(&cart, &PriceVisitor)); «price-total»
    println!("Shipping: ₹{}", total(&cart, &ShippingVisitor)); «ship-total»
}
`,
  antiRust: `
struct Item { kind: String, price: u32, kg: u32 }

fn price(cart: &[Item]) -> u32 {
    let mut sum = 0;
    for i in cart { «price-check»
        if i.kind == "book" || i.kind == "phone" { sum += i.price; }
        else if i.kind == "fruit" { sum += i.kg * i.price; }
    }
    sum
}

fn shipping(cart: &[Item]) -> u32 {
    let mut sum = 0;
    for i in cart { «ship-check»
        if i.kind == "book" { sum += 40; }
        else if i.kind == "fruit" { sum += i.kg * 30; }
        // "phone" forgotten: no error, it ships free «forgot»
    }
    sum
}

fn item(kind: &str, price: u32, kg: u32) -> Item { Item { kind: kind.to_string(), price, kg } }

fn main() {
    let cart = vec![item("book", 500, 0), item("fruit", 100, 2), item("phone", 15000, 0)]; «cart»
    println!("Price:    ₹{}", price(&cart));
    println!("Shipping: ₹{}", shipping(&cart)); «ship»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
