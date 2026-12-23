import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.*;

interface Discount { int apply(int price); } // a new offer = a new class «open»
class HappyHour implements Discount { public int apply(int price) { return price * 80 / 100; } } «happy»
class StudentOff implements Discount { public int apply(int price) { return price * 90 / 100; } } «student»

interface Payment { void pay(int amount); } // every version must really do this «sub»
interface Refunds { void refund(int amount); } // only for payments that can give money back «small»

class Card implements Payment, Refunds {
    public void pay(int amount) { System.out.println("card charged " + amount); } «card»
    public void refund(int amount) { System.out.println("card refunded " + amount); }
}
class GiftCard implements Payment {
    public void pay(int amount) { System.out.println("gift card used " + amount); } «gift»
}
class Receipt { // one job: print what was paid «single»
    void print(int amount) { System.out.println("receipt: " + amount); }
}

class Checkout {
    private final Discount discount;
    private final Payment payment;
    private final Receipt receipt = new Receipt();

    Checkout(Discount d, Payment p) { discount = d; payment = p; } // handed in, not created here «inject»

    void sell(int price) {
        int total = discount.apply(price); «apply»
        payment.pay(total);
        receipt.print(total); «print»
    }
}

class Main {
    public static void main(String[] args) {
        new Checkout(new HappyHour(), new Card()).sell(200);
        new Checkout(new StudentOff(), new GiftCard()).sell(200);
        List<Integer> paid = new ArrayList<>();
        new Checkout(new StudentOff(), paid::add).sell(200); // a fake payment for tests «fake»
        System.out.println("the test saw " + paid);
    }
}
`,
  antiJava: `
interface Payment { void pay(int amount); void refund(int amount); }

class Card implements Payment {
    public void pay(int amount) { System.out.println("real card charged " + amount); }
    public void refund(int amount) { System.out.println("card refunded " + amount); }
}
class GiftCard implements Payment {
    public void pay(int amount) { System.out.println("gift card used " + amount); }
    public void refund(int amount) { throw new RuntimeException("gift cards can't refund"); } «breaks»
}

class Checkout { // offers, card and receipt in one class «jobs»
    final Card card = new Card(); // always the real card, even in tests «real»

    void sell(int price, String offer) {
        if (offer.equals("happy")) price = price * 80 / 100;
        else if (offer.equals("student")) price = price * 90 / 100; // edited for every new offer «ifs»
        card.pay(price);
        System.out.println("receipt: " + price);
    }
}

class Main {
    public static void main(String[] args) {
        new Checkout().sell(200, "happy");
        Payment[] all = {new Card(), new GiftCard()};
        try { for (Payment p : all) p.refund(50); } «crash»
        catch (RuntimeException e) { System.out.println("crash: " + e.getMessage()); }
    }
}
`,
  cpp: `
#include <iostream>
#include <vector>

struct Discount { virtual int apply(int price) const = 0; }; // a new offer = a new class «open»
struct HappyHour : Discount { int apply(int price) const override { return price * 80 / 100; } }; «happy»
struct StudentOff : Discount { int apply(int price) const override { return price * 90 / 100; } }; «student»

struct Payment { virtual void pay(int amount) = 0; }; // every version must really do this «sub»
struct Refunds { virtual void refund(int amount) = 0; }; // only if it can give money back «small»

struct Card : Payment, Refunds {
  void pay(int amount) override { std::cout << "card charged " << amount << '\\n'; } «card»
  void refund(int amount) override { std::cout << "card refunded " << amount << '\\n'; }
};
struct GiftCard : Payment {
  void pay(int amount) override { std::cout << "gift card used " << amount << '\\n'; } «gift»
};
struct FakePayment : Payment { // for tests
  std::vector<int> paid;
  void pay(int amount) override { paid.push_back(amount); }
};
struct Receipt { // one job: print what was paid «single»
  void print(int amount) const { std::cout << "receipt: " << amount << '\\n'; }
};

class Checkout {
  const Discount& discount;
  Payment& payment;
  Receipt receipt;
 public:
  Checkout(const Discount& d, Payment& p) : discount(d), payment(p) {} // handed in, not created here «inject»
  void sell(int price) {
    int total = discount.apply(price); «apply»
    payment.pay(total);
    receipt.print(total); «print»
  }
};

int main() {
  HappyHour happy; StudentOff student; Card card; GiftCard gift; FakePayment fake;
  Checkout(happy, card).sell(200);
  Checkout(student, gift).sell(200);
  Checkout(student, fake).sell(200); // no real card is charged «fake»
  std::cout << "the test saw " << fake.paid[0] << '\\n';
}
`,
  antiCpp: `
#include <iostream>
#include <stdexcept>
#include <string>

struct Payment { virtual void pay(int amount) = 0; virtual void refund(int amount) = 0; };
struct Card : Payment {
  void pay(int amount) override { std::cout << "real card charged " << amount << '\\n'; }
  void refund(int amount) override { std::cout << "card refunded " << amount << '\\n'; }
};
struct GiftCard : Payment {
  void pay(int amount) override { std::cout << "gift card used " << amount << '\\n'; }
  void refund(int) override { throw std::runtime_error("gift cards can't refund"); } «breaks»
};

struct Checkout { // offers, card and receipt in one class «jobs»
  Card card; // always the real card, even in tests «real»
  void sell(int price, const std::string& offer) {
    if (offer == "happy") price = price * 80 / 100;
    else if (offer == "student") price = price * 90 / 100; // edited for every new offer «ifs»
    card.pay(price);
    std::cout << "receipt: " << price << '\\n';
  }
};

int main() {
  Checkout().sell(200, "happy");
  Card card; GiftCard gift;
  try { for (Payment* p : {(Payment*)&card, (Payment*)&gift}) p->refund(50); } «crash»
  catch (const std::exception& e) { std::cout << "crash: " << e.what() << '\\n'; }
}
`,
  go: `
package main

import "fmt"

type Discount interface{ Apply(price int) int } // a new offer = a new type «open»
type HappyHour struct{}
type StudentOff struct{}

func (HappyHour) Apply(price int) int  { return price * 80 / 100 } «happy»
func (StudentOff) Apply(price int) int { return price * 90 / 100 } «student»

type Payment interface{ Pay(amount int) }    // every version must really do this «sub»
type Refunds interface{ Refund(amount int) } // only for payments that can give money back «small»
type Card struct{}
type GiftCard struct{} // has no Refund, so it never promises one
type FakePayment struct{ paid []int }

func (Card) Pay(amount int)          { fmt.Println("card charged", amount) } «card»
func (Card) Refund(amount int)       { fmt.Println("card refunded", amount) }
func (GiftCard) Pay(amount int)      { fmt.Println("gift card used", amount) } «gift»
func (f *FakePayment) Pay(amount int) { f.paid = append(f.paid, amount) }

func printReceipt(amount int) { fmt.Println("receipt:", amount) } // one job «single»

type Checkout struct { // both are handed in, not created here «inject»
	discount Discount
	payment  Payment
}

func (c Checkout) Sell(price int) {
	total := c.discount.Apply(price) «apply»
	c.payment.Pay(total)
	printReceipt(total) «print»
}

func main() {
	Checkout{HappyHour{}, Card{}}.Sell(200)
	Checkout{StudentOff{}, GiftCard{}}.Sell(200)
	fake := &FakePayment{}
	Checkout{StudentOff{}, fake}.Sell(200) // no real card is charged «fake»
	fmt.Println("the test saw", fake.paid)
}
`,
  antiGo: `
package main

import "fmt"

type Payment interface{ Pay(amount int); Refund(amount int) }
type Card struct{}
type GiftCard struct{}

func (Card) Pay(amount int)     { fmt.Println("real card charged", amount) }
func (Card) Refund(amount int)  { fmt.Println("card refunded", amount) }
func (GiftCard) Pay(amount int) { fmt.Println("gift card used", amount) }
func (GiftCard) Refund(int)     { panic("gift cards can't refund") } «breaks»

type Checkout struct{} // offers, card and receipt in one type «jobs»

func (Checkout) Sell(price int, offer string) {
	if offer == "happy" {
		price = price * 80 / 100
	} else if offer == "student" { // edited for every new offer «ifs»
		price = price * 90 / 100
	}
	Card{}.Pay(price) // always the real card, even in tests «real»
	fmt.Println("receipt:", price)
}

func main() {
	defer func() { fmt.Println("crash:", recover()) }()
	Checkout{}.Sell(200, "happy")
	for _, p := range []Payment{Card{}, GiftCard{}} { p.Refund(50) } «crash»
}
`,
  python: `
from typing import Protocol

class Discount(Protocol):  # a new offer = a new class «open»
    def apply(self, price: int) -> int: ...
class HappyHour:
    def apply(self, price): return price * 80 // 100 «happy»
class StudentOff:
    def apply(self, price): return price * 90 // 100 «student»

class Payment(Protocol):  # every version must really do this «sub»
    def pay(self, amount: int) -> None: ...
class Refunds(Protocol):  # only for payments that can give money back «small»
    def refund(self, amount: int) -> None: ...

class Card:  # both Payment and Refunds
    def pay(self, amount): print("card charged", amount) «card»
    def refund(self, amount): print("card refunded", amount)
class GiftCard:  # only Payment
    def pay(self, amount): print("gift card used", amount) «gift»
class FakePayment:
    def __init__(self): self.paid = []
    def pay(self, amount): self.paid.append(amount)
class Receipt:  # one job: print what was paid «single»
    def print(self, amount): print("receipt:", amount)

class Checkout:
    def __init__(self, discount: Discount, payment: Payment):  # handed in, not created here «inject»
        self.discount, self.payment, self.receipt = discount, payment, Receipt()

    def sell(self, price):
        total = self.discount.apply(price) «apply»
        self.payment.pay(total)
        self.receipt.print(total) «print»

Checkout(HappyHour(), Card()).sell(200)
Checkout(StudentOff(), GiftCard()).sell(200)
fake = FakePayment()
Checkout(StudentOff(), fake).sell(200)  # no real card is charged «fake»
print("the test saw", fake.paid)
`,
  antiPython: `
class Card:
    def pay(self, amount): print("real card charged", amount)
    def refund(self, amount): print("card refunded", amount)


class GiftCard:
    def pay(self, amount): print("gift card used", amount)
    def refund(self, amount): raise RuntimeError("gift cards can't refund") «breaks»


class Checkout:  # offers, card and receipt in one class «jobs»
    def __init__(self):
        self.card = Card()  # always the real card, even in tests «real»

    def sell(self, price, offer):
        if offer == "happy":
            price = price * 80 // 100
        elif offer == "student":  # edited for every new offer «ifs»
            price = price * 90 // 100
        self.card.pay(price)
        print("receipt:", price)


Checkout().sell(200, "happy")
try:
    for payment in [Card(), GiftCard()]:
        payment.refund(50) «crash»
except RuntimeError as e:
    print("crash:", e)
`,
  rust: `
trait Discount { fn apply(&self, price: u32) -> u32; } // a new offer = a new type «open»
struct HappyHour;
struct StudentOff;
impl Discount for HappyHour { fn apply(&self, price: u32) -> u32 { price * 80 / 100 } } «happy»
impl Discount for StudentOff { fn apply(&self, price: u32) -> u32 { price * 90 / 100 } } «student»

trait Payment { fn pay(&mut self, amount: u32); } // every version must really do this «sub»
trait Refunds { fn refund(&mut self, amount: u32); } // only if it can give money back «small»
struct Card;
struct GiftCard;
struct FakePayment { paid: Vec<u32> }
impl Payment for Card { fn pay(&mut self, amount: u32) { println!("card charged {amount}"); } } «card»
impl Refunds for Card { fn refund(&mut self, amount: u32) { println!("card refunded {amount}"); } }
impl Payment for GiftCard { fn pay(&mut self, amount: u32) { println!("gift card used {amount}"); } } «gift»
impl Payment for FakePayment { fn pay(&mut self, amount: u32) { self.paid.push(amount); } }

fn print_receipt(amount: u32) { println!("receipt: {amount}"); } // one job «single»

struct Checkout<'a> { // both are handed in, not created here «inject»
    discount: &'a dyn Discount,
    payment: &'a mut dyn Payment,
}

impl Checkout<'_> {
    fn sell(&mut self, price: u32) {
        let total = self.discount.apply(price); «apply»
        self.payment.pay(total);
        print_receipt(total); «print»
    }
}

fn main() {
    let mut card = Card;
    Checkout { discount: &HappyHour, payment: &mut card }.sell(200);
    card.refund(160);
    Checkout { discount: &StudentOff, payment: &mut GiftCard }.sell(200);
    let mut fake = FakePayment { paid: vec![] };
    Checkout { discount: &StudentOff, payment: &mut fake }.sell(200); // no real card is charged «fake»
    println!("the test saw {:?}", fake.paid);
}
`,
  antiRust: `
trait Payment {
    fn pay(&self, amount: u32);
    fn refund(&self, amount: u32) -> Result<(), String>;
}
struct Card;
struct GiftCard;
impl Payment for Card {
    fn pay(&self, amount: u32) { println!("real card charged {amount}"); }
    fn refund(&self, amount: u32) -> Result<(), String> { println!("card refunded {amount}"); Ok(()) }
}
impl Payment for GiftCard {
    fn pay(&self, amount: u32) { println!("gift card used {amount}"); }
    fn refund(&self, _: u32) -> Result<(), String> { Err("gift cards can't refund".into()) } «breaks»
}

fn sell(price: u32, offer: &str) { // offers, card and receipt in one function «jobs»
    let total = if offer == "happy" { price * 80 / 100 }
        else if offer == "student" { price * 90 / 100 } // edited for every new offer «ifs»
        else { price };
    Card.pay(total); // always the real card, even in tests «real»
    println!("receipt: {total}");
}

fn main() {
    sell(200, "happy");
    GiftCard.pay(20);
    let all: [&dyn Payment; 2] = [&Card, &GiftCard];
    for p in all { if let Err(e) = p.refund(50) { println!("crash: {e}"); } } «crash»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
