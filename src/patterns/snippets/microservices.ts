import type { PatternSnippets } from "../types";

const code = {
  python: `
class Service:
    def __init__(self, name):
        self.name = name
        self.db = {}  # its own database: no other service touches it «owns»
        self.version, self.copies, self.up = "v1", 1, True

    def handle(self, path):
        if not self.up:
            return f"503 {self.name} is down" «isolate»
        return f"200 {self.name} {self.version} (x{self.copies}) {path}"

services = {n: Service(n) for n in ["catalog", "cart", "payments"]}  # three small apps «services»

def gateway(path):
    name = path.split("/")[1]  # /catalog/shoes -> catalog «gateway»
    return services[name].handle(path) «route»

print(gateway("/catalog/shoes"))
services["cart"].db["asha"] = ["shoes"]  # cart writes only to its own store
print(gateway("/cart/add"))
services["catalog"].version = "v2"  # ship catalog alone «deploy»
services["payments"].up = False  # a bug crashes payments «crash»
print(gateway("/catalog/shoes"))  # browsing still works
print(gateway("/payments/checkout"))
services["catalog"].copies = 4  # sale day: scale only catalog «scale»
print(gateway("/catalog/sale"))
`,
  java: `
import java.util.*;

class Service {
    final String name;
    final Map<String, String> db = new HashMap<>(); // its own database: no other service touches it «owns»
    String version = "v1";
    int copies = 1;
    boolean up = true;
    Service(String name) { this.name = name; }

    String handle(String path) {
        if (!up) return "503 " + name + " is down"; «isolate»
        return "200 " + name + " " + version + " (x" + copies + ") " + path;
    }
}

class Main {
    static Map<String, Service> services = new HashMap<>(); // three small apps «services»

    static String gateway(String path) {
        String name = path.split("/")[1]; // /catalog/shoes -> catalog «gateway»
        return services.get(name).handle(path); «route»
    }

    public static void main(String[] args) {
        for (String n : List.of("catalog", "cart", "payments")) services.put(n, new Service(n));
        System.out.println(gateway("/catalog/shoes"));
        services.get("cart").db.put("asha", "shoes"); // cart writes only to its own store
        System.out.println(gateway("/cart/add"));
        services.get("catalog").version = "v2"; // ship catalog alone «deploy»
        services.get("payments").up = false; // a bug crashes payments «crash»
        System.out.println(gateway("/catalog/shoes")); // browsing still works
        System.out.println(gateway("/payments/checkout"));
        services.get("catalog").copies = 4; // sale day: scale only catalog «scale»
        System.out.println(gateway("/catalog/sale"));
    }
}
`,
  go: `
package main

import (
	"fmt"
	"strings"
)

type Service struct {
	Name    string
	DB      map[string]string // its own database: no other service touches it «owns»
	Version string
	Copies  int
	Up      bool
}

func (s *Service) Handle(path string) string {
	if !s.Up {
		return "503 " + s.Name + " is down" «isolate»
	}
	return fmt.Sprintf("200 %s %s (x%d) %s", s.Name, s.Version, s.Copies, path)
}

var services = map[string]*Service{} // three small apps «services»

func gateway(path string) string {
	name := strings.Split(path, "/")[1] // /catalog/shoes -> catalog «gateway»
	return services[name].Handle(path) «route»
}

func main() {
	for _, n := range []string{"catalog", "cart", "payments"} {
		services[n] = &Service{Name: n, DB: map[string]string{}, Version: "v1", Copies: 1, Up: true}
	}
	fmt.Println(gateway("/catalog/shoes"))
	services["cart"].DB["asha"] = "shoes"  // cart writes only to its own store
	services["catalog"].Version = "v2"     // ship catalog alone «deploy»
	services["payments"].Up = false        // a bug crashes payments «crash»
	fmt.Println(gateway("/catalog/shoes")) // browsing still works
	fmt.Println(gateway("/payments/checkout"))
	services["catalog"].Copies = 4 // sale day: scale only catalog «scale»
	fmt.Println(gateway("/catalog/sale"))
}
`,
  yaml: `
# docker-compose.yml: three services, each with its own database
services:
  gateway:
    image: nginx:1.27            # routes /catalog, /cart, /payments «gateway»
    ports: ["80:80"]
  catalog:
    build: ./catalog             # its own code, its own image «services»
    environment:
      DB_URL: postgres://catalog-db/catalog   # only catalog uses this «owns»
    deploy:
      replicas: 4                # sale day: scale catalog alone «scale»
  catalog-db:
    image: postgres:16
  cart:
    build: ./cart
    environment:
      REDIS_URL: redis://cart-db:6379
  cart-db:
    image: redis:7
  payments:
    build: ./payments
    restart: on-failure          # a crash restarts payments, nothing else «isolate»
    environment:
      DB_URL: postgres://payments-db/payments
  payments-db:
    image: postgres:16
# ship one service:  docker compose up -d --build catalog «deploy»
`,
};

const anti = {
  python: `
class ShopApp:  # catalog, cart and payments: one codebase, one process «one»
    def __init__(self):
        self.db = {"products": [], "carts": {}, "payments": []}  # one shared database
        self.version, self.copies, self.alive = "v1", 1, True

    def handle(self, path):
        if not self.alive:
            return f"502 {path}: the whole shop is down" «down»
        return f"200 shop {self.version} (x{self.copies}) {path}"

app = ShopApp()
print(app.handle("/catalog/shoes"))
app.version = "v2"  # a one-line cart fix redeploys everything «deploy»
app.alive = False  # a bug in payments kills the process «crash»
print(app.handle("/catalog/shoes"))  # browsing dies too
app.alive = True
app.copies = 4  # sale day: copy the whole app, payments too «scale»
print(app.handle("/catalog/sale"))
`,
  java: `
import java.util.*;

class ShopApp { // catalog, cart and payments: one codebase, one process «one»
    final Map<String, List<String>> db = new HashMap<>(); // one shared database
    String version = "v1";
    int copies = 1;
    boolean alive = true;

    String handle(String path) {
        if (!alive) return "502 " + path + ": the whole shop is down"; «down»
        return "200 shop " + version + " (x" + copies + ") " + path;
    }
}

class Main {
    public static void main(String[] args) {
        ShopApp app = new ShopApp();
        System.out.println(app.handle("/catalog/shoes"));
        app.version = "v2"; // a one-line cart fix redeploys everything «deploy»
        app.alive = false; // a bug in payments kills the process «crash»
        System.out.println(app.handle("/catalog/shoes")); // browsing dies too
        app.alive = true;
        app.copies = 4; // sale day: copy the whole app, payments too «scale»
        System.out.println(app.handle("/catalog/sale"));
    }
}
`,
  go: `
package main

import "fmt"

type ShopApp struct { // catalog, cart and payments: one codebase, one process «one»
	DB      map[string][]string // one shared database
	Version string
	Copies  int
	Alive   bool
}

func (a *ShopApp) Handle(path string) string {
	if !a.Alive {
		return "502 " + path + ": the whole shop is down" «down»
	}
	return fmt.Sprintf("200 shop %s (x%d) %s", a.Version, a.Copies, path)
}

func main() {
	app := &ShopApp{DB: map[string][]string{}, Version: "v1", Copies: 1, Alive: true}
	fmt.Println(app.Handle("/catalog/shoes"))
	app.Version = "v2"                        // a one-line cart fix redeploys everything «deploy»
	app.Alive = false                         // a bug in payments kills the process «crash»
	fmt.Println(app.Handle("/catalog/shoes")) // browsing dies too
	app.Alive, app.Copies = true, 4           // sale day: copy the whole app, payments too «scale»
	fmt.Println(app.Handle("/catalog/sale"))
}
`,
  yaml: `
# docker-compose.yml: one image, one database
services:
  shop-app:
    build: .                     # catalog + cart + payments in one image «one»
    environment:
      DB_URL: postgres://shop-db/shop   # every feature shares these tables
    deploy:
      replicas: 4                # sale day: 4 copies of EVERYTHING «scale»
  shop-db:
    image: postgres:16
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
