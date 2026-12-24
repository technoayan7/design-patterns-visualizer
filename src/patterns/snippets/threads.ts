import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.List;

class Kitchen {
    static final List<String> SHELVES = List.of("flour", "tomatoes"); // every thread sees these «shared»
    static final String[] READY = new String[2]; // one spot for each cook

    static void cook(int spot, String dish) {
        int stirs = 0; // private: it lives on this thread's own stack «own»
        for (int i = 0; i < 1_000_000; i++) stirs++; // real work, needs a CPU core «work»
        Thread.yield(); // the system may swap threads here, or at any other moment «swap»
        try {
            Thread.sleep(50); // the oven: waiting needs no core, others may use it «switch»
        } catch (InterruptedException e) {
            return;
        }
        READY[spot] = dish + " from " + String.join(" + ", SHELVES) + ", " + stirs + " stirs";
    }
}

class Main {
    public static void main(String[] args) throws InterruptedException { // a process starts with one thread «process»
        Thread pizza = new Thread(() -> Kitchen.cook(0, "pizza"));
        Thread pasta = new Thread(() -> Kitchen.cook(1, "pasta"));
        pizza.start(); «start»
        pasta.start();
        pizza.join(); // wait until this cook is done «join»
        pasta.join();
        for (String dish : Kitchen.READY) System.out.println(dish); «serve»
    }
}
`,
  antiJava: `
class Main {
    static int minute = 0; // a pretend clock

    static void cook(String dish) {
        minute += 2; // real work
        minute += 8; // stands next to the oven and waits «wait»
        System.out.println("minute " + minute + ": " + dish + " is ready");
    }

    public static void main(String[] args) {
        cook("pizza"); // one thread, so one thing at a time «first»
        int rang = minute + 2; // the phone rings while the pasta is on its way
        cook("pasta"); // can't start before the pizza is done «second»
        System.out.println("phone rang at " + rang + ", answered at " + minute); «phone»
        System.out.println("CPU cores used: 1 of 2"); «idle»
    }
}
`,
  cpp: `
#include <chrono>
#include <iostream>
#include <string>
#include <thread>

const std::string shelves = "flour + tomatoes"; // every thread sees this «shared»
std::string ready[2]; // one spot for each cook

void cook(int spot, const std::string& dish) {
  int stirs = 0; // private: it lives on this thread's own stack «own»
  for (int i = 0; i < 1'000'000; i++) stirs++; // real work, needs a CPU core «work»
  std::this_thread::yield(); // the system may swap threads here, or at any other moment «swap»
  // the oven: waiting needs no core, others may use it
  std::this_thread::sleep_for(std::chrono::milliseconds(50)); «switch»
  ready[spot] = dish + " from " + shelves + ", " + std::to_string(stirs) + " stirs";
}

int main() { // a process starts with one thread «process»
  std::thread pizza(cook, 0, "pizza"); «start»
  std::thread pasta(cook, 1, "pasta");
  pizza.join(); // wait until this cook is done «join»
  pasta.join();
  for (const auto& dish : ready) std::cout << dish << "\\n"; «serve»
}
`,
  antiCpp: `
#include <iostream>
#include <string>

int minute = 0; // a pretend clock

void cook(const std::string& dish) {
  minute += 2; // real work
  minute += 8; // stands next to the oven and waits «wait»
  std::cout << "minute " << minute << ": " << dish << " is ready\\n";
}

int main() {
  cook("pizza"); // one thread, so one thing at a time «first»
  int rang = minute + 2; // the phone rings while the pasta is on its way
  cook("pasta"); // can't start before the pizza is done «second»
  std::cout << "phone rang at " << rang << ", answered at " << minute << "\\n"; «phone»
  std::cout << "CPU cores used: 1 of 2\\n"; «idle»
}
`,
  go: `
package main

import (
	"fmt"
	"runtime"
	"sync"
	"time"
)

var shelves = "flour + tomatoes" // every goroutine sees this «shared»
var ready [2]string              // one spot for each cook

func cook(spot int, dish string) {
	stirs := 0 // private: it lives on this goroutine's own stack «own»
	for i := 0; i < 1_000_000; i++ { // real work, needs a CPU core «work»
		stirs++
	}
	runtime.Gosched() // the scheduler may swap goroutines here, or at any other moment «swap»
	time.Sleep(50 * time.Millisecond) // the oven: waiting needs no core, others may use it «switch»
	ready[spot] = fmt.Sprintf("%s from %s, %d stirs", dish, shelves, stirs)
}

func main() { // a process starts with one goroutine «process»
	var cooks sync.WaitGroup
	for spot, dish := range []string{"pizza", "pasta"} {
		cooks.Add(1)
		go func() { // a goroutine: a very light thread «start»
			defer cooks.Done()
			cook(spot, dish)
		}()
	}
	cooks.Wait() // wait until every cook is done «join»
	for _, dish := range ready { «serve»
		fmt.Println(dish)
	}
}
`,
  antiGo: `
package main

import "fmt"

var minute = 0 // a pretend clock

func cook(dish string) {
	minute += 2 // real work
	minute += 8 // stands next to the oven and waits «wait»
	fmt.Printf("minute %d: %s is ready\\n", minute, dish)
}

func main() {
	cook("pizza")      // one goroutine, so one thing at a time «first»
	rang := minute + 2 // the phone rings while the pasta is on its way
	cook("pasta")      // can't start before the pizza is done «second»
	fmt.Printf("phone rang at %d, answered at %d\\n", rang, minute) «phone»
	fmt.Println("CPU cores used: 1 of 2") «idle»
}
`,
  python: `
import threading
import time

shelves = "flour + tomatoes"  # every thread sees this «shared»
ready = [None, None]  # one spot for each cook


def cook(spot, dish):
    stirs = 0  # private: only this thread sees it «own»
    for _ in range(1_000_000):  # real work: needs a core, and in standard Python the GIL «work»
        stirs += 1
    time.sleep(0)  # the system may swap threads here, or at any other moment «swap»
    time.sleep(0.05)  # the oven: waiting needs no core, others may use it «switch»
    ready[spot] = f"{dish} from {shelves}, {stirs} stirs"


def main():  # a process starts with one thread «process»
    pizza = threading.Thread(target=cook, args=(0, "pizza"))
    pasta = threading.Thread(target=cook, args=(1, "pasta"))
    pizza.start() «start»
    pasta.start()
    pizza.join()  # wait until this cook is done «join»
    pasta.join()
    for dish in ready: «serve»
        print(dish)


main()
`,
  antiPython: `
minute = 0  # a pretend clock


def cook(dish):
    global minute
    minute += 2  # real work
    minute += 8  # stands next to the oven and waits «wait»
    print(f"minute {minute}: {dish} is ready")


cook("pizza")  # one thread, so one thing at a time «first»
rang = minute + 2  # the phone rings while the pasta is on its way
cook("pasta")  # can't start before the pizza is done «second»
print(f"phone rang at {rang}, answered at {minute}") «phone»
print("CPU cores used: 1 of 2") «idle»
`,
  rust: `
use std::thread;
use std::time::Duration;

static SHELVES: &str = "flour + tomatoes"; // every thread sees this «shared»

fn cook(dish: &str) -> String {
    let mut stirs = 0; // private: it lives on this thread's own stack «own»
    for _ in 0..1_000_000 { «work»
        stirs += 1; // real work, needs a CPU core
    }
    thread::yield_now(); // the system may swap threads here, or at any other moment «swap»
    thread::sleep(Duration::from_millis(50)); // the oven: waiting needs no core, others may use it «switch»
    format!("{} from {}, {} stirs", dish, SHELVES, stirs)
}

fn main() { // a process starts with one thread «process»
    let pizza = thread::spawn(|| cook("pizza")); «start»
    let pasta = thread::spawn(|| cook("pasta"));
    let first = pizza.join().unwrap(); // wait until this cook is done «join»
    let second = pasta.join().unwrap();
    println!("{}", first); «serve»
    println!("{}", second);
}
`,
  antiRust: `
fn cook(dish: &str, start: u32) -> u32 {
    let worked = start + 2; // real work
    let ready = worked + 8; // stands next to the oven and waits «wait»
    println!("minute {}: {} is ready", ready, dish);
    ready
}

fn main() {
    let minute = cook("pizza", 0); // one thread, so one thing at a time «first»
    let rang = minute + 2; // the phone rings while the pasta is on its way
    let minute = cook("pasta", minute); // can't start before the pizza is done «second»
    println!("phone rang at {}, answered at {}", rang, minute); «phone»
    println!("CPU cores used: 1 of 2"); «idle»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
