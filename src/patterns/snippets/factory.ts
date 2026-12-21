import type { PatternSnippets } from "../types";

const s = {
  java: `
record Dish(String name, int price) {}

abstract class Kitchen {
    abstract Dish makeDish(); «kitchen»

    String orderFood() { «order»
        Dish dish = makeDish();
        return "Served " + dish.name() + " for ₹" + dish.price(); «serve»
    }
}

class PizzaKitchen extends Kitchen {
    Dish makeDish() { return new Dish("Pizza", 250); } «pizza»
}

class BurgerKitchen extends Kitchen {
    Dish makeDish() { return new Dish("Burger", 120); } «burger»
}

class BiryaniKitchen extends Kitchen {
    Dish makeDish() { return new Dish("Biryani", 180); } «biryani»
}

class Main {
    public static void main(String[] args) {
        Kitchen[] orders = { new PizzaKitchen(), new BurgerKitchen(), new BiryaniKitchen() }; «pick»
        for (Kitchen kitchen : orders) {
            System.out.println(kitchen.orderFood()); «app-call»
        }
    }
}
`,
  cpp: `
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Dish {
  std::string name;
  int price;
};

class Kitchen {
 public:
  virtual ~Kitchen() = default;
  virtual Dish makeDish() const = 0; «kitchen»

  std::string orderFood() const { «order»
    Dish dish = makeDish();
    return "Served " + dish.name + " for ₹" + std::to_string(dish.price); «serve»
  }
};

struct PizzaKitchen : Kitchen {
  Dish makeDish() const override { return {"Pizza", 250}; } «pizza»
};

struct BurgerKitchen : Kitchen {
  Dish makeDish() const override { return {"Burger", 120}; } «burger»
};

struct BiryaniKitchen : Kitchen {
  Dish makeDish() const override { return {"Biryani", 180}; } «biryani»
};

int main() {
  std::vector<std::unique_ptr<Kitchen>> orders; «pick»
  orders.push_back(std::make_unique<PizzaKitchen>());
  orders.push_back(std::make_unique<BurgerKitchen>());
  orders.push_back(std::make_unique<BiryaniKitchen>());
  for (const auto& kitchen : orders) std::cout << kitchen->orderFood() << "\\n"; «app-call»
}
`,
  go: `
package main

import "fmt"

type Dish struct {
	Name  string
	Price int
}

// Each kitchen decides which dish to make.
type Kitchen interface {
	MakeDish() Dish «kitchen»
}

func OrderFood(k Kitchen) string { «order»
	dish := k.MakeDish()
	return fmt.Sprintf("Served %s for ₹%d", dish.Name, dish.Price) «serve»
}

type PizzaKitchen struct{}

func (PizzaKitchen) MakeDish() Dish { return Dish{"Pizza", 250} } «pizza»

type BurgerKitchen struct{}

func (BurgerKitchen) MakeDish() Dish { return Dish{"Burger", 120} } «burger»

type BiryaniKitchen struct{}

func (BiryaniKitchen) MakeDish() Dish { return Dish{"Biryani", 180} } «biryani»

func main() {
	orders := []Kitchen{PizzaKitchen{}, BurgerKitchen{}, BiryaniKitchen{}} «pick»
	for _, k := range orders {
		fmt.Println(OrderFood(k)) «app-call»
	}
}
`,
  python: `
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class Dish:
    name: str
    price: int


class Kitchen(ABC):
    @abstractmethod
    def make_dish(self) -> Dish: ... «kitchen»

    def order_food(self) -> str: «order»
        dish = self.make_dish()
        return f"Served {dish.name} for ₹{dish.price}" «serve»


class PizzaKitchen(Kitchen):
    def make_dish(self):
        return Dish("Pizza", 250) «pizza»


class BurgerKitchen(Kitchen):
    def make_dish(self):
        return Dish("Burger", 120) «burger»


class BiryaniKitchen(Kitchen):
    def make_dish(self):
        return Dish("Biryani", 180) «biryani»


orders = [PizzaKitchen(), BurgerKitchen(), BiryaniKitchen()] «pick»
for kitchen in orders:
    print(kitchen.order_food()) «app-call»
`,
  rust: `
struct Dish {
    name: String,
    price: u32,
}

trait Kitchen {
    fn make_dish(&self) -> Dish; «kitchen»

    fn order_food(&self) -> String { «order»
        let dish = self.make_dish();
        format!("Served {} for ₹{}", dish.name, dish.price) «serve»
    }
}

struct PizzaKitchen;
impl Kitchen for PizzaKitchen {
    fn make_dish(&self) -> Dish { Dish { name: "Pizza".to_string(), price: 250 } } «pizza»
}

struct BurgerKitchen;
impl Kitchen for BurgerKitchen {
    fn make_dish(&self) -> Dish { Dish { name: "Burger".to_string(), price: 120 } } «burger»
}

struct BiryaniKitchen;
impl Kitchen for BiryaniKitchen {
    fn make_dish(&self) -> Dish { Dish { name: "Biryani".to_string(), price: 180 } } «biryani»
}

fn main() {
    let orders: Vec<Box<dyn Kitchen>> = vec![Box::new(PizzaKitchen), Box::new(BurgerKitchen), Box::new(BiryaniKitchen)]; «pick»
    for kitchen in &orders {
        println!("{}", kitchen.order_food()); «app-call»
    }
}
`,
  antiJava: `
class FoodApp {
    // One method knows every recipe in town.
    String orderFood(String type) { «switch»
        if (type.equals("pizza")) return "Served Pizza for ₹250"; «pizza»
        if (type.equals("burger")) return "Served Burger for ₹120"; «burger»
        // Biryani? Edit this method again, and every copy of it. «todo»
        return "Order failed: no kitchen for " + type; «breaks»
    }
}

class Main {
    public static void main(String[] args) {
        FoodApp app = new FoodApp();
        for (String type : new String[] {"pizza", "burger", "biryani"}) {
            System.out.println(app.orderFood(type)); «call»
        }
    }
}
`,
  antiCpp: `
#include <iostream>
#include <string>

// One function knows every recipe in town.
std::string orderFood(const std::string& type) { «switch»
  if (type == "pizza") return "Served Pizza for ₹250"; «pizza»
  if (type == "burger") return "Served Burger for ₹120"; «burger»
  // Biryani? Edit this function again, and every copy of it. «todo»
  return "Order failed: no kitchen for " + type; «breaks»
}

int main() {
  for (std::string type : {"pizza", "burger", "biryani"}) {
    std::cout << orderFood(type) << "\\n"; «call»
  }
}
`,
  antiGo: `
package main

import "fmt"

// One function knows every recipe in town.
func orderFood(kind string) string { «switch»
	if kind == "pizza" {
		return "Served Pizza for ₹250" «pizza»
	}
	if kind == "burger" {
		return "Served Burger for ₹120" «burger»
	}
	// Biryani? Edit this function again, and every copy of it. «todo»
	return "Order failed: no kitchen for " + kind «breaks»
}

func main() {
	for _, kind := range []string{"pizza", "burger", "biryani"} {
		fmt.Println(orderFood(kind)) «call»
	}
}
`,
  antiPython: `
# One function knows every recipe in town.
def order_food(kind: str) -> str: «switch»
    if kind == "pizza":
        return "Served Pizza for ₹250" «pizza»
    if kind == "burger":
        return "Served Burger for ₹120" «burger»
    # Biryani? Edit this function again, and every copy of it. «todo»
    return f"Order failed: no kitchen for {kind}" «breaks»


for kind in ["pizza", "burger", "biryani"]:
    print(order_food(kind)) «call»
`,
  antiRust: `
// One function knows every recipe in town.
fn order_food(kind: &str) -> String { «switch»
    match kind {
        "pizza" => "Served Pizza for ₹250".to_string(), «pizza»
        "burger" => "Served Burger for ₹120".to_string(), «burger»
        // Biryani? Edit this function again, and every copy of it. «todo»
        _ => format!("Order failed: no kitchen for {}", kind), «breaks»
    }
}

fn main() {
    for kind in ["pizza", "burger", "biryani"] {
        println!("{}", order_food(kind)); «call»
    }
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
