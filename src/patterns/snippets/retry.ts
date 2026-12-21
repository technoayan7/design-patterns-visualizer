import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.*;

class Friend {
    private final Deque<String> replies;
    Friend(String... replies) { this.replies = new ArrayDeque<>(List.of(replies)); }
    String answer() { return replies.isEmpty() ? "busy" : replies.poll(); }
}

class Main {
    static String redial(Friend friend, int tries) { «policy»
        int wait = 1;
        for (int attempt = 1; attempt <= tries; attempt++) {
            String reply = friend.answer(); «dial»
            if (reply.equals("wrong number")) return "wrong number, no point redialing"; «wrong»
            if (!reply.equals("busy")) return reply; «answer»
            if (attempt < tries) {
                System.out.println("  try " + attempt + ": busy, waiting " + wait + "s"); «wait»
                wait *= 2; «double»
            }
        }
        return "gave up after " + tries + " tries"; «giveup»
    }

    public static void main(String[] args) {
        System.out.println(redial(new Friend("busy", "busy", "Hello!"), 4)); «call»
        System.out.println(redial(new Friend("wrong number"), 4)); «call-wrong»
        System.out.println(redial(new Friend(), 4)); «call-never»
    }
}
`,
  cpp: `
#include <deque>
#include <iostream>
#include <string>
using namespace std;

struct Friend {
    deque<string> replies;
    string answer() {
        if (replies.empty()) return "busy";
        string reply = replies.front();
        replies.pop_front();
        return reply;
    }
};

string redial(Friend f, int tries) { «policy»
    int wait = 1;
    for (int attempt = 1; attempt <= tries; attempt++) {
        string reply = f.answer(); «dial»
        if (reply == "wrong number") return "wrong number, no point redialing"; «wrong»
        if (reply != "busy") return reply; «answer»
        if (attempt < tries) {
            cout << "  try " << attempt << ": busy, waiting " << wait << "s" << endl; «wait»
            wait *= 2; «double»
        }
    }
    return "gave up after " + to_string(tries) + " tries"; «giveup»
}

int main() {
    cout << redial(Friend{{"busy", "busy", "Hello!"}}, 4) << endl; «call»
    cout << redial(Friend{{"wrong number"}}, 4) << endl; «call-wrong»
    cout << redial(Friend{}, 4) << endl; «call-never»
}
`,
  go: `
package main

import "fmt"

type Friend struct{ replies []string }

func (f *Friend) Answer() string {
	if len(f.replies) == 0 {
		return "busy"
	}
	reply := f.replies[0]
	f.replies = f.replies[1:]
	return reply
}

func redial(f *Friend, tries int) string { «policy»
	wait := 1
	for attempt := 1; attempt <= tries; attempt++ {
		reply := f.Answer() «dial»
		if reply == "wrong number" {
			return "wrong number, no point redialing" «wrong»
		}
		if reply != "busy" {
			return reply «answer»
		}
		if attempt < tries {
			fmt.Printf("  try %d: busy, waiting %ds\\n", attempt, wait) «wait»
			wait *= 2 «double»
		}
	}
	return fmt.Sprintf("gave up after %d tries", tries) «giveup»
}

func main() {
	fmt.Println(redial(&Friend{[]string{"busy", "busy", "Hello!"}}, 4)) «call»
	fmt.Println(redial(&Friend{[]string{"wrong number"}}, 4)) «call-wrong»
	fmt.Println(redial(&Friend{}, 4)) «call-never»
}
`,
  python: `
class Friend:
    def __init__(self, replies):
        self.replies = replies

    def answer(self):
        return self.replies.pop(0) if self.replies else "busy"


def redial(friend, tries=4):  «policy»
    wait = 1
    for attempt in range(1, tries + 1):
        reply = friend.answer()  «dial»
        if reply == "wrong number":
            return "wrong number, no point redialing"  «wrong»
        if reply != "busy":
            return reply  «answer»
        if attempt < tries:
            print(f"  try {attempt}: busy, waiting {wait}s")  «wait»
            wait *= 2  «double»
    return f"gave up after {tries} tries"  «giveup»


print(redial(Friend(["busy", "busy", "Hello!"])))  «call»
print(redial(Friend(["wrong number"])))  «call-wrong»
print(redial(Friend([])))  «call-never»
`,
  rust: `
struct Friend {
    replies: Vec<String>,
}

impl Friend {
    fn new(replies: &[&str]) -> Friend {
        Friend { replies: replies.iter().rev().map(|r| r.to_string()).collect() }
    }
    fn answer(&mut self) -> String {
        self.replies.pop().unwrap_or("busy".to_string())
    }
}

fn redial(mut friend: Friend, tries: u32) -> String { «policy»
    let mut wait = 1;
    for attempt in 1..=tries {
        let reply = friend.answer(); «dial»
        if reply == "wrong number" {
            return "wrong number, no point redialing".to_string(); «wrong»
        }
        if reply != "busy" {
            return reply; «answer»
        }
        if attempt < tries {
            println!("  try {attempt}: busy, waiting {wait}s"); «wait»
            wait *= 2; «double»
        }
    }
    format!("gave up after {tries} tries") «giveup»
}

fn main() {
    println!("{}", redial(Friend::new(&["busy", "busy", "Hello!"]), 4)); «call»
    println!("{}", redial(Friend::new(&["wrong number"]), 4)); «call-wrong»
    println!("{}", redial(Friend::new(&[]), 4)); «call-never»
}
`,
  antiJava: `
class Friend {
    private int busyFor;
    Friend(int busyFor) { this.busyFor = busyFor; }
    String answer() { return busyFor-- > 0 ? "busy" : "Hello!"; }
}

class Main {
    static String redial(Friend friend) {
        int calls = 0;
        while (true) { // no limit, no waiting «loop»
            calls++;
            String reply = friend.answer(); «redial»
            if (!reply.equals("busy")) // a wrong number would loop forever «no-check»
                return reply + " (after " + calls + " calls in a row)"; «drained»
        }
    }

    public static void main(String[] args) {
        System.out.println(redial(new Friend(500))); «call»
    }
}
`,
  antiCpp: `
#include <iostream>
#include <string>
using namespace std;

struct Friend {
    int busyFor;
    string answer() { return busyFor-- > 0 ? "busy" : "Hello!"; }
};

string redial(Friend f) {
    int calls = 0;
    while (true) { // no limit, no waiting «loop»
        calls++;
        string reply = f.answer(); «redial»
        if (reply != "busy") // a wrong number would loop forever «no-check»
            return reply + " (after " + to_string(calls) + " calls in a row)"; «drained»
    }
}

int main() {
    cout << redial(Friend{500}) << endl; «call»
}
`,
  antiGo: `
package main

import "fmt"

type Friend struct{ busyFor int }

func (f *Friend) Answer() string {
	f.busyFor--
	if f.busyFor >= 0 {
		return "busy"
	}
	return "Hello!"
}

func redial(f *Friend) string {
	calls := 0
	for { // no limit, no waiting «loop»
		calls++
		reply := f.Answer() «redial»
		if reply != "busy" { // a wrong number would loop forever «no-check»
			return fmt.Sprintf("%s (after %d calls in a row)", reply, calls) «drained»
		}
	}
}

func main() {
	fmt.Println(redial(&Friend{500})) «call»
}
`,
  antiPython: `
class Friend:
    def __init__(self, busy_for):
        self.busy_for = busy_for

    def answer(self):
        self.busy_for -= 1
        return "busy" if self.busy_for >= 0 else "Hello!"


def redial(friend):
    calls = 0
    while True:  # no limit, no waiting  «loop»
        calls += 1
        reply = friend.answer()  «redial»
        if reply != "busy":  # a wrong number would loop forever  «no-check»
            return f"{reply} (after {calls} calls in a row)"  «drained»


print(redial(Friend(busy_for=500)))  «call»
`,
  antiRust: `
struct Friend {
    busy_for: i32,
}

impl Friend {
    fn answer(&mut self) -> String {
        self.busy_for -= 1;
        if self.busy_for >= 0 { "busy".to_string() } else { "Hello!".to_string() }
    }
}

fn redial(mut friend: Friend) -> String {
    let mut calls = 0;
    loop { // no limit, no waiting «loop»
        calls += 1;
        let reply = friend.answer(); «redial»
        if reply != "busy" { // a wrong number would loop forever «no-check»
            return format!("{reply} (after {calls} calls in a row)"); «drained»
        }
    }
}

fn main() {
    println!("{}", redial(Friend { busy_for: 500 })); «call»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
