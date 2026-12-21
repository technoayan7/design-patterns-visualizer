import type { PatternSnippets } from "../types";

const s = {
  java: `
class Lights {
    void dim() { System.out.println("Lights: dimmed"); }
    void on() { System.out.println("Lights: on"); }
}
class TV {
    void on() { System.out.println("TV: on"); }
    void off() { System.out.println("TV: off"); }
}
class SoundSystem {
    void volume(int level) { System.out.println("Sound: volume " + level); }
}
class PopcornMaker {
    void pop() { System.out.println("Popcorn: popping"); }
}

// One simple button that runs all the devices in the right order.
class MovieNight {
    private final Lights lights = new Lights();
    private final TV tv = new TV();
    private final SoundSystem sound = new SoundSystem();
    private final PopcornMaker popcorn = new PopcornMaker();

    void start(boolean withPopcorn) {
        if (withPopcorn) popcorn.pop(); «popcorn»
        lights.dim(); «lights»
        tv.on(); «tv»
        sound.volume(30); «sound»
    }
    void end() {
        tv.off(); «end-tv»
        lights.on(); «end-lights»
    }
}

class Main {
    public static void main(String[] args) {
        MovieNight movieNight = new MovieNight(); «create»
        movieNight.start(true); «start»
        movieNight.end(); «end»
    }
}
`,
  cpp: `
#include <iostream>

struct Lights {
  void dim() { std::cout << "Lights: dimmed\\n"; }
  void on() { std::cout << "Lights: on\\n"; }
};
struct TV {
  void on() { std::cout << "TV: on\\n"; }
  void off() { std::cout << "TV: off\\n"; }
};
struct SoundSystem {
  void volume(int level) { std::cout << "Sound: volume " << level << "\\n"; }
};
struct PopcornMaker {
  void pop() { std::cout << "Popcorn: popping\\n"; }
};

// One simple button that runs all the devices in the right order.
class MovieNight {
  Lights lights;
  TV tv;
  SoundSystem sound;
  PopcornMaker popcorn;

public:
  void start(bool withPopcorn) {
    if (withPopcorn) popcorn.pop(); «popcorn»
    lights.dim(); «lights»
    tv.on(); «tv»
    sound.volume(30); «sound»
  }
  void end() {
    tv.off(); «end-tv»
    lights.on(); «end-lights»
  }
};

int main() {
  MovieNight movieNight; «create»
  movieNight.start(true); «start»
  movieNight.end(); «end»
}
`,
  go: `
package main

import "fmt"

type Lights struct{}

func (Lights) Dim() { fmt.Println("Lights: dimmed") }
func (Lights) On()  { fmt.Println("Lights: on") }

type TV struct{}

func (TV) On()  { fmt.Println("TV: on") }
func (TV) Off() { fmt.Println("TV: off") }

type SoundSystem struct{}

func (SoundSystem) Volume(level int) { fmt.Println("Sound: volume", level) }

type PopcornMaker struct{}

func (PopcornMaker) Pop() { fmt.Println("Popcorn: popping") }

// One simple button that runs all the devices in the right order.
type MovieNight struct {
	lights  Lights
	tv      TV
	sound   SoundSystem
	popcorn PopcornMaker
}

func (m MovieNight) Start(withPopcorn bool) {
	if withPopcorn {
		m.popcorn.Pop() «popcorn»
	}
	m.lights.Dim() «lights»
	m.tv.On() «tv»
	m.sound.Volume(30) «sound»
}

func (m MovieNight) End() {
	m.tv.Off() «end-tv»
	m.lights.On() «end-lights»
}

func main() {
	movieNight := MovieNight{} «create»
	movieNight.Start(true) «start»
	movieNight.End() «end»
}
`,
  python: `
class Lights:
    def dim(self): print("Lights: dimmed")
    def on(self): print("Lights: on")


class TV:
    def on(self): print("TV: on")
    def off(self): print("TV: off")


class SoundSystem:
    def volume(self, level): print("Sound: volume", level)


class PopcornMaker:
    def pop(self): print("Popcorn: popping")


# One simple button that runs all the devices in the right order.
class MovieNight:
    def __init__(self):
        self.lights, self.tv = Lights(), TV()
        self.sound, self.popcorn = SoundSystem(), PopcornMaker()

    def start(self, with_popcorn=True):
        if with_popcorn:
            self.popcorn.pop()  «popcorn»
        self.lights.dim()  «lights»
        self.tv.on()  «tv»
        self.sound.volume(30)  «sound»

    def end(self):
        self.tv.off()  «end-tv»
        self.lights.on()  «end-lights»


movie_night = MovieNight()  «create»
movie_night.start(with_popcorn=True)  «start»
movie_night.end()  «end»
`,
  rust: `
struct Lights;
impl Lights {
    fn dim(&self) { println!("Lights: dimmed"); }
    fn on(&self) { println!("Lights: on"); }
}
struct Tv;
impl Tv {
    fn on(&self) { println!("TV: on"); }
    fn off(&self) { println!("TV: off"); }
}
struct SoundSystem;
impl SoundSystem { fn volume(&self, level: u32) { println!("Sound: volume {}", level); } }
struct PopcornMaker;
impl PopcornMaker { fn pop(&self) { println!("Popcorn: popping"); } }

// One simple button that runs all the devices in the right order.
struct MovieNight {
    lights: Lights,
    tv: Tv,
    sound: SoundSystem,
    popcorn: PopcornMaker,
}

impl MovieNight {
    fn start(&self, with_popcorn: bool) {
        if with_popcorn { self.popcorn.pop(); } «popcorn»
        self.lights.dim(); «lights»
        self.tv.on(); «tv»
        self.sound.volume(30); «sound»
    }
    fn end(&self) {
        self.tv.off(); «end-tv»
        self.lights.on(); «end-lights»
    }
}

fn main() {
    let movie_night = MovieNight { lights: Lights, tv: Tv, sound: SoundSystem, popcorn: PopcornMaker }; «create»
    movie_night.start(true); «start»
    movie_night.end(); «end»
}
`,
  antiJava: `
class Lights { void dim() { System.out.println("Lights: dimmed"); } }
class TV { void on() { System.out.println("TV: on"); } }
class SoundSystem { void volume(int level) { System.out.println("Sound: volume " + level); } }
class PopcornMaker { void pop() { System.out.println("Popcorn: popping"); } }

class Main {
    public static void main(String[] args) {
        // You run every device yourself, every single time.
        Lights lights = new Lights(); «a-devices»
        TV tv = new TV();
        SoundSystem sound = new SoundSystem();
        lights.dim(); «a-lights»
        tv.on(); «a-tv»
        sound.volume(30); «a-sound»
        // Oops: forgot the PopcornMaker. Your friend will forget something else. «forgot»
        System.out.println("Movie started... with no popcorn!"); «broken»
    }
}
`,
  antiCpp: `
#include <iostream>

struct Lights { void dim() { std::cout << "Lights: dimmed\\n"; } };
struct TV { void on() { std::cout << "TV: on\\n"; } };
struct SoundSystem { void volume(int level) { std::cout << "Sound: volume " << level << "\\n"; } };
struct PopcornMaker { void pop() { std::cout << "Popcorn: popping\\n"; } };

int main() {
  // You run every device yourself, every single time.
  Lights lights; «a-devices»
  TV tv;
  SoundSystem sound;
  lights.dim(); «a-lights»
  tv.on(); «a-tv»
  sound.volume(30); «a-sound»
  // Oops: forgot the PopcornMaker. Your friend will forget something else. «forgot»
  std::cout << "Movie started... with no popcorn!\\n"; «broken»
}
`,
  antiGo: `
package main

import "fmt"

type Lights struct{}
type TV struct{}
type SoundSystem struct{}
type PopcornMaker struct{}

func (Lights) Dim()                  { fmt.Println("Lights: dimmed") }
func (TV) On()                       { fmt.Println("TV: on") }
func (SoundSystem) Volume(level int) { fmt.Println("Sound: volume", level) }
func (PopcornMaker) Pop()            { fmt.Println("Popcorn: popping") }

func main() {
	// You run every device yourself, every single time.
	lights, tv, sound := Lights{}, TV{}, SoundSystem{} «a-devices»
	lights.Dim() «a-lights»
	tv.On() «a-tv»
	sound.Volume(30) «a-sound»
	// Oops: forgot the PopcornMaker. Your friend will forget something else. «forgot»
	fmt.Println("Movie started... with no popcorn!") «broken»
}
`,
  antiPython: `
class Lights:
    def dim(self): print("Lights: dimmed")


class TV:
    def on(self): print("TV: on")


class SoundSystem:
    def volume(self, level): print("Sound: volume", level)


class PopcornMaker:
    def pop(self): print("Popcorn: popping")


# You run every device yourself, every single time.
lights, tv, sound = Lights(), TV(), SoundSystem()  «a-devices»
lights.dim()  «a-lights»
tv.on()  «a-tv»
sound.volume(30)  «a-sound»
# Oops: forgot the PopcornMaker. Your friend will forget something else.  «forgot»
print("Movie started... with no popcorn!")  «broken»
`,
  antiRust: `
struct Lights;
struct Tv;
struct SoundSystem;
struct PopcornMaker;
impl Lights { fn dim(&self) { println!("Lights: dimmed"); } }
impl Tv { fn on(&self) { println!("TV: on"); } }
impl SoundSystem { fn volume(&self, level: u32) { println!("Sound: volume {}", level); } }
impl PopcornMaker { fn pop(&self) { println!("Popcorn: popping"); } }

fn main() {
    // You run every device yourself, every single time.
    let (lights, tv, sound) = (Lights, Tv, SoundSystem); «a-devices»
    lights.dim(); «a-lights»
    tv.on(); «a-tv»
    sound.volume(30); «a-sound»
    // Oops: forgot the PopcornMaker. Your friend will forget something else. «forgot»
    println!("Movie started... with no popcorn!"); «broken»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
