import type { PatternSnippets } from "../types";

const s = {
  java: `
class Settings {
    private static Settings instance; «field»
    boolean darkMode = false;

    private Settings() { System.out.println("Settings created"); }

    static Settings getInstance() {
        if (instance == null) instance = new Settings(); «create»
        return instance;
    }
}

class Main {
    public static void main(String[] args) {
        Settings home = Settings.getInstance(); «first-call»
        Settings profile = Settings.getInstance(); «reuse»
        Settings chat = Settings.getInstance();
        profile.darkMode = true; «toggle»
        System.out.println("Home dark mode: " + home.darkMode); «read»
        System.out.println("Chat dark mode: " + chat.darkMode);
        System.out.println("Same object? " + (home == chat));
    }
}
`,
  cpp: `
#include <iostream>

class Settings {
public:
    bool darkMode = false;

    static Settings& getInstance() {
        if (!instance) instance = new Settings(); «create»
        return *instance;
    }

private:
    inline static Settings* instance = nullptr; «field»
    Settings() { std::cout << "Settings created\\n"; }
};

int main() {
    Settings& home = Settings::getInstance(); «first-call»
    Settings& profile = Settings::getInstance(); «reuse»
    Settings& chat = Settings::getInstance();
    profile.darkMode = true; «toggle»
    std::cout << std::boolalpha << "Home dark mode: " << home.darkMode << "\\n"; «read»
    std::cout << "Chat dark mode: " << chat.darkMode << "\\n";
    std::cout << "Same object? " << (&home == &chat) << "\\n";
}
`,
  go: `
package main

import "fmt"

type Settings struct{ DarkMode bool }

var instance *Settings «field»

func GetInstance() *Settings {
	if instance == nil {
		instance = &Settings{} «create»
		fmt.Println("Settings created")
	}
	return instance
}

func main() {
	home := GetInstance() «first-call»
	profile := GetInstance() «reuse»
	chat := GetInstance()
	profile.DarkMode = true «toggle»
	fmt.Println("Home dark mode:", home.DarkMode) «read»
	fmt.Println("Chat dark mode:", chat.DarkMode)
	fmt.Println("Same object?", home == chat)
}
`,
  python: `
class Settings:
    _instance = None «field»

    def __init__(self):
        self.dark_mode = False
        print("Settings created")

    @classmethod
    def get_instance(cls):
        if cls._instance is None:
            cls._instance = cls() «create»
        return cls._instance


home = Settings.get_instance() «first-call»
profile = Settings.get_instance() «reuse»
chat = Settings.get_instance()
profile.dark_mode = True «toggle»
print("Home dark mode:", home.dark_mode) «read»
print("Chat dark mode:", chat.dark_mode)
print("Same object?", home is chat)
`,
  rust: `
use std::cell::RefCell;
use std::rc::Rc;

struct Settings {
    dark_mode: bool,
}

thread_local! {
    static INSTANCE: RefCell<Option<Rc<RefCell<Settings>>>> = RefCell::new(None); «field»
}

fn get_instance() -> Rc<RefCell<Settings>> {
    INSTANCE.with(|slot| {
        let mut slot = slot.borrow_mut();
        if slot.is_none() {
            println!("Settings created");
            *slot = Some(Rc::new(RefCell::new(Settings { dark_mode: false }))); «create»
        }
        slot.as_ref().unwrap().clone()
    })
}

fn main() {
    let home = get_instance(); «first-call»
    let profile = get_instance(); «reuse»
    let chat = get_instance();
    profile.borrow_mut().dark_mode = true; «toggle»
    println!("Home dark mode: {}", home.borrow().dark_mode); «read»
    println!("Chat dark mode: {}", chat.borrow().dark_mode);
    println!("Same object? {}", Rc::ptr_eq(&home, &chat));
}
`,
  antiJava: `
class Settings {
    boolean darkMode = false;
}

class Main {
    public static void main(String[] args) {
        Settings home = new Settings(); «new-each»
        Settings profile = new Settings();
        Settings chat = new Settings();
        profile.darkMode = true; «toggle»
        System.out.println("Profile dark mode: " + profile.darkMode);
        System.out.println("Home dark mode: " + home.darkMode); «broken»
        System.out.println("Chat dark mode: " + chat.darkMode);
    }
}
`,
  antiCpp: `
#include <iostream>

struct Settings {
    bool darkMode = false;
};

int main() {
    Settings home; «new-each»
    Settings profile;
    Settings chat;
    profile.darkMode = true; «toggle»
    std::cout << std::boolalpha << "Profile dark mode: " << profile.darkMode << "\\n";
    std::cout << "Home dark mode: " << home.darkMode << "\\n"; «broken»
    std::cout << "Chat dark mode: " << chat.darkMode << "\\n";
}
`,
  antiGo: `
package main

import "fmt"

type Settings struct{ DarkMode bool }

func main() {
	home := &Settings{} «new-each»
	profile := &Settings{}
	chat := &Settings{}
	profile.DarkMode = true «toggle»
	fmt.Println("Profile dark mode:", profile.DarkMode)
	fmt.Println("Home dark mode:", home.DarkMode) «broken»
	fmt.Println("Chat dark mode:", chat.DarkMode)
}
`,
  antiPython: `
class Settings:
    def __init__(self):
        self.dark_mode = False


home = Settings() «new-each»
profile = Settings()
chat = Settings()
profile.dark_mode = True «toggle»
print("Profile dark mode:", profile.dark_mode)
print("Home dark mode:", home.dark_mode) «broken»
print("Chat dark mode:", chat.dark_mode)
`,
  antiRust: `
struct Settings {
    dark_mode: bool,
}

fn main() {
    let home = Settings { dark_mode: false }; «new-each»
    let mut profile = Settings { dark_mode: false };
    let chat = Settings { dark_mode: false };
    profile.dark_mode = true; «toggle»
    println!("Profile dark mode: {}", profile.dark_mode);
    println!("Home dark mode: {}", home.dark_mode); «broken»
    println!("Chat dark mode: {}", chat.dark_mode);
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
