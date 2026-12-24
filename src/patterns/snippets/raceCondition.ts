import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;

class TicketShop {
    int left = 1; // both buyers use the same number «shared»
    final ReentrantLock lock = new ReentrantLock();
    final AtomicInteger atomicLeft = new AtomicInteger(1);

    boolean buyWithLock() {
        lock.lock(); // only one thread gets past this line «lock»
        try {
            if (left == 0) return false; // sold out «check»
            left = left - 1; // still nobody else in here «sell»
            return true;
        } finally {
            lock.unlock(); // always, even after an error «unlock»
        }
    }

    boolean buyAtomic() {
        while (true) {
            int seen = atomicLeft.get(); «read»
            if (seen == 0) return false; // sold out «empty»
            if (atomicLeft.compareAndSet(seen, seen - 1)) return true; // change it only if it's still \`seen\` «cas»
        } // somebody was faster: look again «retry»
    }
}

class Main {
    public static void main(String[] args) throws InterruptedException {
        TicketShop shop = new TicketShop();
        AtomicInteger locked = new AtomicInteger(), atomic = new AtomicInteger();
        Runnable buyer = () -> {
            if (shop.buyWithLock()) locked.incrementAndGet();
            if (shop.buyAtomic()) atomic.incrementAndGet();
        };
        Thread[] buyers = new Thread[10];
        for (int i = 0; i < 10; i++) (buyers[i] = new Thread(buyer)).start();
        for (Thread t : buyers) t.join();
        System.out.println("10 buyers, 1 ticket. Sold with a lock: " + locked + ", with an atomic: " + atomic); «result»
    }
}
`,
  antiJava: `
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.atomic.AtomicInteger;

class Main {
    static volatile int left = 1; «shared»
    static final AtomicInteger sold = new AtomicInteger();
    static final CyclicBarrier unluckyMoment = new CyclicBarrier(2);

    static void buy() {
        try {
            int seen = left; // step 1: look «look»
            unluckyMoment.await(); // the other buyer looks now, too «gap»
            if (seen > 0) {
                left = seen - 1; // step 2: take it, trusting an old look «take»
                sold.incrementAndGet(); «again»
            }
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Thread ana = new Thread(Main::buy), ben = new Thread(Main::buy);
        ana.start();
        ben.start();
        ana.join();
        ben.join();
        System.out.println("1 ticket, sold " + sold + " times, " + left + " left"); «result»
    }
}
`,
  cpp: `
#include <atomic>
#include <iostream>
#include <mutex>
#include <thread>
#include <vector>

struct TicketShop {
  int left = 1; // both buyers use the same number «shared»
  std::mutex mutex;
  std::atomic<int> atomicLeft{1};

  bool buyWithLock() {
    std::lock_guard<std::mutex> guard(mutex); // only one thread gets past this line «lock»
    if (left == 0) return false; // sold out «check»
    left = left - 1; // still nobody else in here «sell»
    return true;
  } // the guard opens the lock here, even after an error «unlock»

  bool buyAtomic() {
    int seen = atomicLeft.load(); «read»
    while (seen > 0) { // 0 means sold out «empty»
      // change it only if it's still \`seen\`
      if (atomicLeft.compare_exchange_strong(seen, seen - 1)) return true; «cas»
    } // somebody was faster: \`seen\` now holds the new value, look again «retry»
    return false;
  }
};

int main() {
  TicketShop shop;
  std::atomic<int> locked{0}, atomic{0};
  std::vector<std::thread> buyers;
  for (int i = 0; i < 10; i++)
    buyers.emplace_back([&] {
      if (shop.buyWithLock()) locked++;
      if (shop.buyAtomic()) atomic++;
    });
  for (auto& buyer : buyers) buyer.join();
  std::cout << "10 buyers, 1 ticket. Sold with a lock: " << locked << ", with an atomic: " << atomic << "\\n"; «result»
}
`,
  antiCpp: `
#include <atomic>
#include <iostream>
#include <thread>

std::atomic<int> left{1}; // each step alone is safe, the two together are not «shared»
std::atomic<int> sold{0}, looked{0};

void buy() {
  int seen = left.load(); // step 1: look «look»
  looked++;
  while (looked < 2) std::this_thread::yield(); // the other buyer looks now, too «gap»
  if (seen > 0) {
    left.store(seen - 1); // step 2: take it, trusting an old look «take»
    sold++; «again»
  }
}

int main() {
  std::thread ana(buy), ben(buy);
  ana.join();
  ben.join();
  std::cout << "1 ticket, sold " << sold << " times, " << left << " left\\n"; «result»
}
`,
  go: `
package main

import (
	"fmt"
	"sync"
	"sync/atomic"
)

type TicketShop struct {
	left       int // both buyers use the same number «shared»
	mutex      sync.Mutex
	atomicLeft atomic.Int32
}

func (s *TicketShop) BuyWithLock() bool {
	s.mutex.Lock()         // only one goroutine gets past this line «lock»
	defer s.mutex.Unlock() // always, even after an error «unlock»
	if s.left == 0 { return false } // sold out «check»
	s.left = s.left - 1 // still nobody else in here «sell»
	return true
}

func (s *TicketShop) BuyAtomic() bool {
	for { // somebody was faster: look again «retry»
		seen := s.atomicLeft.Load() «read»
		if seen == 0 { return false } // sold out «empty»
		if s.atomicLeft.CompareAndSwap(seen, seen-1) { return true } // only if it's still seen «cas»
	}
}

func main() {
	shop := &TicketShop{left: 1}
	shop.atomicLeft.Store(1)
	var locked, atomics atomic.Int32
	var buyers sync.WaitGroup
	for range 10 {
		buyers.Go(func() {
			if shop.BuyWithLock() { locked.Add(1) }
			if shop.BuyAtomic() { atomics.Add(1) }
		})
	}
	buyers.Wait()
	fmt.Printf("10 buyers, 1 ticket. Sold with a lock: %d, with an atomic: %d\\n", locked.Load(), atomics.Load()) «result»
}
`,
  antiGo: `
package main

import (
	"fmt"
	"sync"
	"sync/atomic"
)

func main() {
	var left, sold atomic.Int32 // each step alone is safe, the two together are not
	left.Store(1) «shared»
	var looked, done sync.WaitGroup
	looked.Add(2)
	done.Add(2)
	buy := func() {
		defer done.Done()
		seen := left.Load() // step 1: look «look»
		looked.Done()
		looked.Wait() // the other buyer looks now, too «gap»
		if seen > 0 {
			left.Store(seen - 1) // step 2: take it, trusting an old look «take»
			sold.Add(1) «again»
		}
	}
	go buy() // Ana
	go buy() // Ben
	done.Wait()
	fmt.Printf("1 ticket, sold %d times, %d left\\n", sold.Load(), left.Load()) «result»
}
`,
  python: `
import threading


class TicketShop:
    def __init__(self):
        self.left = 1  # both buyers use the same number «shared»
        self.lock = threading.Lock()

    def buy_with_lock(self):
        with self.lock:  # only one thread gets past this line «lock»
            if self.left == 0:  # sold out «check»
                return False
            self.left = self.left - 1  # still nobody else in here «sell»
            return True  # \`with\` opens the lock here, even after an error «unlock»


class AtomicNumber:
    """Python has no atomic number, so this one shows the idea with a tiny lock."""
    def __init__(self, value):
        self.value, self._lock = value, threading.Lock()

    def compare_and_set(self, seen, new):
        with self._lock:
            if self.value != seen: return False
            self.value = new
            return True


def buy_atomic(number):
    while seen := number.value:  # look first «read»
        if number.compare_and_set(seen, seen - 1):  # change it only if it's still \`seen\` «cas»
            return True  # if not, somebody was faster: look again «retry»
    return False  # sold out «empty»


shop, number, locked, atomics = TicketShop(), AtomicNumber(1), [], []


def buyer():
    locked.append(shop.buy_with_lock())
    atomics.append(buy_atomic(number))


buyers = [threading.Thread(target=buyer) for _ in range(10)]
for buyer in buyers: buyer.start()
for buyer in buyers: buyer.join()
print(f"10 buyers, 1 ticket. Sold with a lock: {sum(locked)}, with an atomic: {sum(atomics)}") «result»
`,
  antiPython: `
import threading

left = 1 «shared»
sold = []
unlucky_moment = threading.Barrier(2)


def buy(name):
    global left
    seen = left  # step 1: look «look»
    unlucky_moment.wait()  # the other buyer looks now, too «gap»
    if seen > 0:
        left = seen - 1  # step 2: take it, trusting an old look «take»
        sold.append(name) «again»


ana = threading.Thread(target=buy, args=("Ana",))
ben = threading.Thread(target=buy, args=("Ben",))
ana.start()
ben.start()
ana.join()
ben.join()
print(f"1 ticket, sold {len(sold)} times, {left} left") «result»
`,
  rust: `
use std::sync::atomic::{AtomicU32, Ordering::SeqCst};
use std::sync::Mutex;
use std::thread;

struct TicketShop {
    left: Mutex<u32>, // the number lives inside its lock «shared»
    atomic_left: AtomicU32,
}

impl TicketShop {
    fn buy_with_lock(&self) -> bool {
        let mut left = self.left.lock().unwrap(); // only one thread gets past this line «lock»
        if *left == 0 { return false; } // sold out «check»
        *left -= 1; // still nobody else in here «sell»
        true
    } // \`left\` goes away here, and that opens the lock «unlock»

    fn buy_atomic(&self) -> bool {
        loop {
            let seen = self.atomic_left.load(SeqCst); «read»
            if seen == 0 { return false; } // sold out «empty»
            // change it only if it's still \`seen\`
            if self.atomic_left.compare_exchange(seen, seen - 1, SeqCst, SeqCst).is_ok() { return true; } «cas»
        } // somebody was faster: look again «retry»
    }
}

fn main() {
    let shop = TicketShop { left: Mutex::new(1), atomic_left: AtomicU32::new(1) };
    let (locked, atomic) = (AtomicU32::new(0), AtomicU32::new(0));
    thread::scope(|s| {
        for _ in 0..10 {
            s.spawn(|| {
                if shop.buy_with_lock() { locked.fetch_add(1, SeqCst); }
                if shop.buy_atomic() { atomic.fetch_add(1, SeqCst); }
            });
        }
    });
    println!("10 buyers, 1 ticket. Sold with a lock: {}, with an atomic: {}", locked.load(SeqCst), atomic.load(SeqCst)); «result»
}
`,
  antiRust: `
use std::sync::atomic::{AtomicU32, Ordering::SeqCst};
use std::sync::Barrier;
use std::thread;

fn main() {
    // Rust refuses a plain shared number. Atomics compile, but look-then-take is still two steps.
    let left = AtomicU32::new(1); «shared»
    let sold = AtomicU32::new(0);
    let unlucky_moment = Barrier::new(2);
    let buy = || {
        let seen = left.load(SeqCst); // step 1: look «look»
        unlucky_moment.wait(); // the other buyer looks now, too «gap»
        if seen > 0 {
            left.store(seen - 1, SeqCst); // step 2: take it, trusting an old look «take»
            sold.fetch_add(1, SeqCst); «again»
        }
    };
    thread::scope(|s| {
        s.spawn(&buy); // Ana
        s.spawn(&buy); // Ben
    });
    println!("1 ticket, sold {} times, {} left", sold.load(SeqCst), left.load(SeqCst)); «result»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
