import type { PatternSnippets } from "../types";

const code = {
  python: `
from zlib import crc32

fails = {"v1": 250, "v2": 250}  # one request in 250 fails, so 0.4% «stable»

def version_for(user, share):  # the same user always gets the same version «sticky»
    return "v2" if crc32(user.encode()) % 100 < share else "v1"

def send(share, people):
    seen, bad = {"v1": 0, "v2": 0}, {"v1": 0, "v2": 0}
    for n in range(people):
        v = version_for(f"user-{n}", share)  # e.g. 5 in 100 people go to v2 «split»
        seen[v] += 1  # count each version apart «measure»
        bad[v] += seen[v] % fails[v] == 0
    return seen, bad

def check(seen, bad):
    if seen["v2"] < 200:
        return "can't tell"  # too few requests «little»
    v1, v2 = (bad[v] / max(seen[v], 1) for v in ("v1", "v2"))
    return "ok" if v2 < v1 + 0.01 else "bad"  # as good as v1? «compare»

def release(people):
    for share in (5, 25, 50):  # step by step «promote»
        result = check(*send(share, people))
        if result == "can't tell":  # wait for more people «more»
            print(f"  {share:>2}%: can't tell yet, wait for more people")
            result = check(*send(share, people * 60))
        print(f"  {share:>2}%: {result}")
        if result != "ok":
            return print("   0%: everyone is back on v1") «rollback»
    print(" 100%: everyone is on v2") «full»

print("1. a good v2"); release(6000)
print("2. a good v2, few visitors"); release(600)
fails["v2"] = 12  # about 8% of requests fail
print("3. a v2 with a bug"); release(6000)
for share in (5, 25):  # no router: the share is the number of pods «pods»
    print(f"{share}% by pods needs 1 new pod among {100 // share}")
`,
  go: `
package main

import ("fmt"; "hash/crc32"; "strings")

type Count struct{ Seen, Bad int }

var failsV1, failsV2 = 250, 250 // one request in 250 fails, so 0.4% «stable»

func onV2(user string, share int) bool { // the same user always gets the same version «sticky»
	return int(crc32.ChecksumIEEE([]byte(user))%100) < share
}
func (c *Count) add(every int) { // count each version apart «measure»
	c.Seen++
	if c.Seen%every == 0 { c.Bad++ }
}
func (c Count) rate() float64 { return float64(c.Bad) / float64(max(c.Seen, 1)) }

func check(share, people int) string {
	var v1, v2 Count
	for n := range people {
		if onV2(fmt.Sprint("user-", n), share) { v2.add(failsV2) } else { v1.add(failsV1) } // 5 in 100 «split»
	}
	if v2.Seen < 200 { return "can't tell" } // too few requests «little»
	if v2.rate() < v1.rate()+0.01 { return "ok" } // as good as v1? «compare»
	return "bad"
}
func release(people int) {
	for _, share := range []int{5, 25, 50} { // step by step «promote»
		result := check(share, people)
		if result == "can't tell" { result = "can't tell yet, then " + check(share, people*60) } // wait «more»
		fmt.Printf("  %2d%%: %s\\n", share, result)
		if strings.HasSuffix(result, "bad") { fmt.Println("   0%: everyone is back on v1"); return } // «rollback»
	}
	fmt.Println(" 100%: everyone is on v2") «full»
}
func main() {
	fmt.Println("1. a good v2"); release(6000)
	fmt.Println("2. a good v2, few visitors"); release(600)
	failsV2 = 12 // about 8% of requests fail
	fmt.Println("3. a v2 with a bug"); release(6000)
	for _, share := range []int{5, 25} { // no router: the share is the number of pods «pods»
		fmt.Printf("%d%% by pods needs 1 new pod among %d\\n", share, 100/share)
	}
}
`,
  yaml: `
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata: { name: shop-api }
spec:
  replicas: 4
  selector: { matchLabels: { app: shop-api } }
  workloadRef: { apiVersion: apps/v1, kind: Deployment, name: shop-api }
  strategy:
    canary:
      stableService: shop-api-stable «stable»
      canaryService: shop-api-canary
      trafficRouting: # without this, the share follows the number of pods «pods»
        alb: { ingress: shop-api, servicePort: 80 }
      steps:
        - setWeight: 5 «split»
        - analysis: { templates: [{ templateName: error-rate }] }
        - setWeight: 25 «promote»
        - analysis: { templates: [{ templateName: error-rate }] }
        - setWeight: 50
        - pause: { duration: 10m } # after the last step: 100%
---
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata: { name: error-rate }
spec:
  metrics:
    - name: error-rate
      initialDelay: 2m
      interval: 1m
      count: 5 # ask five times
      failureLimit: 1 # one bad answer is allowed, two stop the release «rollback»
      successCondition: result[0] <= 0.01 «compare»
      failureCondition: result[0] > 0.01 # no traffic gives NaN: neither, so it waits «little»
      provider:
        prometheus:
          address: http://prometheus.monitoring:9090
          query: | # the service label comes from your scrape config «measure»
            (sum(rate(http_requests_total{service="shop-api-canary",status=~"5.."}[2m])) or vector(0))
            / sum(rate(http_requests_total{service="shop-api-canary"}[2m]))
`,
  shell: `
# Needs the Argo Rollouts plugin for kubectl
# Ship v2: the release starts at the first step, 5%
kubectl set image deployment/shop-api shop-api=registry.example.com/shop-api:v2 «split»

# Watch the steps, the share and the checks live
kubectl argo rollouts get rollout shop-api --watch «measure»

# The result of each check
kubectl get analysisrun
kubectl describe analysisrun <name> «compare»

# It waits because it couldn't decide? Look at the numbers, then go on
kubectl argo rollouts promote shop-api «more»

# Skip all steps that are left and go to 100%
kubectl argo rollouts promote shop-api --full «full»

# Stop by hand: everyone goes back to v1 at once
kubectl argo rollouts abort shop-api «rollback»
# Then put v1 back in the manifest too, or it stays "Degraded"
kubectl set image deployment/shop-api shop-api=registry.example.com/shop-api:v1
`,
};

const anti = {
  python: `
def tests_pass(version):  # nobody has an old phone in the tests «tests»
    return all(pays(phone, version) for phone in ("new", "newer"))


def pays(phone, version):
    return not (version == "v2" and phone == "old")


people = ["old"] * 8 + ["new"] * 92
live = "v1"
if tests_pass("v2"):
    live = "v2"  # everyone, in one step «all»

angry = sum(not pays(phone, live) for phone in people)
print(f"{angry} of {len(people)} people can't pay") «bug»
print("noticed after 40 minutes, by the help desk") «late»
print("with 5% on v2 it would have been", angry * 5 / 100, "of 100")
`,
  go: `
package main

import "fmt"

func pays(phone, version string) bool { return !(version == "v2" && phone == "old") }

func testsPass(version string) bool { // nobody has an old phone in the tests «tests»
	return pays("new", version) && pays("newer", version)
}

func main() {
	live := "v1"
	if testsPass("v2") {
		live = "v2" // everyone, in one step «all»
	}
	angry := 0
	for n := range 100 {
		phone := "new"
		if n < 8 {
			phone = "old"
		}
		if !pays(phone, live) {
			angry++
		}
	}
	fmt.Println(angry, "of 100 people can't pay") «bug»
	fmt.Println("noticed after 40 minutes, by the help desk") «late»
	fmt.Println("with 5% on v2 it would have been", float64(angry)*5/100, "of 100")
}
`,
};

export default { code, anti } satisfies PatternSnippets;
