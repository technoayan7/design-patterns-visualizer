import type { PatternSnippets } from "../types";

const s = {
  java: `
interface Expression { int evaluate(); }

record Number(int value) implements Expression {
    public int evaluate() { return value; } «number»
}

record Add(Expression left, Expression right) implements Expression {
    public int evaluate() { return left.evaluate() + right.evaluate(); } «add»
}

record Multiply(Expression left, Expression right) implements Expression {
    public int evaluate() { return left.evaluate() * right.evaluate(); } «multiply»
}

class Main {
    public static void main(String[] args) {
        // The tree's shape decides what happens first, so no parsing is needed here.
        Expression a = new Add(new Number(2), new Multiply(new Number(3), new Number(4))); «tree-a»
        Expression b = new Multiply(new Add(new Number(2), new Number(3)), new Number(4)); «tree-b»
        Expression c = new Add(new Multiply(new Number(2), new Number(3)), new Number(4)); «tree-c»
        System.out.println("2 + 3 * 4 = " + a.evaluate()); «run-a»
        System.out.println("(2 + 3) * 4 = " + b.evaluate()); «run-b»
        System.out.println("2 * 3 + 4 = " + c.evaluate()); «run-c»
    }
}
`,
  cpp: `
#include <iostream>
#include <memory>
using namespace std;

struct Expression { virtual ~Expression() = default; virtual int evaluate() const = 0; };
using Expr = shared_ptr<Expression>;

struct Number : Expression {
    int value;
    explicit Number(int v) : value(v) {}
    int evaluate() const override { return value; } «number»
};

struct Add : Expression {
    Expr left, right;
    Add(Expr l, Expr r) : left(l), right(r) {}
    int evaluate() const override { return left->evaluate() + right->evaluate(); } «add»
};

struct Multiply : Expression {
    Expr left, right;
    Multiply(Expr l, Expr r) : left(l), right(r) {}
    int evaluate() const override { return left->evaluate() * right->evaluate(); } «multiply»
};

Expr num(int v) { return make_shared<Number>(v); }

int main() {
    Expr a = make_shared<Add>(num(2), make_shared<Multiply>(num(3), num(4))); «tree-a»
    Expr b = make_shared<Multiply>(make_shared<Add>(num(2), num(3)), num(4)); «tree-b»
    Expr c = make_shared<Add>(make_shared<Multiply>(num(2), num(3)), num(4)); «tree-c»
    cout << "2 + 3 * 4 = " << a->evaluate() << "\\n"; «run-a»
    cout << "(2 + 3) * 4 = " << b->evaluate() << "\\n"; «run-b»
    cout << "2 * 3 + 4 = " << c->evaluate() << "\\n"; «run-c»
}
`,
  go: `
package main

import "fmt"

type Expression interface{ Evaluate() int }

type Number struct{ value int }
type Add struct{ left, right Expression }
type Multiply struct{ left, right Expression }

func (n Number) Evaluate() int   { return n.value } «number»
func (a Add) Evaluate() int      { return a.left.Evaluate() + a.right.Evaluate() } «add»
func (m Multiply) Evaluate() int { return m.left.Evaluate() * m.right.Evaluate() } «multiply»

func main() {
	// The tree's shape decides what happens first, so no parsing is needed here.
	a := Add{Number{2}, Multiply{Number{3}, Number{4}}} «tree-a»
	b := Multiply{Add{Number{2}, Number{3}}, Number{4}} «tree-b»
	c := Add{Multiply{Number{2}, Number{3}}, Number{4}} «tree-c»
	fmt.Println("2 + 3 * 4 =", a.Evaluate()) «run-a»
	fmt.Println("(2 + 3) * 4 =", b.Evaluate()) «run-b»
	fmt.Println("2 * 3 + 4 =", c.Evaluate()) «run-c»
}
`,
  python: `
class Number:
    def __init__(self, value):
        self.value = value

    def evaluate(self):
        return self.value «number»


class Add:
    def __init__(self, left, right):
        self.left, self.right = left, right

    def evaluate(self):
        return self.left.evaluate() + self.right.evaluate() «add»


class Multiply:
    def __init__(self, left, right):
        self.left, self.right = left, right

    def evaluate(self):
        return self.left.evaluate() * self.right.evaluate() «multiply»


# The tree's shape decides what happens first, so no parsing is needed here.
a = Add(Number(2), Multiply(Number(3), Number(4))) «tree-a»
b = Multiply(Add(Number(2), Number(3)), Number(4)) «tree-b»
c = Add(Multiply(Number(2), Number(3)), Number(4)) «tree-c»
print("2 + 3 * 4 =", a.evaluate()) «run-a»
print("(2 + 3) * 4 =", b.evaluate()) «run-b»
print("2 * 3 + 4 =", c.evaluate()) «run-c»
`,
  rust: `
trait Expression { fn evaluate(&self) -> i32; }

struct Number(i32);
struct Add(Box<dyn Expression>, Box<dyn Expression>);
struct Multiply(Box<dyn Expression>, Box<dyn Expression>);

impl Expression for Number {
    fn evaluate(&self) -> i32 { self.0 } «number»
}
impl Expression for Add {
    fn evaluate(&self) -> i32 { self.0.evaluate() + self.1.evaluate() } «add»
}
impl Expression for Multiply {
    fn evaluate(&self) -> i32 { self.0.evaluate() * self.1.evaluate() } «multiply»
}

fn num(v: i32) -> Box<dyn Expression> { Box::new(Number(v)) }

fn main() {
    // The tree's shape decides what happens first, so no parsing is needed here.
    let a = Add(num(2), Box::new(Multiply(num(3), num(4)))); «tree-a»
    let b = Multiply(Box::new(Add(num(2), num(3))), num(4)); «tree-b»
    let c = Add(Box::new(Multiply(num(2), num(3))), num(4)); «tree-c»
    println!("2 + 3 * 4 = {}", a.evaluate()); «run-a»
    println!("(2 + 3) * 4 = {}", b.evaluate()); «run-b»
    println!("2 * 3 + 4 = {}", c.evaluate()); «run-c»
}
`,

  antiJava: `
class Calculator {
    // Reads the sum strictly left to right. No brackets, no "* before +".
    static int calc(String sum) {
        String[] parts = sum.split(" ");
        int total = Integer.parseInt(parts[0]);
        for (int i = 1; i < parts.length; i += 2) { «loop»
            int n = Integer.parseInt(parts[i + 1]);
            if (parts[i].equals("+")) total += n; «plus»
            if (parts[i].equals("*")) total *= n; «times»
        }
        return total;
    }

    public static void main(String[] args) {
        System.out.println("2 * 3 + 4 = " + calc("2 * 3 + 4")); «ok»
        System.out.println("2 + 3 * 4 = " + calc("2 + 3 * 4") + "  (wrong! should be 14)"); «broken»
    }
}
`,
  antiCpp: `
#include <iostream>
#include <sstream>
#include <string>
using namespace std;

// Reads the sum strictly left to right. No brackets, no "* before +".
int calc(const string& sum) {
    istringstream in(sum);
    int total, n;
    char op;
    in >> total;
    while (in >> op >> n) { «loop»
        if (op == '+') total += n; «plus»
        if (op == '*') total *= n; «times»
    }
    return total;
}

int main() {
    cout << "2 * 3 + 4 = " << calc("2 * 3 + 4") << "\\n"; «ok»
    cout << "2 + 3 * 4 = " << calc("2 + 3 * 4") << "  (wrong! should be 14)\\n"; «broken»
}
`,
  antiGo: `
package main

import (
	"fmt"
	"strconv"
	"strings"
)

// Reads the sum strictly left to right. No brackets, no "* before +".
func calc(sum string) int {
	parts := strings.Fields(sum)
	total, _ := strconv.Atoi(parts[0])
	for i := 1; i < len(parts); i += 2 { «loop»
		n, _ := strconv.Atoi(parts[i+1])
		if parts[i] == "+" { «plus»
			total += n
		}
		if parts[i] == "*" { «times»
			total *= n
		}
	}
	return total
}

func main() {
	fmt.Println("2 * 3 + 4 =", calc("2 * 3 + 4")) «ok»
	fmt.Println("2 + 3 * 4 =", calc("2 + 3 * 4"), " (wrong! should be 14)") «broken»
}
`,
  antiPython: `
# Reads the sum strictly left to right. No brackets, no "* before +".
def calc(text):
    parts = text.split()
    total = int(parts[0])
    for i in range(1, len(parts), 2): «loop»
        n = int(parts[i + 1])
        if parts[i] == "+":
            total += n «plus»
        if parts[i] == "*":
            total *= n «times»
    return total


print("2 * 3 + 4 =", calc("2 * 3 + 4")) «ok»
print("2 + 3 * 4 =", calc("2 + 3 * 4"), " (wrong! should be 14)") «broken»
`,
  antiRust: `
// Reads the sum strictly left to right. No brackets, no "* before +".
fn calc(sum: &str) -> i32 {
    let parts: Vec<&str> = sum.split_whitespace().collect();
    let mut total: i32 = parts[0].parse().unwrap();
    for pair in parts[1..].chunks(2) { «loop»
        let n: i32 = pair[1].parse().unwrap();
        if pair[0] == "+" { total += n; } «plus»
        if pair[0] == "*" { total *= n; } «times»
    }
    total
}

fn main() {
    println!("2 * 3 + 4 = {}", calc("2 * 3 + 4")); «ok»
    println!("2 + 3 * 4 = {}  (wrong! should be 14)", calc("2 + 3 * 4")); «broken»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
