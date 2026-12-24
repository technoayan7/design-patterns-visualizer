import type { PatternSnippets } from "../types";

const code = {
  python: `
pods = {"web": ["web-1"], "api": ["api-1", "api-2"], "admin": ["admin-1"]}  # who is ready «services»
rules = [  # the Ingress: only a list, it does nothing by itself «rules»
    ("shop.com", "/", "web"),
    ("shop.com", "/api", "api"),
    ("admin.shop.com", "/", "admin"),
]
DOOR = "203.0.113.10"  # one load balancer, one public address «address»
dns = {"shop.com": DOOR, "admin.shop.com": DOOR, "blog.shop.com": DOOR}
certificates = {"shop.com", "admin.shop.com"}  # one place for all of them «tls»


def fits(prefix, path):  # whole parts only: /api fits /api/cart, but not /apiary
    return prefix == "/" or path == prefix or path.startswith(prefix + "/")


def controller(host, path):  # the receptionist: reads the rules, does the work «controller»
    found = [(len(p), svc) for h, p, svc in rules if h == host and fits(p, path)] «host»
    if not found:
        return "404 from the door: no rule fits" «nomatch»
    _, svc = max(found)  # two rules fit? the longest path wins «path»
    if not pods[svc]:
        return f"503: {svc} has no ready pod" «nopods»
    pod = pods[svc].pop(0)
    pods[svc].append(pod)  # take turns
    return f"200 from {pod}"


def visit(host, path):
    address = dns[host]  # every name leads to the same door «dns»
    lock = "https" if host in certificates else "no certificate"
    print(f"{host}{path} -> {address} ({lock}) -> {controller(host, path)}")


visit("shop.com", "/cart")
visit("shop.com", "/api/cart")
visit("admin.shop.com", "/")
visit("blog.shop.com", "/")
pods["api"] = []  # a bad release: both api pods fail their check
visit("shop.com", "/api/cart")
`,
  go: `
package main

import ("fmt"; "strings")

type Rule struct{ host, prefix, svc string }

var pods = map[string][]string{"web": {"web-1"}, "api": {"api-1", "api-2"}, "admin": {"admin-1"}} «services»
var rules = []Rule{ // the Ingress: only a list, it does nothing by itself «rules»
	{"shop.com", "/", "web"}, {"shop.com", "/api", "api"}, {"admin.shop.com", "/", "admin"},
}
const door = "203.0.113.10" // one load balancer, one public address «address»
var dns = map[string]string{"shop.com": door, "admin.shop.com": door, "blog.shop.com": door}
var certificates = map[string]bool{"shop.com": true, "admin.shop.com": true} «tls»

func controller(host, path string) string { // the receptionist: reads the rules «controller»
	best := Rule{}
	for _, r := range rules { // whole parts only: /api fits /api/cart, but not /apiary
		fits := r.prefix == "/" || path == r.prefix || strings.HasPrefix(path, r.prefix+"/")
		if r.host != host || !fits { continue } «host»
		if len(r.prefix) > len(best.prefix) { best = r } // two rules fit? the longest path wins «path»
	}
	if best.svc == "" {
		return "404 from the door: no rule fits" «nomatch»
	}
	if len(pods[best.svc]) == 0 {
		return "503: " + best.svc + " has no ready pod" «nopods»
	}
	return "200 from " + pods[best.svc][0]
}

func visit(host, path string) {
	fmt.Printf("%s%s -> %s (https: %t) -> %s\\n", host, path, dns[host], certificates[host], controller(host, path)) «dns»
}

func main() {
	visit("shop.com", "/cart")
	visit("shop.com", "/api/cart")
	visit("admin.shop.com", "/")
	visit("blog.shop.com", "/")
	pods["api"] = nil // a bad release: both api pods fail their check
	visit("shop.com", "/api/cart")
}
`,
  yaml: `
apiVersion: networking.k8s.io/v1
kind: Ingress «rules»
metadata:
  name: shop
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt  # cert-manager fills the Secret below
spec:
  ingressClassName: traefik    # which controller reads these rules «controller»
  tls:
    - hosts: [shop.com, admin.shop.com]
      secretName: shop-tls     # the certificate and its key «tls»
  rules:
    - host: shop.com «host»
      http:
        paths:
          - path: /api         # the longest path that fits wins «path»
            pathType: Prefix
            backend: { service: { name: api, port: { number: 80 } } } «services»
          - path: /
            pathType: Prefix
            backend: { service: { name: web, port: { number: 80 } } }
    - host: admin.shop.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend: { service: { name: admin, port: { number: 80 } } }
---
# The newer way, better for new projects: the same /api rule in the Gateway API
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shop-api
spec:
  parentRefs: [{ name: front-door }]   # a Gateway, owned by the platform team
  hostnames: [shop.com]
  rules:
    - matches: [{ path: { type: PathPrefix, value: /api } }]
      backendRefs: [{ name: api, port: 80 }]
`,
  shell: `
# Install a controller first: without one, an Ingress does nothing «controller»
helm repo add traefik https://traefik.github.io/charts
helm install traefik traefik/traefik -n traefik --create-namespace \\
  --set logs.access.enabled=true       # write down each request

# Its Service has type LoadBalancer. EXTERNAL-IP is your front door «address»
kubectl get service traefik -n traefik

kubectl apply -f ingress.yaml «rules»
kubectl get ingress shop
kubectl describe ingress shop          # shows every rule and the pods behind it

# Is the certificate there? (cert-manager must be installed) «tls»
kubectl get certificate shop-tls

# Try a rule before you change the DNS: say which address to use «dns»
curl -i --resolve shop.com:443:203.0.113.10 https://shop.com/api/cart

# 404? Look at the rules, and find out who answered «nomatch»
kubectl logs -n traefik deployment/traefik --tail=20

# 503? The rule is fine, but no pod is ready «nopods»
kubectl get endpointslices -l kubernetes.io/service-name=api
kubectl get pods -l app=api
`,
};

const anti = {
  python: `
PRICE = 20  # dollars a month for one cloud load balancer, for example
doors = {}


def expose(service, host):  # type: LoadBalancer on every Service «one»
    doors[host] = {"service": service, "address": f"203.0.113.{10 + 7 * len(doors)}", "cert_days": 90}


def bill():
    return f"load balancers: {len(doors)}, public addresses: {len(doors)}, \${len(doors) * PRICE} a month"


expose("web", "shop.com")
print(bill())
expose("api", "api.shop.com")  # each one gets its own door «each»
expose("admin", "admin.shop.com")
print(bill())
page, data = "shop.com", "api.shop.com"
print("browser: extra permission needed (CORS):", page != data) «cors»
doors["admin.shop.com"]["cert_days"] = 0  # three to look after, one forgotten «certs»
print("not safe:", [host for host, d in doors.items() if d["cert_days"] <= 0])
for i in range(4, 13):
    expose(f"service-{i}", f"service-{i}.shop.com")
print("a year later:", bill()) «bill»
`,
  go: `
package main

import "fmt"

const price = 20 // dollars a month for one cloud load balancer, for example

type Door struct{ host, service string; certDays int }

var doors []Door

func expose(service, host string) { // type: LoadBalancer on every Service «one»
	doors = append(doors, Door{host, service, 90})
}

func main() {
	expose("web", "shop.com")
	fmt.Printf("%d load balancer, $%d a month\\n", len(doors), len(doors)*price)
	expose("api", "api.shop.com") // each one gets its own door «each»
	expose("admin", "admin.shop.com")
	fmt.Printf("%d load balancers, $%d a month\\n", len(doors), len(doors)*price)
	fmt.Println("browser: extra permission needed (CORS):", doors[0].host != doors[1].host) «cors»
	doors[2].certDays = 0 // three to look after, one forgotten «certs»
	fmt.Println("not safe:", doors[2].host)
	for i := 4; i <= 12; i++ {
		expose(fmt.Sprintf("service-%d", i), fmt.Sprintf("service-%d.shop.com", i))
	}
	fmt.Printf("a year later: %d load balancers, $%d a month\\n", len(doors), len(doors)*price) «bill»
}
`,
  yaml: `
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  type: LoadBalancer      # the cloud builds one more load balancer «one»
  selector: { app: web }
  ports: [{ port: 443, targetPort: 8443 }]   # and web must handle HTTPS itself «certs»
---
apiVersion: v1
kind: Service
metadata:
  name: api
spec:
  type: LoadBalancer      # and one more «each»
  selector: { app: api }
  ports: [{ port: 443, targetPort: 8443 }]
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
