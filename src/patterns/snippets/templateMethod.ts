import type { PatternSnippets } from "../types";

const s = {
  java: `
abstract class HotDrink {
    final String make() { «make»
        String cup = "boil water"; «boil»
        cup += ", " + brew();
        cup += ", pour"; «pour»
        if (wantsExtras()) cup += ", " + addExtras(); «extras»
        return cup;
    }
    abstract String brew();
    abstract String addExtras();
    boolean wantsExtras() { return true; } «hook»
}

class Tea extends HotDrink {
    String brew() { return "steep tea bag"; } «tea-brew»
    String addExtras() { return "add lemon"; } «tea-extras»
}

class Coffee extends HotDrink {
    String brew() { return "drip coffee"; } «coffee-brew»
    String addExtras() { return "add milk"; } «coffee-extras»
}

class BlackCoffee extends Coffee {
    boolean wantsExtras() { return false; } «no-extras»
}

class Main {
    public static void main(String[] args) {
        System.out.println("Tea:    " + new Tea().make()); «order»
        System.out.println("Coffee: " + new Coffee().make());
        System.out.println("Black:  " + new BlackCoffee().make());
    }
}
`,
  antiJava: `
class Tea {
    String make() {
        String cup = "boil water"; «tea-boil»
        cup += ", steep tea bag";
        cup += ", pour";
        return cup + ", add lemon";
    }
}

class Coffee {
    String make() {
        String cup = "boil water"; «coffee-boil»
        cup += ", drip coffee";
        // the pour line was deleted while "tidying up" «drift»
        return cup + ", add milk";
    }
}

class Main {
    public static void main(String[] args) {
        System.out.println("Tea:    " + new Tea().make()); «order»
        System.out.println("Coffee: " + new Coffee().make()); «bug»
    }
}
`,
  cpp: `
#include <iostream>
#include <string>

class HotDrink {
 public:
  virtual ~HotDrink() = default;
  std::string make() const { «make»
    std::string cup = "boil water"; «boil»
    cup += ", " + brew();
    cup += ", pour"; «pour»
    if (wantsExtras()) cup += ", " + addExtras(); «extras»
    return cup;
  }
 protected:
  virtual std::string brew() const = 0;
  virtual std::string addExtras() const = 0;
  virtual bool wantsExtras() const { return true; } «hook»
};

class Tea : public HotDrink {
  std::string brew() const override { return "steep tea bag"; } «tea-brew»
  std::string addExtras() const override { return "add lemon"; } «tea-extras»
};

class Coffee : public HotDrink {
  std::string brew() const override { return "drip coffee"; } «coffee-brew»
  std::string addExtras() const override { return "add milk"; } «coffee-extras»
};

class BlackCoffee : public Coffee {
  bool wantsExtras() const override { return false; } «no-extras»
};

int main() {
  std::cout << "Tea:    " << Tea().make() << '\\n'; «order»
  std::cout << "Coffee: " << Coffee().make() << '\\n';
  std::cout << "Black:  " << BlackCoffee().make() << '\\n';
}
`,
  antiCpp: `
#include <iostream>
#include <string>

std::string makeTea() {
  std::string cup = "boil water"; «tea-boil»
  cup += ", steep tea bag";
  cup += ", pour";
  return cup + ", add lemon";
}

std::string makeCoffee() {
  std::string cup = "boil water"; «coffee-boil»
  cup += ", drip coffee";
  // the pour line was deleted while "tidying up" «drift»
  return cup + ", add milk";
}

int main() {
  std::cout << "Tea:    " << makeTea() << '\\n'; «order»
  std::cout << "Coffee: " << makeCoffee() << '\\n'; «bug»
}
`,
  go: `
package main

import "fmt"

type Recipe interface {
	Brew() string
	AddExtras() string
	WantsExtras() bool
}

// Make is the fixed recipe; each drink fills in the gaps.
func Make(r Recipe) string { «make»
	cup := "boil water" «boil»
	cup += ", " + r.Brew()
	cup += ", pour" «pour»
	if r.WantsExtras() { «extras»
		cup += ", " + r.AddExtras()
	}
	return cup
}

type Extras struct{}

func (Extras) WantsExtras() bool { return true } «hook»

type Tea struct{ Extras }

func (Tea) Brew() string      { return "steep tea bag" } «tea-brew»
func (Tea) AddExtras() string { return "add lemon" } «tea-extras»

type Coffee struct{ Extras }

func (Coffee) Brew() string      { return "drip coffee" } «coffee-brew»
func (Coffee) AddExtras() string { return "add milk" } «coffee-extras»

type BlackCoffee struct{ Coffee }

func (BlackCoffee) WantsExtras() bool { return false } «no-extras»

func main() {
	fmt.Println("Tea:   ", Make(Tea{})) «order»
	fmt.Println("Coffee:", Make(Coffee{}))
	fmt.Println("Black: ", Make(BlackCoffee{}))
}
`,
  antiGo: `
package main

import "fmt"

func MakeTea() string {
	cup := "boil water" «tea-boil»
	cup += ", steep tea bag"
	cup += ", pour"
	return cup + ", add lemon"
}

func MakeCoffee() string {
	cup := "boil water" «coffee-boil»
	cup += ", drip coffee"
	// the pour line was deleted while "tidying up" «drift»
	return cup + ", add milk"
}

func main() {
	fmt.Println("Tea:   ", MakeTea()) «order»
	fmt.Println("Coffee:", MakeCoffee()) «bug»
}
`,
  python: `
class HotDrink:
    def make(self): «make»
        cup = "boil water" «boil»
        cup += ", " + self.brew()
        cup += ", pour" «pour»
        if self.wants_extras(): «extras»
            cup += ", " + self.add_extras()
        return cup

    def wants_extras(self): «hook»
        return True


class Tea(HotDrink):
    def brew(self): return "steep tea bag" «tea-brew»
    def add_extras(self): return "add lemon" «tea-extras»


class Coffee(HotDrink):
    def brew(self): return "drip coffee" «coffee-brew»
    def add_extras(self): return "add milk" «coffee-extras»


class BlackCoffee(Coffee):
    def wants_extras(self): return False «no-extras»


print("Tea:   ", Tea().make()) «order»
print("Coffee:", Coffee().make())
print("Black: ", BlackCoffee().make())
`,
  antiPython: `
def make_tea():
    cup = "boil water" «tea-boil»
    cup += ", steep tea bag"
    cup += ", pour"
    return cup + ", add lemon"


def make_coffee():
    cup = "boil water" «coffee-boil»
    cup += ", drip coffee"
    # the pour line was deleted while "tidying up" «drift»
    return cup + ", add milk"


print("Tea:   ", make_tea()) «order»
print("Coffee:", make_coffee()) «bug»
`,
  rust: `
trait HotDrink {
    fn brew(&self) -> String;
    fn add_extras(&self) -> String;
    fn wants_extras(&self) -> bool { true } «hook»

    fn make(&self) -> String { «make»
        let mut cup = String::from("boil water"); «boil»
        cup += &format!(", {}", self.brew());
        cup += ", pour"; «pour»
        if self.wants_extras() { «extras»
            cup += &format!(", {}", self.add_extras());
        }
        cup
    }
}

struct Tea;
struct Coffee;
struct BlackCoffee;

impl HotDrink for Tea {
    fn brew(&self) -> String { "steep tea bag".into() } «tea-brew»
    fn add_extras(&self) -> String { "add lemon".into() } «tea-extras»
}
impl HotDrink for Coffee {
    fn brew(&self) -> String { "drip coffee".into() } «coffee-brew»
    fn add_extras(&self) -> String { "add milk".into() } «coffee-extras»
}
impl HotDrink for BlackCoffee {
    fn brew(&self) -> String { "drip coffee".into() }
    fn add_extras(&self) -> String { String::new() }
    fn wants_extras(&self) -> bool { false } «no-extras»
}

fn main() {
    println!("Tea:    {}", Tea.make()); «order»
    println!("Coffee: {}", Coffee.make());
    println!("Black:  {}", BlackCoffee.make());
}
`,
  antiRust: `
fn make_tea() -> String {
    let mut cup = String::from("boil water"); «tea-boil»
    cup += ", steep tea bag";
    cup += ", pour";
    cup + ", add lemon"
}

fn make_coffee() -> String {
    let mut cup = String::from("boil water"); «coffee-boil»
    cup += ", drip coffee";
    // the pour line was deleted while "tidying up" «drift»
    cup + ", add milk"
}

fn main() {
    println!("Tea:    {}", make_tea()); «order»
    println!("Coffee: {}", make_coffee()); «bug»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
