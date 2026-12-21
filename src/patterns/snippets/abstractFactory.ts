import type { PatternSnippets } from "../types";

const s = {
  java: `
interface Button { String draw(); }
interface Checkbox { String draw(); }

// One factory makes a whole matching set.
interface ThemeFactory { «factory»
    Button createButton();
    Checkbox createCheckbox();
}

class LightTheme implements ThemeFactory { «light»
    public Button createButton() { return () -> "white button"; }
    public Checkbox createCheckbox() { return () -> "white checkbox"; }
}

class DarkTheme implements ThemeFactory { «dark»
    public Button createButton() { return () -> "black button"; }
    public Checkbox createCheckbox() { return () -> "black checkbox"; }
}

class SettingsScreen {
    static void draw(ThemeFactory theme) {
        Button button = theme.createButton(); «button»
        Checkbox checkbox = theme.createCheckbox(); «checkbox»
        System.out.println(button.draw() + " + " + checkbox.draw()); «draw»
    }

    public static void main(String[] args) {
        draw(new LightTheme()); «pick»
        draw(new DarkTheme()); «pick-dark»
    }
}
`,
  cpp: `
#include <iostream>
#include <memory>
#include <string>

struct Button { virtual ~Button() = default; virtual std::string draw() const = 0; };
struct Checkbox { virtual ~Checkbox() = default; virtual std::string draw() const = 0; };

// One factory makes a whole matching set.
struct ThemeFactory { «factory»
  virtual ~ThemeFactory() = default;
  virtual std::unique_ptr<Button> createButton() const = 0;
  virtual std::unique_ptr<Checkbox> createCheckbox() const = 0;
};

struct WhiteButton : Button { std::string draw() const override { return "white button"; } };
struct WhiteCheckbox : Checkbox { std::string draw() const override { return "white checkbox"; } };
struct BlackButton : Button { std::string draw() const override { return "black button"; } };
struct BlackCheckbox : Checkbox { std::string draw() const override { return "black checkbox"; } };

struct LightTheme : ThemeFactory { «light»
  std::unique_ptr<Button> createButton() const override { return std::make_unique<WhiteButton>(); }
  std::unique_ptr<Checkbox> createCheckbox() const override { return std::make_unique<WhiteCheckbox>(); }
};

struct DarkTheme : ThemeFactory { «dark»
  std::unique_ptr<Button> createButton() const override { return std::make_unique<BlackButton>(); }
  std::unique_ptr<Checkbox> createCheckbox() const override { return std::make_unique<BlackCheckbox>(); }
};

void drawScreen(const ThemeFactory& theme) {
  auto button = theme.createButton(); «button»
  auto checkbox = theme.createCheckbox(); «checkbox»
  std::cout << button->draw() << " + " << checkbox->draw() << "\\n"; «draw»
}

int main() {
  drawScreen(LightTheme{}); «pick»
  drawScreen(DarkTheme{}); «pick-dark»
}
`,
  go: `
package main

import "fmt"

type Button interface{ Draw() string }
type Checkbox interface{ Draw() string }

// One factory makes a whole matching set.
type ThemeFactory interface { «factory»
	CreateButton() Button
	CreateCheckbox() Checkbox
}

// A widget that just draws its label.
type widget string

func (w widget) Draw() string { return string(w) }

type LightTheme struct{} «light»

func (LightTheme) CreateButton() Button     { return widget("white button") }
func (LightTheme) CreateCheckbox() Checkbox { return widget("white checkbox") }

type DarkTheme struct{} «dark»

func (DarkTheme) CreateButton() Button     { return widget("black button") }
func (DarkTheme) CreateCheckbox() Checkbox { return widget("black checkbox") }

func drawScreen(theme ThemeFactory) {
	button := theme.CreateButton() «button»
	checkbox := theme.CreateCheckbox() «checkbox»
	fmt.Println(button.Draw() + " + " + checkbox.Draw()) «draw»
}

func main() {
	drawScreen(LightTheme{}) «pick»
	drawScreen(DarkTheme{}) «pick-dark»
}
`,
  python: `
from abc import ABC, abstractmethod


class Widget:
    def __init__(self, label: str):
        self.label = label

    def draw(self) -> str:
        return self.label


# One factory makes a whole matching set.
class ThemeFactory(ABC): «factory»
    @abstractmethod
    def create_button(self) -> Widget: ...

    @abstractmethod
    def create_checkbox(self) -> Widget: ...


class LightTheme(ThemeFactory): «light»
    def create_button(self): return Widget("white button")
    def create_checkbox(self): return Widget("white checkbox")


class DarkTheme(ThemeFactory): «dark»
    def create_button(self): return Widget("black button")
    def create_checkbox(self): return Widget("black checkbox")


def draw_screen(theme: ThemeFactory):
    button = theme.create_button() «button»
    checkbox = theme.create_checkbox() «checkbox»
    print(button.draw() + " + " + checkbox.draw()) «draw»


draw_screen(LightTheme()) «pick»
draw_screen(DarkTheme()) «pick-dark»
`,
  rust: `
trait Widget {
    fn draw(&self) -> String;
}

// A widget that just draws its label.
struct Label(String);
impl Widget for Label {
    fn draw(&self) -> String { self.0.clone() }
}

// One factory makes a whole matching set.
trait ThemeFactory { «factory»
    fn create_button(&self) -> Box<dyn Widget>;
    fn create_checkbox(&self) -> Box<dyn Widget>;
}

struct LightTheme; «light»
impl ThemeFactory for LightTheme {
    fn create_button(&self) -> Box<dyn Widget> { Box::new(Label("white button".to_string())) }
    fn create_checkbox(&self) -> Box<dyn Widget> { Box::new(Label("white checkbox".to_string())) }
}

struct DarkTheme; «dark»
impl ThemeFactory for DarkTheme {
    fn create_button(&self) -> Box<dyn Widget> { Box::new(Label("black button".to_string())) }
    fn create_checkbox(&self) -> Box<dyn Widget> { Box::new(Label("black checkbox".to_string())) }
}

fn draw_screen(theme: &dyn ThemeFactory) {
    let button = theme.create_button(); «button»
    let checkbox = theme.create_checkbox(); «checkbox»
    println!("{} + {}", button.draw(), checkbox.draw()); «draw»
}

fn main() {
    draw_screen(&LightTheme); «pick»
    draw_screen(&DarkTheme); «pick-dark»
}
`,
  antiJava: `
class SettingsScreen {
    final boolean dark;
    SettingsScreen(boolean dark) { this.dark = dark; }

    // Every widget repeats the same theme check...
    String drawButton() { return dark ? "black button" : "white button"; } «button»
    String drawCheckbox() { return "white checkbox"; } // ...except this one forgot «checkbox»
    // Blue theme? Edit every ?: in every screen. «todo»

    void draw() { System.out.println(drawButton() + " + " + drawCheckbox()); } «draw»

    public static void main(String[] args) {
        new SettingsScreen(false).draw(); «light»
        new SettingsScreen(true).draw(); «breaks»
    }
}
`,
  antiCpp: `
#include <iostream>
#include <string>

struct SettingsScreen {
  bool dark;

  // Every widget repeats the same theme check...
  std::string drawButton() const { return dark ? "black button" : "white button"; } «button»
  std::string drawCheckbox() const { return "white checkbox"; }  // ...except this one forgot «checkbox»
  // Blue theme? Edit every ?: in every screen. «todo»

  void draw() const { std::cout << drawButton() << " + " << drawCheckbox() << "\\n"; } «draw»
};

int main() {
  SettingsScreen{false}.draw(); «light»
  SettingsScreen{true}.draw(); «breaks»
}
`,
  antiGo: `
package main

import "fmt"

type SettingsScreen struct{ dark bool }

// Every widget repeats the same theme check...
func (s SettingsScreen) drawButton() string {
	if s.dark {
		return "black button"
	}
	return "white button" «button»
}

// ...except this one forgot.
func (s SettingsScreen) drawCheckbox() string { return "white checkbox" } «checkbox»

// Blue theme? Edit every check in every screen. «todo»
func (s SettingsScreen) draw() { fmt.Println(s.drawButton() + " + " + s.drawCheckbox()) } «draw»

func main() {
	SettingsScreen{dark: false}.draw() «light»
	SettingsScreen{dark: true}.draw() «breaks»
}
`,
  antiPython: `
class SettingsScreen:
    def __init__(self, dark: bool):
        self.dark = dark

    # Every widget repeats the same theme check...
    def draw_button(self):
        return "black button" if self.dark else "white button" «button»

    def draw_checkbox(self):
        return "white checkbox"  # ...except this one forgot «checkbox»

    # Blue theme? Edit every check in every screen. «todo»
    def draw(self):
        print(self.draw_button() + " + " + self.draw_checkbox()) «draw»


SettingsScreen(dark=False).draw() «light»
SettingsScreen(dark=True).draw() «breaks»
`,
  antiRust: `
struct SettingsScreen {
    dark: bool,
}

impl SettingsScreen {
    // Every widget repeats the same theme check...
    fn draw_button(&self) -> &str { if self.dark { "black button" } else { "white button" } } «button»
    fn draw_checkbox(&self) -> &str { "white checkbox" } // ...except this one forgot «checkbox»
    // Blue theme? Edit every check in every screen. «todo»

    fn draw(&self) { println!("{} + {}", self.draw_button(), self.draw_checkbox()); } «draw»
}

fn main() {
    SettingsScreen { dark: false }.draw(); «light»
    SettingsScreen { dark: true }.draw(); «breaks»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
