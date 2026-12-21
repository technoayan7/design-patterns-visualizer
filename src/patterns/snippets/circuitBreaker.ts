import type { PatternSnippets } from "../types";

const s = {
  java: `
class WeatherService {
    int downFor;
    WeatherService(int downFor) { this.downFor = downFor; }
    String fetch() { return downFor-- > 0 ? null : "Sunny 31°C"; }
}

class CircuitBreaker {
    String state = "CLOSED"; «closed»
    int failures = 0, waited = 0;
    String saved = "Cloudy 28°C";

    String call(WeatherService api) {
        if (state.equals("OPEN")) {
            if (++waited <= 1) return saved; // answer instantly «open»
            state = "HALF_OPEN"; // cool-down over: test once «half»
        }
        String fresh = api.fetch(); «try»
        if (fresh != null) { «ok»
            state = "CLOSED";
            failures = 0;
            return saved = fresh;
        }
        failures++;
        if (failures >= 3 || state.equals("HALF_OPEN")) { state = "OPEN"; waited = 0; } «trip»
        return saved; «fallback»
    }
}

class Main {
    public static void main(String[] args) {
        WeatherService api = new WeatherService(3); // down for 3 calls
        CircuitBreaker breaker = new CircuitBreaker();
        for (int call = 1; call <= 5; call++) «loop»
            System.out.println(call + ": " + breaker.call(api) + " [" + breaker.state + "]");
    }
}
`,
  antiJava: `
class WeatherService {
    int downFor;
    WeatherService(int downFor) { this.downFor = downFor; }
    String fetch() { return downFor-- > 0 ? null : "Sunny 31°C"; }
}

class Main {
    public static void main(String[] args) {
        WeatherService api = new WeatherService(3); // down for 3 calls
        int waited = 0;
        for (int refresh = 1; refresh <= 3; refresh++) { «loop»
            String forecast = api.fetch(); // no breaker: always call «call»
            if (forecast == null) waited += 10; // each timeout hangs ~10 s «wait»
            String screen = forecast == null ? "spinner..." : forecast;
            System.out.println(refresh + ": " + screen + " after " + waited + " s"); «spinner»
        }
    }
}
`,
  cpp: `
#include <iostream>
#include <optional>
#include <string>

struct WeatherService {
  int downFor;
  std::optional<std::string> fetch() {
    if (downFor-- > 0) return std::nullopt;
    return "Sunny 31°C";
  }
};

struct CircuitBreaker {
  std::string state = "CLOSED"; «closed»
  int failures = 0, waited = 0;
  std::string saved = "Cloudy 28°C";

  std::string call(WeatherService& api) {
    if (state == "OPEN") {
      if (++waited <= 1) return saved; // answer instantly «open»
      state = "HALF_OPEN"; // cool-down over: test once «half»
    }
    auto fresh = api.fetch(); «try»
    if (fresh) { «ok»
      state = "CLOSED";
      failures = 0;
      return saved = *fresh;
    }
    if (++failures >= 3 || state == "HALF_OPEN") { state = "OPEN"; waited = 0; } «trip»
    return saved; «fallback»
  }
};

int main() {
  WeatherService api{3};  // down for 3 calls
  CircuitBreaker breaker;
  for (int call = 1; call <= 5; call++) { «loop»
    std::string forecast = breaker.call(api);
    std::cout << call << ": " << forecast << " [" << breaker.state << "]\\n";
  }
}
`,
  antiCpp: `
#include <iostream>
#include <optional>
#include <string>

struct WeatherService {
  int downFor;
  std::optional<std::string> fetch() {
    if (downFor-- > 0) return std::nullopt;
    return "Sunny 31°C";
  }
};

int main() {
  WeatherService api{3};  // down for 3 calls
  int waited = 0;
  for (int refresh = 1; refresh <= 3; refresh++) { «loop»
    auto forecast = api.fetch(); // no breaker: always call «call»
    if (!forecast) waited += 10; // each timeout hangs ~10 s «wait»
    std::string screen = forecast ? *forecast : "spinner...";
    std::cout << refresh << ": " << screen << " after " << waited << " s\\n"; «spinner»
  }
}
`,
  go: `
package main

import "fmt"

type WeatherService struct{ downFor int }

func (w *WeatherService) Fetch() (string, bool) {
	if w.downFor > 0 {
		w.downFor--
		return "", false
	}
	return "Sunny 31°C", true
}

type CircuitBreaker struct {
	state, saved     string
	failures, waited int
}

func (b *CircuitBreaker) Call(api *WeatherService) string {
	if b.state == "OPEN" {
		b.waited++
		if b.waited <= 1 { «open»
			return b.saved // answer instantly
		}
		b.state = "HALF_OPEN" // cool-down over: test once «half»
	}
	if fresh, ok := api.Fetch(); ok { «try»
		b.state, b.failures, b.saved = "CLOSED", 0, fresh «ok»
		return fresh
	}
	b.failures++
	if b.failures >= 3 || b.state == "HALF_OPEN" { «trip»
		b.state, b.waited = "OPEN", 0
	}
	return b.saved «fallback»
}

func main() {
	api := &WeatherService{downFor: 3}
	breaker := &CircuitBreaker{state: "CLOSED", saved: "Cloudy 28°C"} «closed»
	for call := 1; call <= 5; call++ { «loop»
		forecast := breaker.Call(api)
		fmt.Printf("%d: %s [%s]\\n", call, forecast, breaker.state)
	}
}
`,
  antiGo: `
package main

import "fmt"

type WeatherService struct{ downFor int }

func (w *WeatherService) Fetch() (string, bool) {
	if w.downFor > 0 {
		w.downFor--
		return "", false
	}
	return "Sunny 31°C", true
}

func main() {
	api := &WeatherService{downFor: 3}
	waited := 0
	for refresh := 1; refresh <= 3; refresh++ { «loop»
		forecast, ok := api.Fetch() // no breaker: always call «call»
		if !ok {
			waited += 10 // each timeout hangs ~10 s «wait»
			forecast = "spinner..."
		}
		fmt.Printf("%d: %s after %d s\\n", refresh, forecast, waited) «spinner»
	}
}
`,
  python: `
class WeatherService:
    def __init__(self, down_for):
        self.down_for = down_for

    def fetch(self):
        self.down_for -= 1
        return None if self.down_for >= 0 else "Sunny 31°C"


class CircuitBreaker:
    def __init__(self):
        self.state = "CLOSED" «closed»
        self.failures = self.waited = 0
        self.saved = "Cloudy 28°C"

    def call(self, api):
        if self.state == "OPEN":
            self.waited += 1
            if self.waited <= 1: «open»
                return self.saved  # answer instantly
            self.state = "HALF_OPEN"  # cool-down over: test once «half»
        fresh = api.fetch() «try»
        if fresh: «ok»
            self.state, self.failures, self.saved = "CLOSED", 0, fresh
            return fresh
        self.failures += 1
        if self.failures >= 3 or self.state == "HALF_OPEN": «trip»
            self.state, self.waited = "OPEN", 0
        return self.saved «fallback»


api, breaker = WeatherService(3), CircuitBreaker()  # down for 3 calls
for call in range(1, 6): «loop»
    print(f"{call}: {breaker.call(api)} [{breaker.state}]")
`,
  antiPython: `
class WeatherService:
    def __init__(self, down_for):
        self.down_for = down_for

    def fetch(self):
        self.down_for -= 1
        return None if self.down_for >= 0 else "Sunny 31°C"


api = WeatherService(3)  # down for 3 calls
waited = 0
for refresh in range(1, 4): «loop»
    forecast = api.fetch()  # no breaker: always call «call»
    if forecast is None:
        waited += 10  # each timeout hangs ~10 s «wait»
    print(f"{refresh}: {forecast or 'spinner...'} after {waited} s") «spinner»
`,
  rust: `
struct WeatherService { down_for: u32 }

impl WeatherService {
    fn fetch(&mut self) -> Option<String> {
        if self.down_for > 0 { self.down_for -= 1; return None; }
        Some("Sunny 31°C".to_string())
    }
}

struct CircuitBreaker { state: String, failures: u32, waited: u32, saved: String }

impl CircuitBreaker {
    fn call(&mut self, api: &mut WeatherService) -> String {
        if self.state == "OPEN" {
            self.waited += 1;
            if self.waited <= 1 { return self.saved.clone(); } // answer instantly «open»
            self.state = "HALF_OPEN".to_string(); // cool-down over: test once «half»
        }
        if let Some(fresh) = api.fetch() { «try»
            self.state = "CLOSED".to_string(); «ok»
            self.failures = 0;
            self.saved = fresh.clone();
            return fresh;
        }
        self.failures += 1;
        if self.failures >= 3 || self.state == "HALF_OPEN" { «trip»
            self.state = "OPEN".to_string();
            self.waited = 0;
        }
        self.saved.clone() «fallback»
    }
}

fn main() {
    let mut api = WeatherService { down_for: 3 };
    let mut breaker = CircuitBreaker { state: "CLOSED".to_string(), failures: 0, waited: 0, saved: "Cloudy 28°C".to_string() }; «closed»
    for call in 1..=5 { «loop»
        let forecast = breaker.call(&mut api);
        println!("{}: {} [{}]", call, forecast, breaker.state);
    }
}
`,
  antiRust: `
struct WeatherService { down_for: u32 }

impl WeatherService {
    fn fetch(&mut self) -> Option<String> {
        if self.down_for > 0 { self.down_for -= 1; return None; }
        Some("Sunny 31°C".to_string())
    }
}

fn main() {
    let mut api = WeatherService { down_for: 3 };
    let mut waited = 0;
    for refresh in 1..=3 { «loop»
        let forecast = api.fetch(); // no breaker: always call «call»
        if forecast.is_none() { waited += 10; } // each timeout hangs ~10 s «wait»
        let screen = forecast.unwrap_or("spinner...".to_string());
        println!("{}: {} after {} s", refresh, screen, waited); «spinner»
    }
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
