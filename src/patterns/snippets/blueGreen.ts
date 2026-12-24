import type { PatternSnippets } from "../types";

const code = {
  python: `
class App:
    def __init__(self, version, bugs=()):
        self.version, self.bugs = version, bugs
    def handle(self, order):
        return f"500 from {self.version}" if order in self.bugs else f"200 from {self.version}"

stages = {"blue": App("v1"), "green": None}
switch = "blue"  # the one word that decides who gets the users «live»

def users_send(order):
    return stages[switch].handle(order)

def release(app, tests):
    global switch
    free = "green" if switch == "blue" else "blue"
    stages[free] = app  # a full second copy, no users on it «build»
    for order in tests:  # try it on its private address «test»
        if stages[free].handle(order).startswith("500"):
            print(f"  {free} fails on '{order}'") «testfail»
            stages[free] = None  # users never saw it «discard»
            return
    switch = free  # new requests go to the new copy «switch»
    print(f"  switched to {free}:", users_send("book"))

print("release v2")
chat = stages[switch]  # a chat that is already open
release(App("v2", bugs=["gift card"]), tests=["book", "pen"])
print("  open chat still gets", chat.handle("hello")) «drain»
print("  gift card:", users_send("gift card")) «bug»
if users_send("gift card").startswith("500"):  # the old copy still runs «keep»
    switch = "blue"  # one word again, no restart «back»
    print("  switched back, gift card:", users_send("gift card"))

print("release v3, now the test knows gift cards")
release(App("v3", bugs=["gift card"]), tests=["book", "gift card"])
print("release v4")
release(App("v4"), tests=["book", "gift card"])
stages["blue"] = None  # you trust v4: stop paying for two «clean»

row = {"name": "Mia"}  # both versions share one database
print("v1 after a rename:", {"full_name": "Mia"}.get("name")) «db»
row["full_name"] = row["name"]  # add the new column, keep the old one «expand»
print("v1 reads", row["name"], "and v4 reads", row["full_name"])
del row["name"]  # last step, when no version uses it «contract»
`,
  go: `
package main

import ("fmt"; "slices"; "strings")

type App struct{ Version string; Bugs []string }

func (a App) Handle(order string) string {
	if slices.Contains(a.Bugs, order) { return "500 from " + a.Version }
	return "200 from " + a.Version
}

var stages = map[string]App{"blue": {Version: "v1"}}
var live = "blue" // the one word that decides who gets the users «live»

func usersSend(order string) string { return stages[live].Handle(order) }

func release(app App, tests ...string) {
	free := map[string]string{"blue": "green", "green": "blue"}[live]
	stages[free] = app // a full second copy, no users on it «build»
	for _, order := range tests { // try it on its private address «test»
		if strings.HasPrefix(stages[free].Handle(order), "500") {
			fmt.Println("  "+free, "fails on", order) «testfail»
			delete(stages, free) // users never saw it «discard»
			return
		}
	}
	live = free // new requests go to the new copy «switch»
	fmt.Println("  switched to", free+":", usersSend("book"))
}

func main() {
	chat := stages[live] // a chat that is already open
	release(App{"v2", []string{"gift card"}}, "book", "pen")
	fmt.Println("  open chat still gets", chat.Handle("hello")) «drain»
	fmt.Println("  gift card:", usersSend("gift card")) «bug»
	if _, warm := stages["blue"]; warm { live = "blue" } // the old copy still runs «keep»
	fmt.Println("  switched back:", usersSend("gift card")) // one word again «back»
	release(App{"v3", []string{"gift card"}}, "book", "gift card")
	release(App{"v4", nil}, "book", "gift card")
	delete(stages, "blue") // you trust v4: stop paying for two «clean»
	fmt.Printf("v1 after a rename: %q\\n", map[string]string{"full_name": "Mia"}["name"]) «db»
	row := map[string]string{"name": "Mia", "full_name": "Mia"} // add the new column, keep the old one «expand»
	delete(row, "name") // last step, when no version uses it «contract»
}
`,
  yaml: `
# By hand: one Service, and its selector is the switch
apiVersion: v1
kind: Service
metadata:
  name: shop-api
spec:
  selector:
    app: shop-api
    color: blue # change this to green «switch»
  ports:
    - port: 80
      targetPort: 8080
---
# Or let Argo Rollouts turn the switch for you
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata:
  name: shop-api
spec:
  replicas: 2
  selector:
    matchLabels: { app: shop-api }
  template:
    metadata:
      labels: { app: shop-api }
    spec:
      containers:
        - name: shop-api
          image: registry.example.com/shop-api:v2 # a new version starts a second copy «build»
          ports: [{ containerPort: 8080 }]
  strategy:
    blueGreen:
      activeService: shop-api # the users «live»
      previewService: shop-api-preview # only your team «test»
      autoPromotionEnabled: false # wait until a person says yes
      scaleDownDelaySeconds: 3600 # keep the old copy for an hour «keep»
`,
  shell: `
# Start green beside blue. No user is sent there yet
kubectl apply -f deployment-green.yaml «build»
kubectl rollout status deployment/shop-api-green

# Try it in private, through a second Service
kubectl port-forward service/shop-api-preview 8080:80 & «test»
curl -i http://localhost:8080/health

# Turn the switch: the Service now looks for green pods
kubectl patch service shop-api \\
  -p '{"spec":{"selector":{"app":"shop-api","color":"green"}}}' «switch»

# Check which pods get the users now
kubectl get endpointslices -l kubernetes.io/service-name=shop-api

# Something is wrong? Turn it back. Blue is still running
kubectl patch service shop-api \\
  -p '{"spec":{"selector":{"app":"shop-api","color":"blue"}}}' «back»

# All good after an hour? Stop paying for blue
kubectl scale deployment/shop-api-blue --replicas=0 «clean»

# The same with Argo Rollouts
kubectl argo rollouts get rollout shop-api --watch
kubectl argo rollouts promote shop-api # switch to the new version
kubectl argo rollouts undo shop-api # go back to the version before
`,
};

const anti = {
  python: `
WORKS = {"v1": True, "v2": False}  # v2 has a bug, but nobody could test it
running = "v1"  # one place for the app «one»
clock = down = 0


def deploy(version):
    global running, clock, down
    running = None  # the old one stops first «stop»
    clock, down = clock + 60, down + 60  # 60 seconds until the new one is up
    running = version  # users are the first to try it «start»
    print(f"{clock:>4} s: {version} is up, works: {WORKS[version]}")


deploy("v2")
if not WORKS[running]:
    print("payments fail, and v1 is not running anywhere") «broken»
    deploy("v1")  # going back means stopping everything again «again»
print("downtime:", down, "seconds, plus the time with the bug")
`,
  go: `
package main

import "fmt"

var works = map[string]bool{"v1": true, "v2": false} // v2 has a bug, but nobody could test it
var running = "v1"                                   // one place for the app «one»
var clock, down int

func deploy(version string) {
	running = "" // the old one stops first «stop»
	clock, down = clock+60, down+60
	running = version // users are the first to try it «start»
	fmt.Printf("%4d s: %s is up, works: %v\\n", clock, version, works[version])
}

func main() {
	deploy("v2")
	if !works[running] {
		fmt.Println("payments fail, and v1 is not running anywhere") «broken»
		deploy("v1") // going back means stopping everything again «again»
	}
	fmt.Println("downtime:", down, "seconds, plus the time with the bug")
}
`,
};

export default { code, anti } satisfies PatternSnippets;
