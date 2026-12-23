import type { PatternSnippets } from "../types";

const code = {
  python: `
import json

metrics, traces, logs = [], {}, []  # numbers, request paths, lines of text «signals»

def checkout(trace_id, bad_version=False):
    spans = {"shop": 20, "payment": 60, "stock": 15}  # ms spent at each stop
    if bad_version:
        spans["stock"] = 2900  # the new version asks for something without an index «fault»
        logs.append(json.dumps({"trace": trace_id, "service": "stock", "msg": "slow query: no index"}))
    total = sum(spans.values())
    metrics.append(total)  # all signals belong to the same request «emit»
    if total > 1000 or len(traces) % 100 == 0:  # keep all bad traces and a few good ones «sample»
        traces[trace_id] = spans

def p95(times):  # 95 of 100 requests are faster than this «metric»
    return sorted(times)[int(len(times) * 0.95)]

def should_wake_someone(times):  # what users feel, not how busy a CPU is «alert»
    return p95(times) > 1000

def noisy_alert(cpu):  # rings all night, and nobody has to act «noisy»
    return cpu > 80

for i in range(100):
    checkout(f"t-{i}")
print("19:00 p95:", p95(metrics), "ms, alert:", should_wake_someone(metrics))

metrics.clear()
for i in range(100, 200):
    checkout(f"t-{i}", bad_version=i % 10 == 0)
print("19:05 p95:", p95(metrics), "ms, alert:", should_wake_someone(metrics)) «what»

slow = max(traces, key=lambda t: sum(traces[t].values()))
print("where:", slow, traces[slow])  # one stop took almost all of the time «trace»
print("why:", [json.loads(l)["msg"] for l in logs if json.loads(l)["trace"] == slow]) «logs»

metrics.clear()
for i in range(200, 300):
    checkout(f"t-{i}")  # back to the old version «fix»
print("19:16 p95:", p95(metrics), "ms, alert:", should_wake_someone(metrics))
`,
  go: `
package main

import ("fmt"; "slices")

type Spans struct{ Shop, Payment, Stock int } // ms spent at each stop

func (s Spans) Total() int { return s.Shop + s.Payment + s.Stock }

type LogLine struct{ Trace, Service, Msg string }

var metrics []int // numbers, request paths, lines of text «signals»
var traces = map[string]Spans{}
var logs []LogLine

func checkout(trace string, badVersion bool) {
	spans := Spans{20, 60, 15}
	if badVersion {
		spans.Stock = 2900 // the new version asks for something without an index «fault»
		logs = append(logs, LogLine{trace, "stock", "slow query: no index"})
	}
	metrics = append(metrics, spans.Total()) // all signals belong to the same request «emit»
	if spans.Total() > 1000 || len(traces)%100 == 0 { traces[trace] = spans } // all bad, few good «sample»
}

func p95() int { return slices.Sorted(slices.Values(metrics))[len(metrics)*95/100] } // 95 of 100 are faster «metric»
func shouldWakeSomeone() bool { return p95() > 1000 } // what users feel, not a busy CPU «alert»
func noisyAlert(cpu int) bool { return cpu > 80 }     // rings all night for nothing «noisy»

func minute(clock string, from int, bad bool) {
	metrics = nil
	for i := from; i < from+100; i++ { checkout(fmt.Sprint("t-", i), bad && i%10 == 0) }
	fmt.Println(clock, "p95:", p95(), "ms, alert:", shouldWakeSomeone()) «what»
}

func main() {
	minute("19:00", 0, false)
	minute("19:05", 100, true)
	for _, line := range logs[:1] {
		fmt.Printf("where: %s %+v\\n", line.Trace, traces[line.Trace]) // one stop took the time «trace»
		fmt.Println("why:", line.Service, line.Msg) // found by trace id «logs»
	}
	minute("19:16", 200, false) // back to the old version «fix»
}
`,
  yaml: `
# Prometheus: one alert about what users feel «alert»
groups:
  - name: checkout
    rules:
      - alert: CheckoutIsSlow
        # the slowest 5% take more than 1 second «metric»
        expr: |
          histogram_quantile(0.95,
            sum by (le) (rate(checkout_seconds_bucket[5m]))) > 1
        for: 5m # a short spike wakes nobody
        labels:
          severity: page
        annotations:
          summary: "Checkout is slow for shoppers"
          runbook: "https://wiki.example.com/checkout-slow"
---
# OpenTelemetry Collector: which traces to keep «sample»
processors:
  tail_sampling:
    policies:
      - { name: failed, type: status_code, status_code: { status_codes: [ERROR] } }
      - { name: slow, type: latency, latency: { threshold_ms: 1000 } }
      - { name: some-good-ones, type: probabilistic, probabilistic: { sampling_percentage: 1 } }
`,
};

const anti = {
  python: `
import random

random.seed(4)
SERVERS = 12
files = {n: [] for n in range(SERVERS)}  # a log file on each server, and no graphs «blind»


def checkout(order):
    ms = 3000 if order % 10 == 0 else 95
    if ms > 1000:
        files[random.randrange(SERVERS)].append("error happened")  # which order? which service? «grep»


for order in range(1, 201):
    checkout(order)

print("the first hint is an angry post, 55 minutes later") «users»
for n, lines in files.items():
    print(f"server {n}: {lines[:2]}")
print("cause: unknown. Restart everything and hope.") «hope»
`,
  go: `
package main

import "fmt"

const servers = 12

var files [servers][]string // a log file on each server, and no graphs «blind»

func checkout(order int) {
	ms := 95
	if order%10 == 0 {
		ms = 3000
	}
	if ms > 1000 {
		n := order / 10 % servers
		files[n] = append(files[n], "error happened") // which order? which service? «grep»
	}
}

func main() {
	for order := 1; order <= 200; order++ {
		checkout(order)
	}
	fmt.Println("the first hint is an angry post, 55 minutes later") «users»
	for n, lines := range files {
		fmt.Println("server", n, lines)
	}
	fmt.Println("cause: unknown. Restart everything and hope.") «hope»
}
`,
};

export default { code, anti } satisfies PatternSnippets;
