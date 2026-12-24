import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;

class Key extends ReentrantLock {
    final int number;
    Key(int number) { this.number = number; }
}

class Main {
    static final Key DOOR = new Key(1), SAFE = new Key(2);
    static final AtomicInteger jobs = new AtomicInteger();

    static void inOrder(Key a, Key b) {
        Key first = a.number < b.number ? a : b, second = first == a ? b : a; // lowest number first «rule»
        first.lock(); «first»
        try {
            second.lock(); «second»
            try { jobs.incrementAndGet(); } finally { second.unlock(); } «work»
        } finally { first.unlock(); } // always give it back, even after an error «release»
    }

    static boolean orGiveUp(Key a, Key b) throws InterruptedException {
        if (!a.tryLock(50, TimeUnit.MILLISECONDS)) return false; «tryFirst»
        try {
            if (!b.tryLock(50, TimeUnit.MILLISECONDS)) return false; // don't wait forever «trySecond»
            try { jobs.incrementAndGet(); return true; } finally { b.unlock(); }
        } finally { a.unlock(); } // give up: hand the first key back «giveUp»
    }

    static void visit(Key a, Key b) {
        try {
            for (int i = 0; i < 1000; i++) inOrder(a, b);
            while (!orGiveUp(a, b)) Thread.sleep(ThreadLocalRandom.current().nextInt(1, 20)); // random wait, then again «again»
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    public static void main(String[] args) throws InterruptedException {
        Thread ana = new Thread(() -> visit(DOOR, SAFE)), ben = new Thread(() -> visit(SAFE, DOOR));
        ana.start(); ben.start(); ana.join(); ben.join();
        System.out.println(jobs + " of 2002 jobs done, nobody got stuck"); «result»
    }
}
`,
  antiJava: `
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;

class Main {
    static final ReentrantLock door = new ReentrantLock(), safe = new ReentrantLock();
    static final CyclicBarrier together = new CyclicBarrier(2);
    static final boolean[] stuck = new boolean[2];

    static void work(int who, ReentrantLock first, ReentrantLock second) {
        try {
            first.lock(); «first»
            together.await(); // now each of them holds one key «circle»
            // With a plain lock() this program would hang here forever.
            stuck[who] = !second.tryLock(100, TimeUnit.MILLISECONDS); «second»
            together.await(); // nobody lets go before both have tried
            first.unlock();
        } catch (Exception e) { throw new RuntimeException(e); }
    }

    public static void main(String[] args) throws InterruptedException {
        Thread ana = new Thread(() -> work(0, door, safe)); // door first
        Thread ben = new Thread(() -> work(1, safe, door)); // safe first: the other way round «order»
        ana.start(); ben.start(); ana.join(); ben.join();
        if (stuck[0]) System.out.println("Ana has the door key, stuck waiting for the safe key");
        if (stuck[1]) System.out.println("Ben has the safe key, stuck waiting for the door key"); «stuck»
    }
}
`,
  cpp: `
#include <atomic>
#include <chrono>
#include <iostream>
#include <mutex>
#include <random>
#include <thread>
using namespace std::chrono_literals;

struct Key { int number; std::timed_mutex mutex{}; };
using Guard = std::unique_lock<std::timed_mutex>; // gives the key back by itself

Key door{1}, safe{2};
std::atomic<int> jobs{0};

void inOrder(Key& a, Key& b) {
  Key& first = a.number < b.number ? a : b; // lowest number first «rule»
  Key& second = a.number < b.number ? b : a;
  Guard one(first.mutex); «first»
  Guard two(second.mutex); // std::scoped_lock takes several locks safely, too «second»
  jobs++; «work»
} // both guards give their keys back here, even after an error «release»

bool orGiveUp(Key& a, Key& b) {
  Guard one(a.mutex, 50ms); «tryFirst»
  if (!one) return false;
  Guard two(b.mutex, 50ms); // don't wait forever «trySecond»
  if (!two) return false; // give up: \`one\` hands the first key back «giveUp»
  jobs++;
  return true;
}

void visit(Key& a, Key& b, unsigned seed) {
  std::mt19937 random(seed);
  for (int i = 0; i < 1000; i++) inOrder(a, b);
  while (!orGiveUp(a, b)) std::this_thread::sleep_for(1ms * (1 + random() % 20)); // random wait, then again «again»
}

int main() {
  std::thread ana([] { visit(door, safe, 1); }), ben([] { visit(safe, door, 2); });
  ana.join();
  ben.join();
  std::cout << jobs << " of 2002 jobs done, nobody got stuck\\n"; «result»
}
`,
  antiCpp: `
#include <atomic>
#include <chrono>
#include <iostream>
#include <mutex>
#include <thread>

std::timed_mutex door, safe;
std::atomic<int> holding{0}, tried{0};

void work(std::timed_mutex& first, std::timed_mutex& second, bool& stuck) {
  std::unique_lock<std::timed_mutex> one(first); «first»
  holding++;
  while (holding < 2) std::this_thread::yield(); // now each of them holds one key «circle»
  // With a plain lock() this program would hang here forever.
  std::unique_lock<std::timed_mutex> two(second, std::chrono::milliseconds(100)); «second»
  stuck = !two.owns_lock();
  tried++;
  while (tried < 2) std::this_thread::yield(); // nobody lets go before both have tried
}

int main() {
  bool anaStuck = false, benStuck = false;
  std::thread ana([&] { work(door, safe, anaStuck); }); // door first
  std::thread ben([&] { work(safe, door, benStuck); }); // safe first: the other way round «order»
  ana.join();
  ben.join();
  if (anaStuck) std::cout << "Ana has the door key, stuck waiting for the safe key\\n";
  if (benStuck) std::cout << "Ben has the safe key, stuck waiting for the door key\\n"; «stuck»
}
`,
  go: `
package main

import (
	"fmt"
	"math/rand"
	"sync"
	"sync/atomic"
	"time"
)

type Key struct { number int; lock chan struct{} } // a channel with room for one: full means taken

var jobs atomic.Int32

func inOrder(a, b Key) {
	if a.number > b.number { a, b = b, a } // lowest number first «rule»
	a.lock <- struct{}{} «first»
	defer func() { <-a.lock }() // always give it back, even after an error «release»
	b.lock <- struct{}{} «second»
	jobs.Add(1) «work»
	<-b.lock
}

func orGiveUp(a, b Key) bool {
	a.lock <- struct{}{} // waiting with empty hands blocks nobody «tryFirst»
	defer func() { <-a.lock }() // give up: hand the first key back «giveUp»
	select {
	case b.lock <- struct{}{}: «trySecond»
		jobs.Add(1); <-b.lock
		return true
	case <-time.After(50 * time.Millisecond): return false // don't wait forever
	}
}

func main() {
	door, safe := Key{1, make(chan struct{}, 1)}, Key{2, make(chan struct{}, 1)}
	var people sync.WaitGroup
	for _, keys := range [][2]Key{{door, safe}, {safe, door}} {
		people.Go(func() {
			for range 1000 { inOrder(keys[0], keys[1]) }
			for !orGiveUp(keys[0], keys[1]) { time.Sleep(time.Duration(1+rand.Intn(20)) * time.Millisecond) } // random wait «again»
		})
	}
	people.Wait()
	fmt.Println(jobs.Load(), "of 2002 jobs done, nobody got stuck") «result»
}
`,
  antiGo: `
package main

import (
	"fmt"
	"sync"
	"time"
)

type Key struct { name string; lock chan struct{} } // a channel with room for one: full means taken

func work(who string, first, second Key, holding *sync.WaitGroup) string {
	first.lock <- struct{}{} «first»
	holding.Done()
	holding.Wait() // now each of them holds one key «circle»
	select { // with a plain lock, both would wait here forever
	case second.lock <- struct{}{}: «second»
		return who + " is done"
	case <-time.After(100 * time.Millisecond):
		return fmt.Sprintf("%s has the %s key, stuck waiting for the %s key", who, first.name, second.name)
	}
}

func main() {
	door, safe := Key{"door", make(chan struct{}, 1)}, Key{"safe", make(chan struct{}, 1)}
	var holding, done sync.WaitGroup
	var ana, ben string
	holding.Add(2)
	done.Go(func() { ana = work("Ana", door, safe, &holding) }) // door first
	done.Go(func() { ben = work("Ben", safe, door, &holding) }) // safe first: the other way round «order»
	done.Wait()
	fmt.Printf("%s\\n%s\\n", ana, ben) «stuck»
}
`,
  python: `
import random
import threading
import time


class Key:
    def __init__(self, number):
        self.number, self.lock = number, threading.Lock()


jobs = []


def in_order(a, b):
    first, second = sorted((a, b), key=lambda key: key.number)  # lowest number first «rule»
    with first.lock: «first»
        with second.lock: «second»
            jobs.append("done") «work»
    # \`with\` always gives the keys back, even after an error «release»


def or_give_up(a, b):
    if not a.lock.acquire(timeout=0.05): «tryFirst»
        return False
    try:
        if not b.lock.acquire(timeout=0.05):  # don't wait forever «trySecond»
            return False
        jobs.append("done")
        b.lock.release()
        return True
    finally:
        a.lock.release()  # give up: hand the first key back «giveUp»


def visit(a, b):
    for _ in range(1000):
        in_order(a, b)
    while not or_give_up(a, b):
        time.sleep(random.uniform(0.001, 0.02))  # random wait, then again «again»


door, safe = Key(1), Key(2)
people = [threading.Thread(target=visit, args=keys) for keys in ((door, safe), (safe, door))]
for person in people: person.start()
for person in people: person.join()
print(f"{len(jobs)} of 2002 jobs done, nobody got stuck") «result»
`,
  antiPython: `
import threading

door, safe = threading.Lock(), threading.Lock()
names = {id(door): "door", id(safe): "safe"}
together = threading.Barrier(2)
notes = {}


def work(who, first, second):
    with first: «first»
        together.wait()  # now each of them holds one key «circle»
        # With a plain acquire() this program would hang here forever.
        if not second.acquire(timeout=0.1): «second»
            notes[who] = f"has the {names[id(first)]} key, stuck waiting for the {names[id(second)]} key"
        together.wait()  # nobody lets go before both have tried


people = [
    threading.Thread(target=work, args=("Ana", door, safe)),  # door first
    threading.Thread(target=work, args=("Ben", safe, door)),  # safe first: the other way round «order»
]
for person in people: person.start()
for person in people: person.join()
for who in sorted(notes):
    print(who, notes[who]) «stuck»
`,
  rust: `
use std::sync::atomic::{AtomicU32, Ordering::SeqCst};
use std::sync::{Mutex, MutexGuard};
use std::thread::{scope, sleep};
use std::time::Duration;

struct Key { number: u32, lock: Mutex<()> }

static JOBS: AtomicU32 = AtomicU32::new(0);

fn in_order(a: &Key, b: &Key) {
    let (first, second) = if a.number < b.number { (a, b) } else { (b, a) }; // lowest number first «rule»
    let _one = first.lock.lock().unwrap(); «first»
    let _two = second.lock.lock().unwrap(); «second»
    JOBS.fetch_add(1, SeqCst); «work»
} // both keys go back here, even after an error «release»

fn take(key: &Key) -> Option<MutexGuard<'_, ()>> {
    for _ in 0..50 { // std has no lock with a timeout, so ask 50 times
        if let Ok(guard) = key.lock.try_lock() { return Some(guard); }
        sleep(Duration::from_millis(1));
    }
    None // don't wait forever
}

fn or_give_up(a: &Key, b: &Key) -> bool {
    let Some(_one) = take(a) else { return false }; «tryFirst»
    let Some(_two) = take(b) else { return false }; «trySecond»
    JOBS.fetch_add(1, SeqCst);
    true
} // give up: \`_one\` hands the first key back here «giveUp»

fn visit(a: &Key, b: &Key, pause: u64) {
    for _ in 0..1000 { in_order(a, b); }
    while !or_give_up(a, b) { sleep(Duration::from_millis(pause)); } // a different wait for each, then again «again»
}

fn main() {
    let (door, safe) = (Key { number: 1, lock: Mutex::new(()) }, Key { number: 2, lock: Mutex::new(()) });
    scope(|s| {
        s.spawn(|| visit(&door, &safe, 3));
        s.spawn(|| visit(&safe, &door, 11));
    });
    println!("{} of 2002 jobs done, nobody got stuck", JOBS.load(SeqCst)); «result»
}
`,
  antiRust: `
use std::sync::{Barrier, Mutex};
use std::thread::{scope, sleep};
use std::time::Duration;

type Key = (&'static str, Mutex<()>);

fn work(who: &str, first: &Key, second: &Key, together: &Barrier) -> String {
    let _one = first.1.lock().unwrap(); «first»
    together.wait(); // now each of them holds one key «circle»
    // With a plain lock() this program would hang here forever.
    sleep(Duration::from_millis(100));
    let stuck = second.1.try_lock().is_err(); «second»
    together.wait(); // nobody lets go before both have tried
    if !stuck { return format!("{} is done", who); }
    format!("{} has the {} key, stuck waiting for the {} key", who, first.0, second.0)
}

fn main() {
    let (door, safe): (Key, Key) = (("door", Mutex::new(())), ("safe", Mutex::new(())));
    let together = Barrier::new(2);
    let (ana, ben) = scope(|s| {
        let ana = s.spawn(|| work("Ana", &door, &safe, &together)); // door first
        let ben = s.spawn(|| work("Ben", &safe, &door, &together)); // safe first: the other way round «order»
        (ana.join().unwrap(), ben.join().unwrap())
    });
    println!("{}\\n{}", ana, ben); «stuck»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
