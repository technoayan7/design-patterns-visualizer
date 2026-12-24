import type { PatternSnippets } from "../types";

const code = {
  python: `
import re

chart = """replicas: {{ replicas }}
host: {{ host }}
image: shop:{{ image }}"""  # the recipe, with blanks «chart»
staging = {"replicas": 1, "host": "staging.shop.com", "image": "1.0"}  # only the differences «values»
production = {"replicas": 4, "host": "shop.com", "image": "1.0"}
history = {"staging": [], "production": []}  # every version ever sent, per release


def render(values):  # recipe + settings = finished YAML «render»
    def fill(blank):
        if blank[1] not in values:
            raise SystemExit(f"Error: set {blank[1]}")  # stop before touching the cluster «missing»
        return str(values[blank[1]])
    return re.sub(r"{{ (\\w+) }}", fill, chart)


def send(place, yaml, note):
    history[place].append(yaml)  # Helm keeps this in a Secret in the cluster «history»
    print(f"{place} revision {len(history[place])} ({note}): " + yaml.replace("\\n", ", "))


def upgrade(place, values, before=None):
    yaml = render(values)
    if before:
        print(f"{place} hook: {before}")  # must finish before anything else changes «hook»
    send(place, yaml, "install" if not history[place] else "upgrade")


def rollback(place, revision):  # send the saved YAML again, as a new revision «rollback»
    send(place, history[place][revision - 1], f"rollback to {revision}")


upgrade("staging", staging) «install»
upgrade("production", production)  # same recipe, other settings «prod»
upgrade("production", production | {"image": "1.1"}, before="add a column") «upgrade»
upgrade("production", production | {"image": "1.2"})  # this image doesn't exist «bad»
rollback("production", 2)
library = {("shop", "1.1"): chart}  # helm push: others can use the recipe «share»
print("in the library:", list(library))
`,
  go: `
package main

import ("fmt"; "os"; "strings"; "text/template") // Helm uses this same template package

const chart = "replicas: {{ .replicas }}, host: {{ .host }}, image: shop:{{ .image }}" // the recipe «chart»

type Values map[string]any

var staging = Values{"replicas": 1, "host": "staging.shop.com", "image": "1.0"} // only the differences «values»
var history = map[string][]string{} // every version ever sent, per release

func render(v Values) string { // recipe + settings = finished YAML «render»
	var out strings.Builder
	t := template.Must(template.New("shop").Option("missingkey=error").Parse(chart))
	if err := t.Execute(&out, v); err != nil {
		fmt.Println("Error:", err) // stop before touching the cluster «missing»
		os.Exit(1)
	}
	return out.String()
}

func send(place, yaml, note string) {
	history[place] = append(history[place], yaml) // Helm keeps this in a Secret in the cluster «history»
	fmt.Printf("%s revision %d (%s): %s\\n", place, len(history[place]), note, yaml)
}

func main() {
	send("staging", render(staging), "install") «install»
	prod := Values{"replicas": 4, "host": "shop.com", "image": "1.0"}
	send("production", render(prod), "install") // same recipe, other settings «prod»
	fmt.Println("production hook: add a column") // must finish before the upgrade starts «hook»
	prod["image"] = "1.1"
	send("production", render(prod), "upgrade") «upgrade»
	prod["image"] = "1.2" // this image doesn't exist «bad»
	send("production", render(prod), "upgrade")
	send("production", history["production"][1], "rollback to 2") // the saved YAML, sent again «rollback»
	library := map[string]string{"shop 1.1": chart} // helm push: others can use the recipe «share»
	fmt.Println("charts in the library:", len(library))
}
`,
  yaml: `
# templates/deployment.yaml: normal YAML with blanks «chart»
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Release.Name }}
spec:
  replicas: {{ .Values.replicas }} «render»
  selector:
    matchLabels: { app: {{ .Release.Name }} }
  template:
    metadata:
      labels: { app: {{ .Release.Name }} }
    spec:
      containers:
        - name: shop
          # "required" stops Helm if nobody filled this in «missing»
          image: "ghcr.io/example/shop:{{ required "set image.tag" .Values.image.tag }}"
          env:
            - { name: HOST, value: {{ .Values.host | quote }} }
---
# values.yaml: the defaults, used for staging «values»
replicas: 1
host: staging.shop.com
image: { tag: "1.1" }
---
# values-prod.yaml: only what is different in production «prod»
replicas: 4
host: shop.com
---
# templates/migrate.yaml (top part): a Job that runs before each upgrade «hook»
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ .Release.Name }}-migrate
  annotations:
    helm.sh/hook: pre-upgrade
    helm.sh/hook-delete-policy: before-hook-creation
`,
  shell: `
# See the finished YAML. Nothing is changed in the cluster «render»
helm template shop ./shop -f values-prod.yaml

# Install it in staging, with the defaults from values.yaml «install»
helm install shop ./shop -n staging --create-namespace

# Install or upgrade production. If the pods don't get ready, go back «prod»
helm upgrade --install shop ./shop -n production --create-namespace \\
  -f values-prod.yaml --rollback-on-failure --timeout 5m

# What would change? (needs the helm-diff plugin) «upgrade»
helm diff upgrade shop ./shop -n production -f values-prod.yaml

# Every version, and which settings are used now «history»
helm history shop -n production
helm get values shop -n production

# Go back to revision 2. This makes a new revision «rollback»
helm rollback shop 2 -n production --wait

# Share the chart in a registry. The version comes from Chart.yaml «share»
helm package ./shop
helm push shop-1.1.0.tgz oci://ghcr.io/example/charts
helm install shop oci://ghcr.io/example/charts/shop --version 1.1.0
`,
};

const anti = {
  python: `
staging = {"copies": 1, "host": "staging.shop.com", "memory": 256, "name": "shop-staging"}
production = dict(staging, copies=4, host="shop.com", name="shop")  # copy, change 3 lines «copy»


def different():
    return [key for key in staging if staging[key] != production[key]]


print("different on day 1:", different())
staging["memory"] = 512  # the fix goes into one folder only «fix»
needs = 400  # MB that the new version uses
for name, files in [("staging", staging), ("production", production)]:
    ok = files["memory"] >= needs
    print(f"{name}: {'works' if ok else 'OOMKilled'} with {files['memory']} MB") «crash»
print("different now:", different(), "- which ones are on purpose?") «drift»
old_versions = []  # kubectl apply keeps no list of releases
print("versions to go back to:", len(old_versions)) «noundo»
`,
  go: `
package main

import "fmt"

type Files struct{ copies int; host string; memory int }

func main() {
	staging := Files{1, "staging.shop.com", 256}
	production := staging // copy the folder, then change a few lines «copy»
	production.copies, production.host = 4, "shop.com"

	staging.memory = 512 // the fix goes into one folder only «fix»
	const needs = 400    // MB that the new version uses
	fmt.Println("staging works:", staging.memory >= needs)
	fmt.Println("production works:", production.memory >= needs) «crash»

	fmt.Printf("staging    %+v\\nproduction %+v\\n", staging, production)
	fmt.Println("which differences are on purpose? the files don't say") «drift»
	var oldVersions []Files // kubectl apply keeps no list of releases
	fmt.Println("versions to go back to:", len(oldVersions)) «noundo»
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
