import { sketch } from "../sketch";
import type { CourseContent } from "../types";

export const content: CourseContent = {
  "what-is-mysql": {
    points: [
      "MySQL is a **relational database**. Data lives in tables with rows and columns, and rows can point to rows in other tables.",
      "It's a **server** that runs all the time. Programs connect to it over the network, usually on port 3306.",
      "You talk to it in **SQL**. You say *what* you want, and MySQL decides *how* to find it. That second part is why the same query can be fast or slow.",
      "This course uses **MySQL 8.4 LTS** (LTS means long support). 9.7 is a newer LTS from 2026. Version 8.0 gets no normal updates any more.",
    ],
    code: { lang: "sql", text: `-- The four tables of our shop, used in the whole course
-- customers   (id, email, name, city)
-- products    (id, name, price, stock)
-- orders      (id, customer_id, status, total, created_at)
-- order_items (order_id, product_id, quantity, price)

SELECT name, price
FROM products
WHERE stock > 0
ORDER BY price;` },
    ask: { q: "When would you not take MySQL?", a: "When the job is something else. For text search with spelling mistakes, a search engine is better. For big reports over billions of rows, take a database made for analysis. For values that live only for a few minutes, take Redis. For orders, customers and payments, a relational database is a good first choice, because it protects the data with rules and transactions." },
  },
  normalization: {
    points: [
      "Normalization means: **store each fact in one place**. Other tables only point to it.",
      "If a customer's city is written in 50 orders, a move means 50 changes. Miss one, and the database says two different things.",
      "A **primary key** names one row. A **foreign key** is a column that holds the primary key of a row in another table.",
      "Most tables in a shop should reach the third normal form (3NF). You can put a copy back later for speed, but do it on purpose.",
    ],
    compare: {
      heads: ["The rule", "Broken when"],
      rows: [
        ["1NF", "One value per cell, no lists", "products = \"mug, cup, plate\""],
        ["2NF", "Every column depends on the whole key", "Key is order + product, but product_name depends only on the product"],
        ["3NF", "No column depends on another normal column", "orders has customer_id and customer_city"],
      ],
    },
    diagram: sketch((s) => {
      s.box("app", "Shop app", "Asha moves to Delhi", "server");
      s.box("flat", "One big table", "City in every order", "grid", { "order 1": "Asha, Pune", "order 2": "Asha, Pune" });
      s.box("cust", "customers", "City only here", "user", { "42": "Asha, Pune" });
      s.box("ord", "orders", "Only the customer id", "cart", { "order 1": "customer 42", "order 2": "customer 42" });
      s.line("app", "flat").line("app", "cust").line("ord", "cust", "customer_id");
      s.prop("flat", "order 2", "Asha, Delhi", "success");
      s.show("The city is stored twice", "The app has to change every order. A mistake in the code changes only one of them.", { send: [["app", "flat", "city = Delhi"]] });
      s.prop("flat", "order 1", "Asha, Pune", "danger");
      s.show("Now there are two truths", "Where does Asha live? The table gives two answers, and nobody can say which is right.", { lit: ["flat"] });
      s.prop("cust", "42", "Asha, Delhi", "success");
      s.show("Two tables: one change", "The city is written once. Both orders point to customer 42, so both see the new city.", { send: [["app", "cust", "city = Delhi", "success"]], lit: ["app", "cust", "ord"] });
    }),
    mixup: "**`order_items.price` looks like a copy, but it isn't.** `products.price` is the price today. `order_items.price` is what the customer paid that day. These are two different facts. Without the second one, old invoices change when you raise a price.",
  },
  "data-types": {
    points: [
      "The type says what fits into a column. MySQL refuses the rest, so a good type is your first check.",
      "**Money: `DECIMAL(10,2)`**, never `DOUBLE`. A `DOUBLE` stores most decimal numbers only roughly, so cents get lost in sums.",
      "Use `BIGINT` for ids of tables that grow. A normal `INT` ends at about 2.1 billion.",
      "Text needs **`utf8mb4`**, the default since MySQL 8. The old `utf8` has at most 3 bytes per character, so it can't store emojis.",
    ],
    compare: {
      heads: ["This one", "Or that one"],
      rows: [
        ["Exact or rough", "DECIMAL: exact, for money", "DOUBLE: rough, for measurements"],
        ["Short or long text", "VARCHAR(n): names, emails", "TEXT: articles, no normal default value"],
        ["Date and time", "DATETIME: stored as you write it, until year 9999", "TIMESTAMP: turned into UTC and back, ends in January 2038"],
        ["Fixed or free fields", "Normal columns: easy to check and index", "JSON: for fields that differ from row to row"],
      ],
    },
    code: { lang: "sql", text: `SELECT 0.1E0 + 0.2E0;                       -- DOUBLE:  0.30000000000000004
SELECT 0.1 + 0.2;                           -- DECIMAL: 0.3

SELECT JSON_VALUE('{"color": "blue"}', '$.color');   -- blue` },
    mixup: "**The time is wrong by some hours.** `TIMESTAMP` is changed into the time zone of your connection when you read it. `DATETIME` isn't changed at all. So two apps with different time zones see different `TIMESTAMP` values. Keep all servers and connections on UTC, and change to local time only when you show it.",
  },
  acid: {
    points: [
      "ACID is a promise about **transactions**: groups of changes that belong together.",
      "MySQL keeps the promise with its normal storage engine, **InnoDB**.",
      "After `COMMIT` says OK, the change is on disk, even if the power fails one second later.",
    ],
    compare: {
      heads: ["The promise", "In the shop"],
      rows: [
        ["Atomicity", "All or nothing", "Stock goes down and the order is saved, or neither"],
        ["Consistency", "The rules of the tables still hold afterwards", "No order for a customer who doesn't exist"],
        ["Isolation", "Transactions running at the same time don't disturb each other", "Nobody sees a half-finished order"],
        ["Durability", "Saved means saved", "The order survives a crash"],
      ],
    },
    mixup: "**The C is only as good as your rules.** MySQL checks what you told it: foreign keys, `UNIQUE`, `NOT NULL`, `CHECK`. If nothing says that `stock` can't go below 0, then -3 is fine for MySQL. (And the C in the CAP theorem means something else.)",
    ask: { q: "How can a change be safe on disk, when writing whole tables to disk would be slow?", a: "MySQL doesn't write the table at `COMMIT`. It writes a short note about the change to the **redo log**, one after another, which is fast. The table itself is updated later. After a crash, MySQL reads the log and repeats what was missing. This is the setting `innodb_flush_log_at_trx_commit = 1`, the default. With 0 or 2, writes are faster, but a crash can lose about the last second." },
  },
  "storage-engines": {
    points: [
      "The **storage engine** is the part of MySQL that stores rows and finds them again. Each table has one.",
      "**InnoDB** is the default, and almost always right.",
      "**MyISAM** is the old one. It has no transactions, and after a crash, tables may need a repair. You still meet it in old databases.",
      "InnoDB keeps the whole row inside the primary key. This is called the **clustered index**, so finding a row by its `id` is the fastest way.",
    ],
    compare: {
      heads: ["InnoDB", "MyISAM"],
      rows: [
        ["Transactions", "Yes", "No"],
        ["Locks while writing", "Rows", "The whole table"],
        ["Foreign keys", "Checked", "Written down, but ignored"],
        ["After a crash", "Repairs itself", "May need REPAIR TABLE"],
      ],
    },
    code: { lang: "sql", text: `-- Are there old tables left?
SELECT table_name, engine
FROM information_schema.tables
WHERE table_schema = 'shop' AND engine <> 'InnoDB';

ALTER TABLE old_visits ENGINE = InnoDB;   -- copies the table: plan time for it` },
    mixup: "**`ROLLBACK` does nothing for MyISAM tables.** If a transaction changes an InnoDB and a MyISAM table, only the InnoDB part is undone. MySQL gives a warning, but most programs never show it.",
  },
  indexes: {
    points: [
      "An index is like the index at the end of a book: **sorted**, so you find the entry fast and jump to the page.",
      "The **primary key** holds the rows themselves. Every other index is a **secondary index**: it holds its own columns and the primary key.",
      "A **composite index** has several columns. It's sorted by the first, then by the second, like a phone book: last name, then first name.",
      "Every index makes writing slower and takes space. Add one for a question you really ask.",
    ],
    diagram: sketch((s) => {
      s.box("app", "Shop app", "Client", "server");
      s.box("idx", "Index on email", "Secondary, sorted", "search", { "asha@…": "id 42", "ben@…": "id 7" });
      s.box("pk", "Table customers", "Sorted by id", "database", { "7": "Ben, Goa", "42": "Asha, Pune" });
      s.line("app", "idx").line("idx", "pk").line("app", "pk");
      s.show("Find Asha by email", "The index is sorted by email, so MySQL finds the entry in a few steps. But it only says: id 42.", { send: [["app", "idx", "email = asha@…"]] });
      s.show("Second step: get the row", "With the id, MySQL goes to the table and reads the whole row. So a secondary index means two searches.", { send: [["idx", "pk", "id 42"], ["pk", "app", "Asha, Pune", "success"]] });
      s.show("Only the id is needed?", "Then the index already has the answer, and the second step isn't needed. This is a **covering index**.", { send: [["app", "idx", "SELECT id …"], ["idx", "app", "42", "success"]] });
    }),
    code: { lang: "sql", text: `CREATE INDEX idx_customer_date ON orders (customer_id, created_at);

-- Uses the index:
SELECT * FROM orders WHERE customer_id = 42;
SELECT * FROM orders WHERE customer_id = 42 AND created_at >= '2026-12-01';
SELECT * FROM orders WHERE customer_id = 42 ORDER BY created_at DESC LIMIT 10;

-- Usually can't use it, because the first column is missing:
SELECT * FROM orders WHERE created_at >= '2026-12-01';` },
    mixup: "**\"There's an index, but the query is still slow.\"** A function around the column hides it: `WHERE DATE(created_at) = '2026-12-24'` can't use a normal index. Write `created_at >= '2026-12-24' AND created_at < '2026-12-25'`. `LIKE '%mug'` has the same problem, because the start of the word is missing.",
    ask: { q: "Why is a random UUID as text a poor primary key in InnoDB?", a: "Rows are stored in the order of the primary key. A growing number always adds at the end. A random value lands somewhere in the middle, so MySQL has to move data around, and writes get slower as the table grows. The key is also copied into every secondary index, and 36 characters are much more than the 8 bytes of a `BIGINT`." },
  },
  "isolation-levels": {
    points: [
      "The isolation level says **how much a transaction sees of others** that run at the same time.",
      "The default in MySQL is **REPEATABLE READ**. Your first read takes a photo of the data, and every later `SELECT` in this transaction looks at the same photo.",
      "With **READ COMMITTED**, every `SELECT` takes a new photo. Many teams use it, because it locks less.",
      "Reading from the photo needs no locks, so readers and writers don't wait for each other.",
    ],
    compare: {
      heads: ["Sees unsaved data", "Same row, new value", "New rows appear"],
      rows: [
        ["READ UNCOMMITTED", "Yes", "Yes", "Yes"],
        ["READ COMMITTED", "No", "Yes", "Yes"],
        ["REPEATABLE READ", "No", "No", "No, for a plain SELECT"],
        ["SERIALIZABLE", "No", "No", "No, but others often wait"],
      ],
    },
    diagram: sketch((s) => {
      s.box("a", "Report", "Long transaction", "chart", { "stock seen": "—" });
      s.box("db", "MySQL", "Table products", "database", { "stock mug": "5", "photo of report": "—" });
      s.box("b", "Shop app", "Sells a mug", "cart");
      s.line("a", "db").line("b", "db");
      s.prop("db", "photo of report", "stock 5", "accent").prop("a", "stock seen", "5");
      s.show("The report starts", "Its first `SELECT` takes the photo. The report sees 5 mugs.", { send: [["a", "db", "stock?"], ["db", "a", "5"]] });
      s.prop("db", "stock mug", "4", "success");
      s.show("Somebody buys a mug", "The shop doesn't have to wait for the report. The stock is now 4, and that's saved.", { send: [["b", "db", "stock - 1, COMMIT", "success"]] });
      s.show("The report asks again", "REPEATABLE READ: it looks at its photo and still sees 5, so all its numbers fit together.", { send: [["a", "db", "stock?"], ["db", "a", "5, from the photo", "success"]] });
      s.prop("db", "photo of report", "stock 4", "warning").prop("a", "stock seen", "5, then 4", "warning");
      s.show("The same with READ COMMITTED", "The second `SELECT` takes a new photo and sees 4. That's true, but the report changed in the middle.", { send: [["a", "db", "stock?"], ["db", "a", "4", "warning"]] });
    }),
    mixup: "**REPEATABLE READ doesn't stop lost updates.** Two people read `stock = 5`, both calculate 4, and both write 4: two sold, one counted. Let the database calculate, `SET stock = stock - 1 WHERE id = 7 AND stock > 0`, or lock the row first with `SELECT … FOR UPDATE`.",
  },
  explain: {
    points: [
      "Write `EXPLAIN` before a query, and MySQL shows its **plan**: which index it wants to use and how many rows it expects to read.",
      "Look at `type` first. `ALL` means a **full table scan**: every row is read. That's fine for 200 rows, but not for 20 million.",
      "Then look at `key` (the index it takes, `NULL` means none) and at `rows`.",
    ],
    diagram: sketch((s) => {
      s.box("q", "Your query", "Which orders are refunded?", "search", { "rows read": "—" });
      s.box("t", "Table orders", "1,000,000 rows", "database");
      s.box("i", "Index on status", "Sorted", "book", { state: "not there" });
      s.line("q", "t").line("q", "i").line("i", "t");
      s.prop("q", "rows read", "1,000,000", "danger");
      s.show("type: ALL", "There's no index, so MySQL reads every order and keeps the 8 that fit.", { send: [["q", "t", "read everything", "danger"], ["t", "q", "8 orders"]] });
      s.prop("i", "state", "ready", "success").prop("q", "rows read", "8", "success");
      s.show("After CREATE INDEX: type ref", "MySQL goes straight to \"refunded\" in the index, and reads only those 8 rows.", { send: [["q", "i", "refunded?"], ["i", "t", "8 ids"], ["t", "q", "8 orders", "success"]] });
    }),
    compare: {
      heads: ["What it says", "Look closer when"],
      rows: [
        ["type", "How rows are found. From good to bad: const, eq_ref, ref, range, index, ALL", "ALL or index on a big table"],
        ["key", "The index that is used", "NULL"],
        ["rows", "How many rows MySQL expects to read", "Far more than you get back"],
        ["filtered", "How many percent of them should be left", "A small number together with many rows"],
        ["Extra", "More notes", "Using filesort, Using temporary"],
      ],
    },
    code: { lang: "sql", text: `EXPLAIN SELECT * FROM orders WHERE status = 'refunded';
-- type: ALL   key: NULL         rows: 996000   before the index
-- type: ref   key: idx_status   rows: 8        after it

EXPLAIN ANALYZE SELECT * FROM orders WHERE status = 'refunded';   -- runs it and measures` },
    mixup: "**`rows` is a guess, not a count.** `EXPLAIN` doesn't run the query. **`EXPLAIN ANALYZE` does**: it shows real times and real rows, so a query of 10 minutes takes 10 minutes. And `Using filesort` has nothing to do with files. It means MySQL has to sort the rows itself.",
  },
  install: {
    points: [
      "For your laptop, Docker is the easiest way. Write the version, `mysql:8.4`, so everybody in the team has the same one.",
      "Keep the data in a **volume**. Without one, it's gone when you delete the container.",
      "Don't let your app use `root`. Create a user who can only work in its own database.",
      "The first start takes some seconds. \"Can't connect\" right after `docker run` often only means: wait.",
    ],
    code: { lang: "shell", text: `docker run -d --name shop-db -p 3306:3306 \\
  -e MYSQL_ROOT_PASSWORD=only-for-my-laptop \\
  -e MYSQL_DATABASE=shop \\
  -e MYSQL_USER=shop_app \\
  -e MYSQL_PASSWORD=only-for-my-laptop \\
  -v shop-data:/var/lib/mysql \\
  mysql:8.4

docker exec -it shop-db mysql -u shop_app -p shop      # asks for the password` },
    mixup: "**Java says \"Public Key Retrieval is not allowed\".** Newer MySQL versions protect the password at login in a new way, and without TLS the driver needs a key from the server first. On your laptop, add `allowPublicKeyRetrieval=true` to the address. On a real server, use TLS instead. Don't go back to the old `mysql_native_password`: 8.4 has it switched off.",
  },
  ddl: {
    points: [
      "**DDL** commands change the *shape* of the data: `CREATE`, `ALTER`, `DROP`, `TRUNCATE`.",
      "Put rules into the table: `NOT NULL`, `UNIQUE`, `CHECK`, foreign keys. They hold for every program, also for the script somebody runs at night.",
      "A DDL command **commits by itself**. You can't take it back with `ROLLBACK`.",
      "Keep these commands as files in Git, and let a tool such as Flyway or Liquibase run them in order.",
    ],
    code: { lang: "sql", text: `CREATE TABLE orders (
  id          BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT        NOT NULL,
  status      VARCHAR(20)   NOT NULL DEFAULT 'new',
  total       DECIMAL(10,2) NOT NULL CHECK (total >= 0),
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers (id)
);

ALTER TABLE orders ADD COLUMN note VARCHAR(200), ALGORITHM = INSTANT;
ALTER TABLE orders ADD INDEX idx_status (status);` },
    compare: {
      heads: ["DELETE FROM t", "TRUNCATE t", "DROP TABLE t"],
      rows: [
        ["Removes", "Rows, with WHERE only some", "All rows", "Rows and the table"],
        ["ROLLBACK possible", "Yes", "No", "No"],
        ["Speed on a big table", "Slow, row by row", "Fast", "Fast"],
        ["Next AUTO_INCREMENT", "Goes on", "Starts again at 1", "No table"],
      ],
    },
    mixup: "**A quick `ALTER TABLE` can stop the whole shop.** It needs the table for itself for a moment. If a long query is still running, the `ALTER` waits, and *every new query on the table waits behind it*. Check for long queries first, and set a short `lock_wait_timeout` so it gives up instead.",
  },
  dml: {
    points: [
      "**DML** commands change the *rows*: `INSERT`, `UPDATE`, `DELETE`.",
      "Insert many rows with one `INSERT`. That's much faster than one command per row.",
      "**\"Insert, or update if it's there\"** (an *upsert*) is one command: `INSERT … ON DUPLICATE KEY UPDATE`. It needs a primary key or a `UNIQUE` index.",
      "Delete millions of rows in small steps with `LIMIT`, so others don't have to wait for your locks.",
    ],
    code: { lang: "sql", text: `INSERT INTO products (id, name, price, stock)
VALUES (7, 'Blue mug', 9.00, 5), (8, 'Red cup', 7.50, 12);

-- Product 7 exists already: add 20 to its stock
INSERT INTO products (id, name, price, stock)
VALUES (7, 'Blue mug', 9.00, 20) AS new
ON DUPLICATE KEY UPDATE stock = products.stock + new.stock;

UPDATE products SET price = 8.50 WHERE id = 7;

DELETE FROM orders WHERE status = 'cancelled' LIMIT 1000;   -- repeat until 0 rows` },
    mixup: "**`UPDATE` without `WHERE` changes every row**, and MySQL doesn't ask. Write a `SELECT` with the same `WHERE` first and look at the rows. By hand, work inside `START TRANSACTION`, check the number of changed rows, and only then `COMMIT`. `mysql --safe-updates` refuses an `UPDATE` or `DELETE` without a key or a `LIMIT`.",
    ask: { q: "An upsert changed one row, but MySQL says \"2 rows affected\". Why?", a: "That's how MySQL counts here: 1 means a new row was inserted, 2 means an existing row was changed, and 0 means the row already had these values. So don't use this number to count rows. By the way, old examples write `VALUES(stock)` instead of `new.stock`. That still works, but it's marked as old and will be removed." },
  },
  "relational-data": {
    points: [
      "Data is split over tables, and a **join** puts it together again for one question.",
      "`INNER JOIN` keeps only rows that have a partner on both sides. `LEFT JOIN` keeps all rows of the left table and fills the rest with `NULL`.",
      "A **foreign key** makes sure the partner exists. You can't save an order for customer 999 if there's no such customer.",
      "Join on columns with an index. InnoDB creates one for a foreign key by itself if none is there.",
    ],
    code: { lang: "sql", text: `-- What is in order 1001, and who bought it?
SELECT c.name, p.name AS product, i.quantity, i.price
FROM orders o
JOIN customers   c ON c.id = o.customer_id
JOIN order_items i ON i.order_id = o.id
JOIN products    p ON p.id = i.product_id
WHERE o.id = 1001;

-- Which customers have never ordered anything?
SELECT c.id, c.name
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.id IS NULL;` },
    mixup: "**A `WHERE` on the right table turns a `LEFT JOIN` into an `INNER JOIN`.** `LEFT JOIN orders o … WHERE o.status = 'paid'` loses all customers without orders, because `NULL` isn't `'paid'`. Put the condition into the join: `LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid'`.",
    ask: { q: "You join orders with order_items and sum up `o.total`. The result is far too high. Why?", a: "An order with three items becomes three rows, and each of them carries the same `total`. So it's counted three times. Sum up the items instead, `SUM(i.quantity * i.price)`, or group the items per order in a subquery first and join afterwards. When a sum looks wrong, check how many rows the join really gives." },
  },
  "analytics-queries": {
    points: [
      "`GROUP BY` puts rows into groups and gives **one row per group**: orders per day, money per customer.",
      "`WHERE` filters rows *before* grouping. `HAVING` filters groups *after* it.",
      "A **window function** (`OVER`) calculates over many rows but **keeps every row**. Good for running totals and \"top 3 per group\".",
      "Big reports disturb the shop. Run them on a read replica. For billions of rows, use a database that stores data by column, made for analysis (OLAP).",
    ],
    code: { lang: "sql", text: `-- Customers who spent more than 500 this year
SELECT customer_id, COUNT(*) AS orders, SUM(total) AS spent
FROM orders
WHERE created_at >= '2026-01-01'      -- rows
GROUP BY customer_id
HAVING SUM(total) > 500               -- groups
ORDER BY spent DESC;

-- Money per day, and the sum so far
WITH days AS (
  SELECT DATE(created_at) AS day, SUM(total) AS money
  FROM orders
  GROUP BY DATE(created_at)
)
SELECT day, money, SUM(money) OVER (ORDER BY day) AS so_far
FROM days;` },
    mixup: "**`COUNT(*)` and `COUNT(column)` aren't the same.** `COUNT(*)` counts rows. `COUNT(note)` counts only rows where `note` isn't `NULL`. `AVG` leaves out `NULL` too, so an unknown value doesn't count as 0.",
    ask: { q: "How do you get the latest order of every customer?", a: "Number the orders inside each customer: `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC) AS n`. Then put that into a subquery and keep the rows with `n = 1`. With `GROUP BY` alone, you get the latest *date*, but not the other columns of that order. MySQL refuses to guess them, with an error about `only_full_group_by`." },
  },
  transactions: {
    points: [
      "A transaction makes several changes **one unit**: all of them happen, or none.",
      "`START TRANSACTION` begins it. `COMMIT` keeps the changes, `ROLLBACK` takes them back. Others see nothing until the `COMMIT`.",
      "Without a transaction, every command is saved on its own (**autocommit**).",
      "Keep transactions **short**. Changed rows stay locked until the end, so never wait for a user or another service in the middle.",
    ],
    diagram: sketch((s) => {
      s.box("app", "Shop app", "Sells 1 mug", "server");
      s.box("prod", "products", "Table", "package", { "stock mug": "5" });
      s.box("ord", "orders", "Table", "cart", { orders: "100" });
      s.line("app", "prod").line("app", "ord");
      s.prop("prod", "stock mug", "4, not saved yet", "warning");
      s.show("START TRANSACTION", "First change: one mug less. Only this transaction can see the 4. Everybody else still sees 5.", { send: [["app", "prod", "stock - 1"]] });
      s.show("The second change fails", "The customer doesn't exist, so the foreign key refuses the order. A mug is gone, but there's no order.", { send: [["app", "ord", "new order", "danger"], ["ord", "app", "error", "danger"]] });
      s.prop("prod", "stock mug", "5", "success");
      s.show("ROLLBACK", "The first change is taken back too. The shop is as it was before.", { send: [["app", "prod", "undo", "success"]] });
    }),
    code: { lang: "sql", text: `START TRANSACTION;

UPDATE products SET stock = stock - 1
WHERE id = 7 AND stock > 0;                      -- 0 rows changed? then ROLLBACK

INSERT INTO orders (customer_id, total) VALUES (42, 9.00);
INSERT INTO order_items (order_id, product_id, quantity, price)
VALUES (LAST_INSERT_ID(), 7, 1, 9.00);

COMMIT;` },
    mixup: "**An error doesn't always undo everything.** After a *deadlock* (error 1213), MySQL takes back the whole transaction. After a *lock wait timeout* (error 1205), only the last command is undone, and the transaction is still open. If you `COMMIT` now, you save a half. So always `ROLLBACK` after an error, and then try again.",
    ask: { q: "Your Spring method has `@Transactional` and throws an exception, but the data is saved. How?", a: "By default, Spring rolls back only for a `RuntimeException` or an `Error`. For a checked exception such as `IOException`, it commits. Write `@Transactional(rollbackFor = Exception.class)` if you want it for all of them. Another reason: the method was called from the same class, so Spring's stand-in was skipped and there was no transaction at all." },
  },
  "jpa-hibernate": {
    points: [
      "**JPA** is the Java standard for saving objects in tables. **Hibernate** does the work. **Spring Data JPA** writes the usual queries for you.",
      "Inside a transaction, Hibernate remembers every object it loaded. Change a field, and it writes the `UPDATE` at the end, **without a call to `save`**.",
      "**Lazy** means: load it only when somebody asks for it. Lists are lazy by default, but `@ManyToOne` isn't, so set it yourself.",
      "Look at the SQL it creates. Most slow JPA code sends too many queries, not slow ones.",
    ],
    diagram: sketch((s) => {
      s.box("code", "Your code", "Shows 100 orders", "code");
      s.box("hib", "Hibernate", "JPA", "layers", { "queries sent": "0" });
      s.box("db", "MySQL", "Database", "database");
      s.line("code", "hib").line("hib", "db");
      s.prop("hib", "queries sent", "1");
      s.show("Load the orders", "One query gets 100 orders. The customers aren't loaded yet, because they are lazy.", { send: [["code", "hib", "findByStatus(new)"], ["hib", "db", "SELECT orders"], ["db", "hib", "100 orders", "success"]] });
      s.prop("hib", "queries sent", "101", "danger");
      s.show("Print each customer's name", "For every order, Hibernate asks for one customer. 1 query for the list and 100 more: the **N+1 problem**.", { send: [["code", "hib", "getCustomer()", "warning"], ["hib", "db", "SELECT customer × 100", "danger"]] });
      s.prop("hib", "queries sent", "1", "success");
      s.show("Better: ask for both at once", "With `JOIN FETCH`, one query brings the orders together with their customers.", { send: [["code", "hib", "findWithCustomer()"], ["hib", "db", "SELECT … JOIN", "success"], ["db", "hib", "orders + customers", "success"]] });
    }),
    code: { lang: "java", text: `@Entity
@Table(name = "orders")
class Order {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)      // the default would be EAGER
    private Customer customer;

    private String status;
    // getters and setters
}

interface OrderRepository extends JpaRepository<Order, Long> {
    List<Order> findByStatus(String status);          // N+1 if you use the customer

    @Query("SELECT o FROM Order o JOIN FETCH o.customer WHERE o.status = :status")
    List<Order> findWithCustomer(@Param("status") String status);
}` },
    mixup: "**`EAGER` doesn't solve N+1.** With your own query, Hibernate still loads the customers one by one, only earlier. Keep `LAZY`, and use `JOIN FETCH` or `@EntityGraph` where you need the data. `LazyInitializationException` means: you asked for lazy data after the transaction had ended.",
  },
  hikaricp: {
    points: [
      "Opening a connection to MySQL is slow. A **pool** keeps some open and lends them out, like shopping trolleys.",
      "**HikariCP** is the pool in Spring Boot. You get it without doing anything.",
      "The default is **10** connections. If all are in use, the next request waits up to 30 seconds and then fails.",
      "A transaction holds its connection until it ends. So short transactions help more than a bigger pool.",
    ],
    diagram: sketch((s) => {
      s.box("req", "Requests", "Threads of your app", "users", { waiting: "0" });
      s.box("pool", "HikariCP", "Pool of 10", "plug", { "in use": "3 of 10" });
      s.box("db", "MySQL", "Database", "database");
      s.box("pay", "Payment service", "Slow today: 5 s", "card");
      s.line("req", "pool").line("pool", "db").line("req", "pay");
      s.show("A normal day", "A request borrows a connection, asks MySQL, and gives it back after a few milliseconds.", { send: [["req", "pool", "borrow"], ["pool", "db", "SELECT …", "success"]] });
      s.prop("pool", "in use", "10 of 10", "danger");
      s.show("Waiting while holding one", "Ten requests start a transaction and then call the payment service inside it. MySQL has nothing to do, but all connections are taken.", { send: [["req", "pool", "borrow all 10", "warning"], ["req", "pay", "pay 9 €", "warning"]] });
      s.prop("req", "waiting", "40", "danger");
      s.show("Everybody else waits", "Even the simple product page needs a connection. After 30 seconds, these requests fail.", { send: [["req", "pool", "borrow?", "danger"], ["pool", "req", "timeout", "danger"]] });
      s.prop("pool", "in use", "3 of 10", "success").prop("req", "waiting", "0", "success");
      s.show("The fix: pay first, then save", "The slow call moves out of the transaction. The same 10 connections are enough again.", { send: [["req", "pay", "pay 9 €"], ["req", "pool", "borrow"], ["pool", "db", "save order", "success"]] });
    }),
    code: { lang: "yaml", text: `spring:
  datasource:
    url: jdbc:mysql://localhost:3306/shop
    username: shop_app
    password: \${DB_PASSWORD}
    hikari:
      maximum-pool-size: 10         # the default
      connection-timeout: 3000      # give up after 3 s, not 30
      max-lifetime: 1800000         # 30 min; must be shorter than MySQL's wait_timeout
      leak-detection-threshold: 20000   # log who keeps a connection for over 20 s` },
    mixup: "**A bigger pool isn't faster.** The database has only so many CPU cores. With 200 queries at once, they fight for the same cores, disks and locks, and each gets slower. HikariCP's own advice for a start is: CPU cores of the database × 2, plus the number of disks.",
    ask: { q: "Your app has 10 connections and runs 20 times in Kubernetes. What can go wrong?", a: "That makes 200 connections, and MySQL allows only 151 by default (`max_connections`). It gets worse during a release, when old and new copies run side by side. Then new ones fail with \"Too many connections\". So always calculate pool size × number of copies, for all apps that use this database, and leave some room for people who need to look inside." },
  },
  "native-queries": {
    points: [
      "Spring Data writes simple queries from the method name. For the rest, you write your own with `@Query`.",
      "**JPQL** (the normal case) uses the names of your classes and fields. A **native query** is real MySQL SQL, with the names of tables and columns.",
      "Go native when you need something only SQL can do: window functions, upserts, index hints.",
      "You don't need whole entities for a list or a report. A **projection**, a small interface with getters, gets only the columns you want.",
    ],
    code: { lang: "java", text: `interface TopCustomer {            // projection: the names match the column names
    Long getId();
    String getName();
    BigDecimal getSpent();
}

interface CustomerRepository extends JpaRepository<Customer, Long> {

    @Query(value = """
        SELECT c.id, c.name, SUM(o.total) AS spent
        FROM customers c JOIN orders o ON o.customer_id = c.id
        WHERE o.created_at >= :since
        GROUP BY c.id, c.name
        ORDER BY spent DESC LIMIT 10
        """, nativeQuery = true)
    List<TopCustomer> top(@Param("since") LocalDateTime since);

    @Modifying(clearAutomatically = true)      // needed for UPDATE and DELETE
    @Query("UPDATE Customer c SET c.city = :city WHERE c.id = :id")
    int move(@Param("id") long id, @Param("city") String city);
}` },
    mixup: "**After `@Modifying`, you may still see the old value.** The query goes straight to the database, but Hibernate keeps the objects it loaded before. `clearAutomatically = true` makes it forget them. Changes that aren't written yet are lost then, so add `flushAutomatically = true` if you have some.",
    ask: { q: "Is a native query open to SQL injection?", a: "Not if you use parameters such as `:since`. The value is sent separately, so MySQL never reads it as SQL. It becomes dangerous when you build the text yourself, `\"… WHERE name = '\" + name + \"'\"`. Names of columns can't be parameters. If users choose the sorting, compare their choice with a fixed list of allowed columns." },
  },
  "slow-query-log": {
    points: [
      "The **slow query log** writes down every query that took longer than a limit. It's the best place to start when \"the database is slow\".",
      "It's **off** by default, and its limit is **10 seconds**. That's far too much for a web shop: start with 1 second or less.",
      "Compare `Rows_examined` with `Rows_sent`. If MySQL read a million rows to send you 10, an index is missing.",
      "Then take the query and look at its plan with `EXPLAIN`.",
    ],
    code: { lang: "sql", text: `SET PERSIST slow_query_log = ON;       -- PERSIST: stays after a restart
SET PERSIST long_query_time = 1;       -- seconds, 0.2 is possible too
SELECT @@slow_query_log_file;

-- An entry looks like this:
-- # Query_time: 4.21  Lock_time: 0.00  Rows_sent: 10  Rows_examined: 996000
-- SELECT * FROM orders WHERE status = 'new' ORDER BY created_at LIMIT 10;

-- In a terminal, sum up the file. Slowest in total first:
--   mysqldumpslow -s t -t 10 slow.log
--   pt-query-digest slow.log             (Percona Toolkit, more details)` },
    mixup: "**The slowest query isn't always the worst one.** A report of 8 seconds once a night hurts nobody. A query of 50 ms that runs 100,000 times an hour keeps the database busy more than one hour per hour. Sort by the *total* time, as both tools above do.",
    ask: { q: "You set `long_query_time` to 1, but the log stays empty. Why?", a: "Connections that were already open keep the old value, and a pool keeps them open for a long time. Restart the app, or wait until the pool has renewed them. Also, waiting for a lock doesn't count as query time. A query that waited 20 seconds for a lock and then ran for 10 ms isn't in the log." },
  },
  replication: {
    points: [
      "One server takes all writes (the **source**). Others copy its changes and answer reads (the **replicas**).",
      "The source writes each change into its **binary log** (binlog). The replicas fetch it and do the same changes.",
      "Normally, the source doesn't wait for them. So a replica is a bit behind: the **replication lag**.",
      "Older texts say *master* and *slave*. MySQL 8.4 has removed the old commands, so `SHOW SLAVE STATUS` is now `SHOW REPLICA STATUS`.",
    ],
    diagram: sketch((s) => {
      s.box("app", "Shop app", "Client", "server");
      s.box("src", "Source", "All writes", "database", { orders: "100" });
      s.box("rep", "Replica", "Reads", "eye", { orders: "100", behind: "0 s" });
      s.line("app", "src").line("src", "rep", "binlog").line("app", "rep");
      s.prop("src", "orders", "101", "success").prop("rep", "behind", "2 s", "warning");
      s.show("A new order", "The source saves it and says OK at once. The replica is busy and hasn't got it yet.", { send: [["app", "src", "INSERT order 101"], ["src", "app", "OK", "success"]], lit: ["app", "src"] });
      s.show("\"Where is my order?\"", "The next page reads from the replica. The order isn't there, and the customer orders again.", { send: [["app", "rep", "order 101?"], ["rep", "app", "not found", "danger"]] });
      s.show("Read your own writes from the source", "Right after a write, ask the source. Lists and reports, where 2 seconds don't matter, can use the replica.", { send: [["app", "src", "order 101?"], ["src", "app", "here it is", "success"]] });
      s.prop("rep", "orders", "101", "success").prop("rep", "behind", "0 s", "success");
      s.show("The replica catches up", "It does the change from the binlog. Now both have 101 orders.", { send: [["src", "rep", "order 101", "success"]] });
    }),
    code: { lang: "sql", text: `-- On the replica:
SHOW REPLICA STATUS\\G
-- Replica_IO_Running:    Yes     fetches the binlog
-- Replica_SQL_Running:   Yes     does the changes
-- Seconds_Behind_Source: 0       NULL means: it doesn't work, look at Last_Error` },
    mixup: "**A replica isn't a backup.** If somebody runs `DROP TABLE orders` on the source, the replica does the same a moment later. A replica helps when a server dies. Against mistakes, you need a backup.",
    ask: { q: "Do more replicas make writing faster?", a: "No. Every replica has to do *all* writes too, so each one only adds capacity for reading. If the writes are too many for one server, first look for slow or needless ones, then take a bigger server. The last step is **sharding**: splitting the data over several sources. It makes everything more complicated, so do it late." },
  },
  "disaster-recovery": {
    points: [
      "Two questions come first. **RPO**: how much data may we lose? **RTO**: how long may we be down?",
      "A full backup every night alone means that you can lose up to a day.",
      "**Point-in-time recovery** closes the gap: restore the last backup, then replay the **binary log** up to the moment before the accident.",
      "Keep backups and binlogs on another machine, best in another place. And **practise the restore**: a backup nobody has tested is only a hope.",
    ],
    diagram: sketch((s) => {
      s.box("db", "MySQL", "The live server", "database", { orders: "1,000" });
      s.box("dump", "Full backup", "02:00, elsewhere", "bucket", { orders: "—" });
      s.box("log", "Binlog copy", "Every change", "doc", { until: "02:00" });
      s.box("fresh", "New server", "For the restore", "server", { orders: "—" });
      s.line("db", "dump").line("db", "log").line("dump", "fresh").line("log", "fresh");
      s.prop("dump", "orders", "1,000", "success");
      s.show("02:00, the nightly backup", "All 1,000 orders are in it. From now on, the binlog notes each change.", { send: [["db", "dump", "copy of all", "success"]] });
      s.prop("db", "orders", "0", "danger").prop("log", "until", "14:05 + DELETE", "warning");
      s.show("14:05, DELETE without WHERE", "There were 1,200 orders by then, and all of them are gone. The binlog knows the 200 new orders, and also the bad command.", { send: [["db", "log", "200 orders, DELETE", "danger"]] });
      s.prop("fresh", "orders", "1,000", "warning");
      s.show("First, restore the backup", "It goes to a new server, so nothing else gets lost. This brings back the 1,000 orders from 02:00.", { send: [["dump", "fresh", "1,000 orders"]] });
      s.prop("fresh", "orders", "1,200", "success");
      s.show("Then replay the binlog", "Everything after the backup, up to the moment before the `DELETE`. All 1,200 orders are back.", { send: [["log", "fresh", "+200, then stop", "success"]] });
    }),
    code: { lang: "shell", text: `# Every night. The file also notes the position in the binlog.
mysqldump --single-transaction --source-data=2 --routines --events shop > shop.sql

# After the accident, on a new server:
mysql -e "CREATE DATABASE shop"
mysql shop < shop.sql
grep -m1 "CHANGE REPLICATION SOURCE" shop.sql     # file and position of the backup

# Find the position of the DELETE, and stop right before it:
mysqlbinlog --verbose binlog.000042 | less
mysqlbinlog --start-position=4021 --stop-position=88210 binlog.000042 | mysql` },
    mixup: "**`mysqldump` is fine for small databases, not for huge ones.** Reading the file back means that MySQL does every `INSERT` again and builds every index, which can take many hours. For large data, copy the files themselves, for example with Percona XtraBackup, or use snapshots from your cloud.",
    ask: { q: "Your boss says: \"No data loss at all, and never down.\" What do you answer?", a: "Ask what an hour of downtime and a minute of lost orders really cost. Zero loss means that every write waits until a second place has it, which makes writing slower and the setup more expensive. Most shops are fine with a loss of seconds and a break of minutes. Agree on two numbers, build for them, and test twice a year whether you reach them." },
  },
  locking: {
    points: [
      "When a transaction changes a row, it **locks** it until `COMMIT` or `ROLLBACK`. Others who want to change the same row have to wait.",
      "InnoDB locks **rows**, so two people can change two different orders at the same time.",
      "A plain `SELECT` doesn't wait for these locks. It reads the last saved version.",
      "`SELECT … FOR UPDATE` reads a row *and* locks it: \"I'm going to change this\".",
      "Someone who waits longer than 50 seconds gets the error \"Lock wait timeout exceeded\".",
    ],
    diagram: sketch((s) => {
      s.box("a", "Transaction A", "Not finished yet", "user").box("b", "Transaction B", "Another customer", "user", { state: "—" });
      s.box("r7", "Row 7", "Blue mug", "box", { lock: "free" }).box("r8", "Row 8", "Red cup", "box", { lock: "free" });
      s.line("a", "r7").line("b", "r7").line("b", "r8").line("a", "r8");
      s.prop("r7", "lock", "A", "accent").prop("r8", "lock", "B", "accent").prop("b", "state", "works", "success");
      s.show("Two rows: nobody waits", "A changes the mug and B changes the cup, at the same time.", { send: [["a", "r7", "stock - 1"], ["b", "r8", "stock - 1", "success"]] });
      s.prop("r8", "lock", "free").prop("b", "state", "waits for A", "warning");
      s.show("The same row: B waits", "B is done with the cup and now wants the mug too. A still holds it, so B waits until A commits.", { send: [["b", "r7", "stock - 1", "warning"]] });
      s.prop("r7", "lock", "A", "danger").prop("r8", "lock", "A", "danger");
      s.show("Without an index: every row", "A runs `UPDATE … WHERE name = 'Blue mug'`. There's no index on `name`, so MySQL reads all rows, and locks them all.", { send: [["a", "r7", "lock", "danger"], ["a", "r8", "lock too", "danger"]] });
    }),
    compare: {
      heads: ["What is locked", "When"],
      rows: [
        ["Row lock", "One row, through its index entry", "WHERE id = 7"],
        ["Gap lock", "The space between two rows, so nothing new can go in", "WHERE id BETWEEN 10 AND 20 FOR UPDATE"],
        ["Next-key lock", "A row and the gap before it", "The usual case for ranges in REPEATABLE READ"],
        ["Table lock", "Everything", "LOCK TABLES, or any write with MyISAM"],
      ],
    },
    mixup: "**\"I only changed one row, why does everybody wait?\"** InnoDB locks what it *reads* on the way, not only what fits the `WHERE`. Without a good index, that's the whole table. So an index doesn't only make an `UPDATE` faster, it also makes it lock less.",
    ask: { q: "A deadlock: two transactions wait for each other. What does MySQL do, and what do you do?", a: "MySQL notices it at once, picks one transaction and rolls it back (error 1213). The other one goes on. That's normal and not a broken database, so your code should simply **try again**. To have fewer of them, always change rows in the same order, for example sorted by product id, and keep transactions short." },
  },
};
