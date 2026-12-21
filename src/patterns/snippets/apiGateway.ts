import type { PatternSnippets } from "../types";

const code = {
  python: `
ROUTES = {"users": "users-service", "orders": "orders-service", "pay": "payments-service"} «routes»
LIMIT = 100  # requests per client per minute
slow = set()  # services that don't answer within the timeout
counts = {}
next_id = 100

def call_service(name, req_id):
    if name in slow:
        raise TimeoutError(name)
    return f"200 OK from {name} [{req_id}]"

def gateway(client, path, token):
    global next_id
    if token != "valid-jwt":  # real gateways verify the JWT signature and expiry «auth»
        return "401 Unauthorized" «reject»
    counts[client] = counts.get(client, 0) + 1
    if counts[client] > LIMIT:
        return "429 Too Many Requests" «limit»
    next_id += 1
    req_id = f"req-{next_id}"  # sent on as the X-Request-ID header «reqid»
    service = ROUTES[path.split("/")[1]] «route»
    try:
        return call_service(service, req_id) «forward»
    except TimeoutError:
        return f"504 Gateway Timeout ({service})" «timeout»

print(gateway("mobile", "/orders/7", "valid-jwt"))
print(gateway("web", "/users/42", "valid-jwt"))
print(gateway("web", "/pay", "valid-jwt"))
print(gateway("web", "/orders/7", None))
slow.add("orders-service")
print(gateway("mobile", "/orders/7", "valid-jwt"))
print(gateway("mobile", "/users/42", "valid-jwt"))
`,
  java: `
import java.util.*;

class Gateway {
    static final Map<String, String> ROUTES = Map.of("users", "users-service", "orders", "orders-service", "pay", "payments-service"); «routes»
    static final int LIMIT = 100; // requests per client per minute
    final Set<String> slow = new HashSet<>(); // services that don't answer within the timeout
    final Map<String, Integer> counts = new HashMap<>();
    int nextId = 100;

    String callService(String name, String reqId) throws Exception {
        if (slow.contains(name)) throw new Exception("timeout");
        return "200 OK from " + name + " [" + reqId + "]";
    }

    String handle(String client, String path, String token) {
        if (!"valid-jwt".equals(token)) // real gateways verify the JWT signature and expiry «auth»
            return "401 Unauthorized"; «reject»
        if (counts.merge(client, 1, Integer::sum) > LIMIT)
            return "429 Too Many Requests"; «limit»
        String reqId = "req-" + (++nextId); // sent on as the X-Request-ID header «reqid»
        String service = ROUTES.get(path.split("/")[1]); «route»
        try {
            return callService(service, reqId); «forward»
        } catch (Exception e) {
            return "504 Gateway Timeout (" + service + ")"; «timeout»
        }
    }
}

class Main {
    public static void main(String[] args) {
        Gateway gw = new Gateway();
        System.out.println(gw.handle("mobile", "/orders/7", "valid-jwt"));
        System.out.println(gw.handle("web", "/users/42", "valid-jwt"));
        System.out.println(gw.handle("web", "/pay", "valid-jwt"));
        System.out.println(gw.handle("web", "/orders/7", null));
        gw.slow.add("orders-service");
        System.out.println(gw.handle("mobile", "/orders/7", "valid-jwt"));
        System.out.println(gw.handle("mobile", "/users/42", "valid-jwt"));
    }
}
`,
  go: `
package main

import (
	"fmt"
	"strings"
)

var routes = map[string]string{"users": "users-service", "orders": "orders-service", "pay": "payments-service"} «routes»

const limit = 100 // requests per client per minute

var slow = map[string]bool{} // services that don't answer within the timeout
var counts = map[string]int{}
var nextID = 100

func callService(name, reqID string) (string, bool) {
	return fmt.Sprintf("200 OK from %s [%s]", name, reqID), !slow[name] // false = timed out
}

func gateway(client, path, token string) string {
	if token != "valid-jwt" { // real gateways verify the JWT signature and expiry «auth»
		return "401 Unauthorized" «reject»
	}
	if counts[client]++; counts[client] > limit {
		return "429 Too Many Requests" «limit»
	}
	nextID++
	reqID := fmt.Sprint("req-", nextID) // sent on as the X-Request-ID header «reqid»
	service := routes[strings.Split(path, "/")[1]] «route»
	out, ok := callService(service, reqID) «forward»
	if !ok {
		return "504 Gateway Timeout (" + service + ")" «timeout»
	}
	return out
}

func main() {
	fmt.Println(gateway("mobile", "/orders/7", "valid-jwt"))
	fmt.Println(gateway("web", "/users/42", "valid-jwt"))
	fmt.Println(gateway("web", "/pay", "valid-jwt"))
	fmt.Println(gateway("web", "/orders/7", ""))
	slow["orders-service"] = true
	fmt.Println(gateway("mobile", "/orders/7", "valid-jwt"))
	fmt.Println(gateway("mobile", "/users/42", "valid-jwt"))
}
`,
  yaml: `
# kong.yml: Kong declarative config (deck / DB-less mode)
_format_version: "3.0"
services:
  - name: users-service
    url: http://users.internal:8080
    routes:
      - { name: users, paths: [/users] } «route»
  - name: orders-service
    url: http://orders.internal:8080
    read_timeout: 3000          # ms; slower answers become 504 «timeout»
    routes:
      - { name: orders, paths: [/orders] }
  - name: payments-service
    url: http://payments.internal:8080
    routes:
      - { name: pay, paths: [/pay] }
plugins:                        # global: run on every route
  - name: jwt                   # no valid token → 401 «auth»
  - name: rate-limiting
    config: { minute: 100, limit_by: consumer, policy: redis } «limit»
  - name: correlation-id
    config: { header_name: X-Request-ID, echo_downstream: true } «reqid»
`,
};

const anti = {
  python: `
# Every client ships with every service address «direct»
ADDRESSES = {"users": "10.0.0.11", "orders": "10.0.0.12", "pay": "10.0.0.13"}
running = {"10.0.0.11": "users-service", "10.0.0.12": "orders-service", "10.0.0.13": "payments-service"}

def check_token(token):  # copy-pasted into every service «auth»
    return token == "valid-jwt"

def call(address, token):
    if address not in running:
        return f"connection refused: {address}" «broken»
    if not check_token(token):
        return "401 Unauthorized"
    return f"200 OK from {running[address]}"

print(call(ADDRESSES["users"], "valid-jwt"))
print(call(ADDRESSES["orders"], "valid-jwt"))
running["10.0.0.42"] = running.pop("10.0.0.12")  # orders-service moves «moved»
print(call(ADDRESSES["orders"], "valid-jwt"))  # old app, old address
`,
  java: `
import java.util.*;

class Main {
    // Every client ships with every service address «direct»
    static final Map<String, String> ADDRESSES = Map.of("users", "10.0.0.11", "orders", "10.0.0.12", "pay", "10.0.0.13");
    static final Map<String, String> running = new HashMap<>(Map.of("10.0.0.11", "users-service", "10.0.0.12", "orders-service", "10.0.0.13", "payments-service"));

    static boolean checkToken(String token) { return "valid-jwt".equals(token); } // copy-pasted into every service «auth»

    static String call(String address, String token) {
        if (!running.containsKey(address)) return "connection refused: " + address; «broken»
        if (!checkToken(token)) return "401 Unauthorized";
        return "200 OK from " + running.get(address);
    }

    public static void main(String[] args) {
        System.out.println(call(ADDRESSES.get("users"), "valid-jwt"));
        System.out.println(call(ADDRESSES.get("orders"), "valid-jwt"));
        running.put("10.0.0.42", running.remove("10.0.0.12")); // orders-service moves «moved»
        System.out.println(call(ADDRESSES.get("orders"), "valid-jwt")); // old app, old address
    }
}
`,
  go: `
package main

import "fmt"

// Every client ships with every service address «direct»
var addresses = map[string]string{"users": "10.0.0.11", "orders": "10.0.0.12", "pay": "10.0.0.13"}
var running = map[string]string{"10.0.0.11": "users-service", "10.0.0.12": "orders-service", "10.0.0.13": "payments-service"}

func checkToken(token string) bool { return token == "valid-jwt" } // copy-pasted into every service «auth»

func call(address, token string) string {
	name, ok := running[address]
	if !ok {
		return "connection refused: " + address «broken»
	}
	if !checkToken(token) {
		return "401 Unauthorized"
	}
	return "200 OK from " + name
}

func main() {
	fmt.Println(call(addresses["users"], "valid-jwt"))
	fmt.Println(call(addresses["orders"], "valid-jwt"))
	running["10.0.0.42"] = running["10.0.0.12"] // orders-service moves «moved»
	delete(running, "10.0.0.12")
	fmt.Println(call(addresses["orders"], "valid-jwt")) // old app, old address
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
