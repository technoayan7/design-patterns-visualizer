import type { PatternSnippets } from "../types";

const code = {
  python: `
class App:
    def __init__(self, pod):
        self.pod, self.alive = pod, True
        self.requests = {"200": 0, "500": 0}  # counter: only grows «meter»
        self.queue = 3  # gauge: goes up and down «kinds»

    def metrics(self):  # the /metrics page: plain text
        lines = [f'http_requests_total{{status="{s}"}} {n}' for s, n in self.requests.items()]
        return "\\n".join(lines + [f"queue_length {self.queue}"])

shop1, shop2 = App("shop-1"), App("shop-2")
series = {}  # name + labels -> list of (time, value)

def write(name, pod, now, value):
    key = name.replace("}", f',pod="{pod}"}}') if "}" in name else f'{name}{{pod="{pod}"}}'
    series.setdefault(key, []).append((now, value)) «store»

def discover():  # Kubernetes knows what runs right now «discover»
    return [shop1, shop2]

def scrape(now):
    for app in discover():  # visit everyone and copy the page «scrape»
        write("up", app.pod, now, int(app.alive))  # no answer is also an answer «dead»
        for line in app.metrics().splitlines() if app.alive else []:
            name, value = line.rsplit(" ", 1)
            write(name, app.pod, now, int(value))

shop1.requests["200"], shop2.requests["200"] = 1027, 980
scrape(0)
shop1.requests["200"] = 1087
scrape(15)  # two readings tell the speed «again»
key = 'http_requests_total{status="200",pod="shop-1"}'
print(key, series[key], "->", (1087 - 1027) / 15, "per second")
shop1.requests["200"] = 12  # a restart: smaller than before, so it began at 0 «restart»
shop2.alive = False
scrape(30)
print(key, series[key])
alerts = [k for k, points in series.items() if k.startswith("up") and points[-1][1] == 0] «rule»
print(f"1 message to the shop team: {alerts}")  # grouped, not one each «alert»
print("series now:", len(series), "| with a user_id label:", len(series) + 1_000_000) «labels»
`,
  go: `
package main

import ("fmt"; "strconv"; "strings")

type App struct {
	Pod string; Alive bool
	OK    int // counter: only grows «meter»
	Queue int // gauge: goes up and down «kinds»
}

func (a App) Metrics() string { // the /metrics page: plain text
	return fmt.Sprintf("http_requests_total{status=\\"200\\"} %d\\nqueue_length{} %d", a.OK, a.Queue)
}

var shop1, shop2 = &App{"shop-1", true, 1027, 3}, &App{"shop-2", true, 980, 1}
var series = map[string][]int{} // name + labels -> values

func write(name, pod string, value int) {
	key := strings.TrimSuffix(name, "}") + " pod=" + pod + "}"
	series[key] = append(series[key], value) «store»
}
func discover() []*App { return []*App{shop1, shop2} } // Kubernetes knows what runs «discover»
func scrape() {
	for _, app := range discover() { // visit everyone and copy the page «scrape»
		if !app.Alive { write("up{", app.Pod, 0); continue } // no answer is also an answer «dead»
		write("up{", app.Pod, 1)
		for _, line := range strings.Split(app.Metrics(), "\\n") {
			name, text, _ := strings.Cut(line, " ")
			value, _ := strconv.Atoi(text)
			write(name, app.Pod, value)
		}
	}
}
func main() {
	key := "http_requests_total{status=\\"200\\" pod=shop-1}"
	scrape(); shop1.OK = 1087
	scrape() // two readings tell the speed «again»
	fmt.Println(key, series[key], "->", (1087-1027)/15, "per second")
	shop1.OK = 12 // a restart: smaller than before, so it began at 0 «restart»
	shop2.Alive = false
	scrape(); fmt.Println(key, series[key])
	firing := series["up{ pod=shop-2}"][2] == 0 // the last reading «rule»
	fmt.Println("1 message to the shop team, shop-2 is down:", firing) // grouped «alert»
	fmt.Println("series:", len(series), "| with a user_id label:", len(series)+1_000_000) «labels»
}
`,
  yaml: `
# prometheus.yml
global:
  scrape_interval: 15s # the default is 1m «again»
  evaluation_interval: 15s # how often the rules run
scrape_configs:
  - job_name: shop
    kubernetes_sd_configs: # ask Kubernetes for the list «discover»
      - role: pod
    relabel_configs:
      - source_labels: [__meta_kubernetes_pod_container_port_name]
        action: keep # only pods that have a port named "metrics" «scrape»
        regex: metrics
      - source_labels: [__meta_kubernetes_pod_name]
        target_label: pod «store»
rule_files: [rules/*.yml]
alerting:
  alertmanagers:
    - static_configs: [{ targets: ["alertmanager:9093"] }]
---
# rules/shop.yml
groups:
  - name: shop
    rules:
      - alert: TargetDown
        expr: up == 0 «dead»
        for: 1m
        annotations: { summary: "{{ $labels.pod }} doesn't answer" }
      - alert: ManyErrors
        expr: |
          sum by (job) (rate(http_requests_total{status=~"5.."}[5m]))
            / sum by (job) (rate(http_requests_total[5m])) > 0.05
        for: 5m «rule»
---
# alertmanager.yml
route:
  receiver: shop-team
  group_by: [alertname, job] # one message for alerts that belong together «alert»
receivers:
  - name: shop-team
    webhook_configs: [{ url: "https://oncall.example.com/hook" }]
`,
  shell: `
# Read a meter yourself: it's only text
curl -s http://shop-1:8080/metrics «scrape»
# HELP http_requests_total Requests since the app started.
# TYPE http_requests_total counter
# http_requests_total{method="GET",status="200"} 1027 «meter»
# http_requests_total{method="GET",status="500"} 3
# HELP queue_length Orders that wait right now.
# TYPE queue_length gauge
# queue_length 3 «kinds»
# HELP http_request_duration_seconds How long requests take.
# TYPE http_request_duration_seconds histogram
# http_request_duration_seconds_bucket{le="0.1"} 804
# http_request_duration_seconds_bucket{le="0.5"} 1011
# http_request_duration_seconds_bucket{le="+Inf"} 1030
# http_request_duration_seconds_sum 97.4
# http_request_duration_seconds_count 1030

# Check the files before you use them
promtool check config prometheus.yml
promtool check rules rules/shop.yml «rule»

# Ask a question from the command line: who doesn't answer?
promtool query instant http://localhost:9090 'up == 0' «dead»

# Which metric has the most series?
promtool query instant http://localhost:9090 \\
  'topk(5, count by (__name__) ({__name__=~".+"}))' «labels»
`,
};

const anti = {
  python: `
class Server:
    def __init__(self):
        self.disk = 61  # it knows its number, but nobody asks «blind»

    def save_order(self):
        if self.disk >= 100:
            raise OSError("no space left on device") «full»


server = Server()
for day in range(1, 20):
    server.disk += 3  # a little more every day «slow»
    try:
        server.save_order()
    except OSError as problem:
        print(f"day {day}: {problem}")
        print("found 2 hours later, by an angry shopper") «users»
        break
print("old numbers to look at: none")
`,
  go: `
package main

import "fmt"

type Server struct{ Disk int } // it knows its number, but nobody asks «blind»

func (s Server) SaveOrder() error {
	if s.Disk >= 100 {
		return fmt.Errorf("no space left on device") «full»
	}
	return nil
}

func main() {
	server := Server{Disk: 61}
	for day := 1; day < 20; day++ {
		server.Disk += 3 // a little more every day «slow»
		if problem := server.SaveOrder(); problem != nil {
			fmt.Printf("day %d: %v\\n", day, problem)
			fmt.Println("found 2 hours later, by an angry shopper") «users»
			break
		}
	}
	fmt.Println("old numbers to look at: none")
}
`,
};

export default { code, anti } satisfies PatternSnippets;
