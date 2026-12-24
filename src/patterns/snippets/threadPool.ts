import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

class Main {
    static final AtomicInteger served = new AtomicInteger();

    static void serve() { // when it's done, the thread takes the next task by itself «take»
        try {
            Thread.sleep(300); // each customer takes a while «work»
            served.incrementAndGet();
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    static void day(String name, RejectedExecutionHandler whenFull) throws InterruptedException {
        served.set(0);
        int away = 0;
        ThreadPoolExecutor pool = new ThreadPoolExecutor(4, 4, 0, TimeUnit.SECONDS, // always 4 threads «pool»
            new ArrayBlockingQueue<>(4), // room for 4 in line «queue»
            whenFull);
        for (int customer = 1; customer <= 10; customer++) {
            try {
                pool.execute(Main::serve); // to a free thread, or into the line «submit»
            } catch (RejectedExecutionException full) { away++; } // the line is full «full»
            Thread.sleep(5);
        }
        pool.shutdown(); // no new customers, but finish the ones inside «shutdown»
        pool.awaitTermination(10, TimeUnit.SECONDS);
        System.out.println(name + ": " + served + " served, " + away + " turned away"); «result»
    }

    public static void main(String[] args) throws InterruptedException {
        day("say no", new ThreadPoolExecutor.AbortPolicy());
        day("caller helps", new ThreadPoolExecutor.CallerRunsPolicy()); // main serves one itself «caller»
    }
}
`,
  antiJava: `
import java.util.ArrayList;
import java.util.List;

class Main {
    static final int ROOM = 64; // pretend: 64 MB are free, and each thread needs 1 MB

    static void serve() {
        try { Thread.sleep(300); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    public static void main(String[] args) throws InterruptedException {
        List<Thread> cashiers = new ArrayList<>();
        for (int customer = 1; customer <= 100; customer++) { // nobody ever says stop «loop»
            if (cashiers.size() == ROOM) { // in real life: OutOfMemoryError «full»
                System.out.println("customer " + customer + ": no memory for one more thread, crash!"); «crash»
                break;
            }
            Thread cashier = new Thread(Main::serve); // a new thread for each customer «hire»
            cashier.start();
            cashiers.add(cashier);
        }
        System.out.println(cashiers.size() + " customers were inside and lose everything"); «lost»
        for (Thread cashier : cashiers) cashier.join();
    }
}
`,
  cpp: `
#include <atomic>
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <queue>
#include <thread>

struct Pool {
  std::queue<int> line; // room for 4 in line «queue»
  std::mutex mutex; std::condition_variable news; bool closing = false;
  std::atomic<int> served{0}; std::thread counters[4];

  Pool() { for (auto& c : counters) c = std::thread([this] { work(); }); } // always 4 threads «pool»
  void serve() { std::this_thread::sleep_for(std::chrono::milliseconds(300)); served++; } «work»
  void work() {
    std::unique_lock<std::mutex> lock(mutex);
    while (true) {
      news.wait(lock, [this] { return closing || !line.empty(); }); // sleep until there's news
      if (line.empty()) return;
      line.pop(); // next, please «take»
      lock.unlock(); serve(); lock.lock();
    }
  }
  bool submit(int customer) {
    std::lock_guard<std::mutex> lock(mutex);
    if (line.size() == 4) return false; // the line is full «full»
    line.push(customer); news.notify_one(); return true; «submit»
  }
  void shutdown() { // no new customers, but finish the ones inside «shutdown»
    { std::lock_guard<std::mutex> lock(mutex); closing = true; } news.notify_all();
    for (auto& c : counters) c.join();
  }
};

int main() {
  for (bool callerHelps : {false, true}) {
    Pool pool; int away = 0;
    for (int customer = 1; customer <= 10; customer++) {
      if (!pool.submit(customer)) { if (callerHelps) pool.serve(); else away++; } // main serves one itself «caller»
      std::this_thread::sleep_for(std::chrono::milliseconds(5)); }
    pool.shutdown();
    std::cout << (callerHelps ? "caller helps: " : "say no: ") << pool.served << " served, " << away << " turned away\\n"; } «result»
}
`,
  antiCpp: `
#include <chrono>
#include <iostream>
#include <thread>
#include <vector>

const std::size_t room = 64; // pretend: 64 MB are free, and each thread needs 1 MB

void serve() { std::this_thread::sleep_for(std::chrono::milliseconds(300)); }

int main() {
  std::vector<std::thread> cashiers;
  for (int customer = 1; customer <= 100; customer++) { // nobody ever says stop «loop»
    if (cashiers.size() == room) { // in real life: std::system_error «full»
      std::cout << "customer " << customer << ": no memory for one more thread, crash!\\n"; «crash»
      break;
    }
    cashiers.emplace_back(serve); // a new thread for each customer «hire»
  }
  std::cout << cashiers.size() << " customers were inside and lose everything\\n"; «lost»
  for (auto& cashier : cashiers) cashier.join();
}
`,
  go: `
package main

import (
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

func day(name string, callerHelps bool) {
	line := make(chan int, 4) // room for 4 in line «queue»
	var served atomic.Int32
	serve := func() {
		time.Sleep(300 * time.Millisecond) // each customer takes a while «work»
		served.Add(1)
	}
	var pool sync.WaitGroup
	for range 4 { // always 4 goroutines «pool»
		pool.Go(func() {
			for range line { serve() } // next, please «take»
		})
	}
	away := 0
	for customer := 1; customer <= 10; customer++ {
		select {
		case line <- customer: // to a free worker, or into the line «submit»
		default: // the line is full «full»
			if callerHelps { serve() } else { away++ } // the caller serves one itself «caller»
		}
		time.Sleep(5 * time.Millisecond)
	}
	close(line) // no new customers, but finish the ones inside «shutdown»
	pool.Wait()
	fmt.Printf("%s: %d served, %d turned away\\n", name, served.Load(), away) «result»
}

func main() {
	day("say no", false)
	day("caller helps", true)
}
`,
  antiGo: `
package main

import (
	"fmt"
	"sync"
	"time"
)

const room = 64 // pretend: only 64 fit. A real goroutine is small, but memory still ends

func serve() { time.Sleep(300 * time.Millisecond) }

func main() {
	var cashiers sync.WaitGroup
	inside := 0
	for customer := 1; customer <= 100; customer++ { // nobody ever says stop «loop»
		if inside == room { // in real life: the system kills the program (OOM) «full»
			fmt.Printf("customer %d: no memory for one more goroutine, crash!\\n", customer) «crash»
			break
		}
		cashiers.Go(serve) // a new goroutine for each customer «hire»
		inside++
	}
	fmt.Println(inside, "customers were inside and lose everything") «lost»
	cashiers.Wait()
}
`,
  python: `
import queue
import threading
import time


def day(name, caller_helps):
    line = queue.Queue(maxsize=4)  # room for 4 in line «queue»
    served, away = [], 0

    def serve(customer):
        time.sleep(0.3)  # each customer takes a while «work»
        served.append(customer)

    def work():
        while (customer := line.get()) is not None:  # next, please «take»
            serve(customer)

    pool = [threading.Thread(target=work) for _ in range(4)]  # always 4 threads «pool»
    for thread in pool:
        thread.start()
    for customer in range(1, 11):
        try:
            line.put_nowait(customer)  # to a free thread, or into the line «submit»
        except queue.Full:  # the line is full «full»
            if caller_helps:
                serve(customer)  # the caller serves one itself «caller»
            else:
                away += 1
        time.sleep(0.005)
    for thread in pool:
        line.put(None)  # no new customers, but finish the ones inside «shutdown»
    for thread in pool:
        thread.join()
    print(f"{name}: {len(served)} served, {away} turned away") «result»


day("say no", caller_helps=False)
day("caller helps", caller_helps=True)
`,
  antiPython: `
import threading
import time

ROOM = 64  # pretend: 64 MB are free, and each thread needs 1 MB
cashiers = []
for customer in range(1, 101):  # nobody ever says stop «loop»
    if len(cashiers) == ROOM:  # in real life: RuntimeError: can't start new thread «full»
        print(f"customer {customer}: no memory for one more thread, crash!") «crash»
        break
    cashier = threading.Thread(target=time.sleep, args=(0.3,))  # a new thread for each customer «hire»
    cashier.start()
    cashiers.append(cashier)
print(f"{len(cashiers)} customers were inside and lose everything") «lost»
for cashier in cashiers:
    cashier.join()
`,
  rust: `
use std::sync::atomic::{AtomicU32, Ordering::SeqCst};
use std::sync::{mpsc::sync_channel, Mutex};
use std::thread::{scope, sleep};
use std::time::Duration;

fn day(name: &str, caller_helps: bool) {
    let (door, line) = sync_channel::<u32>(4); // room for 4 in line «queue»
    let line = Mutex::new(line); // the 4 threads share one end of it
    let served = AtomicU32::new(0);
    let mut away = 0;
    let serve = || {
        sleep(Duration::from_millis(300)); // each customer takes a while «work»
        served.fetch_add(1, SeqCst);
    };
    scope(|s| {
        for _ in 0..4 { // always 4 threads «pool»
            s.spawn(|| loop {
                let next = line.lock().unwrap().recv(); // next, please «take»
                if next.is_err() { break; } // closed, and nobody is left
                serve();
            });
        }
        for customer in 1..=10 {
            let is_full = door.try_send(customer).is_err(); // to a free thread, or into the line «submit»
            if is_full && caller_helps { serve(); } // the caller serves one itself «caller»
            if is_full && !caller_helps { away += 1; } // the line is full «full»
            sleep(Duration::from_millis(5));
        }
        drop(door); // no new customers, but finish the ones inside «shutdown»
    });
    println!("{}: {} served, {} turned away", name, served.load(SeqCst), away); «result»
}

fn main() {
    day("say no", false);
    day("caller helps", true);
}
`,
  antiRust: `
use std::thread::{sleep, spawn};
use std::time::Duration;

const ROOM: usize = 64; // pretend: 64 MB are free, and each thread needs 1 MB

fn main() {
    let mut cashiers = Vec::new();
    for customer in 1..=100 { // nobody ever says stop «loop»
        if cashiers.len() == ROOM { // in real life: spawn() panics «full»
            println!("customer {}: no memory for one more thread, crash!", customer); «crash»
            break;
        }
        cashiers.push(spawn(|| sleep(Duration::from_millis(300)))); // a new thread for each customer «hire»
    }
    println!("{} customers were inside and lose everything", cashiers.len()); «lost»
    for cashier in cashiers { cashier.join().unwrap(); }
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
