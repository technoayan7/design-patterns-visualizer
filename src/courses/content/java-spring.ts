import { sketch } from "../sketch";
import type { CourseContent } from "../types";

export const content: CourseContent = {
  "java-basics": {
    points: [
      "Every **variable** has a type: `int` for whole numbers, `double` for decimals, `boolean` for true or false, `String` for text. With `var`, Java works the type out, and it still can't change later.",
      "Small types such as `int` hold the value itself (**primitives**). Everything else is an **object**, and the variable only says where it is. If it points to nothing, it's `null`.",
      "**Operators**: `+ - * /`, `%` for the rest of a division, `&&` for and, `||` for or, `!` for not. Two whole numbers give a whole number: `7 / 2` is 3.",
      "**Control statements** decide what runs: `if` and `switch` choose, `for` and `while` repeat, `break` leaves a loop, `continue` skips to the next round.",
    ],
    code: { lang: "java", text: `int price = 9;
String size = "large";
System.out.println(7 / 2);         // 3
System.out.println(7 % 2);         // 1, the rest

if (price > 5 && size.equals("large")) System.out.println("big order");

int cups = switch (size) {
    case "small" -> 1;
    case "large" -> 3;
    default -> 2;
};
for (int i = 1; i <= cups; i++) System.out.println("cup " + i);   // cup 1, cup 2, cup 3

String typed = new String("large");      // the same text, but another object
System.out.println(size == typed);       // false: not the same object
System.out.println(size.equals(typed));  // true: the same text` },
    mixup: "**\"`==` compares two texts.\"** It asks whether both variables point to the *same object*. Sometimes that's true by luck, because Java shares texts written in the code, so your test passes and the real app fails. Compare objects with `equals`, and numbers like `int` with `==`.",
    ask: { q: "Two Integer variables both hold 127, and == says true. Both hold 128, and == says false. Why?", a: "`Integer` with a capital I is an object. Java keeps ready-made objects for the numbers from -128 to 127, so both variables point to the same one. For 128 it normally makes two objects, and `==` sees that they aren't the same. Use `equals`, or plain `int`." },
  },
  oop: {
    points: [
      "A **class** is a plan, and an **object** is one thing built from it. `new Card(\"4111…\")` builds one card with its own number.",
      "An **interface** lists what something can do, without saying how. A class that `implements` it must provide the how.",
      "Code that only knows the interface works with every class behind it, including the ones written next year.",
    ],
    compare: {
      heads: ["What it means", "In the example"],
      rows: [
        ["Encapsulation", "Keep data `private`, change it only through methods", "Nobody outside can read `number`"],
        ["Inheritance", "A class takes over another one and changes a part", "`GiftCard extends Card`"],
        ["Polymorphism", "The same call does different things, depending on the object", "`p.pay(900)` prints two different lines"],
        ["Abstraction", "Show what it does, hide how", "`Payment` only says `pay`"],
      ],
    },
    code: { lang: "java", text: `interface Payment { String pay(int cents); }          // what it can do

class Card implements Payment {
    private final String number;                      // hidden from everyone else
    Card(String number) { this.number = number; }
    public String pay(int cents) { return cents + " by card " + last4(); }
    protected String last4() { return "*" + number.substring(number.length() - 4); }
}

class GiftCard extends Card {                         // a card with one difference
    GiftCard(String number) { super(number); }
    @Override public String pay(int cents) { return cents + " from gift card " + last4(); }
}

for (Payment p : List.of(new Card("41112222"), new GiftCard("90003333")))
    System.out.println(p.pay(900));
// 900 by card *2222
// 900 from gift card *3333` },
    ask: { q: "Interface or abstract class: when do you take which?", a: "An interface says what a class can do, and a class can implement many of them. An abstract class is a half-finished class: it can have fields and a constructor, but you can extend only one. Start with an interface. Take an abstract class when several classes really share data and code. If you only want to reuse a few methods, give your class the other object as a field instead of extending it." },
  },
  exceptions: {
    points: [
      "When a method can't do its job, it **throws** an exception. The method stops there, and Java looks for a `catch` in its caller, then in the caller's caller.",
      "`throw` throws one now. `throws` in the first line of a method is a warning: \"this can happen, be ready\".",
      "**Checked** exceptions (`IOException`) must be caught or announced, or the code doesn't compile. **Unchecked** ones (`RuntimeException` and its children) don't need that. Most of them are bugs, such as using `null`.",
      "`finally` runs whether it worked or not. For files and connections, use `try (…)`: it closes them for you.",
    ],
    code: { lang: "java", text: `static int readPort(Path file) throws IOException {      // the caller must deal with it
    try (var lines = Files.lines(file)) {                // closed for you, whatever happens
        return Integer.parseInt(lines.findFirst().orElseThrow());
    } catch (NumberFormatException e) {
        throw new IllegalStateException("No valid port in " + file, e);   // keep the cause
    }
}

public static void main(String[] args) {
    try {
        System.out.println(readPort(Path.of("port.txt")));
    } catch (IOException e) {                            // the file isn't there
        System.out.println("Using the default, 8080");
    }
}` },
    diagram: sketch((s) => {
      s.box("main", "main()", "Has a catch", "code", { state: "waits" }).box("check", "checkout()", "No catch", "code", { state: "waits" }).box("read", "readPrice()", "Opens a file", "doc", { state: "runs" });
      s.line("main", "check").line("check", "read");
      s.show("Calls go down", "Each method calls the next one and waits for its answer.", { send: [["main", "check", "checkout()"], ["check", "read", "readPrice()"]] });
      s.prop("read", "state", "file is missing", "danger");
      s.show("The file isn't there", "`readPrice()` can't give an answer, so it throws. The rest of the method doesn't run.", { send: [["read", "check", "IOException", "danger"]] });
      s.prop("check", "state", "stopped too", "danger").prop("main", "state", "catches it", "success");
      s.show("Up, until someone catches it", "`checkout()` has no `catch`, so it stops as well. `main()` has one and goes on from there. Without it, the program would end.", { send: [["check", "main", "IOException", "warning"]] });
    }),
    mixup: "**\"I'll catch it, so the error is gone.\"** An empty `catch` only hides it, and you'll look for the bug somewhere else for hours. Catch an exception only where you can do something about it: try again, use a default, tell the user. Otherwise let it go up.",
  },
  "ioc-di": {
    points: [
      "Spring is a **container**: at the start it creates the objects of your app and connects them.",
      "Without it, a class makes its own helpers with `new`. With Spring, it only says what it needs. Handing it over is called **dependency injection** (DI).",
      "The bigger idea is **inversion of control**: the framework calls your code and builds your objects, not the other way round.",
      "What you gain: you can swap a part, such as a fake payment in a test, without touching the class that uses it.",
    ],
    code: { lang: "java", text: `interface Payment { void pay(long orderId, int cents); }

@Component
class CardPayment implements Payment {
    public void pay(long orderId, int cents) { /* call the bank */ }
}

@Service
class OrderService {
    private final Payment payment;

    OrderService(Payment payment) { this.payment = payment; }   // "I need a Payment"

    void checkout(long orderId) { payment.pay(orderId, 900); }
}

// In a test, without Spring:
// new OrderService((orderId, cents) -> System.out.println("paid"));` },
    diagram: sketch((s) => {
      s.box("spring", "Spring", "The container", "factory", { "ready": "nothing" });
      s.box("pay", "CardPayment", "A Payment", "card").box("svc", "OrderService", "Needs a Payment", "box", { payment: "—" });
      s.line("spring", "pay").line("spring", "svc").line("svc", "pay");
      s.prop("spring", "ready", "CardPayment", "success");
      s.show("The app starts", "Spring looks at the constructors. `OrderService` needs a `Payment`, so `CardPayment` is created first.", { send: [["spring", "pay", "new", "success"]] });
      s.prop("spring", "ready", "both", "success").prop("svc", "payment", "CardPayment", "success");
      s.show("Spring hands it over", "It creates `OrderService` and puts the payment into its constructor. The service never says `new CardPayment()`.", { send: [["spring", "svc", "new + payment", "success"]] });
      s.show("From now on, plain Java", "The service calls its payment like any other object.", { send: [["svc", "pay", "pay(42, 900)"]] });
    }),
    mixup: "**\"`@Autowired` on the field is shorter, so it's better.\"** Then nobody can see what the class needs, and a plain test can't give it a fake one. Use the constructor. With a single constructor you don't even need to write `@Autowired`.",
  },
  beans: {
    points: [
      "A **bean** is just an object that Spring created and looks after.",
      "Your own class: write `@Component` on it, or `@Service` and `@Repository`, which say what its job is. Spring finds it by itself.",
      "Someone else's class: write a method with `@Bean` in a `@Configuration` class, and return the object.",
      "**Scope** means how many there are. The normal one is *singleton*: one object for the whole app. *Prototype* makes a new one each time someone asks for it.",
      "`@PostConstruct` runs once everything has been handed over, `@PreDestroy` when the app stops.",
    ],
    code: { lang: "java", text: `@Component
class PriceClient {
    private final Clock clock;

    PriceClient(Clock clock) { this.clock = clock; }

    @PostConstruct void loadPrices() { /* the clock is here now */ }
    @PreDestroy void close() { /* say goodbye to the server */ }
}

@Configuration
class AppConfig {
    @Bean                                 // Clock is Java's class, so we can't annotate it
    Clock clock() { return Clock.systemUTC(); }
}` },
    diagram: sketch((s) => {
      s.box("spring", "Spring", "The container", "factory").box("bean", "PriceClient", "One bean", "box", { prices: "—" });
      s.box("r1", "Request 1", "Thread 1", "user").box("r2", "Request 2", "Thread 2", "user");
      s.line("spring", "bean").line("r1", "bean").line("r2", "bean");
      s.prop("bean", "prices", "loaded", "success");
      s.show("The app starts", "Spring calls the constructor, then the method with `@PostConstruct`. Now the bean is ready.", { send: [["spring", "bean", "new, then load"]] });
      s.show("All requests share it", "There's one `PriceClient` for everybody, and two threads can be in it at the same moment.", { send: [["r1", "bean", "price of mug?"], ["r2", "bean", "price of tea?"]] });
      s.prop("bean", "prices", "—");
      s.show("The app stops", "Spring calls the method with `@PreDestroy`, so the bean can close its connections.", { send: [["spring", "bean", "close", "warning"]], lit: ["spring", "bean"] });
    }),
    mixup: "**\"Each request gets its own service.\"** It doesn't: a singleton is shared. If you keep the current user in a field, another request overwrites it, and people see each other's data. Keep request data in parameters and local variables.",
  },
  configuration: {
    points: [
      "Settings live in `application.yaml` (or `.properties`), so the same jar runs on a laptop and in production.",
      "A **profile** is a named set of settings. Start with `SPRING_PROFILES_ACTIVE=prod`, and the values for `prod` win over the normal ones.",
      "The more outside, the stronger: command line, then environment variables, then `application-prod.yaml`, then `application.yaml`.",
      "As an environment variable, `shop.mail.timeout` becomes `SHOP_MAIL_TIMEOUT`. Passwords belong there, never in Git.",
      "Read one value with `@Value(\"${shop.mail.from}\")`. For a group, use a record with `@ConfigurationProperties(\"shop.mail\")`.",
    ],
    code: { lang: "yaml", text: `shop:
  mail:
    from: shop@example.com
    timeout: 2s
---                          # a second part, only for one profile
spring:
  config:
    activate:
      on-profile: prod
shop:
  mail:
    timeout: 5s              # prod: 5 seconds, and "from" stays the same` },
    mixup: "**\"`@Configuration` is where the settings go.\"** The names are confusing. `@Configuration` marks a class that *creates beans*. The settings are in `application.yaml`. `@Profile(\"prod\")` on a bean means: create it only when that profile is on.",
    ask: { q: "Why a record with @ConfigurationProperties instead of five @Value fields?", a: "All settings that belong together are in one place, with real types: `2s` becomes a `Duration`. With `@Validated` you can also check them, and a wrong value stops the app at the start, not at 3 a.m. Switch it on with `@ConfigurationPropertiesScan` on your main class." },
  },
  "boot-intro": {
    points: [
      "Spring gives you the parts. **Spring Boot** puts them together with sensible defaults, so you can start with your own code.",
      "A **starter** is one dependency that brings everything for one job, in versions that fit together.",
      "**Auto-configuration** looks at what's there. It finds a database driver and a URL? Then it creates the connection pool.",
      "The web server (Tomcat) is inside your app, so `java -jar shop.jar` is enough to run it.",
    ],
    code: { lang: "java", text: `package com.example.shop;

@SpringBootApplication     // find my beans, and set up what I didn't
public class ShopApplication {
    public static void main(String[] args) {
        SpringApplication.run(ShopApplication.class, args);
    }
}` },
    compare: {
      heads: ["Spring Framework", "Spring Boot"],
      rows: [
        ["Gives you", "Container, web, transactions", "Spring, already set up"],
        ["Versions of libraries", "You choose each one", "Chosen for you"],
        ["Web server", "You install one", "Comes inside the jar"],
      ],
    },
    mixup: "**\"Auto-configuration is magic, and I can't change it.\"** It steps back as soon as you do it yourself: create your own `DataSource` bean, and Boot doesn't make one. Start the app with `--debug`, and it prints what it set up and why.",
    ask: { q: "Spring Boot 3 or 4: what will you notice?", a: "Version 4 split Boot into smaller parts, so more technologies need their own starter, and some names changed: `starter-web` is now `starter-webmvc`. JSON is handled by Jackson 3, whose packages start with `tools.jackson`. Some test annotations moved to new packages. Both need Java 17 or later, and most of your own code looks the same." },
  },
  "project-setup": {
    points: [
      "Go to **start.spring.io**, pick Maven or Gradle, a Java version and your dependencies, and get a project that already runs. Your IDE can do the same.",
      "**Maven** and **Gradle** do the same job: fetch libraries, compile, test and build the jar. Maven uses `pom.xml`, Gradle `build.gradle`.",
      "Use the small script in the project (`./gradlew` or `./mvnw`). Everybody then builds with the same version, without installing it.",
      "Code goes to `src/main/java`, settings to `src/main/resources`, tests to `src/test/java`.",
    ],
    code: { lang: "text", text: `// build.gradle
plugins {
    id 'java'
    id 'org.springframework.boot' version '4.2.1'
    id 'io.spring.dependency-management' version '1.1.7'
}

java { toolchain { languageVersion = JavaLanguageVersion.of(21) } }

repositories { mavenCentral() }

dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'   // 3.x: starter-web
    testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
    testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}

tasks.named('test') { useJUnitPlatform() }

// run it:  ./gradlew bootRun   then open http://localhost:8080` },
    mixup: "**\"My controller is there, but I get 404.\"** Spring only looks in the package of your main class and the ones below it. With the main class in `com.example.shop`, a class in `com.example.orders` is never found. Keep the main class in the top package.",
  },
  "rest-api": {
    points: [
      "`@RestController` marks a class that answers web requests. What a method returns is written to the answer as JSON.",
      "`@RequestMapping(\"/orders\")` sets the common path. `@GetMapping`, `@PostMapping`, `@PutMapping` and `@DeleteMapping` choose the method.",
      "One entrance, the **DispatcherServlet**, takes every request and finds the method that fits.",
      "`ResponseEntity` lets you choose the status and the headers too. Without it, the status is 200.",
    ],
    code: { lang: "java", text: `@RestController
@RequestMapping("/orders")
class OrderController {
    private final OrderService service;
    OrderController(OrderService service) { this.service = service; }

    @GetMapping("/{id}")                               // GET /orders/42
    ResponseEntity<Order> one(@PathVariable long id) {
        return ResponseEntity.of(service.find(id));    // an Optional: 200, or 404 if empty
    }

    @GetMapping                                        // GET /orders?status=PAID
    List<Order> all(@RequestParam(defaultValue = "NEW") String status) {
        return service.all(status);
    }

    @PostMapping                                       // POST /orders, JSON in the body
    @ResponseStatus(HttpStatus.CREATED)                // 201
    Order create(@RequestBody NewOrder body) { return service.create(body.item()); }
}

record NewOrder(String item) {}` },
    compare: {
      heads: ["Reads from", "Use it for"],
      rows: [
        ["`@PathVariable`", "The path: `/orders/42`", "Which one?"],
        ["`@RequestParam`", "After the `?`: `?status=PAID`", "Filter, sort, page"],
        ["`@RequestBody`", "The JSON in the body", "Creating or changing something"],
      ],
    },
    diagram: sketch((s) => {
      s.box("app", "Phone app", "Client", "phone").box("disp", "DispatcherServlet", "The entrance", "door", { "goes to": "—" });
      s.box("ctrl", "OrderController", "Your code", "code").box("svc", "OrderService", "Your code", "box");
      s.line("app", "disp").line("disp", "ctrl").line("ctrl", "svc");
      s.prop("disp", "goes to", "one(42)", "accent");
      s.show("Finding the right method", "The entrance compares the path with all your mappings, and turns the text `42` into a number.", { send: [["app", "disp", "GET /orders/42"], ["disp", "ctrl", "one(42)"], ["ctrl", "svc", "find(42)"]] });
      s.show("The object becomes JSON", "Your method returns a Java object. Spring writes it as JSON on the way out.", { send: [["svc", "ctrl", "Order 42"], ["ctrl", "disp", "Order 42"], ["disp", "app", "200 + JSON", "success"]] });
      s.prop("disp", "goes to", "nowhere: not a number", "danger");
      s.show("A wrong request stops early", "`abc` isn't a number, so the answer is 400, and your method is never called.", { send: [["app", "disp", "GET /orders/abc", "warning"], ["disp", "app", "400", "danger"]] });
    }),
    mixup: "**\"I'll return my database class, that's the fastest way.\"** Then every new column is suddenly public, and renaming a field breaks the phone app. For a real API, return a small record with only the fields the client needs.",
  },
  "spring-data-jpa": {
    points: [
      "**JPA** is Java's standard for storing objects in tables. **Hibernate** does the work, and **Spring Data JPA** saves you most of the code.",
      "`@Entity` marks a class that is a table, `@Id` its key. Each object is one row.",
      "Write an interface that extends `JpaRepository`, and you get `findById`, `save`, `deleteById` and paging for free. `CrudRepository` is its smaller parent.",
      "Spring reads method names: `findByStatus` becomes a query. For anything longer, write it yourself with `@Query`.",
    ],
    code: { lang: "java", text: `@Entity
@Table(name = "orders")            // "order" is a reserved word in SQL
class Order {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String item;
    private String status = "NEW";

    protected Order() {}           // Hibernate needs an empty constructor
    Order(String item) { this.item = item; }
    void markPaid() { status = "PAID"; }
}

interface OrderRepository extends JpaRepository<Order, Long> {
    List<Order> findByStatus(String status);
}

// in OrderService
@Transactional
public void pay(long id) {
    orders.findById(id).orElseThrow().markPaid();   // no save() needed
}` },
    diagram: sketch((s) => {
      s.box("svc", "pay(42)", "Your method", "code").box("hib", "Hibernate", "Inside a transaction", "memory", { "order 42": "—" }).box("db", "PostgreSQL", "Table orders", "database", { "order 42": "NEW" });
      s.line("svc", "hib").line("hib", "db");
      s.prop("hib", "order 42", "NEW");
      s.show("Load the order", "Hibernate reads the row, gives you an object and remembers how it looked.", { send: [["svc", "hib", "findById(42)"], ["hib", "db", "select"], ["db", "hib", "the row"], ["hib", "svc", "Order 42"]] });
      s.prop("hib", "order 42", "PAID, not saved yet", "warning");
      s.show("Change the object", "`markPaid()` only changes the Java object. The database knows nothing yet.", { lit: ["svc", "hib"] });
      s.prop("hib", "order 42", "PAID").prop("db", "order 42", "PAID", "success");
      s.show("The method ends", "Hibernate compares, sees the difference and sends an `update`. Then the transaction is committed.", { send: [["hib", "db", "update + commit", "success"]] });
    }),
    mixup: "**\"Any exception undoes my transaction.\"** By default only unchecked ones do (`RuntimeException` and its children). After a checked one, such as `IOException`, Spring **commits**. If you want everything undone, write `@Transactional(rollbackFor = Exception.class)`.",
    ask: { q: "A page shows 50 orders with their customers and sends 51 queries. Why?", a: "One query loads the orders, and then each `order.getCustomer()` loads one customer. This is the **N+1 problem**. Tell JPA to load both together: `join fetch` in a `@Query`, or `@EntityGraph` on the method. Turn on `spring.jpa.show-sql` on your laptop, and you see such things early." },
  },
  "database-connection": {
    points: [
      "You need a **driver** for your database (one dependency) and three settings: URL, user, password. Boot creates the `DataSource`, the object that hands out connections.",
      "Opening a connection is slow, so a **pool** keeps some open and lends them out. Spring Boot uses **HikariCP**, with at most 10 connections by default.",
      "**Flyway** changes your tables step by step. It runs files like `V1__create_orders.sql` from `db/migration` at the start, each one once.",
      "`ddl-auto: update` lets Hibernate change tables by itself. Fine for a try, not for production: use `validate` with Flyway.",
    ],
    code: { lang: "yaml", text: `# dependencies: org.postgresql:postgresql, spring-boot-starter-flyway
#               and org.flywaydb:flyway-database-postgresql
spring:
  datasource:
    url: jdbc:postgresql://localhost:5432/shop
    username: \${DB_USER:shop}
    password: \${DB_PASSWORD}
    hikari:
      maximum-pool-size: 10        # the default
      connection-timeout: 3000     # wait at most 3 s for a free one (default: 30 s)
  jpa:
    hibernate:
      ddl-auto: validate           # only check that classes and tables fit` },
    diagram: sketch((s) => {
      s.box("req", "Requests", "Your app", "users", { waiting: "0" }).box("pool", "HikariCP", "10 connections", "cable", { free: "10" }).box("db", "PostgreSQL", "Database", "database");
      s.line("req", "pool").line("pool", "db");
      s.prop("pool", "free", "9");
      s.show("Borrow and give back", "A request takes a connection, runs its query for a few milliseconds and gives it back.", { send: [["req", "pool", "one, please"], ["pool", "db", "select"], ["db", "pool", "rows"], ["pool", "req", "done", "success"]] });
      s.prop("pool", "free", "0", "danger");
      s.show("Ten slow ones", "Ten requests hold a connection while they wait for a slow partner on the network. Nothing is free.", { send: [["req", "pool", "10 at once", "warning"]] });
      s.prop("req", "waiting", "200", "danger");
      s.show("Everybody else waits", "After the timeout they fail, although the database has nothing to do. Don't call other services while you hold a connection.", { send: [["pool", "req", "no connection", "danger"]] });
    }),
    mixup: "**\"I added Flyway's library, but no migration runs.\"** In Spring Boot 3 the library was enough. Since Boot 4 you need `spring-boot-starter-flyway`. Also never edit a file that has already run: Flyway sees the change and stops the start. Add a new one, `V2__…`.",
  },
  security: {
    points: [
      "Add `spring-boot-starter-security`, and **every page needs a login** at once. Boot makes a user called `user` and prints a random password in the log, only for trying things out.",
      "Spring Security is a row of **filters** in front of your controllers. Each request walks through them, and any of them can stop it.",
      "Your rules are one bean, the `SecurityFilterChain`: which paths are open, which need a login, which need a role.",
      "Passwords are stored as a slow **hash** (bcrypt), which can't be turned back. Even you can't read them.",
    ],
    code: { lang: "java", text: `@Configuration
class SecurityConfig {
    @Bean
    SecurityFilterChain rules(HttpSecurity http) throws Exception {
        http.authorizeHttpRequests(r -> r
                .requestMatchers("/", "/products/**").permitAll()
                .requestMatchers("/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())        // everything else: log in first
            .formLogin(Customizer.withDefaults());
        return http.build();
    }

    @Bean
    PasswordEncoder passwords() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();   // bcrypt
    }
}` },
    diagram: sketch((s) => {
      s.box("maya", "Maya", "Browser", "user", { cookie: "—" }).box("who", "Login filter", "Who are you?", "key", { user: "—" }).box("may", "Rules filter", "Are you allowed?", "shield").box("ctrl", "Controller", "Your code", "code");
      s.line("maya", "who").line("who", "may").line("may", "ctrl").line("may", "maya");
      s.prop("who", "user", "nobody", "warning");
      s.show("Not logged in", "The first filter finds no login. The second sees that `/orders` needs one and sends Maya to the login page.", { send: [["maya", "who", "GET /orders"], ["who", "may", "nobody"], ["may", "maya", "go to /login", "warning"]] });
      s.prop("maya", "cookie", "session", "success").prop("who", "user", "Maya, USER", "success");
      s.show("After the login", "Now her cookie says who she is, and the request reaches your controller.", { send: [["maya", "who", "GET /orders"], ["who", "may", "Maya"], ["may", "ctrl", "allowed", "success"]] });
      s.show("Known, but not allowed", "`/admin` needs the role ADMIN. She gets 403, and your code never runs.", { send: [["maya", "who", "GET /admin"], ["who", "may", "Maya"], ["may", "maya", "403", "danger"]] });
    }),
    mixup: "**\"The strictest rule wins.\"** No, the *first* one that fits wins. Write `/**` with `permitAll()` above `/admin/**`, and the admin pages are open to everyone. Put special paths first and `anyRequest()` last.",
    ask: { q: "Your POST gets 403, although you're logged in. What's going on?", a: "Probably **CSRF** protection, which is on by default. A bad website could make your browser send a form with your login cookie. So Spring wants a secret token with every POST, PUT and DELETE, and other websites can't know it. Send the token. Switch the protection off only for an API that browsers don't use with cookies, for example one with a token in the `Authorization` header." },
  },
  testing: {
    points: [
      "**JUnit** runs your tests: each method with `@Test` is one. **AssertJ** checks results in readable lines: `assertThat(x).isEqualTo(y)`.",
      "**Mockito** makes a **mock**, a stand-in for a real part. You tell it what to answer, so you need no database and no network.",
      "Write many small tests without Spring, because they take milliseconds. Write a few that start the whole app.",
      "All three come with the test starters.",
    ],
    code: { lang: "java", text: `@ExtendWith(MockitoExtension.class)
class OrderServiceTest {
    @Mock OrderRepository orders;            // pretends to be the database
    @InjectMocks OrderService service;       // the real class, with the mock inside

    @Test
    void payMarksTheOrder() {
        Order order = new Order("mug");
        when(orders.findById(42L)).thenReturn(Optional.of(order));

        service.pay(42);

        assertThat(order.getStatus()).isEqualTo("PAID");
    }

    @Test
    void unknownOrderFails() {               // the mock answers "empty" by itself
        assertThatThrownBy(() -> service.pay(99)).isInstanceOf(NoSuchElementException.class);
    }
}` },
    compare: {
      heads: ["Starts", "Good for"],
      rows: [
        ["Plain JUnit + Mockito", "Nothing", "Rules and calculations"],
        ["`@WebMvcTest`", "Controllers only", "Paths, status codes, JSON"],
        ["`@DataJpaTest`", "Repositories and a database", "Your queries"],
        ["`@SpringBootTest`", "The whole app", "Does it all fit together?"],
      ],
    },
    diagram: sketch((s) => {
      s.box("test", "Test", "JUnit", "flask", { result: "—" }).box("svc", "OrderService", "The real class", "box").box("db", "PostgreSQL", "The real thing", "database", { "order 42": "must exist first" });
      s.line("test", "svc").line("svc", "db");
      s.show("With a real database", "It has to run, it needs the right rows, and each test takes longer.", { send: [["test", "svc", "pay(42)"], ["svc", "db", "findById(42)", "warning"]] });
      s.remove("db").box("mock", "Mock", "Made by Mockito", "bot", { "findById(42)": "a mug, NEW" }).line("svc", "mock").prop("test", "result", "passed in 5 ms", "success");
      s.show("A stand-in takes its place", "You decide the answer. The service can't see the difference.", { send: [["test", "svc", "pay(42)"], ["svc", "mock", "findById(42)"], ["mock", "svc", "the mug", "success"]] });
      s.prop("mock", "findById(99)", "empty").prop("test", "result", "fails correctly", "success");
      s.show("Rare cases become easy", "\"What if the order isn't there?\" is one line, not a special database.", { send: [["test", "svc", "pay(99)"], ["svc", "mock", "findById(99)"], ["mock", "svc", "empty", "warning"], ["svc", "test", "exception"]] });
    }),
    mixup: "**\"`@MockBean` isn't found any more.\"** Boot 4 removed it. Use `@MockitoBean` from Spring itself, which also works since Boot 3.4. `@WebMvcTest` moved too, to `org.springframework.boot.webmvc.test.autoconfigure`. And with `@SpringBootTest` you now add `@AutoConfigureMockMvc` yourself if you want `MockMvc`.",
  },
  "logging-monitoring": {
    points: [
      "**SLF4J** is what your code calls, **Logback** is what writes the lines. Spring Boot sets up both.",
      "Levels, from loud to quiet: `ERROR`, `WARN`, `INFO`, `DEBUG`, `TRACE`. You choose one per package, and everything below it stays silent.",
      "Write `log.info(\"Order {} paid\", id)`. Give an exception as the last argument, `log.error(\"Payment failed\", e)`, and you get the whole stack trace.",
      "**Actuator** (`spring-boot-starter-actuator`) adds pages about the running app, such as `/actuator/health`. Only `health` is open over HTTP until you name more.",
      "Never log passwords, tokens or card numbers. Logs are copied to many places.",
    ],
    code: { lang: "yaml", text: `logging:
  level:
    root: INFO
    com.example.shop: DEBUG       # more details, only from our own code
  structured:
    format:
      console: ecs                # JSON lines, easy to search (since Boot 3.4)

management:
  endpoints:
    web:
      exposure:
        include: health,info,metrics,prometheus
# "prometheus" also needs the dependency io.micrometer:micrometer-registry-prometheus` },
    mixup: "**\"I'll open all of Actuator with `*`, it's handy.\"** `/actuator/heapdump` gives out a copy of the memory, with passwords in it. Newer versions close that one page by default, but name only the pages you need anyway, and keep them away from the internet.",
    ask: { q: "Liveness and readiness: what's the difference, and does the database belong there?", a: "**Liveness** asks: is the app broken, so that only a restart helps? **Readiness** asks: can it take requests right now? Keep the database out of liveness. If it goes down, all your copies would restart again and again, and that repairs nothing. Boot 4 has both pages by default, under `/actuator/health/`. In Boot 3 they came by themselves only on Kubernetes." },
  },
  deployment: {
    points: [
      "`./gradlew bootJar` (Maven: `./mvnw package`) builds one **jar** with your code, all libraries and the web server. `java -jar` starts it.",
      "Most teams put the jar into a **container image**. `bootBuildImage` makes one without a Dockerfile.",
      "Build **once**, and move the same image from test to production. Only the settings from outside change.",
      "A **pipeline** (CI/CD) does all this after each push: test, build, bring it to the servers.",
    ],
    code: { lang: "shell", text: `./gradlew bootJar
java -jar build/libs/shop-1.0.0.jar --server.port=8081

# an image, without a Dockerfile (Docker must be running)
./gradlew bootBuildImage --imageName=shop:1.0.0
docker run -p 8080:8080 -e SPRING_PROFILES_ACTIVE=prod shop:1.0.0` },
    compare: {
      heads: ["Jar", "War"],
      rows: [
        ["Web server", "Inside", "A Tomcat that's already installed"],
        ["Start", "`java -jar shop.jar`", "Copy it into Tomcat"],
        ["Take it when", "Almost always", "Your company runs shared servers"],
      ],
    },
    diagram: sketch((s) => {
      s.box("dev", "Asha", "Developer", "user").box("ci", "Pipeline", "CI/CD", "workflow", { tests: "—" }).box("reg", "Registry", "Keeps images", "package", { newest: "shop:1" });
      s.box("v1", "shop:1", "Running", "container", { "gets requests": "yes" });
      s.line("dev", "ci").line("ci", "reg").line("ci", "v1");
      s.prop("ci", "tests", "all passed", "success").prop("reg", "newest", "shop:2", "success");
      s.show("Push, test, build", "Asha pushes her change. The pipeline tests it, and only then builds an image and stores it.", { send: [["dev", "ci", "git push"], ["ci", "reg", "shop:2", "success"]] });
      s.box("v2", "shop:2", "Starting", "container", { ready: "not yet" }).line("ci", "v2").line("reg", "v2");
      s.show("The new version starts beside the old one", "It isn't ready yet, so the old one still answers all requests.", { send: [["ci", "v2", "start"], ["reg", "v2", "image shop:2"]], lit: ["ci", "reg", "v2", "v1"] });
      s.patchInfra("v2", { caption: "Running" }).prop("v2", "ready", "yes, gets requests", "success").patchInfra("v1", { caption: "Stopping" }).prop("v1", "gets requests", "no, finishes its last", "warning");
      s.show("Switch over", "Its readiness page says yes, so requests go there. The old one finishes what it has started, then stops. Nobody notices.", { send: [["v2", "ci", "I'm ready", "success"], ["ci", "v1", "stop", "warning"]] });
    }),
    ask: { q: "The app stops in the middle of a request. What does Spring Boot do?", a: "It shuts down **gracefully**: it takes no new requests and gives the running ones time to finish, 30 seconds by default. Since Boot 3.4 that's the normal behaviour. Before, you had to set `server.shutdown: graceful`. The platform must wait at least as long before it kills the app." },
  },
};
