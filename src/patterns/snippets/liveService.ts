import type { PatternSnippets } from "../types";

const code = {
  python: `
cloud = {}

def terraform_apply():  # files say what must exist «ground»
    cloud.update(registry=set(), bucket="shop-uploads", wanted=None, running=None, door=None, dns={})

def push(commit):  # CI: test, build one image, name it after the commit «push»
    cloud["registry"].add(commit) «image»
    return commit

def argo_cd(tag):
    cloud["wanted"] = tag  # one line in the config repo «config»
    if tag not in cloud["registry"]:
        return print(f"  pods: ImagePullBackOff, no image {tag}") «badtag»
    cloud["running"] = tag  # the cluster now runs what the repo says «deploy»
    print("  pods: running", tag)

def ingress(host, certificate):
    if certificate != "issued":
        return print("  ingress: no address, certificate is", certificate) «nocert»
    cloud["door"] = {"address": "k8s-shop.elb.amazonaws.com", "host": host} «door»
    print("  ingress:", cloud["door"]["address"])

def visit(host):
    address = cloud["dns"].get(host)
    if address is None:
        return print(f"  {host}: name not found") «nocname»
    print(f"  {host} -> {address} -> pod {cloud['running']}: 200 OK") «request»

print("first release"); terraform_apply()
argo_cd(push("a1b2c3d")[:-1])  # one letter of the tag got lost
argo_cd("a1b2c3d")
ingress("api.shop.com", "pending validation")
ingress("api.shop.com", "issued")
visit("api.shop.com")
cloud["dns"]["api.shop.com"] = cloud["door"]["address"]  # the CNAME «cname»
visit("api.shop.com")
print("second release"); argo_cd(push("e4f5a6b"))  # door, name and certificate stay «again»
visit("api.shop.com")
errors, requests = 2, 1000
print(f"watching: {errors / requests:.1%} errors, alert above 1%") «watch»
`,
  go: `
package main

import "fmt"

var registry, dns = map[string]bool{}, map[string]string{} // made by Terraform, from files «ground»
var wanted, running, door string

func push(commit string) string { // CI: test, build one image, name it after the commit «push»
	registry[commit] = true «image»
	return commit
}
func argoCD(tag string) {
	wanted = tag // one line in the config repo «config»
	if !registry[tag] { fmt.Println("  pods: ImagePullBackOff, no image", tag); return } «badtag»
	running = wanted // the cluster now runs what the repo says «deploy»
	fmt.Println("  pods: running", tag)
}
func ingress(certificate string) {
	if certificate != "issued" { fmt.Println("  ingress: no address, certificate is", certificate); return } «nocert»
	door = "k8s-shop.elb.amazonaws.com" «door»
	fmt.Println("  ingress:", door)
}
func visit(host string) {
	address, ok := dns[host]
	if !ok { fmt.Println(" ", host+": name not found"); return } «nocname»
	fmt.Println(" ", host, "->", address, "-> pod", running+": 200 OK") «request»
}

func main() {
	fmt.Println("first release")
	argoCD(push("a1b2c3d")[:6]) // one letter of the tag got lost
	argoCD("a1b2c3d")
	ingress("pending validation")
	ingress("issued")
	visit("api.shop.com")
	dns["api.shop.com"] = door // the CNAME «cname»
	visit("api.shop.com")
	fmt.Println("second release")
	argoCD(push("e4f5a6b")) // door, name and certificate stay «again»
	visit("api.shop.com")
	errors, requests := 2.0, 1000.0
	fmt.Printf("watching: %.1f%% errors, alert above 1%%\\n", errors/requests*100) «watch»
}
`,
  yaml: `
# 1. Argo CD: follow this folder in the config repo «deploy»
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata: { name: shop-api, namespace: argocd }
spec:
  project: default
  source:
    repoURL: https://github.com/example/shop-config.git
    targetRevision: main
    path: charts/shop-api # a Helm chart
  destination: { server: "https://kubernetes.default.svc", namespace: shop }
  syncPolicy:
    automated: { prune: true, selfHeal: true }
    syncOptions: [CreateNamespace=true]
---
# 2. charts/shop-api/values.yaml: CI changes one line «config»
image:
  repository: 111122223333.dkr.ecr.eu-west-1.amazonaws.com/shop-api
  tag: a1b2c3d «image»
replicas: 2
---
# 3. The front door: a load balancer with a certificate «door»
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop-api
  annotations:
    alb.ingress.kubernetes.io/scheme: internet-facing
    alb.ingress.kubernetes.io/target-type: ip
    alb.ingress.kubernetes.io/listen-ports: '[{"HTTPS":443}]' # finds the certificate by host name
spec:
  ingressClassName: alb
  rules:
    - host: api.shop.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend: { service: { name: shop-api, port: { number: 80 } } }
`,
  shell: `
# 1. The ground: cluster, registry, bucket, and a certificate for the name
terraform init && terraform apply «ground»
aws eks update-kubeconfig --name shop --region eu-west-1

# 2. + 3. CI does this for each commit
REGISTRY=111122223333.dkr.ecr.eu-west-1.amazonaws.com
aws ecr get-login-password --region eu-west-1 |
  docker login --username AWS --password-stdin $REGISTRY
docker build -t $REGISTRY/shop-api:a1b2c3d . «push»
docker push $REGISTRY/shop-api:a1b2c3d «image»

# 4. Write the wanted tag into the config repo
yq -i '.image.tag = "a1b2c3d"' charts/shop-api/values.yaml «config»
git commit -am "shop-api: a1b2c3d" && git push

# 5. Argo CD takes over. Watch it, and look closer if a pod doesn't start
argocd app wait shop-api --health «deploy»
kubectl -n shop get pods
kubectl -n shop describe pod -l app=shop-api # ImagePullBackOff? Read the last lines «badtag»

# 6. The front door and its long address. Empty? Read the events
kubectl -n shop get ingress shop-api «door»
kubectl -n shop describe ingress shop-api # "no certificate found for host" «nocert»

# 7. The CNAME: your name points to the long address
aws route53 change-resource-record-sets --hosted-zone-id Z0EXAMPLE --change-batch '{
  "Changes": [{ "Action": "UPSERT", "ResourceRecordSet": {
    "Name": "api.shop.com", "Type": "CNAME", "TTL": 300,
    "ResourceRecords": [{ "Value": "k8s-shop-shopapi-1a2b3c4d5e-123456789.eu-west-1.elb.amazonaws.com" }] }}]}' «cname»

# 8. The first visitor is you
dig +short api.shop.com # nothing? The name is missing «nocname»
curl -i https://api.shop.com/items «request»

# 9. Open the dashboard
kubectl -n monitoring port-forward service/grafana 3000:80 «watch»
`,
};

const anti = {
  python: `
server = {}
notes = []  # nobody writes anything down


def ssh(step):  # by hand, from memory «setup»
    server[step] = True


for step in ("install node", "edit config", "open port 80"):
    ssh(step)

server["app"] = "whatever was on my laptop"  # no version, no image «copy»
print("live at http://203.0.113.7, app:", server["app"])

for week in (1, 2, 3):
    server["app"] = None  # stop, copy, start: visitors see an error «update»
    print(f"week {week}: update, 60 seconds of errors")
    server["app"] = f"laptop files, week {week}"

server.clear()  # the disk breaks at night «dead»
print("server:", server, "| notes:", notes, "| rebuild from memory: 2 days")
`,
  go: `
package main

import "fmt"

var server = map[string]string{}
var notes []string // nobody writes anything down

func ssh(step string) { server[step] = "done" } // by hand, from memory «setup»

func main() {
	for _, step := range []string{"install node", "edit config", "open port 80"} {
		ssh(step)
	}
	server["app"] = "whatever was on my laptop" // no version, no image «copy»
	fmt.Println("live at http://203.0.113.7, app:", server["app"])

	for week := 1; week <= 3; week++ {
		delete(server, "app") // stop, copy, start: visitors see an error «update»
		fmt.Printf("week %d: update, 60 seconds of errors\\n", week)
		server["app"] = fmt.Sprintf("laptop files, week %d", week)
	}

	clear(server) // the disk breaks at night «dead»
	fmt.Println("server:", server, "| notes:", notes, "| rebuild from memory: 2 days")
}
`,
};

export default { code, anti } satisfies PatternSnippets;
