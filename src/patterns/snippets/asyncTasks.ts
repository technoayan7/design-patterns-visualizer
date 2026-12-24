import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.concurrent.*;

class Main {
    static final ExecutorService waiter = Executors.newSingleThreadExecutor(); // one thread runs the loop «loop»

    static String peelPotatoes() { // heavy work: on the waiter's thread it would stop every table «heavy»
        try { Thread.sleep(100); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        return "potatoes are peeled";
    }

    static CompletableFuture<Void> serve(int table, String dish, int millis) {
        System.out.println("table " + table + ": " + dish + " ordered"); «start»
        Executor kitchen = CompletableFuture.delayedExecutor(millis, TimeUnit.MILLISECONDS);
        return CompletableFuture.supplyAsync(() -> dish, kitchen) // the kitchen cooks, the waiter is free «await»
            .thenApplyAsync(ready -> { // the bell: this goes into the waiter's list «ready»
                System.out.println("table " + table + ": " + ready + " served"); // carry on here «resume»
                return null;
            }, waiter);
    }

    public static void main(String[] args) throws Exception {
        long start = System.nanoTime();
        CompletableFuture<Void> tables = CompletableFuture.supplyAsync(() -> CompletableFuture.allOf(
            serve(1, "soup", 1000), serve(2, "salad", 500), serve(3, "pizza", 600)), waiter).thenCompose(all -> all);
        CompletableFuture<String> helper = CompletableFuture.supplyAsync(Main::peelPotatoes); // another thread «helper»
        tables.get();
        System.out.println(helper.get());
        System.out.printf("2.1 s of cooking, served in about %.0f s%n", (System.nanoTime() - start) / 1e9); «done»
        waiter.shutdown();
    }
}
`,
  antiJava: `
class Main {
    static int minute = 0; // a pretend clock

    static void serve(int table, String dish, int cooking) {
        minute += 1; // take the order and walk to the kitchen «order»
        minute += cooking; // stand there until the dish is ready «wait»
        System.out.println("minute " + minute + ": table " + table + " gets the " + dish); «serve»
    }

    public static void main(String[] args) {
        serve(1, "soup", 10);
        serve(2, "salad", 5); // can't start before table 1 has its soup «next»
        serve(3, "pizza", 6);
        System.out.println("24 minutes, and 21 of them were just waiting"); «total»
    }
}
`,
  cpp: `
#include <chrono>
#include <functional>
#include <future>
#include <iostream>
#include <map>
#include <string>
#include <thread>
using Clock = std::chrono::steady_clock;
using Millis = std::chrono::milliseconds;

// C++ has co_await, but no event loop in the standard library. This is a tiny one.
std::multimap<Clock::time_point, std::function<void()>> bells;

std::string peelPotatoes() { // heavy work: on the waiter's thread it would stop every table «heavy»
  std::this_thread::sleep_for(Millis(100));
  return "potatoes are peeled";
}

void serve(int table, std::string dish, int millis) {
  std::cout << "table " << table << ": " << dish << " ordered\\n"; «start»
  auto carryOn = [=] { std::cout << "table " << table << ": " << dish << " served\\n"; }; «resume»
  bells.emplace(Clock::now() + Millis(millis), carryOn); // the kitchen cooks, the waiter is free «await»
}

int main() {
  auto start = Clock::now();
  serve(1, "soup", 1000); serve(2, "salad", 500); serve(3, "pizza", 600);
  auto helper = std::async(std::launch::async, peelPotatoes); // another thread «helper»
  while (!bells.empty()) { // one thread runs the loop «loop»
    auto bell = bells.begin();
    std::this_thread::sleep_until(bell->first); // nothing to do until the next bell «ready»
    bell->second();
    bells.erase(bell);
  }
  std::cout << helper.get() << "\\n";
  auto seconds = std::chrono::duration<double>(Clock::now() - start).count();
  std::cout << "2.1 s of cooking, served in about " << int(seconds + 0.5) << " s\\n"; «done»
}
`,
  antiCpp: `
#include <iostream>
#include <string>

int minute = 0; // a pretend clock

void serve(int table, const std::string& dish, int cooking) {
  minute += 1; // take the order and walk to the kitchen «order»
  minute += cooking; // stand there until the dish is ready «wait»
  std::cout << "minute " << minute << ": table " << table << " gets the " << dish << "\\n"; «serve»
}

int main() {
  serve(1, "soup", 10);
  serve(2, "salad", 5); // can't start before table 1 has its soup «next»
  serve(3, "pizza", 6);
  std::cout << "24 minutes, and 21 of them were just waiting\\n"; «total»
}
`,
  go: `
package main

import (
	"fmt"
	"time"
)

// In real Go you'd write plain waiting code: the Go runtime has such a loop inside.
// This tiny loop shows how it works.
var list = make(chan func(), 10) // what the waiter should do next

func peelPotatoes() string { // heavy work: in the loop it would stop every table «heavy»
	time.Sleep(100 * time.Millisecond)
	return "potatoes are peeled"
}

func serve(table int, dish string, cooking time.Duration) {
	fmt.Printf("table %d: %s ordered\\n", table, dish) «start»
	carryOn := func() { fmt.Printf("table %d: %s served\\n", table, dish) } «resume»
	time.AfterFunc(cooking, func() { // the kitchen cooks, the waiter is free «await»
		list <- carryOn // the bell: put the rest on the list «ready»
	})
}

func main() {
	start := time.Now()
	serve(1, "soup", 1000*time.Millisecond)
	serve(2, "salad", 500*time.Millisecond)
	serve(3, "pizza", 600*time.Millisecond)
	helper := make(chan string)
	go func() { helper <- peelPotatoes() }() // another goroutine does it «helper»
	for served := 0; served < 3; served++ { // one goroutine runs the loop «loop»
		next := <-list
		next()
	}
	fmt.Println(<-helper)
	fmt.Printf("2.1 s of cooking, served in about %.0f s\\n", time.Since(start).Seconds()) «done»
}
`,
  antiGo: `
package main

import "fmt"

var minute = 0 // a pretend clock

func serve(table int, dish string, cooking int) {
	minute += 1       // take the order and walk to the kitchen «order»
	minute += cooking // stand there until the dish is ready «wait»
	fmt.Printf("minute %d: table %d gets the %s\\n", minute, table, dish) «serve»
}

func main() {
	serve(1, "soup", 10)
	serve(2, "salad", 5) // can't start before table 1 has its soup «next»
	serve(3, "pizza", 6)
	fmt.Println("24 minutes, and 21 of them were just waiting") «total»
}
`,
  python: `
import asyncio
import time


def peel_potatoes():  # heavy work: called directly, it would stop every table «heavy»
    time.sleep(0.1)
    return "potatoes are peeled"


async def serve(table, dish, seconds):
    print(f"table {table}: {dish} ordered") «start»
    await asyncio.sleep(seconds)  # the kitchen cooks, the waiter is free «await»
    print(f"table {table}: {dish} served")  # carry on right here «resume»


async def main():
    start = time.monotonic()
    helper = asyncio.create_task(asyncio.to_thread(peel_potatoes))  # another thread «helper»
    await asyncio.gather(  # each one goes on when its dish is ready «ready»
        serve(1, "soup", 1.0),
        serve(2, "salad", 0.5),
        serve(3, "pizza", 0.6),
    )
    print(await helper)
    print(f"2.1 s of cooking, served in about {time.monotonic() - start:.0f} s") «done»


asyncio.run(main())  # one thread runs the loop «loop»
`,
  antiPython: `
minute = 0  # a pretend clock


def serve(table, dish, cooking):
    global minute
    minute += 1  # take the order and walk to the kitchen «order»
    minute += cooking  # stand there until the dish is ready «wait»
    print(f"minute {minute}: table {table} gets the {dish}") «serve»


serve(1, "soup", 10)
serve(2, "salad", 5)  # can't start before table 1 has its soup «next»
serve(3, "pizza", 6)
print("24 minutes, and 21 of them were just waiting") «total»
`,
  rust: `
use std::collections::BTreeMap;
use std::thread::{sleep, spawn};
use std::time::{Duration, Instant};

// Rust has async/await, but the loop that runs it comes from a library such as Tokio.
// This is a tiny one: which bell rings when, and how to carry on then.
type Bells = BTreeMap<Instant, Box<dyn FnOnce()>>;

fn peel_potatoes() -> &'static str { // heavy work: on the waiter's thread it would stop every table «heavy»
    sleep(Duration::from_millis(100));
    "potatoes are peeled"
}

fn serve(bells: &mut Bells, table: u32, dish: &'static str, millis: u64) {
    println!("table {}: {} ordered", table, dish); «start»
    let carry_on = move || println!("table {}: {} served", table, dish); «resume»
    // the kitchen cooks, the waiter is free
    bells.insert(Instant::now() + Duration::from_millis(millis), Box::new(carry_on)); «await»
}

fn main() {
    let start = Instant::now();
    let mut bells = Bells::new();
    serve(&mut bells, 1, "soup", 1000);
    serve(&mut bells, 2, "salad", 500);
    serve(&mut bells, 3, "pizza", 600);
    let helper = spawn(peel_potatoes); // another thread «helper»
    while let Some((bell, carry_on)) = bells.pop_first() { // one thread runs the loop «loop»
        sleep(bell.saturating_duration_since(Instant::now())); // nothing to do until the next bell «ready»
        carry_on();
    }
    println!("{}", helper.join().unwrap());
    println!("2.1 s of cooking, served in about {:.0} s", start.elapsed().as_secs_f64()); «done»
}
`,
  antiRust: `
fn serve(start: u32, table: u32, dish: &str, cooking: u32) -> u32 {
    let ordered = start + 1; // take the order and walk to the kitchen «order»
    let ready = ordered + cooking; // stand there until the dish is ready «wait»
    println!("minute {}: table {} gets the {}", ready, table, dish); «serve»
    ready
}

fn main() {
    let minute = serve(0, 1, "soup", 10);
    let minute = serve(minute, 2, "salad", 5); // can't start before table 1 has its soup «next»
    let minute = serve(minute, 3, "pizza", 6);
    println!("{} minutes, and 21 of them were just waiting", minute); «total»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
