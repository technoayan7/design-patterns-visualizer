import type { PatternSnippets } from "../types";

const code = {
  python: `
MAX_SURGE, MAX_UNAVAILABLE = 1, 0  # RollingUpdate settings «strategy»

def serving(pods):
    return " ".join(p["name"] + ("" if p["works"] else "(500)") for p in pods if p["ready"])

def probe(pod, has_probe):
    if not has_probe:
        return True  # no probe: "container started" counts as ready «noprobe»
    return pod["works"]  # GET /ready must answer 200 «ready»

def rollout(pods, version, works=True, has_probe=True):
    while any(p["version"] != version for p in pods):  # desired vs actual «loop»
        old = next(p for p in pods if p["version"] != version)
        new = {"name": version + old["name"][2:], "version": version, "works": works, "ready": False}
        pods.append(new)  # start one extra pod first «surge»
        new["ready"] = probe(new, has_probe)
        if not new["ready"]:
            print("  stalled, still serving:", serving(pods)) «stall»
            return False
        pods.remove(old)  # only now retire one old pod «swap»
        print("  serving:", serving(pods))
    return True

pods = [{"name": f"v1-{c}", "version": "v1", "works": True, "ready": True} for c in "abc"] «service»
print("ship v2:")
rollout(pods, "v2") «deploy»
print("done:", serving(pods)) «done»

print("ship v3 (broken):")
if not rollout(pods, "v3", works=False):
    pods.pop()  # kubectl rollout undo: delete the v3 pod «undo»
    print("rolled back:", serving(pods))

print("ship v3 without a readiness probe:")
rollout(pods, "v3", works=False, has_probe=False)
`,
  go: `
package main

import "fmt"

const maxSurge, maxUnavailable = 1, 0 // RollingUpdate settings «strategy»

var broken = map[string]bool{"v3": true} // v3 ships with a bug

// ready holds the pods the Service sends traffic to.
func rollout(ready []string, version string, hasProbe bool) ([]string, bool) {
	for i := range ready {
		if ready[i][:2] == version {
			continue // desired vs actual: this one is up to date «loop»
		}
		next := version + ready[i][2:] // start one extra pod first «surge»
		ok := !broken[version]         // GET /ready must answer 200 «ready»
		if !hasProbe {
			ok = true // no probe: "container started" counts as ready «noprobe»
		}
		if !ok {
			fmt.Println("  stalled, still serving:", ready) «stall»
			return ready, false
		}
		if broken[version] {
			next += "(500)"
		}
		ready[i] = next // new pod joins, only now the old one retires «swap»
		fmt.Println("  serving:", ready)
	}
	return ready, true
}

func main() {
	pods := []string{"v1-a", "v1-b", "v1-c"} // ready pods behind the Service «service»
	fmt.Println("ship v2:")
	pods, _ = rollout(pods, "v2", true) «deploy»
	fmt.Println("done:", pods) «done»
	fmt.Println("ship v3 (broken):")
	if _, ok := rollout(pods, "v3", true); !ok {
		fmt.Println("kubectl rollout undo: v3 pod deleted, serving", pods) «undo»
	}
	fmt.Println("ship v3 without a readiness probe:")
	rollout(pods, "v3", false)
}
`,
  yaml: `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop-api
spec:
  replicas: 3 «service»
  strategy:
    type: RollingUpdate «strategy»
    rollingUpdate:
      maxSurge: 1           # one extra pod during the rollout «surge»
      maxUnavailable: 0     # never fewer than 3 ready pods «swap»
  progressDeadlineSeconds: 600  # stuck this long = rollout failed «stall»
  selector:
    matchLabels: { app: shop-api }
  template:
    metadata:
      labels: { app: shop-api }
    spec:
      containers:
        - name: api
          image: shop-api:v2  # kubectl set image deploy/shop-api api=shop-api:v2 «deploy»
          readinessProbe:       # no traffic until this passes «ready»
            httpGet: { path: /ready, port: 8000 }
            periodSeconds: 5
            failureThreshold: 3
# kubectl rollout status deploy/shop-api «loop»
# kubectl rollout undo deploy/shop-api «undo»
`,
};

const anti = {
  python: `
def serving(pods):
    return " ".join(p["name"] for p in pods if p["ready"]) or "nothing: 503 for everyone"

strategy = "Recreate"  # stop everything, then start the new version «recreate»
pods = [{"name": f"v1-{c}", "ready": True} for c in "abc"]
print("before:", serving(pods))

pods.clear()  # every v1 pod stops at once «kill»
print("t=0s: ", serving(pods)) «down»

pods = [{"name": f"v2-{c}", "ready": False} for c in "abc"]  # pulling image, loading app «start»
print("t=20s:", serving(pods))

for p in pods:
    p["ready"] = True
print("t=40s:", serving(pods), "(after 40 s of downtime)") «up»
`,
  go: `
package main

import "fmt"

func serving(pods map[string]bool) string {
	out := ""
	for name, ready := range pods {
		if ready {
			out += name + " "
		}
	}
	if out == "" {
		return "nothing: 503 for everyone"
	}
	return out
}

func main() {
	strategy := "Recreate" // stop everything, then start the new version «recreate»
	pods := map[string]bool{"v1-a": true, "v1-b": true, "v1-c": true}
	fmt.Println(strategy, "before:", serving(pods))
	pods = map[string]bool{} // every v1 pod stops at once «kill»
	fmt.Println("t=0s: ", serving(pods)) «down»
	pods = map[string]bool{"v2-a": false, "v2-b": false, "v2-c": false} // pulling, loading «start»
	fmt.Println("t=20s:", serving(pods))
	for name := range pods {
		pods[name] = true
	}
	fmt.Println("t=40s:", serving(pods), "(after 40 s of downtime)") «up»
}
`,
  yaml: `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop-api
spec:
  replicas: 3
  strategy:
    type: Recreate      # kill all old pods, then create new ones «recreate»
  template:
    spec:
      containers:
        - name: api
          image: shop-api:v2
          # no readinessProbe: "started" counts as ready «up»
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
