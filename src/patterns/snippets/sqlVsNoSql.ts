import type { PatternSnippets } from "../types";

const code = {
  python: `
import json, sqlite3

sql = sqlite3.connect(":memory:")
sql.executescript("""
  CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, city TEXT);
  CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER);
  CREATE TABLE items (order_id INTEGER, product TEXT, qty INTEGER);
  CREATE TABLE products (name TEXT PRIMARY KEY, stock INTEGER CHECK (stock >= 0));
  INSERT INTO customers VALUES (7, 'Maya', 'Pune');
  INSERT INTO products VALUES ('mug', 10);
""")  # every fact lives in one table «model»

def place_order(order_id, qty):
    with sql:  # all of these, or none of them «tx»
        sql.execute("INSERT INTO orders VALUES (?, 7)", (order_id,))
        sql.execute("INSERT INTO items VALUES (?, 'mug', ?)", (order_id, qty))
        sql.execute("UPDATE products SET stock = stock - ? WHERE name = 'mug'", (qty,))

place_order(91, 2)
try:
    place_order(92, 50)  # only 8 left: the whole order is undone
except sqlite3.IntegrityError:
    print("order 92 undone, orders:", sql.execute("SELECT count(*) FROM orders").fetchone()[0])

join = "FROM orders o JOIN customers c ON c.id = o.customer_id JOIN items i ON i.order_id = o.id"
print("SQL:", sql.execute(f"SELECT c.name, c.city, i.qty {join} WHERE o.id = 91").fetchone()) «read»
print("mugs in Pune:", sql.execute(f"SELECT sum(i.qty) {join} WHERE c.city = 'Pune'").fetchone()[0]) «report»

docs = {}  # a document store: key -> one whole order «doc»
docs["7/91"] = json.dumps({"name": "Maya", "city": "Pune", "items": [{"product": "mug", "qty": 2}]}) «docSave»
sql.execute("UPDATE customers SET city = 'Delhi' WHERE id = 7")
print("document still says", json.loads(docs["7/91"])["city"])  # its own copy «copy»

carts = {"cart:7": {"mug": 2}}  # simple and busy: a key-value store is enough «both»
print("cart:", carts["cart:7"])
print("orders -> SQL, carts -> key-value") «pick»
`,
  go: `
package main

import ("errors"; "fmt")

type Customer struct{ Name, City string }
type Item struct { Product string; Qty int }
type DB struct { // tables: every fact lives in one place «model»
	customers map[int]Customer
	orders    map[int]int // order id -> customer id
	items     map[int][]Item
	stock     map[string]int
}

func (db *DB) PlaceOrder(id, customer int, item Item) error {
	if db.stock[item.Product] < item.Qty { return errors.New("not enough stock, nothing saved") }
	db.orders[id] = customer // a real database runs these in one transaction «tx»
	db.items[id] = []Item{item}
	db.stock[item.Product] -= item.Qty
	return nil
}

type Document struct { Name, City string; Items []Item } // one order, all in one place «doc»

func main() {
	db := DB{map[int]Customer{7: {"Maya", "Pune"}}, map[int]int{}, map[int][]Item{}, map[string]int{"mug": 10}}
	fmt.Println("order 91:", db.PlaceOrder(91, 7, Item{"mug", 2}))
	fmt.Println("order 92:", db.PlaceOrder(92, 7, Item{"mug", 50}))
	fmt.Println("SQL read:", db.customers[db.orders[91]], db.items[91]) // join by id «read»

	mugs := 0
	for id, customer := range db.orders { // a new question: just join and add up «report»
		if db.customers[customer].City == "Pune" { mugs += db.items[id][0].Qty }
	}
	fmt.Println("mugs sold in Pune:", mugs)

	docs := map[string]Document{"7/91": {"Maya", "Pune", []Item{{"mug", 2}}}} «docSave»
	db.customers[7] = Customer{"Maya", "Delhi"}
	fmt.Println("document still says", docs["7/91"].City) // it has its own copy «copy»

	carts := map[string]Item{"cart:7": {"mug", 2}} // simple and busy: key-value is enough «both»
	fmt.Println("cart:", carts["cart:7"])
	fmt.Println("orders -> SQL, carts -> key-value") «pick»
}
`,
  java: `
import java.util.*;

record Customer(String name, String city) {}
record Item(String product, int qty) {}
record Document(String name, String city, List<Item> items) {} // one order, all in one place «doc»

class Main { // tables: every fact lives in one place «model»
    static Map<Integer, Customer> customers = new HashMap<>(Map.of(7, new Customer("Maya", "Pune")));
    static Map<Integer, Integer> orders = new HashMap<>(); // order id -> customer id
    static Map<Integer, Item> items = new HashMap<>();
    static Map<String, Integer> stock = new HashMap<>(Map.of("mug", 10));

    static String placeOrder(int id, int customer, Item item) {
        if (stock.get(item.product()) < item.qty()) return "not enough stock, nothing saved";
        orders.put(id, customer); // a real database runs these in one transaction «tx»
        items.put(id, item);
        stock.merge(item.product(), -item.qty(), Integer::sum);
        return "saved";
    }

    public static void main(String[] args) {
        System.out.println("order 91: " + placeOrder(91, 7, new Item("mug", 2)));
        System.out.println("order 92: " + placeOrder(92, 7, new Item("mug", 50)));
        System.out.println("SQL read: " + customers.get(orders.get(91)) + " " + items.get(91)); // join by id «read»

        int mugs = 0;
        for (var order : orders.entrySet()) // a new question: just join and add up «report»
            if (customers.get(order.getValue()).city().equals("Pune")) mugs += items.get(order.getKey()).qty();
        System.out.println("mugs sold in Pune: " + mugs);

        var docs = Map.of("7/91", new Document("Maya", "Pune", List.of(new Item("mug", 2)))); «docSave»
        customers.put(7, new Customer("Maya", "Delhi"));
        System.out.println("document still says " + docs.get("7/91").city()); // it has its own copy «copy»

        var carts = Map.of("cart:7", new Item("mug", 2)); // simple and busy: key-value is enough «both»
        System.out.println("cart: " + carts.get("cart:7"));
        System.out.println("orders -> SQL, carts -> key-value"); «pick»
    }
}
`,
  sql: `
-- Every fact has one home «model»
CREATE TABLE customers (id INT PRIMARY KEY, name TEXT, city TEXT);
CREATE TABLE orders (id INT PRIMARY KEY, customer_id INT REFERENCES customers);
CREATE TABLE order_items (order_id INT REFERENCES orders, product TEXT, qty INT);
CREATE TABLE products (name TEXT PRIMARY KEY, stock INT CHECK (stock >= 0));

BEGIN; -- all of it, or none of it «tx»
INSERT INTO orders VALUES (91, 7);
INSERT INTO order_items VALUES (91, 'mug', 2);
UPDATE products SET stock = stock - 2 WHERE name = 'mug';
COMMIT;

-- The order page «read»
SELECT c.name, c.city, i.product, i.qty
FROM orders o
JOIN customers c ON c.id = o.customer_id
JOIN order_items i ON i.order_id = o.id
WHERE o.id = 91;

-- A question nobody planned for «report»
SELECT sum(i.qty)
FROM order_items i
JOIN orders o ON o.id = i.order_id
JOIN customers c ON c.id = o.customer_id
WHERE i.product = 'mug' AND c.city = 'Pune';
`,
};

const anti = {
  python: `
store = {}  # every kind of data in one document store, "because it scales" «hype»
for i in range(5):
    store[f"order:{i}"] = {"name": "Maya", "city": "Pune", "product": "mug", "qty": 2}
store["product:mug"] = {"stock": 1}

store["order:0"]["city"] = "Delhi"  # Maya moved, but only one copy was changed «stale»
print("Maya lives in", {d["city"] for k, d in store.items() if k.startswith("order")})

mugs = read = 0
for key, doc in store.items():  # a JOIN written by hand: load everything «loop»
    read += 1
    if key.startswith("order") and doc["city"] == "Pune":
        mugs += doc["qty"]
print("read", read, "documents to count", mugs, "mugs")

seen_by_a = store["product:mug"]["stock"]
seen_by_b = store["product:mug"]["stock"]
for buyer, seen in (("A", seen_by_a), ("B", seen_by_b)):
    if seen > 0:  # both saw the last mug, and nothing ties the two writes together «oversell»
        store[f"order:{buyer}"] = {"product": "mug", "qty": 1}
        store["product:mug"]["stock"] -= 1
print("mugs left:", store["product:mug"]["stock"])
`,
  go: `
package main

import "fmt"

type Doc struct { City string; Qty int }

func main() {
	orders := map[string]*Doc{} // every kind of data as documents, "because it scales" «hype»
	for i := 0; i < 5; i++ { orders[fmt.Sprint("order:", i)] = &Doc{"Pune", 2} }
	stock := 1

	orders["order:0"].City = "Delhi" // Maya moved, but only one copy was changed «stale»
	cities := map[string]bool{}
	for _, doc := range orders { cities[doc.City] = true }
	fmt.Println("Maya lives in", cities)

	mugs, read := 0, 0
	for _, doc := range orders { // a JOIN written by hand: load everything «loop»
		read++
		if doc.City == "Pune" { mugs += doc.Qty }
	}
	fmt.Println("read", read, "documents to count", mugs, "mugs")

	seenByA, seenByB := stock, stock
	for _, seen := range []int{seenByA, seenByB} {
		if seen > 0 { stock-- } // both saw the last mug «oversell»
	}
	fmt.Println("mugs left:", stock)
}
`,
};

export default { code, anti } satisfies PatternSnippets;
