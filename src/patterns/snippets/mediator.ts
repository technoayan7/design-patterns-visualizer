import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.ArrayList;
import java.util.List;

class GroupChat {
    private final List<Member> members = new ArrayList<>();

    void join(Member m) { members.add(m); } «join»

    void send(Member from, String text) {
        for (Member m : members) { «loop»
            if (m != from && !m.muted) m.receive(from.name, text); «deliver»
        }
    }
}

class Member {
    final String name;
    boolean muted = false;
    private final GroupChat chat;   // the only contact a member has

    Member(String name, GroupChat chat) {
        this.name = name;
        this.chat = chat;
        chat.join(this);
    }

    void say(String text) { chat.send(this, text); } «say»
    void receive(String from, String text) { System.out.println(name + " got '" + text + "' from " + from); } «receive»
}

class Main {
    public static void main(String[] args) {
        GroupChat chat = new GroupChat(); «new»
        Member asha = new Member("Asha", chat); «members»
        Member ben = new Member("Ben", chat);
        Member chen = new Member("Chen", chat);
        asha.say("Pizza tonight?"); «send»
        chen.muted = true; «mute»
        ben.say("Yes, 8pm!");
    }
}
`,

  cpp: `
#include <iostream>
#include <string>
#include <vector>

class GroupChat;

struct Member {
    std::string name;
    bool muted = false;
    GroupChat* chat = nullptr;   // the only contact a member has
    void say(const std::string& text); «say»
    void receive(const std::string& from, const std::string& text) {
        std::cout << name << " got '" << text << "' from " << from << "\\n"; «receive»
    }
};

class GroupChat {
    std::vector<Member*> members;
public:
    void join(Member& m) { members.push_back(&m); m.chat = this; } «join»
    void send(Member& from, const std::string& text) {
        for (Member* m : members) «loop»
            if (m != &from && !m->muted) m->receive(from.name, text); «deliver»
    }
};

void Member::say(const std::string& text) { chat->send(*this, text); }

int main() {
    GroupChat chat; «new»
    Member asha{"Asha"}, ben{"Ben"}, chen{"Chen"}; «members»
    chat.join(asha); chat.join(ben); chat.join(chen);
    asha.say("Pizza tonight?"); «send»
    chen.muted = true; «mute»
    ben.say("Yes, 8pm!");
}
`,

  go: `
package main

import "fmt"

type Member struct {
	Name  string
	Muted bool
	chat  *GroupChat // the only contact a member has
}

type GroupChat struct {
	members []*Member
}

func (c *GroupChat) Join(m *Member) { c.members = append(c.members, m); m.chat = c } «join»

func (c *GroupChat) Send(from *Member, text string) {
	for _, m := range c.members { «loop»
		if m != from && !m.Muted {
			m.Receive(from.Name, text) «deliver»
		}
	}
}

func (m *Member) Say(text string) { m.chat.Send(m, text) } «say»

func (m *Member) Receive(from, text string) {
	fmt.Printf("%s got '%s' from %s\\n", m.Name, text, from) «receive»
}

func main() {
	chat := &GroupChat{} «new»
	asha, ben, chen := &Member{Name: "Asha"}, &Member{Name: "Ben"}, &Member{Name: "Chen"} «members»
	chat.Join(asha)
	chat.Join(ben)
	chat.Join(chen)
	asha.Say("Pizza tonight?") «send»
	chen.Muted = true «mute»
	ben.Say("Yes, 8pm!")
}
`,

  python: `
class GroupChat:
    def __init__(self):
        self.members = []

    def join(self, member):
        self.members.append(member)  «join»

    def send(self, sender, text):
        for m in self.members:  «loop»
            if m is not sender and not m.muted:
                m.receive(sender.name, text)  «deliver»


class Member:
    def __init__(self, name, chat):
        self.name, self.muted, self.chat = name, False, chat  # only contact: the chat
        chat.join(self)

    def say(self, text):
        self.chat.send(self, text)  «say»

    def receive(self, sender, text):
        print(f"{self.name} got '{text}' from {sender}")  «receive»


chat = GroupChat()  «new»
asha = Member("Asha", chat)  «members»
ben = Member("Ben", chat)
chen = Member("Chen", chat)
asha.say("Pizza tonight?")  «send»
chen.muted = True  «mute»
ben.say("Yes, 8pm!")
`,

  rust: `
struct Member {
    name: String,
    muted: bool,
}

impl Member {
    fn receive(&self, from: &str, text: &str) {
        println!("{} got '{}' from {}", self.name, text, from); «receive»
    }
}

// Members live inside the chat; they never hold each other.
struct GroupChat {
    members: Vec<Member>,
}

impl GroupChat {
    fn join(&mut self, name: &str) { «join»
        self.members.push(Member { name: name.to_string(), muted: false });
    }
    fn mute(&mut self, name: &str) {
        for m in self.members.iter_mut().filter(|m| m.name == name) { m.muted = true; }
    }
    fn say(&self, from: &str, text: &str) { «say»
        for m in &self.members { «loop»
            if m.name != from && !m.muted { m.receive(from, text); } «deliver»
        }
    }
}

fn main() {
    let mut chat = GroupChat { members: Vec::new() }; «new»
    chat.join("Asha"); chat.join("Ben"); chat.join("Chen"); «members»
    chat.say("Asha", "Pizza tonight?"); «send»
    chat.mute("Chen"); «mute»
    chat.say("Ben", "Yes, 8pm!");
}
`,

  antiJava: `
import java.util.ArrayList;
import java.util.List;

class Member {
    final String name;
    final List<Member> friends = new ArrayList<>();   // everyone else, by hand «fields»
    Member(String name) { this.name = name; }

    void say(String text) {
        for (Member f : friends) f.receive(name, text); «send»
    }
    void receive(String from, String text) { System.out.println(name + " got '" + text + "' from " + from); }
}

class Main {
    public static void main(String[] args) {
        Member asha = new Member("Asha"), ben = new Member("Ben"), chen = new Member("Chen");
        asha.friends.addAll(List.of(ben, chen)); «wire»
        ben.friends.addAll(List.of(asha, chen));
        chen.friends.addAll(List.of(asha, ben));
        asha.say("Pizza tonight?");
        // Dan joins? Edit all three lists. Mute? Edit every say(). «edit»
    }
}
`,

  antiCpp: `
#include <iostream>
#include <string>
#include <vector>

struct Member {
    std::string name;
    std::vector<Member*> friends{};   // everyone else, by hand «fields»
    void say(const std::string& text) {
        for (Member* f : friends) f->receive(name, text); «send»
    }
    void receive(const std::string& from, const std::string& text) {
        std::cout << name << " got '" << text << "' from " << from << "\\n";
    }
};

int main() {
    Member asha{"Asha"}, ben{"Ben"}, chen{"Chen"};
    asha.friends = {&ben, &chen}; «wire»
    ben.friends = {&asha, &chen};
    chen.friends = {&asha, &ben};
    asha.say("Pizza tonight?");
    // Dan joins? Edit all three lists. Mute? Edit every say(). «edit»
}
`,

  antiGo: `
package main

import "fmt"

type Member struct {
	Name    string
	Friends []*Member // everyone else, by hand «fields»
}

func (m *Member) Say(text string) {
	for _, f := range m.Friends { «send»
		fmt.Printf("%s got '%s' from %s\\n", f.Name, text, m.Name)
	}
}

func main() {
	asha, ben, chen := &Member{Name: "Asha"}, &Member{Name: "Ben"}, &Member{Name: "Chen"}
	asha.Friends = []*Member{ben, chen} «wire»
	ben.Friends = []*Member{asha, chen}
	chen.Friends = []*Member{asha, ben}
	asha.Say("Pizza tonight?")
	// Dan joins? Edit all three lists. Mute? Edit every Say(). «edit»
}
`,

  antiPython: `
class Member:
    def __init__(self, name):
        self.name = name
        self.friends = []  # everyone else, by hand  «fields»

    def say(self, text):
        for f in self.friends:  «send»
            f.receive(self.name, text)

    def receive(self, sender, text):
        print(f"{self.name} got '{text}' from {sender}")


asha, ben, chen = Member("Asha"), Member("Ben"), Member("Chen")
asha.friends = [ben, chen]  «wire»
ben.friends = [asha, chen]
chen.friends = [asha, ben]
asha.say("Pizza tonight?")
# Dan joins? Edit all three lists. Mute? Edit every say().  «edit»
`,

  antiRust: `
struct Member {
    name: String,
    friends: Vec<usize>, // everyone else, by hand «fields»
}

impl Member {
    fn say(&self, people: &[Member], text: &str) {
        for &i in &self.friends { «send»
            println!("{} got '{}' from {}", people[i].name, text, self.name);
        }
    }
}

fn main() {
    let people = vec![
        Member { name: "Asha".to_string(), friends: vec![1, 2] }, «wire»
        Member { name: "Ben".to_string(), friends: vec![0, 2] },
        Member { name: "Chen".to_string(), friends: vec![0, 1] },
    ];
    people[0].say(&people, "Pizza tonight?");
    // Dan joins? Edit all three lists. Mute? Edit every say(). «edit»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
