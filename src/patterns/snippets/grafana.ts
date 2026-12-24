import type { PatternSnippets } from "../types";

const code = {
  python: `
from string import Template

# three systems know the answers, Grafana only asks «sources»
numbers = {"checkout": {"19:04": 0.002, "19:05": 0.12}, "payment": {"19:04": 0.001, "19:05": 0.001}}
logs = [{"service": "checkout", "at": "19:05", "msg": "discount code is empty", "trace": "t-90f"},
        {"service": "payment", "at": "19:05", "msg": "paid", "trace": "t-91a"}]
traces = {"t-90f": ["checkout", "apply discount (failed)"]}

dashboard = ["traffic", "errors", "p95", "cpu"]  # four dials, saved as a file «board»
query = Template('errors{service="$service"}')
print("panel asks:", query.substitute(service="checkout"))  # one dashboard for all «variable»

def alert(minutes, wait=5):  # one value per minute, None means no answer «rule»
    state, bad, messages = "Normal", 0, []
    for errors in minutes:
        bad = bad + 1 if errors is None or errors > 0.01 else 0
        if bad == 0:
            if state != "Normal": messages.append("resolved") «fixed»
            state = "Normal"  # a short peak ends here and nobody is called «spike»
        elif bad > wait and state == "Normal":
            state = "No Data" if errors is None else "Firing"  # silence counts too «nodata»
            messages.append(state) «fire»
        # in between it's only "Pending": bad, but not for long enough «pending»
    return messages

ok, high = 0.002, 0.12
print("a real problem:", alert([ok] + [high] * 8 + [ok]))
print("a short peak:  ", alert([ok, high, ok, ok]))
print("no wait:       ", alert([ok, high, ok, high, ok], wait=0)) «noisy»
print("no numbers:    ", alert([ok] + [None] * 8))

since = next(t for t, errors in numbers["checkout"].items() if errors > 0.01)
print("graph: errors since", since) «look»
line = next(l for l in logs if l["service"] == "checkout" and l["at"] == since)
print("log:  ", line["msg"]) «logs»
print("trace:", line["trace"], traces[line["trace"]]) «trace»
`,
  go: `
package main

import ("fmt"; "strings")

type LogLine struct{ Service, At, Msg, Trace string }

// three systems know the answers, Grafana only asks «sources»
var numbers = map[string]float64{"19:04": 0.002, "19:05": 0.12}
var logs = []LogLine{{"payment", "19:05", "paid", "t-91a"}, {"checkout", "19:05", "discount code is empty", "t-90f"}}
var traces = map[string]string{"t-90f": "checkout > apply discount (failed)"}
var dashboard = []string{"traffic", "errors", "p95", "cpu"} // four dials, saved as a file «board»

func alert(minutes []float64, wait int) (messages []string) { // one value a minute, -1: no answer «rule»
	state, bad := "Normal", 0 // in between it's "Pending": bad, but not long enough «pending»
	for _, errors := range minutes {
		if errors >= 0 && errors <= 0.01 {
			if state != "Normal" { messages = append(messages, "resolved") } «fixed»
			state, bad = "Normal", 0 // a short peak ends here, nobody is called «spike»
			continue
		}
		bad++
		if bad <= wait || state != "Normal" { continue }
		state = "Firing"
		if errors < 0 { state = "No Data" } // silence counts too «nodata»
		messages = append(messages, state) «fire»
	}
	return messages
}

func main() {
	fmt.Println(strings.ReplaceAll("errors{service='$service'}", "$service", "checkout")) «variable»
	ok, high, none := 0.002, 0.12, -1.0
	fmt.Println("a real problem:", alert([]float64{ok, high, high, high, high, high, high, ok}, 5))
	fmt.Println("a short peak:", alert([]float64{ok, high, ok, ok}, 5))
	fmt.Println("no wait:", alert([]float64{ok, high, ok, high, ok}, 0)) «noisy»
	fmt.Println("no numbers:", alert([]float64{ok, none, none, none, none, none, none}, 5))
	if numbers["19:05"] > 0.01 { fmt.Println("graph: errors since 19:05") } «look»
	for _, l := range logs {
		if l.Service != "checkout" || l.At != "19:05" { continue }
		fmt.Println("log:", l.Msg) «logs»
		fmt.Println("trace:", l.Trace, traces[l.Trace]) «trace»
	}
}
`,
  yaml: `
# provisioning/alerting/checkout.yaml: one alert as a file
apiVersion: 1
groups:
  - orgId: 1
    name: checkout
    folder: Shop
    interval: 1m # how often it's checked «rule»
    rules:
      - uid: checkout-errors
        title: Checkout has errors
        condition: B
        data:
          - refId: A # the question
            relativeTimeRange: { from: 600, to: 0 }
            datasourceUid: prometheus «sources»
            model:
              refId: A
              instant: true
              expr: |
                (sum(rate(http_requests_total{service="checkout",status=~"5.."}[5m])) or vector(0))
                  / sum(rate(http_requests_total{service="checkout"}[5m]))
          - refId: B # the limit: more than 1%
            datasourceUid: __expr__
            model:
              refId: B
              type: threshold
              expression: A
              conditions: [{ evaluator: { type: gt, params: [0.01] } }]
        for: 5m # a short peak wakes nobody «pending»
        noDataState: NoData # no answer sends its own alert «nodata»
        execErrState: Error
        labels: { severity: page }
        annotations: «fire»
          summary: "Checkout: more than 1% of the requests fail"
          runbook_url: "https://wiki.example.com/checkout-errors"
---
# provisioning/dashboards/shop.yaml: load dashboards from files in git «board»
apiVersion: 1
providers: [{ name: shop, folder: Shop, type: file, options: { path: /var/lib/grafana/dashboards } }]
`,
  promql: `
# $service is the list at the top of the dashboard «variable»
# $__rate_interval is a window that Grafana picks, always long enough

# 1. Traffic: requests per second «board»
sum(rate(http_requests_total{service="$service"}[$__rate_interval]))

# 2. Errors: the share that fails «look»
sum(rate(http_requests_total{service="$service", status=~"5.."}[$__rate_interval]))
  / sum(rate(http_requests_total{service="$service"}[$__rate_interval]))

# 3. Speed: 95 of 100 requests are faster than this
histogram_quantile(0.95,
  sum by (le) (rate(http_request_duration_seconds_bucket{service="$service"}[$__rate_interval])))

# 4. How full: CPU used, compared with the limit of each pod
sum by (pod) (rate(container_cpu_usage_seconds_total{pod=~"$service-.*", container!=""}[$__rate_interval]))
  / sum by (pod) (kube_pod_container_resource_limits{pod=~"$service-.*", resource="cpu"})

# The list for $service (a variable of the type "Query")
label_values(http_requests_total, service)

# A line on every graph when a pod restarts
changes(kube_pod_container_status_restarts_total{pod=~"$service-.*"}[$__rate_interval]) > 0

# In a Loki panel (LogQL): error lines of the same service «logs»
# {service="$service"} | json | level="error"

# In a Tempo panel (TraceQL): failed requests «trace»
# { resource.service.name = "$service" && status = error }
`,
};

const anti = {
  python: `
graphs = [f"graph {n}" for n in range(1, 41)]  # which of them matters? «graphs»
rules = ["CPU", "disk", "restart", "queue"] * 50  # a rule for every cause «rules»

muted = False
phone = []


def ring(text):
    if not muted:
        phone.append(text)


for n in range(1, 61):  # one night, 60 rings «ring»
    ring(rules[n])
print(f"{len(graphs)} graphs, {len(rules)} rules, {len(phone)} rings, 0 needed an action")

muted = True  # who wouldn't?
ring("checkout fails for 12% of the users") «lost»
print("saw the real alert:", "checkout fails for 12% of the users" in phone)
print("found after 3 hours, by the users")
`,
  go: `
package main

import ("fmt"; "slices")

var phone []string
var muted bool

func ring(text string) {
	if !muted {
		phone = append(phone, text)
	}
}

func main() {
	graphs := 40 // which of them matters? «graphs»
	rules := slices.Repeat([]string{"CPU", "disk", "restart", "queue"}, 50) // one for every cause «rules»
	for n := 1; n <= 60; n++ { // one night, 60 rings «ring»
		ring(rules[n])
	}
	fmt.Printf("%d graphs, %d rules, %d rings, 0 needed an action\\n", graphs, len(rules), len(phone))

	muted = true // who wouldn't?
	ring("checkout fails for 12% of the users") «lost»
	fmt.Println("saw the real alert:", slices.Contains(phone, "checkout fails for 12% of the users"))
	fmt.Println("found after 3 hours, by the users")
}
`,
};

export default { code, anti } satisfies PatternSnippets;
