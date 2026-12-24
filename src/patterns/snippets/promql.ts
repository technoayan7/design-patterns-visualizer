import type { PatternSnippets } from "../types";

const code = {
  python: `
# One reading a minute, 12:00:30 to 12:04:30, asked at 12:05:00 «raw»
requests = {
    ("pod-1", "200"): [1000, 1240, 1480, 1700, 1960],
    ("pod-2", "200"): [5000, 5340, 5670, 6010, 6344],
    ("pod-2", "500"): [20, 44, 68, 92, 116],
}
buckets = {0.25: [3000, 4440], 0.5: [4500, 6660], 1.0: [5000, 7400]}  # first and last reading

def growth(readings):
    total = 0
    for before, now in zip(readings, readings[1:]):
        total += now if now < before else now - before  # smaller: it restarted at 0 «reset»
    return total

def rate(readings, seconds=240):  # 5 readings a minute apart cover 240 s «window»
    return growth(readings) / seconds  # growth per second «rate»

def increase(readings):  # stretched to the full 300 s of [5m]
    return rate(readings) * 300  # the real one stretches less if readings are missing «stretch»

def irate(readings):  # only the last two «irate»
    return growth(readings[-2:]) / 60

def quantile(q, rates):  # like histogram_quantile, without its special cases
    rank, low, below = q * max(rates.values()), 0, 0
    for edge, count in sorted(rates.items()):
        if count >= rank:  # a straight line inside the box «quantile»
            return low + (edge - low) * (rank - below) / (count - below)
        low, below = edge, count

picked = dict(requests)  # {job="shop"}: every line with that label «select»
total = sum(rate(r) for r in picked.values())  # rate first, then sum «sum»
errors = sum(rate(r) for (_, status), r in picked.items() if status == "500")
print("per second:", total) «answer»
print("in 5 minutes:", sum(increase(r) for r in picked.values()))
print(f"errors: {errors / total:.1%}") «divide»
print("p95:", quantile(0.95, {le: rate(r) for le, r in buckets.items()}), "s")
print("irate pod-1:", round(irate(picked["pod-1", "200"]), 2))
print("pod-1 with a restart:", round(rate([1000, 1240, 1480, 200, 460]), 2))
`,
  go: `
package main

import "fmt"

// One reading a minute, 12:00:30 to 12:04:30, asked at 12:05:00 «raw»
type Line struct{ Pod, Status string; Readings []float64 }

func growth(r []float64) (total float64) {
	for i := 1; i < len(r); i++ {
		total += r[i]
		if r[i] >= r[i-1] { total -= r[i-1] } // smaller means: it restarted at 0 «reset»
	}
	return total
}
func rate(r []float64) float64 { return growth(r) / 240 } // growth per second «rate»
func increase(r []float64) float64 { return rate(r) * 300 } // stretched to the full window «stretch»
func irate(r []float64) float64 { return growth(r[len(r)-2:]) / 60 } // only the last two «irate»

func quantile(q float64, edges, counts []float64) float64 { // without the special cases
	rank, low, below := q*counts[len(counts)-1], 0.0, 0.0
	for i, count := range counts {
		if count >= rank { return low + (edges[i]-low)*(rank-below)/(count-below) } // straight line «quantile»
		low, below = edges[i], count
	}
	return low
}

func main() {
	shop := []Line{ // {job="shop"}: every line with that label «select»
		{"pod-1", "200", []float64{1000, 1240, 1480, 1700, 1960}}, // [5m]: five readings «window»
		{"pod-2", "200", []float64{5000, 5340, 5670, 6010, 6344}},
		{"pod-2", "500", []float64{20, 44, 68, 92, 116}},
	}
	var total, count, errors float64
	for _, line := range shop {
		total += rate(line.Readings) // rate first, then sum «sum»
		count += increase(line.Readings)
		if line.Status == "500" { errors += rate(line.Readings) }
	}
	fmt.Println("per second:", total, "| in 5 minutes:", count) «answer»
	fmt.Printf("errors: %.1f%%\\n", errors/total*100) «divide»
	fmt.Println("p95:", quantile(0.95, []float64{0.25, 0.5, 1}, []float64{6, 9, 10}), "s")
	fmt.Printf("irate pod-1: %.2f\\n", irate(shop[0].Readings))
	fmt.Printf("pod-1 with a restart: %.2f\\n", rate([]float64{1000, 1240, 1480, 200, 460}))
}
`,
  promql: `
# The raw counter. Good for a look, useless on a graph
http_requests_total{job="shop"} «select»

# Requests per second, for the whole shop «answer»
sum(rate(http_requests_total{job="shop"}[5m])) «sum»

# How many requests in the last five minutes, and in the last day
sum(increase(http_requests_total{job="shop"}[5m])) «stretch»
sum(increase(http_requests_total{job="shop"}[1d]))

# Per second, one line for each status
sum by (status) (rate(http_requests_total{job="shop"}[5m])) «rate»

# Share of errors: 0.04 means 4%
sum(rate(http_requests_total{job="shop", status=~"5.."}[5m])) «divide»
  / sum(rate(http_requests_total{job="shop"}[5m]))

# p95: 95 of 100 requests are faster than this, in seconds
histogram_quantile(0.95, «quantile»
  sum by (le) (rate(http_request_duration_seconds_bucket{job="shop"}[5m])))

# The true average, never an average of averages
sum(rate(http_request_duration_seconds_sum{job="shop"}[5m]))
  / sum(rate(http_request_duration_seconds_count{job="shop"}[5m]))

# Short peaks: only the last two readings
irate(http_requests_total{job="shop"}[5m]) «irate»

# How often did the counter start again at 0 in the last hour?
resets(http_requests_total{job="shop"}[1h]) «reset»

# The five busiest pods
topk(5, sum by (pod) (rate(http_requests_total{job="shop"}[5m])))

# More or less traffic than a week ago? 1 means the same
sum(rate(http_requests_total{job="shop"}[5m]))
  / sum(rate(http_requests_total{job="shop"}[5m] offset 1w))
`,
};

const anti = {
  python: `
pod1 = [1240, 1480, 200]  # pod-1 restarts before the last reading
pod2 = [5340, 5670, 6010]
total = [a + b for a, b in zip(pod1, pod2)]
print("on the graph:", total[:2], "going up. Busy or quiet?") «raw»
print("on the graph:", total[1:], "a disaster? No, a restart") «drop»


def per_second(before, now):  # a smaller number means a restart at 0
    return (now if now < before else now - before) / 60


wrong = per_second(total[1], total[2])  # added first «sumfirst»
right = per_second(pod1[1], pod1[2]) + per_second(pod2[1], pod2[2])
print("sum, then rate:", wrong, "| rate, then sum:", right)

pods = [(990, 0.1), (10, 2.1)]  # (requests, average seconds)
middle = sum(avg for _, avg in pods) / len(pods)  # both pods count the same «average»
true = sum(n * avg for n, avg in pods) / sum(n for n, _ in pods)
print(f"average of averages: {middle:.2f} s | true average: {true:.2f} s")
`,
  go: `
package main

import "fmt"

func perSecond(before, now float64) float64 { // a smaller number means a restart at 0
	if now < before {
		return now / 60
	}
	return (now - before) / 60
}

func main() {
	pod1 := []float64{1240, 1480, 200} // pod-1 restarts before the last reading
	pod2 := []float64{5340, 5670, 6010}
	var total []float64
	for i := range pod1 {
		total = append(total, pod1[i]+pod2[i])
	}
	fmt.Println("on the graph:", total[:2], "going up. Busy or quiet?") «raw»
	fmt.Println("on the graph:", total[1:], "a disaster? No, a restart") «drop»

	wrong := perSecond(total[1], total[2]) // added first «sumfirst»
	right := perSecond(pod1[1], pod1[2]) + perSecond(pod2[1], pod2[2])
	fmt.Println("sum, then rate:", wrong, "| rate, then sum:", right)

	middle := (0.1 + 2.1) / 2 // both pods count the same «average»
	correct := (990*0.1 + 10*2.1) / 1000
	fmt.Printf("average of averages: %.2f s | true average: %.2f s\\n", middle, correct)
}
`,
};

export default { code, anti } satisfies PatternSnippets;
