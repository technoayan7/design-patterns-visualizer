import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.*;

class Catalog { // write side: the librarian's own record
    final Map<String, String> books = new LinkedHashMap<>(Map.of("Harry Potter", "on shelf", "Matilda", "lent"));
}

record Librarian(Catalog catalog) { // handles commands
    void lend(String title) { catalog.books.put(title, "lent"); } «lend»
    void takeBack(String title) { catalog.books.put(title, "on shelf"); } «return»
}

class NoticeBoard { // read side: just what readers need
    private List<String> available = List.of();
    void refresh(Catalog catalog) {
        available = catalog.books.entrySet().stream()
            .filter(e -> e.getValue().equals("on shelf")).map(Map.Entry::getKey).toList(); «refresh»
    }
    String show() { return "available: " + String.join(", ", available); } «show»
}

class Main {
    public static void main(String[] args) {
        Catalog catalog = new Catalog();
        NoticeBoard board = new NoticeBoard();
        Librarian librarian = new Librarian(catalog);
        board.refresh(catalog); «init»
        librarian.lend("Harry Potter"); «cmd»
        librarian.takeBack("Matilda");
        System.out.println("before refresh -> " + board.show()); // a moment out of date «stale»
        board.refresh(catalog); // a moment later «sync»
        System.out.println("after refresh  -> " + board.show()); «fresh»
    }
}
`,
  cpp: `
#include <iostream>
#include <map>
#include <string>
using namespace std;

struct Catalog { // write side: the librarian's own record
    map<string, string> books = {{"Harry Potter", "on shelf"}, {"Matilda", "lent"}};
};

struct Librarian { // handles commands
    Catalog& catalog;
    void lend(const string& title) { catalog.books[title] = "lent"; } «lend»
    void takeBack(const string& title) { catalog.books[title] = "on shelf"; } «return»
};

struct NoticeBoard { // read side: just what readers need
    string available;
    void refresh(const Catalog& catalog) {
        available.clear();
        for (const auto& [title, status] : catalog.books)
            if (status == "on shelf") available += title + " "; «refresh»
    }
    string show() const { return "available: " + available; } «show»
};

int main() {
    Catalog catalog;
    NoticeBoard board;
    Librarian librarian{catalog};
    board.refresh(catalog); «init»
    librarian.lend("Harry Potter"); «cmd»
    librarian.takeBack("Matilda");
    cout << "before refresh -> " << board.show() << endl; // a moment out of date «stale»
    board.refresh(catalog); // a moment later «sync»
    cout << "after refresh  -> " << board.show() << endl; «fresh»
}
`,
  go: `
package main

import "fmt"

// Catalog is the write side: the librarian's own record.
type Catalog struct{ books map[string]string }

// Librarian handles commands.
type Librarian struct{ catalog *Catalog }

func (l Librarian) Lend(title string)     { l.catalog.books[title] = "lent" } «lend»
func (l Librarian) TakeBack(title string) { l.catalog.books[title] = "on shelf" } «return»

// NoticeBoard is the read side: just what readers need.
type NoticeBoard struct{ available []string }

func (b *NoticeBoard) Refresh(c *Catalog) {
	b.available = nil
	for title, status := range c.books {
		if status == "on shelf" {
			b.available = append(b.available, title) «refresh»
		}
	}
}

func (b *NoticeBoard) Show() string { return fmt.Sprint("available: ", b.available) } «show»

func main() {
	catalog := &Catalog{map[string]string{"Harry Potter": "on shelf", "Matilda": "lent"}}
	board, librarian := &NoticeBoard{}, Librarian{catalog}
	board.Refresh(catalog) «init»
	librarian.Lend("Harry Potter") «cmd»
	librarian.TakeBack("Matilda")
	fmt.Println("before refresh ->", board.Show()) // a moment out of date «stale»
	board.Refresh(catalog) // a moment later «sync»
	fmt.Println("after refresh  ->", board.Show()) «fresh»
}
`,
  python: `
class Catalog:  # write side: the librarian's own record
    def __init__(self):
        self.books = {"Harry Potter": "on shelf", "Matilda": "lent"}


class Librarian:  # handles commands
    def __init__(self, catalog):
        self.catalog = catalog

    def lend(self, title):
        self.catalog.books[title] = "lent"  «lend»

    def take_back(self, title):
        self.catalog.books[title] = "on shelf"  «return»


class NoticeBoard:  # read side: just what readers need
    def __init__(self):
        self.available = []

    def refresh(self, catalog):
        self.available = [t for t, s in catalog.books.items() if s == "on shelf"]  «refresh»

    def show(self):
        return "available: " + ", ".join(self.available)  «show»


catalog, board = Catalog(), NoticeBoard()
librarian = Librarian(catalog)
board.refresh(catalog)  «init»
librarian.lend("Harry Potter")  «cmd»
librarian.take_back("Matilda")
print("before refresh ->", board.show())  # a moment out of date  «stale»
board.refresh(catalog)  # a moment later  «sync»
print("after refresh  ->", board.show())  «fresh»
`,
  rust: `
use std::collections::BTreeMap;

struct Catalog { books: BTreeMap<String, String> } // write side: the librarian's own record

struct Librarian; // handles commands

impl Librarian {
    fn lend(&self, c: &mut Catalog, title: &str) { c.books.insert(title.to_string(), "lent".to_string()); } «lend»
    fn take_back(&self, c: &mut Catalog, title: &str) { c.books.insert(title.to_string(), "on shelf".to_string()); } «return»
}

struct NoticeBoard { available: Vec<String> } // read side: just what readers need

impl NoticeBoard {
    fn refresh(&mut self, c: &Catalog) {
        self.available = c.books.iter().filter(|(_, s)| s.as_str() == "on shelf").map(|(t, _)| t.clone()).collect(); «refresh»
    }
    fn show(&self) -> String { format!("available: {}", self.available.join(", ")) } «show»
}

fn main() {
    let mut catalog = Catalog { books: BTreeMap::new() };
    catalog.books.insert("Harry Potter".to_string(), "on shelf".to_string());
    catalog.books.insert("Matilda".to_string(), "lent".to_string());
    let (mut board, librarian) = (NoticeBoard { available: vec![] }, Librarian);
    board.refresh(&catalog); «init»
    librarian.lend(&mut catalog, "Harry Potter"); «cmd»
    librarian.take_back(&mut catalog, "Matilda");
    println!("before refresh -> {}", board.show()); // a moment out of date «stale»
    board.refresh(&catalog); // a moment later «sync»
    println!("after refresh  -> {}", board.show()); «fresh»
}
`,
  antiJava: `
import java.util.*;

class Main {
    public static void main(String[] args) {
        // one register for everything
        Map<String, String> register = new LinkedHashMap<>(Map.of("Harry Potter", "on shelf", "Matilda", "lent"));
        register.put("Harry Potter", "lent"); // the librarian writes... «write»
        register.put("Matilda", "on shelf");
        for (String reader : List.of("Asha", "Ben", "Chen")) { // ...every reader scans every row «scan»
            List<String> free = new ArrayList<>();
            for (var e : register.entrySet()) if (e.getValue().equals("on shelf")) free.add(e.getKey()); «filter»
            System.out.println(reader + " sees: " + free);
        }
        register.put("Matilda", "on shelf??"); // a reader scribbles in it too «scribble»
        System.out.println("register now: " + register); «mess»
    }
}
`,
  antiCpp: `
#include <iostream>
#include <map>
#include <string>
using namespace std;

int main() {
    // one register for everything
    map<string, string> reg = {{"Harry Potter", "on shelf"}, {"Matilda", "lent"}};
    reg["Harry Potter"] = "lent"; // the librarian writes... «write»
    reg["Matilda"] = "on shelf";
    for (string reader : {"Asha", "Ben", "Chen"}) { // ...every reader scans every row «scan»
        string free;
        for (const auto& [title, status] : reg) if (status == "on shelf") free += title; «filter»
        cout << reader << " sees: " << free << endl;
    }
    reg["Matilda"] = "on shelf??"; // a reader scribbles in it too «scribble»
    cout << "register now: Matilda = " << reg["Matilda"] << endl; «mess»
}
`,
  antiGo: `
package main

import "fmt"

func main() {
	// one register for everything
	register := map[string]string{"Harry Potter": "on shelf", "Matilda": "lent"}
	register["Harry Potter"] = "lent" // the librarian writes... «write»
	register["Matilda"] = "on shelf"
	for _, reader := range []string{"Asha", "Ben", "Chen"} { // ...every reader scans every row «scan»
		free := []string{}
		for title, status := range register {
			if status == "on shelf" {
				free = append(free, title) «filter»
			}
		}
		fmt.Println(reader, "sees:", free)
	}
	register["Matilda"] = "on shelf??" // a reader scribbles in it too «scribble»
	fmt.Println("register now:", register) «mess»
}
`,
  antiPython: `
# one register for everything
register = {"Harry Potter": "on shelf", "Matilda": "lent"}

register["Harry Potter"] = "lent"  # the librarian writes...  «write»
register["Matilda"] = "on shelf"

for reader in ["Asha", "Ben", "Chen"]:  # ...every reader scans every row  «scan»
    free = [t for t, s in register.items() if s == "on shelf"]  «filter»
    print(f"{reader} sees: {free}")

register["Matilda"] = "on shelf??"  # a reader scribbles in it too  «scribble»
print("register now:", register)  «mess»
`,
  antiRust: `
use std::collections::BTreeMap;

fn main() {
    // one register for everything
    let mut register = BTreeMap::new();
    register.insert("Harry Potter", "on shelf");
    register.insert("Matilda", "lent");
    register.insert("Harry Potter", "lent"); // the librarian writes... «write»
    register.insert("Matilda", "on shelf");
    for reader in ["Asha", "Ben", "Chen"] { // ...every reader scans every row «scan»
        let free: Vec<&str> = register.iter().filter(|(_, s)| **s == "on shelf").map(|(t, _)| *t).collect(); «filter»
        println!("{reader} sees: {free:?}");
    }
    register.insert("Matilda", "on shelf??"); // a reader scribbles in it too «scribble»
    println!("register now: {register:?}"); «mess»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
