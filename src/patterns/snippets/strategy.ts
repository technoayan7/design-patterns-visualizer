import type { PatternSnippets } from "../types";

const s = {
  java: `
interface RouteStrategy { «iface»
    int minutes(int km);
}

class Car implements RouteStrategy {
    public int minutes(int km) { return km * 2; } «car»
}

class Bike implements RouteStrategy {
    public int minutes(int km) { return km * 4; } «bike»
}

class Walk implements RouteStrategy {
    public int minutes(int km) { return km * 12; } «walk»
}

class Navigator {
    private RouteStrategy strategy = new Car(); «ctor»

    void setStrategy(RouteStrategy s) { strategy = s; } «set»

    String route(int km) {
        return km + " km -> " + strategy.minutes(km) + " min"; «delegate»
    }
}

class Main {
    public static void main(String[] args) {
        Navigator nav = new Navigator();
        System.out.println("Car:  " + nav.route(5)); «route»
        nav.setStrategy(new Bike());
        System.out.println("Bike: " + nav.route(5));
        nav.setStrategy(new Walk()); «switch»
        System.out.println("Walk: " + nav.route(5)); «result»
    }
}
`,
  antiJava: `
class Navigator {
    String route(String mode, int km) { «ifs»
        if (mode.equals("car")) return km * 2 + " min"; «car»
        else if (mode.equals("bike")) return km * 4 + " min"; «bike»
        else if (mode.equals("walk")) return km * 12 + " min"; «walk»
        // Bus? Reopen this method and retest everything. «todo»
        return "unknown mode: " + mode;
    }
}

class Main {
    public static void main(String[] args) {
        Navigator nav = new Navigator();
        System.out.println(nav.route("car", 5));
        System.out.println(nav.route("walk", 5));
        System.out.println(nav.route("bus", 5)); «bus»
    }
}
`,
  cpp: `
#include <iostream>
#include <memory>
#include <string>

struct RouteStrategy { «iface»
  virtual ~RouteStrategy() = default;
  virtual int minutes(int km) const = 0;
};

struct Car : RouteStrategy {
  int minutes(int km) const override { return km * 2; } «car»
};
struct Bike : RouteStrategy {
  int minutes(int km) const override { return km * 4; } «bike»
};
struct Walk : RouteStrategy {
  int minutes(int km) const override { return km * 12; } «walk»
};

class Navigator {
  std::unique_ptr<RouteStrategy> strategy = std::make_unique<Car>(); «ctor»
 public:
  void setStrategy(std::unique_ptr<RouteStrategy> s) { strategy = std::move(s); } «set»
  std::string route(int km) const {
    return std::to_string(km) + " km -> " + std::to_string(strategy->minutes(km)) + " min"; «delegate»
  }
};

int main() {
  Navigator nav;
  std::cout << "Car:  " << nav.route(5) << '\\n'; «route»
  nav.setStrategy(std::make_unique<Bike>());
  std::cout << "Bike: " << nav.route(5) << '\\n';
  nav.setStrategy(std::make_unique<Walk>()); «switch»
  std::cout << "Walk: " << nav.route(5) << '\\n'; «result»
}
`,
  antiCpp: `
#include <iostream>
#include <string>

std::string route(const std::string& mode, int km) { «ifs»
  if (mode == "car") return std::to_string(km * 2) + " min"; «car»
  else if (mode == "bike") return std::to_string(km * 4) + " min"; «bike»
  else if (mode == "walk") return std::to_string(km * 12) + " min"; «walk»
  // Bus? Reopen this function and retest everything. «todo»
  return "unknown mode: " + mode;
}

int main() {
  std::cout << route("car", 5) << '\\n';
  std::cout << route("walk", 5) << '\\n';
  std::cout << route("bus", 5) << '\\n'; «bus»
}
`,
  go: `
package main

import "fmt"

type RouteStrategy interface { «iface»
	Minutes(km int) int
}

type Car struct{}
type Bike struct{}
type Walk struct{}

func (Car) Minutes(km int) int  { return km * 2 } «car»
func (Bike) Minutes(km int) int { return km * 4 } «bike»
func (Walk) Minutes(km int) int { return km * 12 } «walk»

type Navigator struct {
	strategy RouteStrategy
}

func NewNavigator() *Navigator { return &Navigator{strategy: Car{}} } «ctor»

func (n *Navigator) SetStrategy(s RouteStrategy) { n.strategy = s } «set»

func (n *Navigator) Route(km int) string {
	return fmt.Sprintf("%d km -> %d min", km, n.strategy.Minutes(km)) «delegate»
}

func main() {
	nav := NewNavigator()
	fmt.Println("Car: ", nav.Route(5)) «route»
	nav.SetStrategy(Bike{})
	fmt.Println("Bike:", nav.Route(5))
	nav.SetStrategy(Walk{}) «switch»
	fmt.Println("Walk:", nav.Route(5)) «result»
}
`,
  antiGo: `
package main

import "fmt"

func Route(mode string, km int) string { «ifs»
	if mode == "car" { «car»
		return fmt.Sprintf("%d min", km*2)
	} else if mode == "bike" { «bike»
		return fmt.Sprintf("%d min", km*4)
	} else if mode == "walk" { «walk»
		return fmt.Sprintf("%d min", km*12)
	}
	// Bus? Reopen this function and retest everything. «todo»
	return "unknown mode: " + mode
}

func main() {
	fmt.Println(Route("car", 5))
	fmt.Println(Route("walk", 5))
	fmt.Println(Route("bus", 5)) «bus»
}
`,
  python: `
class RouteStrategy: «iface»
    def minutes(self, km: int) -> int: ...


class Car(RouteStrategy):
    def minutes(self, km): return km * 2 «car»


class Bike(RouteStrategy):
    def minutes(self, km): return km * 4 «bike»


class Walk(RouteStrategy):
    def minutes(self, km): return km * 12 «walk»


class Navigator:
    def __init__(self):
        self.strategy = Car() «ctor»

    def set_strategy(self, s):
        self.strategy = s «set»

    def route(self, km):
        return f"{km} km -> {self.strategy.minutes(km)} min" «delegate»


nav = Navigator()
print("Car: ", nav.route(5)) «route»
nav.set_strategy(Bike())
print("Bike:", nav.route(5))
nav.set_strategy(Walk()) «switch»
print("Walk:", nav.route(5)) «result»
`,
  antiPython: `
def route(mode, km): «ifs»
    if mode == "car": «car»
        return f"{km * 2} min"
    elif mode == "bike": «bike»
        return f"{km * 4} min"
    elif mode == "walk": «walk»
        return f"{km * 12} min"
    # Bus? Reopen this function and retest everything. «todo»
    return f"unknown mode: {mode}"


print(route("car", 5))
print(route("walk", 5))
print(route("bus", 5)) «bus»
`,
  rust: `
trait RouteStrategy { «iface»
    fn minutes(&self, km: u32) -> u32;
}

struct Car;
struct Bike;
struct Walk;

impl RouteStrategy for Car {
    fn minutes(&self, km: u32) -> u32 { km * 2 } «car»
}
impl RouteStrategy for Bike {
    fn minutes(&self, km: u32) -> u32 { km * 4 } «bike»
}
impl RouteStrategy for Walk {
    fn minutes(&self, km: u32) -> u32 { km * 12 } «walk»
}

struct Navigator {
    strategy: Box<dyn RouteStrategy>,
}

impl Navigator {
    fn new() -> Self { Navigator { strategy: Box::new(Car) } } «ctor»
    fn set_strategy(&mut self, s: Box<dyn RouteStrategy>) { self.strategy = s; } «set»
    fn route(&self, km: u32) -> String {
        format!("{} km -> {} min", km, self.strategy.minutes(km)) «delegate»
    }
}

fn main() {
    let mut nav = Navigator::new();
    println!("Car:  {}", nav.route(5)); «route»
    nav.set_strategy(Box::new(Bike));
    println!("Bike: {}", nav.route(5));
    nav.set_strategy(Box::new(Walk)); «switch»
    println!("Walk: {}", nav.route(5)); «result»
}
`,
  antiRust: `
fn route(mode: &str, km: u32) -> String { «ifs»
    if mode == "car" { «car»
        format!("{} min", km * 2)
    } else if mode == "bike" { «bike»
        format!("{} min", km * 4)
    } else if mode == "walk" { «walk»
        format!("{} min", km * 12)
    } else {
        // Bus? Reopen this function and retest everything. «todo»
        format!("unknown mode: {}", mode)
    }
}

fn main() {
    println!("{}", route("car", 5));
    println!("{}", route("walk", 5));
    println!("{}", route("bus", 5)); «bus»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
