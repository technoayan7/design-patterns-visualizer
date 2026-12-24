import type { PatternSnippets } from "../types";

const code = {
  python: `
SCREEN = {"status": "on the way", "dishes": "Dal, Rice, Naan", "driver": "Sam"}  # what Maya needs «need»
SIZE = {"/orders/42": 3, "/dishes?ids=1,2,3": 4, "/drivers/7": 2, "/order-screen/42": 1}  # KB
MENU = {1: "Dal", 2: "Rice", 3: "Naan"}


def get(path, have=None, down=False):  # REST: every thing has its own address
    if down:
        print(f"  GET {path} -> 503, only this part is missing") «fail»
    elif have == "a1":
        print(f"  GET {path} -> 304, keep your copy") «cache»
    else:
        print(f"  GET {path} -> 200, {SIZE[path]} KB")
        return SIZE[path]
    return 0


def graphql(fields, cost):  # one address: the caller lists the fields
    if cost > 1000:
        return f"error: this query costs {cost}, the limit is 1000" «limit»
    print("  one by one:", len([MENU[i] for i in (1, 2, 3)]), "menu calls,", end=" ") «resolve»
    print("with a loader:", len([[MENU[i] for i in (1, 2, 3)]]), "call") «batch»
    return {f: SCREEN[f] for f in fields} «shape»


PROTO = {1: "status", 2: "dishes", 3: "driver"}  # the contract: a number for each field «proto»


def pack(message):  # field number, length, bytes: this is how Protocol Buffers does text
    return b"".join(bytes([n << 3 | 2, len(message[name])]) + message[name].encode() for n, name in PROTO.items()) «binary»


print("REST")
total = get("/orders/42") «order»
total += get("/dishes?ids=1,2,3") + get("/drivers/7") «more»
print(f"  {total} KB came, about 1 KB is shown") «waste»
get("/orders/42", have="a1"), get("/drivers/7", down=True), get("/order-screen/42") «include»
print("GraphQL")
print(" ", graphql(["status", "driver"], cost=5)) «query»
print(" ", graphql(["status"], cost=90_000))
print("gRPC\\n  GetOrderScreen(42) ->", len(pack(SCREEN)), "bytes, as text:", len(str(SCREEN))) «call»
print("  WatchDriver(7) ->", *(f"{m} min" for m in (5, 4, 2))) «stream»
print("  from a browser -> needs gRPC-Web in between") «browser»
PROTO[4] = SCREEN["arrives_at"] = "arrives_at"  # new field, new number: old readers skip it «evolve»
print("public: REST, many screens: GraphQL, between services: gRPC") «choose»
`,
  java: `
import java.util.*;

class Main {
    static final Map<String, String> SCREEN = new TreeMap<>(Map.of("status", "on the way", "dishes", "Dal, Rice, Naan", "driver", "Sam")); «need»
    static final Map<String, Integer> KB = Map.of("/orders/42", 3, "/dishes?ids=1,2,3", 4, "/drivers/7", 2, "/order-screen/42", 1);
    static final Map<Integer, String> PROTO = new TreeMap<>(Map.of(1, "status", 2, "dishes", 3, "driver")); // field numbers «proto»
    static int menuCalls = 0;

    static int get(String path, String have, boolean down) { // REST: every thing has its own address
        String answer = "200, " + KB.get(path) + " KB";
        if (down) answer = "503, only this part is missing"; «fail»
        if (have.equals("a1")) answer = "304, keep your copy"; «cache»
        System.out.println("  GET " + path + " -> " + answer);
        return answer.startsWith("200") ? KB.get(path) : 0;
    }
    static List<String> dishes(List<Integer> ids) {
        menuCalls++;
        return ids.stream().map(id -> List.of("Dal", "Rice", "Naan").get(id - 1)).toList();
    }
    static Object graphql(List<String> fields, int cost) { // one address: the caller lists the fields
        if (cost > 1000) return "error: this query costs " + cost + ", the limit is 1000"; «limit»
        for (int id = 1; id <= 3; id++) dishes(List.of(id)); // one call for each dish: N+1 «resolve»
        System.out.print("  menu calls: " + menuCalls);
        dishes(List.of(1, 2, 3)); // a loader collects the ids first «batch»
        System.out.println(", with a loader: " + (menuCalls - 3));
        return fields.stream().map(f -> f + "=" + SCREEN.get(f)).toList(); «shape»
    }
    public static void main(String[] args) {
        int total = get("/orders/42", "", false); «order»
        total += get("/dishes?ids=1,2,3", "", false) + get("/drivers/7", "", false); «more»
        System.out.println("  " + total + " KB came, about 1 KB is shown"); «waste»
        total = get("/orders/42", "a1", false) + get("/drivers/7", "", true) + get("/order-screen/42", "", false); «include»
        System.out.println("GraphQL " + graphql(List.of("status", "driver"), 5)); «query»
        System.out.println("GraphQL " + graphql(List.of("status"), 90000));
        int size = PROTO.values().stream().mapToInt(f -> 2 + SCREEN.get(f).length()).sum(); // number, length, text «binary»
        System.out.println("gRPC GetOrderScreen(42) -> " + size + " bytes, as text: " + SCREEN.toString().length()); «call»
        List.of(5, 4, 2).forEach(m -> System.out.println("  WatchDriver(7) -> " + m + " min")); «stream»
        System.out.println("  from a browser -> needs gRPC-Web in between"); «browser»
        PROTO.put(4, "arrives_at"); // new field, new number: old readers skip it «evolve»
        System.out.println("public: REST, many screens: GraphQL, between services: gRPC"); «choose»
    }
}
`,
  shell: `
# REST: an address for each thing
$ curl -i https://api.shop.com/orders/42 «order»
HTTP/2 200
content-type: application/json
etag: "a1"
{"id":42,"status":"on the way","dish_ids":[1,2,3],"driver_id":7, …}

$ curl -i https://api.shop.com/orders/42 -H 'If-None-Match: "a1"' «cache»
HTTP/2 304

# GraphQL: one address, and the query in the body
$ curl https://api.shop.com/graphql -H 'content-type: application/json' \\
    -d '{"query":"{ order(id: 42) { status driver { name } } }"}' «query»
{"data":{"order":{"status":"on the way","driver":{"name":"Sam"}}}}

# gRPC: the contract, and a call with grpcurl
$ cat order.proto «proto»
syntax = "proto3";
package shop.v1;

service OrderService {
  rpc GetOrderScreen(OrderRequest) returns (OrderScreen);
  rpc WatchDriver(DriverRequest) returns (stream DriverPosition); «stream»
}
message OrderRequest { int64 id = 1; }
message DriverRequest { int64 id = 1; }
message DriverPosition { double lat = 1; double lng = 2; }
message OrderScreen {
  reserved 4;                       // was: eta. Never use this number again «evolve»
  string status = 1;
  repeated string dish_names = 2;
  string driver_name = 3;
  string arrives_at = 5;
}

$ grpcurl -d '{"id": 42}' api.shop.com:443 shop.v1.OrderService/GetOrderScreen «call»
{ "status": "on the way", "dishNames": ["Dal", "Rice", "Naan"], "driverName": "Sam" }
`,
  graphql: `
# The contract: everything that can be asked for
type Query {
  order(id: ID!): Order
}

type Order {
  id: ID!
  status: OrderStatus!
  dishes: [Dish!]! «resolve»
  driver: Driver                    # may be null, so a failure stays small «fail»
}

type Dish { id: ID!, name: String!, photoUrl: String }

type Driver {
  name: String!
  arrivesAt: String!
  eta: String @deprecated(reason: "Use arrivesAt") «evolve»
}

enum OrderStatus { COOKING, ON_THE_WAY, DELIVERED }

# What the phone sends: only what the screen shows
query OrderScreen($id: ID!) { «query»
  order(id: $id) {
    status
    dishes { name }
    driver { name arrivesAt }
  }
}

# What comes back, in the same shape «shape»
# { "data": { "order": {
#     "status": "ON_THE_WAY",
#     "dishes": [{ "name": "Dal" }, { "name": "Rice" }, { "name": "Naan" }],
#     "driver": { "name": "Sam", "arrivesAt": "18:42" } } } }
`,
};

const anti = {
  python: `
def get_order_screen(body):  # March: works on the same day, no contract «first»
    return 200, {"order_id": body["order_id"], "status": "on the way"}


def order_info_2(body):  # June: same thing, other names «names»
    return 200, {"orderNo": body["orderNo"], "state": "ON_WAY"}


def driver_new(body):  # July: an error that looks like a success «status»
    return 200, {"ok": False}


def get_order_screen_tidy(body):  # someone renames status to state «rename»
    return 200, {"order_id": body["order_id"], "state": "on the way"}


print("app:", get_order_screen({"order_id": 42})[1]["status"])
print("info2:", order_info_2({"orderNo": 42}))
code, answer = driver_new({"oid": 42})
print("dashboard:", "all green" if code == 200 else "problem", "| app shows:", answer.get("driver"))
try:
    print("last month's app:", get_order_screen_tidy({"order_id": 42})[1]["status"])
except KeyError as error:
    print("last month's app: CRASH, no field", error)
print("two years later: 60 endpoints, safe to delete: nobody knows") «sprawl»
`,
  java: `
import java.util.*;

class Main {
    static Map<String, Object> getOrderScreen(int id) { // March: works on the same day, no contract «first»
        return Map.of("order_id", id, "status", "on the way");
    }
    static Map<String, Object> orderInfo2(int id) { // June: same thing, other names «names»
        return Map.of("orderNo", id);
    }
    static Map<String, Object> driverNew(int oid) { // July: an error that looks like a success «status»
        return Map.of("http", 200, "ok", false);
    }
    static Map<String, Object> getOrderScreenTidy(int id) { // someone renames status to state «rename»
        return Map.of("order_id", id, "state", "on the way");
    }

    public static void main(String[] args) {
        System.out.println("app: " + getOrderScreen(42).get("status"));
        System.out.println("info2: " + orderInfo2(42));
        System.out.println("dashboard: HTTP " + driverNew(42).get("http") + ", all green | app shows: " + driverNew(42).get("driver"));
        try {
            System.out.println("last month's app: " + getOrderScreenTidy(42).get("status").toString());
        } catch (NullPointerException e) {
            System.out.println("last month's app: CRASH, no field 'status'");
        }
        System.out.println("two years later: 60 endpoints, safe to delete: nobody knows"); «sprawl»
    }
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
