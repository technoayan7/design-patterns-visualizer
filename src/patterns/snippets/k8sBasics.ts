import type { PatternSnippets } from "../types";

const code = {
  python: `
desired = 3  # from the Deployment: replicas: 3
nodes = ["node-1", "node-2"]
dead = set()
pods = {}  # pod name -> {"node", "ip"}: the actual state
created = served = 0


def reconcile():  # the Deployment controller, run again and again «reconcile»
    global created
    for name in [p for p, pod in pods.items() if pod["node"] in dead]:
        del pods[name]  # pods on a dead node are gone
    alive = [n for n in nodes if n not in dead]
    while len(pods) < desired:
        node = min(alive, key=lambda n: sum(p["node"] == n for p in pods.values()))  # least busy «schedule»
        created += 1
        pods[f"shop-api-{created}"] = {"node": node, "ip": f"10.1.{nodes.index(node) + 1}.{10 + created}"}
        print(f"  created shop-api-{created} on {node}, ip {pods[f'shop-api-{created}']['ip']}") «pod-ip»
    while len(pods) > desired:
        print(f"  deleted {pods.popitem()[0]}")  # too many: remove extras


def service(path):  # one stable name; picks among the pods running right now «service»
    global served
    name = sorted(pods)[served % len(pods)]
    served += 1
    print(f"  {path} -> {name} ({pods[name]['ip']})") «balance»


print("kubectl apply: replicas 3") «apply»
reconcile()
for path in ["GET /cart", "GET /items", "GET /cart"]:
    service(path)
print("kubectl delete pod shop-api-2") «delete»
del pods["shop-api-2"]
reconcile()
print("node-1 dies") «node-down»
dead.add("node-1")
reconcile()
service("GET /cart") «endpoints»
`,
  go: `
package main

import "fmt"

var desired = 3 // from the Deployment: replicas: 3
var nodes = []string{"node-1", "node-2"}
var onNode = map[string][]string{} // node -> its pods: the actual state
var created = 0

func running() (all []string) {
	for _, n := range nodes { // only nodes still in the cluster
		all = append(all, onNode[n]...)
	}
	return all
}

func reconcile() { // the Deployment controller, run again and again «reconcile»
	for len(running()) < desired {
		best := nodes[0]
		for _, n := range nodes {
			if len(onNode[n]) < len(onNode[best]) {
				best = n // least busy node «schedule»
			}
		}
		created++
		onNode[best] = append(onNode[best], fmt.Sprintf("shop-api-%d", created))
		fmt.Printf("  created shop-api-%d on %s, ip 10.1.%s.%d\\n", created, best, best[5:], 10+created) «pod-ip»
	}
}

func service(path string, n int) { // one stable name; picks among the pods running right now «service»
	fmt.Printf("  %s -> %s\\n", path, running()[n%desired]) «balance»
}

func main() {
	fmt.Println("kubectl apply: replicas 3") «apply»
	reconcile()
	service("GET /cart", 0)
	service("GET /items", 1)
	onNode["node-2"] = nil // kubectl delete pod shop-api-2 (node-2's only pod) «delete»
	reconcile()
	nodes = nodes[1:] // node-1 dies, and its pods with it «node-down»
	reconcile()
	service("GET /cart", 0) «endpoints»
}
`,
  yaml: `
apiVersion: apps/v1
kind: Deployment «apply»
metadata:
  name: shop-api
spec:
  replicas: 3                  # desired state; the controller keeps it true «reconcile»
  selector:
    matchLabels: { app: shop-api }
  template:                    # the pod to stamp out «schedule»
    metadata:
      labels: { app: shop-api }
    spec:
      containers:
        - name: shop-api
          image: shop-api:1
          ports: [{ containerPort: 8000 }]
          readinessProbe:      # only ready pods become endpoints «endpoints»
            httpGet: { path: /health, port: 8000 }
---
apiVersion: v1
kind: Service «service»
metadata:
  name: shop-api               # stable DNS name: http://shop-api
spec:
  type: ClusterIP
  selector: { app: shop-api }  # finds pods by label, never by IP «balance»
  ports: [{ port: 80, targetPort: 8000 }]
`,
};

const anti = {
  python: `
servers = {"prod-1": [], "prod-2": []}
upstreams = []  # the proxy config, written by hand «hardcode»


def docker_run(server, ip):  # you, over SSH «ssh»
    servers[server].append({"ip": ip, "up": True})
    upstreams.append(ip)


def is_up(ip):
    return any(c["ip"] == ip and c["up"] for box in servers.values() for c in box)


docker_run("prod-1", "10.0.0.5")
docker_run("prod-2", "10.0.0.6")
docker_run("prod-1", "10.0.0.7")
servers["prod-1"][0]["up"] = False  # 3 am: out of memory, the process exits «crash»
for i in range(6):  # nobody compares wanted vs running «nothing»
    ip = upstreams[i % len(upstreams)]
    print(f"request {i} -> {ip}: {'200' if is_up(ip) else 'connection refused'}")
print("9 am: you SSH in, docker run again, edit the IP list by hand") «manual»
`,
  go: `
package main

import "fmt"

type Container struct {
	IP string
	Up bool
}

var upstreams []string // the proxy config, written by hand «hardcode»

func dockerRun(ip string) *Container { // you, over SSH «ssh»
	upstreams = append(upstreams, ip)
	return &Container{ip, true}
}

func main() {
	running := []*Container{dockerRun("10.0.0.5"), dockerRun("10.0.0.6"), dockerRun("10.0.0.7")}
	running[0].Up = false    // 3 am: out of memory, the process exits «crash»
	for i := 0; i < 6; i++ { // nobody compares wanted vs running «nothing»
		c := running[i%len(upstreams)]
		status := "200"
		if !c.Up {
			status = "connection refused"
		}
		fmt.Printf("request %d -> %s: %s\\n", i, c.IP, status)
	}
	fmt.Println("9 am: you SSH in, docker run again, edit the IP list by hand") «manual»
}
`,
  shell: `
$ ssh prod-1 docker run -d -p 8000:8000 shop-api:1 «ssh»
$ ssh prod-2 docker run -d -p 8000:8000 shop-api:1
$ ssh prod-1 docker run -d -p 8001:8000 shop-api:1

$ cat /etc/nginx/conf.d/shop.conf «hardcode»
upstream shop { server 10.0.0.5:8000; server 10.0.0.6:8000; server 10.0.0.7:8001; }

$ ssh prod-1 docker ps -a «crash»
STATUS
Exited (137) 6 hours ago      # OOM-killed at 3 am, never restarted
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
