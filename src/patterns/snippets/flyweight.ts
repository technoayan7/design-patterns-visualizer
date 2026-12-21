import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

// Shared, read-only style: created once, used by thousands of letters.
record Font(String name, int size, boolean bold) {} «font»

class FontFactory {
    private final Map<String, Font> fonts = new HashMap<>();
    Font get(String name, int size, boolean bold) {
        String key = name + size + bold; «key»
        return fonts.computeIfAbsent(key, k -> new Font(name, size, bold)); «reuse»
    }
    int count() { return fonts.size(); }
}

// Each letter keeps only its own character and position.
record Letter(char ch, int position, Font font) {} «letter»

class Main {
    public static void main(String[] args) {
        FontFactory factory = new FontFactory(); «factory»
        List<Letter> letters = new ArrayList<>();
        for (int i = 0; i < 1000; i++) {
            boolean bold = i % 10 == 0; // every 10th letter is bold «loop»
            Font font = factory.get("Arial", 12, bold); «get»
            letters.add(new Letter('a', i, font)); «store»
        }
        System.out.println("Letters: " + letters.size());
        System.out.println("Font objects: " + factory.count()); «result»
        System.out.println("Same font? " + (letters.get(1).font() == letters.get(2).font())); «same»
    }
}
`,
  cpp: `
#include <iostream>
#include <map>
#include <memory>
#include <string>
#include <vector>

// Shared, read-only style: created once, used by thousands of letters.
struct Font { «font»
  std::string name;
  int size;
  bool bold;
};

class FontFactory {
  std::map<std::string, std::shared_ptr<Font>> fonts;

public:
  std::shared_ptr<Font> get(const std::string& name, int size, bool bold) {
    std::string key = name + std::to_string(size) + (bold ? "b" : ""); «key»
    if (!fonts.count(key)) fonts[key] = std::make_shared<Font>(Font{name, size, bold}); «reuse»
    return fonts[key];
  }
  size_t count() const { return fonts.size(); }
};

// Each letter keeps only its own character and position.
struct Letter { «letter»
  char ch;
  int position;
  std::shared_ptr<Font> font;
};

int main() {
  FontFactory factory; «factory»
  std::vector<Letter> letters;
  for (int i = 0; i < 1000; i++) {
    bool bold = i % 10 == 0; // every 10th letter is bold «loop»
    auto font = factory.get("Arial", 12, bold); «get»
    letters.push_back({'a', i, font}); «store»
  }
  std::cout << "Letters: " << letters.size() << "\\n";
  std::cout << "Font objects: " << factory.count() << "\\n"; «result»
  std::cout << "Same font? " << (letters[1].font == letters[2].font ? "yes" : "no") << "\\n"; «same»
}
`,
  go: `
package main

import "fmt"

// Shared, read-only style: created once, used by thousands of letters.
type Font struct { «font»
	Name string
	Size int
	Bold bool
}

type FontFactory struct{ fonts map[string]*Font }

func (f *FontFactory) Get(name string, size int, bold bool) *Font {
	key := fmt.Sprint(name, size, bold) «key»
	if f.fonts[key] == nil {
		f.fonts[key] = &Font{name, size, bold} «reuse»
	}
	return f.fonts[key]
}

// Each letter keeps only its own character and position.
type Letter struct { «letter»
	Ch       rune
	Position int
	Font     *Font
}

func main() {
	factory := &FontFactory{fonts: map[string]*Font{}} «factory»
	var letters []Letter
	for i := 0; i < 1000; i++ {
		bold := i%10 == 0 // every 10th letter is bold «loop»
		font := factory.Get("Arial", 12, bold) «get»
		letters = append(letters, Letter{'a', i, font}) «store»
	}
	fmt.Println("Letters:", len(letters))
	fmt.Println("Font objects:", len(factory.fonts)) «result»
	fmt.Println("Same font?", letters[1].Font == letters[2].Font) «same»
}
`,
  python: `
from dataclasses import dataclass


# Shared, read-only style: created once, used by thousands of letters.
@dataclass(frozen=True)
class Font:  «font»
    name: str
    size: int
    bold: bool


class FontFactory:
    def __init__(self):
        self.fonts = {}

    def get(self, name, size, bold):
        key = (name, size, bold)  «key»
        if key not in self.fonts:
            self.fonts[key] = Font(name, size, bold)  «reuse»
        return self.fonts[key]


# Each letter keeps only its own character and position.
@dataclass
class Letter:  «letter»
    ch: str
    position: int
    font: Font


factory = FontFactory()  «factory»
letters = []
for i in range(1000):
    bold = i % 10 == 0  # every 10th letter is bold  «loop»
    font = factory.get("Arial", 12, bold)  «get»
    letters.append(Letter("a", i, font))  «store»
print("Letters:", len(letters))
print("Font objects:", len(factory.fonts))  «result»
print("Same font?", letters[1].font is letters[2].font)  «same»
`,
  rust: `
use std::collections::HashMap;
use std::rc::Rc;

// Shared, read-only style: created once, used by thousands of letters.
struct Font { «font»
    name: String,
    size: u32,
    bold: bool,
}

struct FontFactory {
    fonts: HashMap<String, Rc<Font>>,
}

impl FontFactory {
    fn get(&mut self, name: &str, size: u32, bold: bool) -> Rc<Font> {
        let key = format!("{}{}{}", name, size, bold); «key»
        let font = self.fonts.entry(key).or_insert_with(|| Rc::new(Font { name: name.to_string(), size, bold })); «reuse»
        Rc::clone(font)
    }
}

// Each letter keeps only its own character and position.
struct Letter { «letter»
    ch: char,
    position: usize,
    font: Rc<Font>,
}

fn main() {
    let mut factory = FontFactory { fonts: HashMap::new() }; «factory»
    let mut letters = Vec::new();
    for i in 0..1000 {
        let bold = i % 10 == 0; // every 10th letter is bold «loop»
        let font = factory.get("Arial", 12, bold); «get»
        letters.push(Letter { ch: 'a', position: i, font }); «store»
    }
    println!("Letters: {}", letters.len());
    println!("Font objects: {}", factory.fonts.len()); «result»
    println!("Same font? {}", Rc::ptr_eq(&letters[1].font, &letters[2].font)); «same»
}
`,
  antiJava: `
import java.util.ArrayList;
import java.util.List;

record Font(String name, int size, boolean bold) {}

// Every letter carries its own full copy of the font.
record Letter(char ch, int position, Font font) {}

class Main {
    public static void main(String[] args) {
        List<Letter> letters = new ArrayList<>(); «a-doc»
        int fontsMade = 0;
        for (int i = 0; i < 1000; i++) {
            boolean bold = i % 10 == 0;
            Font font = new Font("Arial", 12, bold); // a brand-new copy every time «new-font»
            fontsMade++;
            letters.add(new Letter('a', i, font)); «a-store»
        }
        System.out.println("Letters: " + letters.size());
        System.out.println("Font objects: " + fontsMade); «a-count»
        System.out.println("Same font? " + (letters.get(1).font() == letters.get(2).font())); «a-same»
    }
}
`,
  antiCpp: `
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Font {
  std::string name;
  int size;
  bool bold;
};

// Every letter carries its own full copy of the font.
struct Letter {
  char ch;
  int position;
  std::shared_ptr<Font> font;
};

int main() {
  std::vector<Letter> letters; «a-doc»
  int fontsMade = 0;
  for (int i = 0; i < 1000; i++) {
    bool bold = i % 10 == 0;
    auto font = std::make_shared<Font>(Font{"Arial", 12, bold}); // a brand-new copy every time «new-font»
    fontsMade++;
    letters.push_back({'a', i, font}); «a-store»
  }
  std::cout << "Letters: " << letters.size() << "\\n";
  std::cout << "Font objects: " << fontsMade << "\\n"; «a-count»
  std::cout << "Same font? " << (letters[1].font == letters[2].font ? "yes" : "no") << "\\n"; «a-same»
}
`,
  antiGo: `
package main

import "fmt"

type Font struct {
	Name string
	Size int
	Bold bool
}

// Every letter carries its own full copy of the font.
type Letter struct {
	Ch       rune
	Position int
	Font     *Font
}

func main() {
	var letters []Letter «a-doc»
	fontsMade := 0
	for i := 0; i < 1000; i++ {
		bold := i%10 == 0
		font := &Font{"Arial", 12, bold} // a brand-new copy every time «new-font»
		fontsMade++
		letters = append(letters, Letter{'a', i, font}) «a-store»
	}
	fmt.Println("Letters:", len(letters))
	fmt.Println("Font objects:", fontsMade) «a-count»
	fmt.Println("Same font?", letters[1].Font == letters[2].Font) «a-same»
}
`,
  antiPython: `
from dataclasses import dataclass


@dataclass
class Font:
    name: str
    size: int
    bold: bool


# Every letter carries its own full copy of the font.
@dataclass
class Letter:
    ch: str
    position: int
    font: Font


letters = []  «a-doc»
fonts_made = 0
for i in range(1000):
    font = Font("Arial", 12, i % 10 == 0)  # a brand-new copy every time  «new-font»
    fonts_made += 1
    letters.append(Letter("a", i, font))  «a-store»
print("Letters:", len(letters))
print("Font objects:", fonts_made)  «a-count»
print("Same font?", letters[1].font is letters[2].font)  «a-same»
`,
  antiRust: `
struct Font {
    name: String,
    size: u32,
    bold: bool,
}

// Every letter carries its own full copy of the font.
struct Letter {
    ch: char,
    position: usize,
    font: Box<Font>,
}

fn main() {
    let mut letters = Vec::new(); «a-doc»
    let mut fonts_made = 0;
    for i in 0..1000 {
        let bold = i % 10 == 0;
        let font = Box::new(Font { name: "Arial".to_string(), size: 12, bold }); // a brand-new copy every time «new-font»
        fonts_made += 1;
        letters.push(Letter { ch: 'a', position: i, font }); «a-store»
    }
    println!("Letters: {}", letters.len());
    println!("Font objects: {}", fonts_made); «a-count»
    println!("Same font? {}", std::ptr::eq(&*letters[1].font, &*letters[2].font)); «a-same»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
