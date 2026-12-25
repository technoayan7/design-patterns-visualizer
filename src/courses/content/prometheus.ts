import { sketch } from "../sketch";
import type { CourseContent } from "../types";

export const content: CourseContent = {
  "what-is-prometheus": {
    points: [
      "Prometheus collects **numbers about your systems** and remembers how they change: requests, errors, memory, queue length. Such a number is called a **metric**.",
      "Each value is saved with a time, so you can ask what it was five minutes or three days ago.",
      "It checks rules on these numbers and raises an alert when one looks wrong.",
      "It keeps data for **15 days** by default, on one machine. For years of history, teams send the data on to a system such as Thanos or Mimir.",
    ],
    compare: {
      heads: ["What it tells you", "Example"],
      rows: [
        ["Metric", "How many, how fast, how full", "3% of requests fail"],
        ["Log", "What exactly happened once", "Order 812: card refused"],
        ["Trace", "Where the time went in one request", "2 s in the payment service"],
      ],
    },
    mixup: "**\"I can count the money with it.\"** Better not. Prometheus reads values every few seconds and estimates what happened in between. That's very good for \"are we healthy?\", but for bills and exact order numbers, ask your database.",
  },
  "pull-model": {
    points: [
      "Your app doesn't send anything. It shows its numbers on a page, usually `/metrics`, and **Prometheus comes to read it** every few seconds. One visit is a **scrape**.",
      "So Prometheus knows who should answer. After each visit it writes a metric of its own, `up`: 1 if the page could be read, 0 if not.",
      "You can open the same page in your browser and see exactly what Prometheus sees.",
      "A short job may be finished before anyone visits. It can leave its result at the **Pushgateway**, and Prometheus reads it there.",
    ],
    diagram: sketch((s) => {
      s.box("prom", "Prometheus", "Visits every 15 s", "gauge", { "up, shop-1": "—", "up, shop-2": "—" });
      s.box("a", "shop-1", "App", "server", { page: "/metrics" }).box("b", "shop-2", "App", "server", { page: "/metrics" });
      s.line("prom", "a").line("prom", "b");
      s.prop("prom", "up, shop-1", "1", "success").prop("prom", "up, shop-2", "1", "success");
      s.show("A normal round", "Prometheus reads both pages and saves the numbers with the time.", { send: [["prom", "a", "GET /metrics"], ["prom", "b", "GET /metrics"], ["a", "prom", "numbers", "success"], ["b", "prom", "numbers", "success"]] });
      s.patchInfra("b", { status: "down" }).prop("prom", "up, shop-2", "0", "danger");
      s.show("shop-2 crashes", "Nobody answers at shop-2. Prometheus notices on its next visit, and writes down `up` = 0.", { send: [["prom", "a", "GET /metrics"], ["prom", "b", "GET /metrics", "danger"], ["a", "prom", "numbers", "success"]] });
      s.box("job", "Nightly job", "Runs for 4 seconds", "timer").box("push", "Pushgateway", "Keeps the last result", "package", { "job result": "ok, 02:00" });
      s.line("job", "push").line("prom", "push");
      s.show("A job that is too short to visit", "It leaves its result at the Pushgateway before it ends. Prometheus picks it up there on the next round.", { send: [["job", "push", "done, 4 s"], ["push", "prom", "job result", "success"]] });
    }),
    mixup: "**The Pushgateway isn't a way to turn pull into push.** It never forgets a value: a server that died last week still looks fine there. Use it only for the result of short jobs, not for normal services.",
    ask: { q: "Two apps are quiet. One sends its own numbers, the other is visited by Prometheus. What can you know?", a: "For the app that sends, silence can mean three things: it's dead, it has nothing to say, or the network is broken. For the app that's visited, a missing answer is a clear sign, because Prometheus has it on its list and got no reply. That's why `up` works without any extra code in the app." },
  },
  architecture: {
    points: [
      "The **Prometheus server** visits the targets, stores the numbers, answers questions and checks the alert rules.",
      "An **exporter** is a small translator. MySQL or a Linux server has no `/metrics` page, so an exporter asks it and shows the answers as one.",
      "**Alertmanager** is a separate program. It receives alerts and sends the messages.",
      "**Grafana** is a separate program too. It draws the graphs.",
    ],
    diagram: sketch((s) => {
      s.box("db", "MySQL", "Has no /metrics", "database").box("exp", "MySQL exporter", "Translator", "plug", { port: "9104" });
      s.box("prom", "Prometheus", "Stores, checks rules", "gauge", { connections: "—" });
      s.box("graf", "Grafana", "Draws", "dashboard").box("am", "Alertmanager", "Sends messages", "bell").box("ops", "Person on call", "Phone", "phone", { messages: "0" });
      s.line("exp", "db").line("prom", "exp").line("graf", "prom").line("prom", "am").line("am", "ops");
      s.prop("prom", "connections", "40 of 150", "success");
      s.show("Collect", "Prometheus visits the exporter. The exporter asks MySQL and turns the answer into a metrics page.", { send: [["prom", "exp", "GET /metrics"], ["exp", "db", "SHOW STATUS"], ["db", "exp", "40 connections"], ["exp", "prom", "numbers", "success"]] });
      s.show("Look", "Someone opens a dashboard. Grafana asks Prometheus and draws the line.", { send: [["graf", "prom", "last 6 hours?"], ["prom", "graf", "the numbers", "success"]] });
      s.prop("prom", "connections", "148 of 150", "danger").prop("ops", "messages", "1", "warning");
      s.show("Warn", "A rule says \"above 140 is bad\". Prometheus tells Alertmanager, and Alertmanager calls the right person.", { send: [["prom", "am", "alert", "danger"], ["am", "ops", "MySQL is almost full", "warning"]] });
    }),
    mixup: "**Prometheus never writes to Slack.** It only decides that something is wrong. Without an Alertmanager, a rule turns red on the Prometheus page, and nobody gets a message.",
  },
  "metric-types": {
    points: [
      "A **counter** only goes up, and starts at 0 again when the app restarts. Its name should end in `_total`.",
      "A **gauge** goes up and down, like a thermometer.",
      "A **histogram** sorts values into size groups, called **buckets**: how many requests took up to 0.1 s, up to 0.5 s, up to 1 s.",
      "A **summary** also describes how values are spread, but the app itself works out numbers such as \"95% were faster than 0.4 s\" (the **p95**).",
    ],
    compare: {
      heads: ["Good for", "How to ask"],
      rows: [
        ["Counter", "Requests, errors, bytes sent", "`rate(x_total[5m])`"],
        ["Gauge", "Memory, queue length, temperature", "`x`, or `max_over_time(x[1h])`"],
        ["Histogram", "How long requests take, over many servers", "`histogram_quantile(0.95, …)`"],
        ["Summary", "How long requests take, on one server", "`x{quantile=\"0.95\"}`"],
      ],
    },
    mixup: "**Histogram or summary?** Ten servers each say \"my p95 is 0.4 s\". You can't add or average these into one p95 for all ten. Buckets are plain counts, so they can be added first and the p95 worked out afterwards. With more than one server, take a histogram.",
    ask: { q: "Is \"orders today\" a counter or a gauge?", a: "Use a counter of all orders, `orders_total`, that never goes back by itself. The question \"how many today?\" belongs in the query: `increase(orders_total[24h])` gives the last 24 hours. If the app sets the number to 0 at midnight, you can only ever ask that one question, and a restart at noon destroys the answer." },
  },
  labels: {
    points: [
      "A **label** is a small tag on a metric: `http_requests_total{method=\"GET\", status=\"200\"}`. It lets you filter and group later.",
      "The same name with other label values is another **time series**: its own line, with its own memory.",
      "The numbers multiply. 3 methods × 5 status codes × 4 pods are already 60 series for one metric.",
      "**Cardinality** means how many series there are. Prometheus keeps the active ones in memory, so too many can bring it down.",
    ],
    diagram: sketch((s) => {
      s.box("app", "Shop app", "4 pods", "server", { labels: "method, status, pod" });
      s.box("prom", "Prometheus", "Keeps series in memory", "gauge", { series: "0", memory: "low" });
      s.box("logs", "Logs", "One line per event", "doc", { "has user id": "no" });
      s.line("prom", "app").line("app", "logs");
      s.prop("prom", "series", "60", "success");
      s.show("Labels with few values", "3 methods × 5 status codes × 4 pods: at most 60 lines to keep. No problem.", { send: [["prom", "app", "GET /metrics"], ["app", "prom", "60 series", "success"]] });
      s.prop("app", "labels", "… + user_id", "danger").prop("prom", "series", "over 100,000", "danger").prop("prom", "memory", "almost full", "danger");
      s.show("Someone adds the user id", "The shop has 100,000 users. Each one makes at least one new line, and every new user adds more.", { send: [["prom", "app", "GET /metrics"], ["app", "prom", "100,000 series", "danger"]] });
      s.prop("app", "labels", "method, status, pod", "success").prop("prom", "series", "60", "success").prop("prom", "memory", "low", "success").prop("logs", "has user id", "yes", "success");
      s.show("The user id moves to the logs", "Metrics say how many requests failed. The logs say who had the problem.", { send: [["app", "logs", "user 42: card refused"], ["app", "prom", "60 series", "success"]] });
    }),
    mixup: "**\"A user id as a label would be so useful!\"** It would, but it breaks Prometheus. The same goes for emails, order ids, and web addresses with an id inside, like `/orders/812`. A good label has a short list of possible values that you know in advance.",
    ask: { q: "Prometheus uses more and more memory. Where do you look first?", a: "Open **Status > TSDB status** on the Prometheus page. It lists the metrics with the most series and the labels with the most values. Often one label holds ids or full addresses. Remove it in the app. If you can't change the app soon, drop the metric or the label with `metric_relabel_configs` in the scrape config." },
  },
  install: {
    points: [
      "On a laptop, use Docker. Prometheus listens on port **9090** and starts with a sample config that watches only itself.",
      "Open `http://localhost:9090`. **Status > Target health** shows whom it visits and what went wrong.",
      "The volume keeps your data when you replace the container.",
      "There's no login by default. Never open port 9090 to the internet.",
    ],
    code: { lang: "shell", text: `docker network create monitoring     # so Grafana can find it later
docker run -d --name prometheus --network monitoring -p 9090:9090 \\
  -v prometheus-data:/prometheus prom/prometheus:v3

# with your own config, add this before the image name:
#   -v "$PWD/prometheus.yml:/etc/prometheus/prometheus.yml"

curl localhost:9090/-/ready          # Prometheus Server is Ready.` },
    mixup: "**\"Is a directory\" when it starts?** The config file didn't exist when you started the container, so Docker made an empty folder with that name. Delete the folder, write the file, and create the container again.",
  },
  "prometheus-yml": {
    points: [
      "One file tells Prometheus everything: how often to look, where the rules are, where Alertmanager is, and whom to visit.",
      "`scrape_interval` is how often it reads the pages. `evaluation_interval` is how often it checks the rules.",
      "Check the file with `promtool check config prometheus.yml` before you use it. `promtool` comes with Prometheus.",
      "After a change, restart Prometheus or send it a `SIGHUP` signal: `docker kill -s HUP prometheus`.",
    ],
    code: { lang: "yaml", text: `global:
  scrape_interval: 15s         # the default is 1m
  evaluation_interval: 15s     # the default is 1m

rule_files:
  - rules/*.yml                # next to this file

alerting:
  alertmanagers:
    - static_configs:
        - targets: ["alertmanager:9093"]

scrape_configs:
  - job_name: prometheus       # it can watch itself
    static_configs:
      - targets: ["localhost:9090"]
  - job_name: shop
    metrics_path: /actuator/prometheus
    static_configs:
      - targets: ["shop:8080"]` },
    mixup: "**\"The default is 15 seconds.\"** It's **1 minute**. The 15 s comes from the sample file, which almost everyone copies. It matters: with one reading a minute, `rate(x[1m])` has only one value to work with and stays empty.",
  },
  "scrape-configs": {
    points: [
      "A **job** is a group of targets that do the same work, such as all copies of the shop. A **target** is one address to visit.",
      "Prometheus adds two labels by itself: `job` (the name you gave) and `instance` (the address, such as `shop:8080`).",
      "Servers that come and go don't belong in a fixed list. With **service discovery**, Prometheus asks Kubernetes or your cloud who is there right now.",
      "**Relabeling** runs before the visit. It keeps the targets you want and turns details, such as the pod's name, into labels.",
    ],
    code: { lang: "yaml", text: `scrape_configs:
  - job_name: shop
    scrape_interval: 30s            # only for this job
    kubernetes_sd_configs:
      - role: pod                   # ask Kubernetes for all pods
    relabel_configs:
      - source_labels: [__meta_kubernetes_pod_label_app]
        regex: shop
        action: keep                # only pods with app=shop
      - source_labels: [__meta_kubernetes_pod_name]
        target_label: pod           # keep the pod's name as a label` },
    mixup: "**`relabel_configs` or `metric_relabel_configs`?** The first runs *before* the visit and decides about targets. The second runs *after* it, on the numbers that came back. To drop a metric that's too big, you need the second.",
    ask: { q: "In your company nobody writes scrape configs. People create a \"ServiceMonitor\". What's that?", a: "It belongs to the **Prometheus Operator**, a helper program for Kubernetes. You describe in a small Kubernetes object which services to visit, and the operator writes the scrape config from it. Behind it is the same thing: a job, service discovery and relabeling. If a target is missing, look at **Status > Target health** as always." },
  },
  "expose-metrics": {
    points: [
      "A **client library** does the work. There's one for most languages: Java, Go, Python, Node.js and more.",
      "You create a metric once, and change it where something happens: add 1 when an order is placed.",
      "The library keeps the numbers in memory and shows them as plain text on `/metrics`.",
      "Start with three things for each service: how many requests, how many errors, how long they take.",
    ],
    code: { lang: "python", text: `from prometheus_client import Counter, start_http_server

orders = Counter("shop_orders", "Orders placed", ["payment"])

def place_order(payment):
    # ... save the order ...
    orders.labels(payment=payment).inc()

start_http_server(8000)      # runs next to your app
place_order("card")

# http://localhost:8000/metrics now has these lines, among others:
#   # HELP shop_orders_total Orders placed
#   # TYPE shop_orders_total counter
#   shop_orders_total{payment="card"} 1.0` },
    mixup: "**The page shows totals, not speeds.** Don't work out \"requests per second\" in your app. Show a counter that only grows, and let Prometheus do the math. Then you can ask for one minute, one hour or one day from the same number.",
    ask: { q: "How should you name a metric?", a: "Say what it is, with the base unit at the end: `payment_duration_seconds`, `upload_size_bytes`. Use seconds, not milliseconds, and bytes, not megabytes, so nobody has to guess. Counters end in `_total`. Put things like the status or the region into labels, not into the name." },
  },
  micrometer: {
    points: [
      "**Micrometer** is the metrics library inside Spring Boot. Your code talks to it, and it speaks the language of Prometheus, Datadog and others.",
      "You need two dependencies: `spring-boot-starter-actuator` and `io.micrometer:micrometer-registry-prometheus`. This is the same in Spring Boot 3 and 4.",
      "Many numbers are there without any code: web requests, memory, threads, database connections.",
      "For your own, ask for the `MeterRegistry` and make a `Counter` or a `Timer`.",
    ],
    code: { lang: "java", text: `@Service
class OrderService {
    private final Counter placed;
    private final Timer payment;
    private final Bank bank;

    OrderService(MeterRegistry registry, Bank bank) {
        this.bank = bank;
        placed = registry.counter("orders.placed", "channel", "web");
        payment = Timer.builder("payment.call").publishPercentileHistogram().register(registry);
    }

    void placeOrder(Order order) {
        payment.record(() -> bank.charge(order));   // measures the time
        placed.increment();
    }
}
// orders_placed_total{channel="web"}
// payment_call_seconds_count, _sum, _max and _bucket` },
    diagram: sketch((s) => {
      s.box("code", "OrderService", "Your code", "code");
      s.box("reg", "MeterRegistry", "Micrometer, in memory", "memory", { "orders.placed": "41" });
      s.box("page", "/actuator/prometheus", "Metrics page", "doc", { shows: "—" });
      s.box("prom", "Prometheus", "Visits every 15 s", "gauge", { last: "—" });
      s.line("code", "reg").line("page", "reg").line("prom", "page");
      s.prop("reg", "orders.placed", "42", "success");
      s.show("An order comes in", "Your code adds 1. That's a tiny change in memory, and nothing is sent anywhere.", { send: [["code", "reg", "increment()", "success"]] });
      s.prop("page", "shows", "orders_placed_total 42", "accent").prop("prom", "last", "42", "success");
      s.show("Prometheus visits", "The page reads the registry and translates the names: dots become underscores, and a counter gets `_total`.", { send: [["prom", "page", "GET"], ["page", "reg", "all numbers?"], ["reg", "page", "orders.placed = 42"], ["page", "prom", "orders_placed_total 42", "success"]] });
    }),
    mixup: "**\"I can't find `http.server.requests`!\"** In Prometheus, this timer has several other names: `http_server_requests_seconds_count` (how many), `_seconds_sum` (total time) and `_seconds_max` (slowest one recently). `_seconds_bucket`, which you need for a p95, appears only after you turn the histogram on.",
    ask: { q: "Why does the label uri say /orders/{id} and not /orders/812?", a: "Spring uses the pattern from your `@GetMapping`, not the real address. With real addresses, every order would make new time series. If you add labels to your own metrics, follow the same rule: the kind of thing, never the id." },
  },
  "actuator-endpoint": {
    points: [
      "**Actuator** is the part of Spring Boot for running an app: health, metrics and more, under `/actuator`.",
      "The metrics page is `/actuator/prometheus`. It's hidden until you list it under `exposure.include`.",
      "Tell Prometheus about the path too, with `metrics_path: /actuator/prometheus`. It looks at `/metrics` by default.",
      "Give all metrics the app's name with a common tag, so you can tell services apart.",
    ],
    code: { lang: "yaml", text: `# application.yaml
management:
  endpoints:
    web:
      exposure:
        include: health,prometheus    # by default only health
  metrics:
    tags:
      application: shop               # a label on every metric
    distribution:
      percentiles-histogram:
        http.server.requests: true    # adds the buckets for a p95` },
    mixup: "**A 404 on `/actuator/prometheus`** has two usual reasons: the page isn't in `exposure.include`, or `micrometer-registry-prometheus` is missing. A **401** is something else: Spring Security asks for a login, and Prometheus has none.",
    ask: { q: "Why not simply write include: \"*\"?", a: "That opens every page of Actuator over the web. Some of them show settings and internals that strangers shouldn't see. List only what you need. A separate port helps too: set `management.server.port` and keep that port inside your own network, so customers can't reach the metrics at all." },
  },
  "promql-intro": {
    points: [
      "**PromQL** is the language for asking Prometheus. You type a query on its **Query** page, in Grafana or in an alert rule: it's the same everywhere.",
      "A name alone gives the newest value of every series with that name.",
      "A time in square brackets, like `[5m]`, gives all readings of the last five minutes. Functions such as `rate()` need this.",
      "For a graph, the same query runs again and again, once for each point on the time axis.",
    ],
    compare: {
      heads: ["Instant vector", "Range vector"],
      rows: [
        ["Looks like", "`http_requests_total`", "`http_requests_total[5m]`"],
        ["Each series has", "One value, the newest", "A list of values"],
        ["Can you draw it?", "Yes", "No, a function must make one value of it"],
        ["Used with", "`sum`, `max`, `> 0.5`", "`rate()`, `increase()`, `avg_over_time()`"],
      ],
    },
    mixup: "**`rate()` on a gauge gives nonsense.** It's made for counters. When memory falls from 800 to 500 MB, `rate()` thinks \"a restart\" and adds 500. You get a number, and it's wrong. For a gauge, draw the value itself, or use `delta()` or `deriv()`.",
  },
  "basic-queries": {
    points: [
      "`up` shows who answers: 1 is yes, 0 is no. Try this one first.",
      "`rate(x[5m])` turns a counter into **how many per second**, on average over five minutes.",
      "`increase(x[1h])` says how many in the last hour.",
      "`sum by (label)` adds the series together and keeps one line for each value of that label.",
    ],
    code: { lang: "promql", text: `up{job="shop"}

# requests per second, for each pod
rate(http_server_requests_seconds_count{job="shop"}[5m])

# the same, all pods together, one line for each status
sum by (status) (rate(http_server_requests_seconds_count{job="shop"}[5m]))

# how many in the last hour
sum(increase(http_server_requests_seconds_count{job="shop"}[1h]))` },
    mixup: "**First `rate`, then `sum`.** A restart sets one pod's counter back to 0. `rate()` sees that on the single line and handles it. If you add the pods first, the total just drops a bit, `rate()` takes that for a restart of everything, and you get a huge false peak.",
    ask: { q: "You type up == 0 and get an empty answer. Is something broken?", a: "No, that's good news. In PromQL `==` is a filter: it keeps the series that fit and drops the others. Empty means that no target is down. But it can't show a target that isn't on the list any more, because then there's no `up` for it at all. For that case, use `absent(up{job=\"shop\"})`." },
  },
  "filter-aggregate": {
    points: [
      "Filter in curly brackets: `=` is exactly, `!=` is not, `=~` fits a pattern, `!~` doesn't fit it.",
      "A pattern must fit the **whole** value: `status=~\"5\"` finds nothing, `status=~\"5..\"` finds 500 and 503.",
      "Put many lines together with `sum`, `avg`, `min`, `max` or `count`. `topk(5, …)` keeps the five largest.",
      "`by (…)` names the labels to keep. `without (…)` names the ones to throw away.",
    ],
    code: { lang: "promql", text: `# share of requests that fail (0.03 = 3%)
sum(rate(http_server_requests_seconds_count{status=~"5.."}[5m]))
  / sum(rate(http_server_requests_seconds_count[5m]))

# the 5 busiest addresses
topk(5, sum by (uri) (rate(http_server_requests_seconds_count[5m])))

# 95% of requests are faster than this; keep the label le!
histogram_quantile(0.95,
  sum by (le) (rate(http_server_requests_seconds_bucket[5m])))` },
    mixup: "**\"I'll take the average of the averages.\"** One pod served 10 slow requests, the other 1,000 fast ones. The middle of both averages describes nobody. Divide the sums: total time by number of requests, `sum(rate(…_sum[5m])) / sum(rate(…_count[5m]))`.",
    ask: { q: "The error share shows \"no data\", but the shop runs fine. Why?", a: "There was no 5xx answer yet, so the upper part of the fraction has no series at all. Nothing divided by something is nothing, not 0. If you want to see a 0 on the graph, add `or vector(0)` to the upper part. In an alert rule you can leave it: an empty result doesn't fire." },
  },
  alertmanager: {
    points: [
      "Prometheus says *that* something is wrong. **Alertmanager** decides **who hears about it, where and how often**.",
      "`group_by` puts alerts of the same kind into one message. `group_wait` is how long it waits for more of them before the first message.",
      "`routes` send alerts to different **receivers** by their labels: urgent ones to the phone, the others to a chat.",
      "A **silence** stops messages for some time, for example during planned work. An **inhibit rule** hides small alerts while a bigger one fires.",
    ],
    code: { lang: "yaml", text: `route:
  receiver: team-chat               # when no other route fits
  group_by: [alertname, service]
  group_wait: 30s                   # collect before the first message
  group_interval: 5m                # wait before news about a group
  repeat_interval: 4h               # say it again if nobody fixed it
  routes:
    - matchers:
        - severity="page"
      receiver: on-call
receivers:
  - name: team-chat
    slack_configs:
      - api_url_file: /etc/alertmanager/slack-url
        channel: "#shop-alerts"
        send_resolved: true         # for Slack, off by default
  - name: on-call
    pagerduty_configs:
      - routing_key_file: /etc/alertmanager/pagerduty-key` },
    diagram: sketch((s) => {
      s.box("prom", "Prometheus", "Checks the rules", "gauge", { "alerts firing": "0" });
      s.box("am", "Alertmanager", "Groups and sends", "bell", { "in this group": "0" });
      s.box("chat", "Team chat", "Slack", "message", { messages: "0" });
      s.line("prom", "am").line("am", "chat");
      s.prop("prom", "alerts firing", "100", "danger").prop("am", "in this group", "100", "warning");
      s.show("The database is gone, 100 pods notice", "Each pod has its own alert, so 100 arrive within seconds. Alertmanager waits 30 seconds and collects them.", { send: [["prom", "am", "100 alerts", "danger"]] });
      s.prop("chat", "messages", "1", "success");
      s.show("One message, not 100", "All have the same name and the same service, so they make one group. The message lists the pods.", { send: [["am", "chat", "100 pods: no database", "warning"]] });
      s.prop("prom", "alerts firing", "0", "success").prop("am", "in this group", "0").prop("chat", "messages", "2", "success");
      s.show("The database is back", "Prometheus says the alerts are over. The next message for this group says so too.", { send: [["prom", "am", "all resolved", "success"], ["am", "chat", "resolved", "success"]] });
    }),
    mixup: "**`match` and `match_re` are the old way.** You'll find them in many examples. They're deprecated: write a `matchers` list instead, with `=`, `!=`, `=~` or `!~`, as in PromQL.",
    ask: { q: "An alert was sent, and nobody did anything. When is the next message?", a: "After `repeat_interval`, which is 4 hours by default, as long as the alert still fires. `group_interval` (5 minutes) is something else: it's the wait before news about the same group, such as one more pod or a resolved alert. A very short `repeat_interval` makes people ignore the channel." },
  },
  "alerting-rules": {
    points: [
      "A rule is a PromQL query with a limit. If the query returns something, the alert is active.",
      "`for: 5m` means: only fire if it stays bad for five minutes. Until then the alert is **pending**. After that it's **firing**.",
      "`labels` are for machines: Alertmanager uses them to choose who gets the message. `annotations` are for people: what's wrong and where to read more.",
      "Alert on what users feel, such as errors and waiting time. High CPU alone is rarely a reason to wake someone.",
    ],
    code: { lang: "yaml", text: `groups:
  - name: shop
    rules:
      - alert: ShopManyErrors
        expr: |
          sum(rate(http_server_requests_seconds_count{job="shop",status=~"5.."}[5m]))
            / sum(rate(http_server_requests_seconds_count{job="shop"}[5m])) > 0.01
        for: 5m
        labels:
          severity: page
        annotations:
          summary: "{{ $value | humanizePercentage }} of requests fail"
          runbook_url: https://wiki.example.com/shop-errors
      - alert: ShopDown
        expr: up{job="shop"} == 0
        for: 2m
        labels:
          severity: page
        annotations:
          summary: "{{ $labels.instance }} doesn't answer"` },
    diagram: sketch((s) => {
      s.box("shop", "Shop app", "Service", "cart", { errors: "0.2%" });
      s.box("prom", "Alert rule", "In Prometheus", "gauge", { rule: "errors > 1% for 5m", state: "inactive", "bad since": "—" });
      s.box("am", "Alertmanager", "Sends messages", "bell").box("ops", "Person on call", "Phone", "phone", { messages: "0" });
      s.line("prom", "shop").line("prom", "am").line("am", "ops");
      s.prop("shop", "errors", "3%", "warning").prop("prom", "state", "pending", "warning").prop("prom", "bad since", "12:00");
      s.show("12:00, too many errors", "3% is over the limit, so the clock starts. Nobody is called yet.", { send: [["shop", "prom", "3% errors", "warning"]] });
      s.prop("shop", "errors", "0.2%", "success").prop("prom", "state", "inactive", "success").prop("prom", "bad since", "—");
      s.show("12:02, it's fine again", "It was a short problem. The alert is dropped, and the clock goes back to zero.", { send: [["shop", "prom", "0.2% errors", "success"]] });
      s.prop("shop", "errors", "4%", "danger").prop("prom", "state", "pending", "warning").prop("prom", "bad since", "12:10");
      s.show("12:10, errors again", "The clock starts from the beginning. This time it stays bad.", { send: [["shop", "prom", "4% errors", "danger"]] });
      s.prop("prom", "state", "firing", "danger").prop("ops", "messages", "1", "warning");
      s.show("12:15, five bad minutes in a row", "Now the alert is firing. Prometheus tells Alertmanager, and the phone rings.", { send: [["prom", "am", "ShopManyErrors", "danger"], ["am", "ops", "4% of requests fail", "warning"]] });
    }),
    mixup: "**`for: 5m` isn't \"bad at some time in the last 5 minutes\".** It must be bad at *every* check during that time. One good check sets the clock back to zero. So a problem that comes and goes may never fire: use a longer window in `rate()`, such as `[15m]`.",
    ask: { q: "ShopDown uses up == 0. The whole shop job disappears from the config by mistake. Do you get an alert?", a: "No. Without the target there's no `up` series, so the query finds nothing, and an empty answer never fires. Add a second rule with `absent(up{job=\"shop\"})`, which returns something exactly when the series is missing. Test your rules too: `promtool check rules` finds typing mistakes, and `promtool test rules` plays through examples." },
  },
  "grafana-integration": {
    points: [
      "Prometheus has a simple page for trying queries. For a screen that a team looks at every day, use **Grafana**.",
      "In Grafana, add Prometheus as a **data source** with its address. No change in Prometheus is needed.",
      "The query language stays the same: a query that works on the Prometheus page also works in a Grafana panel.",
      "Spring Boot apps can start with a ready dashboard from grafana.com. The Grafana course shows how.",
    ],
    compare: {
      heads: ["Prometheus page", "Grafana"],
      rows: [
        ["Good for", "Trying a query, checking targets", "Dashboards for the whole team"],
        ["Saves your graphs", "No, only in the link", "Yes"],
        ["Other data, such as logs", "No", "Yes, side by side"],
        ["Login", "None by default", "Yes, with roles"],
      ],
    },
    ask: { q: "A Grafana graph is set to \"last 90 days\", but only the last 15 days have a line. Where is the rest?", a: "It's gone, and Grafana can't help. Grafana only shows what the data source still has, and Prometheus deletes data after 15 days by default. You can keep more by setting `storage.tsdb.retention.time`, if the disk is large enough. For months or years, send the data to long-term storage such as Mimir or Thanos." },
  },
};
