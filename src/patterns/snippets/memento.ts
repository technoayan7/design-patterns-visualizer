import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.ArrayDeque;
import java.util.Deque;

class Editor {
    private String text = "";

    // A sealed box: History can hold it, only Editor can read it.
    static final class Snapshot {
        private final String text;
        private Snapshot(String text) { this.text = text; }
    }

    void type(String words) { text += words; }
    Snapshot save() { return new Snapshot(text); } «save»
    void restore(Snapshot s) { text = s.text; } «restore»
    String current() { return text; }
}

class History {
    private final Deque<Editor.Snapshot> stack = new ArrayDeque<>();
    void push(Editor.Snapshot s) { stack.push(s); }
    Editor.Snapshot pop() { return stack.pop(); }
}

class Main {
    public static void main(String[] args) {
        Editor editor = new Editor(); «new»
        History history = new History();
        for (String words : new String[] {"Buy ", "milk ", "and cake"}) {
            history.push(editor.save()); «push»
            editor.type(words); «type»
        }
        System.out.println("Now:  " + editor.current());
        editor.restore(history.pop()); «undo»
        System.out.println("Undo: " + editor.current());
    }
}
`,

  cpp: `
#include <initializer_list>
#include <iostream>
#include <string>
#include <vector>

class Snapshot {
    std::string text;                          // private...
    explicit Snapshot(const std::string& t) : text(t) {}
    friend class Editor;                       // ...only Editor can open it
};

class Editor {
    std::string text;
public:
    void type(const std::string& words) { text += words; }
    Snapshot save() const { return Snapshot(text); } «save»
    void restore(const Snapshot& s) { text = s.text; } «restore»
    const std::string& current() const { return text; }
};

class History {
    std::vector<Snapshot> stack;
public:
    void push(const Snapshot& s) { stack.push_back(s); }
    Snapshot pop() { Snapshot last = stack.back(); stack.pop_back(); return last; }
};

int main() {
    Editor editor; History history; «new»
    for (const char* words : {"Buy ", "milk ", "and cake"}) {
        history.push(editor.save()); «push»
        editor.type(words); «type»
    }
    std::cout << "Now:  " << editor.current() << "\\n";
    editor.restore(history.pop()); «undo»
    std::cout << "Undo: " << editor.current() << "\\n";
}
`,

  go: `
package main

import "fmt"

// Snapshot is a sealed box: its field is unexported, only Editor uses it.
type Snapshot struct{ text string }

type Editor struct{ text string }

func (e *Editor) Type(words string)  { e.text += words }
func (e *Editor) Save() Snapshot     { return Snapshot{e.text} } «save»
func (e *Editor) Restore(s Snapshot) { e.text = s.text } «restore»

type History struct{ stack []Snapshot }

func (h *History) Push(s Snapshot) { h.stack = append(h.stack, s) }

func (h *History) Pop() Snapshot {
	last := h.stack[len(h.stack)-1]
	h.stack = h.stack[:len(h.stack)-1]
	return last
}

func main() {
	editor, history := &Editor{}, &History{} «new»
	for _, words := range []string{"Buy ", "milk ", "and cake"} {
		history.Push(editor.Save()) «push»
		editor.Type(words) «type»
	}
	fmt.Println("Now: ", editor.text)
	editor.Restore(history.Pop()) «undo»
	fmt.Println("Undo:", editor.text)
}
`,

  python: `
class Snapshot:
    """A sealed box: only Editor looks inside."""
    def __init__(self, text):
        self._text = text


class Editor:
    def __init__(self):
        self._text = ""

    def type(self, words):
        self._text += words

    def save(self):
        return Snapshot(self._text)  «save»

    def restore(self, snapshot):
        self._text = snapshot._text  «restore»

    def current(self):
        return self._text


editor, history = Editor(), []  «new»
for words in ["Buy ", "milk ", "and cake"]:
    history.append(editor.save())  «push»
    editor.type(words)  «type»
print("Now: ", editor.current())
editor.restore(history.pop())  «undo»
print("Undo:", editor.current())
`,

  rust: `
mod notes {
    pub struct Snapshot {
        text: String, // private: only code in this module can read it
    }

    pub struct Editor {
        text: String,
    }

    impl Editor {
        pub fn new() -> Self { Editor { text: String::new() } }
        pub fn type_text(&mut self, words: &str) { self.text.push_str(words); }
        pub fn save(&self) -> Snapshot { Snapshot { text: self.text.clone() } } «save»
        pub fn restore(&mut self, s: Snapshot) { self.text = s.text; } «restore»
        pub fn current(&self) -> String { self.text.clone() }
    }
}

use notes::{Editor, Snapshot};

fn main() {
    let mut editor = Editor::new(); «new»
    let mut history: Vec<Snapshot> = Vec::new();
    for words in ["Buy ", "milk ", "and cake"] {
        history.push(editor.save()); «push»
        editor.type_text(words); «type»
    }
    println!("Now:  {}", editor.current());
    editor.restore(history.pop().unwrap()); «undo»
    println!("Undo: {}", editor.current());
}
`,

  antiJava: `
import java.util.ArrayDeque;
import java.util.Deque;

class Editor {
    public String text = "";   // wide open so outsiders can copy it «fields»
    public int fontSize = 12;
}

class Main {
    public static void main(String[] args) {
        Editor editor = new Editor();
        Deque<String> history = new ArrayDeque<>();
        history.push(editor.text); «copy»
        editor.text += "Buy milk"; «edit»
        editor.fontSize = 20;
        editor.text = history.pop(); «undo»
        System.out.println("text='" + editor.text + "' font=" + editor.fontSize); // font is still 20! «bug»
    }
}
`,

  antiCpp: `
#include <iostream>
#include <string>
#include <vector>

struct Editor {
    std::string text;      // wide open so outsiders can copy it «fields»
    int fontSize = 12;
};

int main() {
    Editor editor;
    std::vector<std::string> history;
    history.push_back(editor.text); «copy»
    editor.text += "Buy milk"; «edit»
    editor.fontSize = 20;
    editor.text = history.back(); history.pop_back(); «undo»
    std::cout << "text='" << editor.text << "' font=" << editor.fontSize << "\\n"; // font is still 20! «bug»
}
`,

  antiGo: `
package main

import "fmt"

type Editor struct {
	Text     string // wide open so outsiders can copy it «fields»
	FontSize int
}

func main() {
	editor := &Editor{FontSize: 12}
	history := []string{}
	history = append(history, editor.Text) «copy»
	editor.Text += "Buy milk" «edit»
	editor.FontSize = 20
	editor.Text, history = history[len(history)-1], history[:len(history)-1] «undo»
	fmt.Printf("text='%s' font=%d\\n", editor.Text, editor.FontSize) // font is still 20! «bug»
}
`,

  antiPython: `
class Editor:
    def __init__(self):
        self.text = ""  # wide open so outsiders can copy it  «fields»
        self.font_size = 12


editor, history = Editor(), []
history.append(editor.text)  «copy»
editor.text += "Buy milk"  «edit»
editor.font_size = 20
editor.text = history.pop()  «undo»
print(f"text='{editor.text}' font={editor.font_size}")  # font is still 20!  «bug»
`,

  antiRust: `
struct Editor {
    pub text: String, // wide open so outsiders can copy it «fields»
    pub font_size: u32,
}

fn main() {
    let mut editor = Editor { text: String::new(), font_size: 12 };
    let mut history: Vec<String> = Vec::new();
    history.push(editor.text.clone()); «copy»
    editor.text.push_str("Buy milk"); «edit»
    editor.font_size = 20;
    editor.text = history.pop().unwrap(); «undo»
    println!("text='{}' font={}", editor.text, editor.font_size); // font is still 20! «bug»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
