import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.*;

class Notebook {
    final List<String> orders = new ArrayList<>(), outbox = new ArrayList<>();
    void save(String order, String note) { // one save: both written together
        orders.add(order); «save-order»
        outbox.add(note); «save-note»
    }
}

record Shop(Notebook notebook) {
    void placeOrder(String item) { notebook.save(item, "'" + item + "' confirmed!"); } // no email here
}

class EmailService {
    boolean up;
    boolean send(String text) {
        if (up) System.out.println("  email sent: " + text);
        return up;
    }
}

class Mailman {
    void deliver(Notebook notebook, EmailService email) {
        for (String note : List.copyOf(notebook.outbox)) «read»
            if (email.send(note)) «send»
                notebook.outbox.remove(note); «cross-off»
        System.out.println("  orders: " + notebook.orders.size() + ", notes waiting: " + notebook.outbox.size()); «waiting»
    }
}

class Main {
    public static void main(String[] args) {
        Notebook notebook = new Notebook();
        EmailService email = new EmailService();
        new Shop(notebook).placeOrder("2 pizzas"); «order»
        new Mailman().deliver(notebook, email); // email service is down
        email.up = true; «back-up»
        new Mailman().deliver(notebook, email); «round2»
    }
}
`,
  cpp: `
#include <iostream>
#include <string>
#include <vector>
using namespace std;

struct Notebook {
    vector<string> orders, outbox;
    void save(const string& order, const string& note) { // one save: both written together
        orders.push_back(order); «save-order»
        outbox.push_back(note); «save-note»
    }
};

struct Shop {
    Notebook& notebook;
    void placeOrder(const string& item) { notebook.save(item, "'" + item + "' confirmed!"); } // no email here
};

struct EmailService {
    bool up = false;
    bool send(const string& text) {
        if (up) cout << "  email sent: " << text << endl;
        return up;
    }
};

struct Mailman {
    void deliver(Notebook& notebook, EmailService& email) {
        vector<string> waiting;
        for (const string& note : notebook.outbox) «read»
            if (!email.send(note)) waiting.push_back(note); «send»
        notebook.outbox = waiting; // sent notes are crossed off «cross-off»
        cout << "  orders: " << notebook.orders.size() << ", notes waiting: " << waiting.size() << endl; «waiting»
    }
};

int main() {
    Notebook notebook;
    EmailService email;
    Shop{notebook}.placeOrder("2 pizzas"); «order»
    Mailman().deliver(notebook, email); // email service is down
    email.up = true; «back-up»
    Mailman().deliver(notebook, email); «round2»
}
`,
  go: `
package main

import "fmt"

type Notebook struct{ orders, outbox []string }

func (n *Notebook) Save(order, note string) { // one save: both written together
	n.orders = append(n.orders, order) «save-order»
	n.outbox = append(n.outbox, note) «save-note»
}

type Shop struct{ notebook *Notebook }

func (s Shop) PlaceOrder(item string) { s.notebook.Save(item, "'"+item+"' confirmed!") } // no email here

type EmailService struct{ up bool }

func (e *EmailService) Send(text string) bool {
	if e.up {
		fmt.Println("  email sent:", text)
	}
	return e.up
}

type Mailman struct{}

func (Mailman) Deliver(n *Notebook, email *EmailService) {
	waiting := []string{}
	for _, note := range n.outbox { «read»
		if !email.Send(note) { «send»
			waiting = append(waiting, note)
		}
	}
	n.outbox = waiting // sent notes are crossed off «cross-off»
	fmt.Printf("  orders: %d, notes waiting: %d\\n", len(n.orders), len(n.outbox)) «waiting»
}

func main() {
	notebook, email := &Notebook{}, &EmailService{}
	Shop{notebook}.PlaceOrder("2 pizzas") «order»
	Mailman{}.Deliver(notebook, email) // email service is down
	email.up = true «back-up»
	Mailman{}.Deliver(notebook, email) «round2»
}
`,
  python: `
class Notebook:
    def __init__(self):
        self.orders, self.outbox = [], []

    def save(self, order, note):  # one save: both written together
        self.orders.append(order)  «save-order»
        self.outbox.append(note)  «save-note»


class Shop:
    def __init__(self, notebook):
        self.notebook = notebook

    def place_order(self, item):
        self.notebook.save(item, f"'{item}' confirmed!")  # no email here


class EmailService:
    def __init__(self, up):
        self.up = up

    def send(self, text):
        if self.up:
            print(f"  email sent: {text}")
        return self.up


class Mailman:
    def deliver(self, notebook, email):
        for note in list(notebook.outbox):  «read»
            if email.send(note):  «send»
                notebook.outbox.remove(note)  «cross-off»
        print(f"  orders: {len(notebook.orders)}, notes waiting: {len(notebook.outbox)}")  «waiting»


notebook, email = Notebook(), EmailService(up=False)
Shop(notebook).place_order("2 pizzas")  «order»
Mailman().deliver(notebook, email)  # email service is down
email.up = True  «back-up»
Mailman().deliver(notebook, email)  «round2»
`,
  rust: `
struct Notebook { orders: Vec<String>, outbox: Vec<String> }

impl Notebook {
    fn save(&mut self, order: &str, note: String) { // one save: both written together
        self.orders.push(order.to_string()); «save-order»
        self.outbox.push(note); «save-note»
    }
}

fn place_order(notebook: &mut Notebook, item: &str) { // the Shop: no email here
    notebook.save(item, format!("'{item}' confirmed!"));
}

struct EmailService { up: bool }

impl EmailService {
    fn send(&self, text: &str) -> bool {
        if self.up { println!("  email sent: {text}"); }
        self.up
    }
}

fn deliver(notebook: &mut Notebook, email: &EmailService) { // the Mailman
    let mut waiting = Vec::new();
    for note in &notebook.outbox { «read»
        if !email.send(note) { «send»
            waiting.push(note.clone());
        }
    }
    notebook.outbox = waiting; // sent notes are crossed off «cross-off»
    println!("  orders: {}, notes waiting: {}", notebook.orders.len(), notebook.outbox.len()); «waiting»
}

fn main() {
    let mut notebook = Notebook { orders: vec![], outbox: vec![] };
    let mut email = EmailService { up: false };
    place_order(&mut notebook, "2 pizzas"); «order»
    deliver(&mut notebook, &email); // email service is down
    email.up = true; «back-up»
    deliver(&mut notebook, &email); «round2»
}
`,
  antiJava: `
import java.util.*;

class EmailService {
    boolean up;
    boolean send(String text) {
        if (up) System.out.println("  email sent: " + text);
        return up;
    }
}

class Shop {
    final List<String> orders = new ArrayList<>();
    final EmailService email = new EmailService();
    void placeOrder(String item) {
        orders.add(item); «save»
        if (!email.send("'" + item + "' confirmed!")) «send»
            System.out.println("  email failed - and nothing remembers to retry it"); «lost»
    }
}

class Main {
    public static void main(String[] args) {
        Shop shop = new Shop();
        shop.placeOrder("2 pizzas"); «order»
        System.out.println("  orders saved: " + shop.orders.size() + ", emails sent: 0"); «silent»
    }
}
`,
  antiCpp: `
#include <iostream>
#include <string>
#include <vector>
using namespace std;

struct EmailService {
    bool up = false;
    bool send(const string& text) {
        if (up) cout << "  email sent: " << text << endl;
        return up;
    }
};

struct Shop {
    vector<string> orders;
    EmailService email;
    void placeOrder(const string& item) {
        orders.push_back(item); «save»
        if (!email.send("'" + item + "' confirmed!")) «send»
            cout << "  email failed - and nothing remembers to retry it" << endl; «lost»
    }
};

int main() {
    Shop shop;
    shop.placeOrder("2 pizzas"); «order»
    cout << "  orders saved: " << shop.orders.size() << ", emails sent: 0" << endl; «silent»
}
`,
  antiGo: `
package main

import "fmt"

type EmailService struct{ up bool }

func (e *EmailService) Send(text string) bool {
	if e.up {
		fmt.Println("  email sent:", text)
	}
	return e.up
}

type Shop struct {
	orders []string
	email  EmailService
}

func (s *Shop) PlaceOrder(item string) {
	s.orders = append(s.orders, item) «save»
	if !s.email.Send("'" + item + "' confirmed!") { «send»
		fmt.Println("  email failed - and nothing remembers to retry it") «lost»
	}
}

func main() {
	shop := &Shop{}
	shop.PlaceOrder("2 pizzas") «order»
	fmt.Printf("  orders saved: %d, emails sent: 0\\n", len(shop.orders)) «silent»
}
`,
  antiPython: `
class EmailService:
    def __init__(self, up):
        self.up = up

    def send(self, text):
        if self.up:
            print(f"  email sent: {text}")
        return self.up


class Shop:
    def __init__(self, email):
        self.orders, self.email = [], email

    def place_order(self, item):
        self.orders.append(item)  «save»
        if not self.email.send(f"'{item}' confirmed!"):  «send»
            print("  email failed - and nothing remembers to retry it")  «lost»


shop = Shop(EmailService(up=False))
shop.place_order("2 pizzas")  «order»
print(f"  orders saved: {len(shop.orders)}, emails sent: 0")  «silent»
`,
  antiRust: `
struct EmailService { up: bool }

impl EmailService {
    fn send(&self, text: &str) -> bool {
        if self.up { println!("  email sent: {text}"); }
        self.up
    }
}

struct Shop { orders: Vec<String>, email: EmailService }

impl Shop {
    fn place_order(&mut self, item: &str) {
        self.orders.push(item.to_string()); «save»
        if !self.email.send(&format!("'{item}' confirmed!")) { «send»
            println!("  email failed - and nothing remembers to retry it"); «lost»
        }
    }
}

fn main() {
    let mut shop = Shop { orders: vec![], email: EmailService { up: false } };
    shop.place_order("2 pizzas"); «order»
    println!("  orders saved: {}, emails sent: 0", shop.orders.len()); «silent»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
