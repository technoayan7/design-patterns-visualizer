import { sketch } from "../sketch";
import type { CourseContent } from "../types";

export const content: CourseContent = {
  "what-is-grafana": {
    points: [
      "Grafana **draws data that lives somewhere else**: numbers from Prometheus, log lines from Loki, orders from PostgreSQL. All of it can be on one screen.",
      "It stores your dashboards, users and alert rules, but not the numbers.",
      "Two things it's used for: looking for the cause when something is wrong, and calling someone when nobody is looking.",
      "The open source version is free, and you run it yourself. **Grafana Cloud** is the same thing run for you.",
    ],
    compare: {
      heads: ["Prometheus", "Grafana"],
      rows: [
        ["Its job", "Collects and stores numbers", "Shows data and sends alerts"],
        ["Where the data is", "On its own disk", "In the systems it asks"],
        ["Kinds of data", "Metrics only", "Metrics, logs, traces, tables"],
        ["If it's down", "Numbers from that time are missing", "You can't look, but no numbers are lost"],
      ],
    },
    mixup: "**\"Grafana says the CPU is at 90%.\"** Grafana only repeats what a data source told it. If a number looks wrong, check the query first, then the system behind it. Grafana itself is rarely the cause.",
  },
  "key-parts": {
    points: [
      "A **data source** is a system that Grafana may ask, such as Prometheus.",
      "A **panel** is one graph, number or table. It has its own query.",
      "A **dashboard** is a page with several panels and one time range for all of them.",
      "**Folders** hold dashboards, and decide who may see or change them.",
    ],
    diagram: sketch((s) => {
      s.box("maya", "Maya", "Browser", "user");
      s.box("dash", "Dashboard: Shop", "Last 1 hour", "dashboard", { panels: "2" });
      s.box("p1", "Panel: orders", "Line graph", "trending", { shows: "—" }).box("p2", "Panel: errors", "Log lines", "doc", { shows: "—" });
      s.box("prom", "Prometheus", "Data source", "gauge").box("loki", "Loki", "Data source", "folder");
      s.line("maya", "dash").line("dash", "p1").line("dash", "p2").line("p1", "prom").line("p2", "loki");
      s.show("Maya opens the dashboard", "The dashboard itself has no data. It gives its time range to every panel.", { send: [["maya", "dash", "open"], ["dash", "p1", "last 1 hour"], ["dash", "p2", "last 1 hour"]] });
      s.prop("p1", "shows", "40 orders / min", "success").prop("p2", "shows", "3 log lines", "success");
      s.show("Each panel asks for itself", "The two panels have different queries for different systems, and both draw their own answer.", { send: [["p1", "prom", "orders?"], ["p2", "loki", "error lines?"], ["prom", "p1", "numbers", "success"], ["loki", "p2", "log lines", "success"]] });
      s.patchInfra("loki", { status: "down" }).prop("p2", "shows", "an error", "danger");
      s.show("One system is down", "Only its panel shows an error. The other one works as before.", { send: [["p1", "prom", "orders?"], ["p2", "loki", "error lines?", "danger"], ["prom", "p1", "numbers", "success"]] });
    }),
    ask: { q: "A dashboard with 40 panels opens very slowly. Why, and what can you do?", a: "Every panel sends at least one query, and again at each refresh. If ten people have it open, that's hundreds of queries. Keep the most important panels at the top, and put the others in closed rows, which ask only when you open them. Don't refresh every 5 seconds when the numbers only change every 15." },
  },
  install: {
    points: [
      "With Docker it's one line. Grafana listens on port **3000**.",
      "The first login is `admin` with the password `admin`. Grafana asks you to choose a new one: do it.",
      "The volume keeps your dashboards and users. Without it, they're gone when you delete the container.",
      "Run it in the same Docker network as Prometheus, so they can find each other by name.",
    ],
    code: { lang: "shell", text: `docker network create monitoring     # skip this if you already have it
docker run -d --name grafana --network monitoring -p 3000:3000 \\
  -v grafana-data:/var/lib/grafana grafana/grafana

# then open http://localhost:3000

# or without Docker, on a Mac:
brew install grafana && brew services start grafana` },
    mixup: "**`grafana/grafana` or `grafana/grafana-enterprise`?** Both are free to use. The second one has extra features that need a license. To learn, or for a small team, the first is all you need. Older guides also name `grafana/grafana-oss`: that was the open source version too, but use `grafana/grafana` now.",
  },
  "ui-tour": {
    points: [
      "**Dashboards** holds the saved pages. **Explore** is for trying one query without saving anything.",
      "**Drilldown** lets you click through metrics and logs without writing a query.",
      "**Alerting** has the rules and who gets the messages. **Connections** has the data sources. **Administration** has users and settings.",
      "At the top right you choose the **time range** and how often the page refreshes. Drag over a part of a graph to zoom in on that time.",
    ],
    mixup: "**\"The graph is empty, it must be broken!\"** Look at the time range first. Someone may have sent you a link with a fixed time from last week, or you're looking at the last 5 minutes of a job that runs once a night.",
    ask: { q: "Something is wrong right now. Do you use a dashboard or Explore?", a: "Start with the dashboard: it shows which part is unhealthy and since when. Then open Explore from that panel's menu. There you can change the query freely, split the screen, and put the log lines next to the graph for the same time. Nothing you do in Explore changes the dashboard for the others. To use Explore, you need at least the Editor role." },
  },
  "users-teams": {
    points: [
      "Everyone has one **role** for the whole organization: Viewer, Editor or Admin. Start with Viewer.",
      "A **team** is a group of users. Give rights to the team, not to each person: when someone changes jobs, you only change the team.",
      "Rights on a **folder** count for all dashboards in it. That's the easiest way to give each team its own place.",
      "You find both under **Administration > Users and access**.",
    ],
    compare: {
      heads: ["Viewer", "Editor", "Admin"],
      rows: [
        ["Look at dashboards", "Yes", "Yes", "Yes"],
        ["Change dashboards and folders", "No", "Yes", "Yes"],
        ["Use Explore", "No", "Yes", "Yes"],
        ["Change data sources, users, teams", "No", "No", "Yes"],
      ],
    },
    mixup: "**\"Viewers only see what's on their dashboards.\"** Not quite. A Viewer can also send their own queries to the data sources, without the normal screens. If a database holds secrets, don't rely on a hidden dashboard: give Grafana a database user that can't read them.",
    ask: { q: "A person is in two teams. One may only view a folder, the other may edit it. What can they do?", a: "They can edit. Grafana adds up all the rights a person has and uses the strongest one. So you can't take a right away by adding someone to a weaker team. To limit access, start with a low role and add rights only where they're needed." },
  },
  "data-sources": {
    points: [
      "A data source is an address, a login and a type. The type tells Grafana which query language to use.",
      "The **Grafana server** asks the data source, not your browser. So the password stays on the server, and the database doesn't have to be reachable from your laptop.",
      "Grafana comes with the common types. Others are **plugins** that you add.",
      "You can click a data source together, or write it in a file that Grafana reads when it starts. The file way is called **provisioning**.",
    ],
    diagram: sketch((s) => {
      s.box("maya", "Maya", "Browser", "user", { "knows password": "no" });
      s.box("graf", "Grafana", "Server", "dashboard", { "data source": "shop-db", "stores numbers": "no" });
      s.box("db", "PostgreSQL", "Private network", "database", { orders: "last 2 years" });
      s.line("maya", "graf").line("graf", "db");
      s.show("The question goes through Grafana", "Maya's browser only talks to Grafana. Grafana adds the password and asks the database.", { send: [["maya", "graf", "orders this week?"], ["graf", "db", "SQL + password"], ["db", "graf", "7 rows", "success"], ["graf", "maya", "a graph", "success"]] });
      s.prop("db", "orders", "last 30 days", "warning");
      s.show("Someone deletes the old orders", "Now a graph of last year is empty. Grafana never had a copy of the data.", { send: [["maya", "graf", "orders last year?"], ["graf", "db", "SQL + password"], ["db", "graf", "0 rows", "warning"], ["graf", "maya", "no data", "warning"]] });
    }),
    mixup: "**\"Why can't I change this data source?\"** It comes from a file. By default, Grafana locks such data sources on the screen, because the file would win anyway. Change the file and restart Grafana. That's on purpose: everyone can see in Git who changed what.",
    ask: { q: "Should you click data sources together or write them in a file?", a: "Click while you learn. For a Grafana that others depend on, use files or Terraform. If the server is lost, you get the same setup back in minutes, and the test and live systems stay alike. Keep passwords out of the file: write `$DB_PASSWORD`, and Grafana takes the value from the environment." },
  },
  "connect-prometheus": {
    points: [
      "Go to **Connections > Add new connection**, search for Prometheus, and choose **Add new data source**.",
      "Enter the address of the Prometheus server and click **Save & test**. No password is needed if yours has none.",
      "Set **Scrape interval** to what your Prometheus really uses. Grafana assumes 15 s and works out its query windows from it.",
      "Or put the same settings in a file, as below. The folder is `/etc/grafana/provisioning/datasources`.",
    ],
    code: { lang: "yaml", text: `# /etc/grafana/provisioning/datasources/prometheus.yaml
apiVersion: 1
datasources:
  - name: Prometheus
    type: prometheus
    access: proxy                  # the Grafana server asks
    url: http://prometheus:9090
    isDefault: true
    jsonData:
      timeInterval: 15s            # your scrape interval` },
    diagram: sketch((s) => {
      s.box("me", "Your browser", "On your laptop", "user");
      s.box("graf", "Grafana", "Container", "dashboard", { "asks": "localhost:9090" });
      s.box("prom", "Prometheus", "Container: prometheus", "gauge", { port: "9090" });
      s.line("me", "graf").line("me", "prom").line("graf", "prom");
      s.show("In your browser, localhost works", "You open `localhost:9090` and see Prometheus. So you give Grafana the same address.", { send: [["me", "prom", "localhost:9090"], ["prom", "me", "the page", "success"]] });
      s.prop("graf", "result", "connection refused", "danger");
      s.show("For Grafana it doesn't", "In a container, `localhost` means the container itself. Grafana knocks at its own door, and nothing listens there on 9090.", { send: [["me", "graf", "Save & test"], ["graf", "me", "connection refused", "danger"]], lit: ["me", "graf"] });
      s.prop("graf", "asks", "prometheus:9090", "success").prop("graf", "result", "works", "success");
      s.show("Use the container's name", "In the same Docker network, a container is found by its name: `http://prometheus:9090`.", { send: [["me", "graf", "Save & test"], ["graf", "prom", "are you there?"], ["prom", "graf", "yes", "success"], ["graf", "me", "it works", "success"]] });
    }),
    mixup: "**Which `localhost`?** It always means \"the machine that asks\", and here the Grafana server asks, not your browser. If Prometheus runs directly on your laptop and Grafana in Docker Desktop, use `http://host.docker.internal:9090`.",
  },
  "other-sources": {
    points: [
      "**Loki** stores log lines. You ask it with LogQL, which looks a lot like PromQL.",
      "**Tempo** stores traces: the way of one request through all services, with the time for each part.",
      "**PostgreSQL and MySQL** let you draw business numbers, such as orders per hour, with plain SQL.",
      "Use the same label names everywhere, such as `service`. Then you can jump from a peak in a graph to the log lines of that minute.",
    ],
    compare: {
      heads: ["Asks with", "Answers"],
      rows: [
        ["Prometheus", "PromQL", "How many requests fail?"],
        ["Loki", "LogQL", "What did the error say?"],
        ["Tempo", "TraceQL", "Which service was slow?"],
        ["PostgreSQL", "SQL", "How many orders came from India?"],
      ],
    },
    code: { lang: "sql", text: `-- orders in steps of 5 minutes, for the time range you chose
SELECT
  $__timeGroupAlias(created_at, '5m'),
  count(*) AS orders
FROM orders
WHERE $__timeFilter(created_at)
GROUP BY 1
ORDER BY 1` },
    mixup: "**Loki isn't a second Prometheus.** It stores log lines, not metrics. It can count lines, such as errors per second, but it has to read them for that. For a number you look at all day, make a real metric in your app: it's faster and cheaper.",
    ask: { q: "Why shouldn't Grafana use the main user of your database?", a: "Grafana sends the SQL as it is and doesn't check whether it's safe. With the main user, anyone who can write a query could also delete a table. Create a user that may only read the tables you want to show. For a busy database, ask a read replica, so a heavy dashboard can't slow down the shop." },
  },
  "first-dashboard": {
    points: [
      "Click **Dashboards > New > New dashboard**, then **Add visualization**, and choose **Configure visualization** on the new panel.",
      "Choose the data source, write a query, and click **Refresh** to see the result. Then choose how it's drawn.",
      "Give the panel a title that answers \"what do I see?\" and set the **unit**: \"0.25\" says little, \"250 ms\" is clear.",
      "Save it in a folder. Grafana keeps the last 20 versions, so you can go back.",
    ],
    mixup: "**\"I can't save my change!\"** The dashboard comes from a file (**provisioning**), and Grafana doesn't write back to that file. Even where saving is allowed, the next change of the file overwrites yours. Export the JSON, put it in the file, and send the change through Git.",
    ask: { q: "How do you know that a dashboard is good?", a: "Ask someone from another team to look at it for ten seconds and tell you if the service is healthy. If they can't, there's too much on it, or the titles and colors don't help. A good dashboard answers one question, such as \"does the checkout work?\", and leads to a second page for the details." },
  },
  "query-editor": {
    points: [
      "**Builder** lets you click a query together. **Code** lets you write PromQL. You can switch at any time.",
      "Write `rate(x[$__rate_interval])` instead of `[5m]`. Grafana puts in a window that fits the zoom and always holds at least four readings.",
      "**Legend** sets the name of each line: `{{pod}}` shows only the pod.",
      "**Type**: Range gives a line over time. Instant gives only the newest value, which is right for a table or a single number.",
    ],
    code: { lang: "promql", text: `# requests per second, one line for each status
sum by (status) (
  rate(http_server_requests_seconds_count{job="shop"}[$__rate_interval])
)

# 95% of requests are faster than this (unit: seconds)
histogram_quantile(0.95, sum by (le) (
  rate(http_server_requests_seconds_bucket{job="shop"}[$__rate_interval])
))` },
    mixup: "**Empty graph, but the query is right?** Perhaps Prometheus reads every minute (its default), while Grafana assumes 15 s. Then `$__rate_interval` can be just 1 minute, with one reading in it, and `rate()` needs two. Set the real **Scrape interval** in the data source.",
    ask: { q: "Your query works in Grafana, but on the Prometheus page it gives an error. Why?", a: "Names that start with `$` belong to Grafana. It replaces `$__rate_interval` or `$service` with real values before it sends the query, and Prometheus never sees them. To test by hand, write real values such as `[5m]`. You can see the final query in Grafana too: open the panel's menu and choose Inspect > Query." },
  },
  visualizations: {
    points: [
      "Start with the question, not with the picture. \"How did it change?\" needs a line. \"Is it OK now?\" needs one large number.",
      "**Thresholds** give a value its color: green up to 1%, red above. Use the same colors with the same meaning everywhere.",
      "Don't rely on color alone. Some people can't tell red from green, so add a word or a number.",
      "More than about ten lines in one graph can't be read. Show the top five, or add them up.",
    ],
    compare: {
      heads: ["Good for", "Example"],
      rows: [
        ["Time series", "How something changes", "Requests per second"],
        ["Stat", "One number that matters now", "Errors: 0.2%"],
        ["Gauge", "How close it is to a limit", "Disk 71% full"],
        ["Bar gauge", "Comparing a few things", "Memory of each pod"],
        ["Table", "Many details, sorted", "The 10 slowest addresses"],
        ["Heatmap", "How values are spread over time", "Most take 0.1 s, some 3 s"],
      ],
    },
    mixup: "**\"The average is 0.2 s, so everyone is happy.\"** An average hides the slow ones: 95 people wait 0.1 s and 5 wait 2 s, and the average is still about 0.2 s. Draw the p95 and p99 next to it, or use a heatmap, which shows both groups.",
  },
  "organize-panels": {
    points: [
      "People read from the top left. Put the answer to \"is it OK?\" there, and the details below.",
      "A good first row is the four **golden signals**: traffic, errors, latency (how long it takes) and saturation (how full it is).",
      "Group the rest in **rows**, such as \"Database\" or \"Memory\", and leave them closed. Newer versions also have **tabs**.",
      "Keep the same order on every dashboard. At 3 a.m., nobody wants to search.",
    ],
    compare: {
      heads: ["Question", "A good panel"],
      rows: [
        ["Traffic", "How much work comes in?", "Requests per second, as a line"],
        ["Errors", "How much of it fails?", "Percent, as a large number and a line"],
        ["Latency", "How long do people wait?", "p50, p95 and p99 in one graph"],
        ["Saturation", "What is nearly full?", "Database connections, memory, disk"],
      ],
    },
    mixup: "**More panels don't mean more insight.** A page with 60 graphs takes longer to read, and each one costs a query. For every panel, ask: what would I do if this line went up? If nobody knows, move it to a details page or delete it.",
  },
  variables: {
    points: [
      "A **variable** is a drop-down list at the top of a dashboard. Its value goes into every query where you write its name, such as `$service`.",
      "So one dashboard works for 30 services, instead of 30 copies that slowly become different.",
      "The list can fill itself. A **Query** variable with the type *Label values* asks Prometheus for all values of a label.",
      "The choice is part of the address, so you can send a colleague a link that shows the same service.",
    ],
    code: { lang: "promql", text: `# the variable "service":  type Query, Label values, label "application"
# (older dashboards write it as: label_values(application))

sum by (status) (
  rate(http_server_requests_seconds_count{application=~"$service"}[$__rate_interval])
)` },
    diagram: sketch((s) => {
      s.box("maya", "Maya", "Browser", "user");
      s.box("dash", "Dashboard", "One for all services", "dashboard", { $service: "—", "in the query": "—" });
      s.box("prom", "Prometheus", "Data source", "gauge", { services: "shop, payment, search" });
      s.line("maya", "dash").line("dash", "prom");
      s.prop("dash", "$service", "shop", "accent").prop("dash", "in the query", "=~\"shop\"");
      s.show("The list fills itself", "When the page opens, Grafana asks which services exist. A new service appears without any work.", { send: [["maya", "dash", "open"], ["dash", "prom", "which services?"], ["prom", "dash", "3 names", "success"]] });
      s.prop("dash", "$service", "payment", "accent").prop("dash", "in the query", "=~\"payment\"");
      s.show("Maya chooses payment", "Grafana puts the name into every query and asks again. All panels change together.", { send: [["maya", "dash", "payment"], ["dash", "prom", "numbers of payment?"], ["prom", "dash", "numbers", "success"]] });
      s.prop("dash", "$service", "shop + payment", "accent").prop("dash", "in the query", "=~\"shop|payment\"", "success");
      s.show("Two services at once", "Grafana joins the names with `|`, which means \"or\". This only works with `=~`, not with `=`.", { send: [["maya", "dash", "shop + payment"], ["dash", "prom", "shop or payment?"], ["prom", "dash", "both", "success"]] });
    }),
    mixup: "**One service works, two show nothing?** With several values, `$service` becomes `shop|payment`. `=` then looks for a service with exactly that name. Write `=~\"$service\"`, which reads it as a pattern.",
    ask: { q: "Can you use $service in an alert rule?", a: "No. A variable gets its value from the person who looks at the dashboard, and an alert rule runs on the server when nobody is looking. Write the rule without it and group by the label instead: `sum by (application) (…) > 5`. One rule then watches all services, and each service gets its own alert." },
  },
  alerts: {
    points: [
      "An **alert rule** asks a query again and again, for example every minute. Its **pending period** says how long it must stay bad before the alert fires.",
      "A **contact point** is where messages go: Slack, email, PagerDuty.",
      "A **notification policy** chooses the contact point by labels, and puts alerts of the same kind into one message.",
      "For a small setup, choose the contact point directly in the rule. You need policies when there are several teams.",
    ],
    diagram: sketch((s) => {
      s.box("prom", "Prometheus", "Data source", "gauge", { errors: "0.2%" });
      s.box("rule", "Alert rule", "In Grafana, every minute", "bell", { "fires if": "> 1% for 5 min", state: "Normal" });
      s.box("pol", "Notification policy", "Reads the labels", "signpost", { "severity=page": "to PagerDuty", others: "to Slack" });
      s.box("slack", "Slack", "Contact point", "message").box("pager", "PagerDuty", "Contact point", "phone", { calls: "0" });
      s.line("rule", "prom").line("rule", "pol").line("pol", "slack").line("pol", "pager");
      s.prop("rule", "state", "Normal", "success");
      s.show("Every minute, one question", "0.2% of the requests fail. That's below the limit, so nothing happens.", { send: [["rule", "prom", "errors?"], ["prom", "rule", "0.2%", "success"]] });
      s.prop("prom", "errors", "4%", "danger").prop("rule", "state", "Pending", "warning");
      s.show("Too many errors", "4% is too much. The rule waits five minutes to see if it goes away by itself.", { send: [["rule", "prom", "errors?"], ["prom", "rule", "4%", "danger"]] });
      s.prop("rule", "state", "Firing", "danger").prop("pager", "calls", "1", "warning");
      s.show("Five minutes later, it's still bad", "The alert fires with the label `severity=page`. The policy reads the label and chooses PagerDuty.", { send: [["rule", "pol", "severity=page", "danger"], ["pol", "pager", "call someone", "warning"]] });
    }),
    mixup: "**Grafana alerts and Prometheus alerts are two separate things.** Prometheus rules live in its own files and go to Alertmanager. Grafana rules live in Grafana and use its contact points. Grafana also *shows* the Prometheus ones, so it looks like one list. Choose one main place, or people get everything twice.",
    ask: { q: "The data source doesn't answer. Does the alert stay silent?", a: "No. By default, Grafana sends a separate alert, called `DatasourceError`, or `DatasourceNoData` when the query works but finds nothing. You can change this for each rule. These alerts have other labels than your own rule, so check which policy they match. Otherwise they may land in a channel that nobody reads." },
  },
  "community-dashboards": {
    points: [
      "On `grafana.com/grafana/dashboards` you find thousands of ready dashboards. Each one has a number, its **ID**.",
      "Click **Dashboards > New > Import dashboard**, enter the ID, click **Load**, and choose your data source.",
      "Good ones to start with: **1860** for Linux servers (needs the node exporter) and **4701** for Java apps with Micrometer.",
      "Your copy is yours now. It doesn't follow later changes of the original.",
    ],
    mixup: "**Imported, but every panel says \"No data\"?** The dashboard expects certain metrics and labels. 4701, for example, needs a label `application`, which Spring Boot adds only if you set `management.metrics.tags.application`. Open one panel, look at its query, and compare it with what you really have.",
    ask: { q: "Would you use a dashboard from the internet for your most important service?", a: "As a start, yes, for things that are the same everywhere, such as Linux, Java memory or MySQL. But it can't know what matters in your shop. Take the few panels that you understand, and build your own first page with orders, errors and waiting time. Then save the JSON in Git like any other code." },
  },
};
