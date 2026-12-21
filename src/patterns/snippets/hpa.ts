import type { PatternSnippets } from "../types";

const code = {
  python: `
import math

TARGET, MIN_PODS, MAX_PODS = 70, 2, 5  # CPU % of each pod's request «target»
WINDOW = 4  # checks to wait before scaling in (stabilisation) «window»

def desired(replicas, cpu, has_requests):
    if not has_requests:
        return replicas  # no CPU request: utilisation is <unknown> «requests»
    want = math.ceil(replicas * cpu / TARGET)  # the HPA formula «formula»
    return max(MIN_PODS, min(MAX_PODS, want))  # clamp to min/max replicas «max»

def run(traffic, has_requests=True):
    replicas, recent = 2, []
    for t, load in enumerate(traffic):  # one check every 15 s «check»
        cpu = round(load / replicas)  # the load is shared by the pods «settle»
        recent = (recent + [desired(replicas, cpu, has_requests)])[-WINDOW:]
        new = max(recent)  # scale out at once, in only after the window «scalein»
        print(f"  {t * 15:>3}s  cpu {cpu:>3}%  replicas {replicas} -> {new}")
        replicas = new «scale»

print("a sale starts, then ends:")
run([110, 330, 330, 110, 110, 110, 110]) «spike»
print("traffic past maxReplicas:")
run([110, 330, 660])
print("pods without CPU requests:")
run([110, 330, 330], has_requests=False)
`,
  go: `
package main

import (
	"fmt"
	"math"
	"slices"
)

const target, minPods, maxPods = 70.0, 2, 5 // CPU % of each pod's request «target»
const window = 4                            // checks to wait before scaling in «window»

func desired(replicas int, cpu float64, hasRequests bool) int {
	if !hasRequests {
		return replicas // no CPU request: utilisation is <unknown> «requests»
	}
	want := int(math.Ceil(float64(replicas) * cpu / target)) // the HPA formula «formula»
	return max(minPods, min(maxPods, want))                  // clamp to min/max replicas «max»
}

func run(traffic []float64, hasRequests bool) {
	replicas, recent := 2, []int{}
	for t, load := range traffic { // one check every 15 s «check»
		cpu := math.Round(load / float64(replicas)) // the load is shared by the pods «settle»
		recent = append(recent, desired(replicas, cpu, hasRequests))
		if len(recent) > window {
			recent = recent[1:]
		}
		next := slices.Max(recent) // scale out at once, in only after the window «scalein»
		fmt.Printf("  %3ds  cpu %3.0f%%  replicas %d -> %d\\n", t*15, cpu, replicas, next)
		replicas = next «scale»
	}
}

func main() {
	fmt.Println("a sale starts, then ends:")
	run([]float64{110, 330, 330, 110, 110, 110, 110}, true) «spike»
	fmt.Println("traffic past maxReplicas:")
	run([]float64{110, 330, 660}, true)
	fmt.Println("pods without CPU requests:")
	run([]float64{110, 330, 330}, false)
}
`,
  yaml: `
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: shop-api
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: shop-api
  minReplicas: 2
  maxReplicas: 5                    # the ceiling «max»
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70    # % of each pod's CPU request «target»
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300   # wait 5 min before scaling in «window»
# The Deployment's container must request CPU, or the HPA shows <unknown>:
#   resources:
#     requests:
#       cpu: 250m «requests»
# $ kubectl get hpa shop-api   ->  TARGETS 66%/70%  REPLICAS 5 «scale»
`,
};

const anti = {
  python: `
REPLICAS = 3  # picked once, never changes «fixed»

def check(when, load):
    cpu = round(load / REPLICAS)
    if cpu > 100:
        status = "overloaded: slow pages and errors" «peak»
    elif cpu < 20:
        status = f"idle: paying for {REPLICAS} pods nobody uses" «idle»
    else:
        status = "fine"
    print(f"{when:<14} {REPLICAS} pods  cpu {cpu:>3}%  {status}")

check("14:00 normal", 150)
check("20:00 sale", 450)
REPLICAS = 5  # kubectl scale --replicas=5, 20 minutes too late «manual»
check("20:20 sale", 450)
check("03:00 night", 30)
`,
  go: `
package main

import "fmt"

var replicas = 3 // picked once, never changes «fixed»

func check(when string, load int) {
	cpu := load / replicas
	status := "fine"
	if cpu > 100 {
		status = "overloaded: slow pages and errors" «peak»
	} else if cpu < 20 {
		status = fmt.Sprintf("idle: paying for %d pods nobody uses", replicas) «idle»
	}
	fmt.Printf("%-14s %d pods  cpu %3d%%  %s\\n", when, replicas, cpu, status)
}

func main() {
	check("14:00 normal", 150)
	check("20:00 sale", 450)
	replicas = 5 // kubectl scale --replicas=5, 20 minutes too late «manual»
	check("20:20 sale", 450)
	check("03:00 night", 30)
}
`,
  yaml: `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop-api
spec:
  replicas: 3          # right at 14:00, wrong at 20:00 and at 03:00 «fixed»
  template:
    spec:
      containers:
        - name: api
          image: shop-api:v1
# no HorizontalPodAutoscaler: someone runs this by hand during the sale
# $ kubectl scale deploy/shop-api --replicas=5 «manual»
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
