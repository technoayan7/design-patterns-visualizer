import type { PatternSnippets } from "../types";

const s = {
  java: `
abstract class Support {
    protected Support next;

    Support setNext(Support next) { this.next = next; return next; }
    abstract String handle(String question);
}

class ChatBot extends Support {
    String handle(String q) {
        if (q.equals("faq")) return "ChatBot: It arrives on Friday."; «bot»
        return next.handle(q); «pass»
    }
}

class SupportAgent extends Support {
    String handle(String q) {
        if (q.equals("refund")) return "Agent: Refund of ₹499 started."; «agent»
        return next.handle(q);
    }
}

class Manager extends Support {
    String handle(String q) {
        return "Manager: So sorry! Here is a ₹200 voucher."; «manager»
    }
}

class Main {
    public static void main(String[] args) {
        Support bot = new ChatBot(); «new»
        bot.setNext(new SupportAgent()).setNext(new Manager()); «link»
        System.out.println(bot.handle("faq")); «ask»
        System.out.println(bot.handle("refund"));
        System.out.println(bot.handle("complaint")); «result»
    }
}
`,
  cpp: `
#include <iostream>
#include <string>
using namespace std;

class Support {
public:
    virtual ~Support() = default;
    Support* setNext(Support* n) { next = n; return n; }
    virtual string handle(const string& q) = 0;
protected:
    Support* next = nullptr;
};

class ChatBot : public Support {
public:
    string handle(const string& q) override {
        if (q == "faq") return "ChatBot: It arrives on Friday."; «bot»
        return next->handle(q); «pass»
    }
};

class SupportAgent : public Support {
public:
    string handle(const string& q) override {
        if (q == "refund") return "Agent: Refund of ₹499 started."; «agent»
        return next->handle(q);
    }
};

class Manager : public Support {
public:
    string handle(const string&) override { return "Manager: So sorry! Here is a ₹200 voucher."; } «manager»
};

int main() {
    ChatBot bot; SupportAgent agent; Manager manager; «new»
    bot.setNext(&agent)->setNext(&manager); «link»
    cout << bot.handle("faq") << "\\n"; «ask»
    cout << bot.handle("refund") << "\\n";
    cout << bot.handle("complaint") << "\\n"; «result»
}
`,
  go: `
package main

import "fmt"

type Support interface{ Handle(q string) string }

type ChatBot struct{ next Support }
type SupportAgent struct{ next Support }
type Manager struct{}

func (b *ChatBot) Handle(q string) string {
	if q == "faq" { «bot»
		return "ChatBot: It arrives on Friday."
	}
	return b.next.Handle(q) «pass»
}

func (a *SupportAgent) Handle(q string) string {
	if q == "refund" { «agent»
		return "Agent: Refund of ₹499 started."
	}
	return a.next.Handle(q)
}

func (m *Manager) Handle(q string) string {
	return "Manager: So sorry! Here is a ₹200 voucher." «manager»
}

func main() {
	manager := &Manager{} «new»
	bot := &ChatBot{next: &SupportAgent{next: manager}} «link»
	fmt.Println(bot.Handle("faq")) «ask»
	fmt.Println(bot.Handle("refund"))
	fmt.Println(bot.Handle("complaint")) «result»
}
`,
  python: `
class Support:
    def __init__(self):
        self.next = None

    def set_next(self, helper):
        self.next = helper
        return helper


class ChatBot(Support):
    def handle(self, q):
        if q == "faq":
            return "ChatBot: It arrives on Friday." «bot»
        return self.next.handle(q) «pass»


class SupportAgent(Support):
    def handle(self, q):
        if q == "refund":
            return "Agent: Refund of ₹499 started." «agent»
        return self.next.handle(q)


class Manager(Support):
    def handle(self, q):
        return "Manager: So sorry! Here is a ₹200 voucher." «manager»


bot = ChatBot() «new»
bot.set_next(SupportAgent()).set_next(Manager()) «link»
print(bot.handle("faq")) «ask»
print(bot.handle("refund"))
print(bot.handle("complaint")) «result»
`,
  rust: `
trait Support {
    fn handle(&self, q: &str) -> String;
}

struct ChatBot { next: Box<dyn Support> }
struct SupportAgent { next: Box<dyn Support> }
struct Manager;

impl Support for ChatBot {
    fn handle(&self, q: &str) -> String {
        if q == "faq" { return "ChatBot: It arrives on Friday.".to_string(); } «bot»
        self.next.handle(q) «pass»
    }
}

impl Support for SupportAgent {
    fn handle(&self, q: &str) -> String {
        if q == "refund" { return "Agent: Refund of ₹499 started.".to_string(); } «agent»
        self.next.handle(q)
    }
}

impl Support for Manager {
    fn handle(&self, _q: &str) -> String {
        "Manager: So sorry! Here is a ₹200 voucher.".to_string() «manager»
    }
}

fn main() {
    let manager = Box::new(Manager); «new»
    let bot = ChatBot { next: Box::new(SupportAgent { next: manager }) }; «link»
    println!("{}", bot.handle("faq")); «ask»
    println!("{}", bot.handle("refund"));
    println!("{}", bot.handle("complaint")); «result»
}
`,

  antiJava: `
// One class, one method, every rule inside it.
class SupportDesk {
    String handle(String q) {
        if (q.equals("faq")) return "Bot: It arrives on Friday."; «faq»
        else if (q.equals("refund")) return "Agent: Refund of ₹499 started."; «refund»
        else if (q.equals("complaint")) return "Manager: Here is a ₹200 voucher."; «complaint»
        return "Nobody can help with: " + q; «broken»
    }
}

class Main {
    public static void main(String[] args) {
        SupportDesk desk = new SupportDesk();
        System.out.println(desk.handle("refund")); «ask»
        System.out.println(desk.handle("warranty")); // new question type: falls through
    }
}
`,
  antiCpp: `
#include <iostream>
#include <string>
using namespace std;

// One class, one method, every rule inside it.
class SupportDesk {
public:
    string handle(const string& q) {
        if (q == "faq") return "Bot: It arrives on Friday."; «faq»
        else if (q == "refund") return "Agent: Refund of ₹499 started."; «refund»
        else if (q == "complaint") return "Manager: Here is a ₹200 voucher."; «complaint»
        return "Nobody can help with: " + q; «broken»
    }
};

int main() {
    SupportDesk desk;
    cout << desk.handle("refund") << "\\n"; «ask»
    cout << desk.handle("warranty") << "\\n"; // new question type: falls through
}
`,
  antiGo: `
package main

import "fmt"

// One function, every rule inside it.
func handle(q string) string {
	if q == "faq" { «faq»
		return "Bot: It arrives on Friday."
	} else if q == "refund" { «refund»
		return "Agent: Refund of ₹499 started."
	} else if q == "complaint" { «complaint»
		return "Manager: Here is a ₹200 voucher."
	}
	return "Nobody can help with: " + q «broken»
}

func main() {
	fmt.Println(handle("refund")) «ask»
	fmt.Println(handle("warranty")) // new question type: falls through
}
`,
  antiPython: `
# One class, one method, every rule inside it.
class SupportDesk:
    def handle(self, q):
        if q == "faq":
            return "Bot: It arrives on Friday." «faq»
        elif q == "refund":
            return "Agent: Refund of ₹499 started." «refund»
        elif q == "complaint":
            return "Manager: Here is a ₹200 voucher." «complaint»
        return "Nobody can help with: " + q «broken»


desk = SupportDesk()
print(desk.handle("refund")) «ask»
print(desk.handle("warranty"))  # new question type: falls through
`,
  antiRust: `
// One function, every rule inside it.
fn handle(q: &str) -> String {
    if q == "faq" { «faq»
        "Bot: It arrives on Friday.".to_string()
    } else if q == "refund" { «refund»
        "Agent: Refund of ₹499 started.".to_string()
    } else if q == "complaint" { «complaint»
        "Manager: Here is a ₹200 voucher.".to_string()
    } else {
        format!("Nobody can help with: {}", q) «broken»
    }
}

fn main() {
    println!("{}", handle("refund")); «ask»
    println!("{}", handle("warranty")); // new question type: falls through
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
