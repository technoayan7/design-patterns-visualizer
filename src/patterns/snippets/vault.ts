import type { PatternSnippets } from "../types";

// Every password here is made up.
const code = {
  python: `
import base64

k8s_secret = base64.b64encode(b"shop-fake-pw").decode() «secret»
print("Secret:", k8s_secret, "-> anyone can turn it back:", base64.b64decode(k8s_secret).decode()) «base64»

real_badges = {"badge-1": "shop-api", "badge-2": "blog"}  # Kubernetes knows which badges are real
may_ask_for = {"shop-api": "shop-db"}  # Vault's policies: who may get what
db_users = {}  # user -> the minute it stops working
audit, vault = [], {"sealed": False}


def ask(badge, now):  # a pod shows its badge to Vault «login»
    if vault["sealed"]:
        return "503: Vault is sealed" «sealed»
    who = real_badges.get(badge)  # Kubernetes, is this badge real? «check»
    if who not in may_ask_for:
        audit.append(f"{now}: {who} was refused")
        return f"403: {who} may not have this"
    user = f"v-{who}-{len(audit) + 1}"
    db_users[user] = now + 60  # a new user, only for this pod, for 60 minutes «lease»
    audit.append(f"{now}: {who} got {user}")  # every request is written down «audit»
    return user


def works(user, now):  # the database checks the end time «use»
    return db_users.get(user, 0) > now


print("the blog asks:", ask("badge-2", 0))
user = ask("badge-1", 0)
db_users[user] = 40 + 60  # after 40 minutes the pod asks for one more hour «renew»
print(user, "works at minute 90:", works(user, 90))
db_users.pop(user)  # it leaked: Vault deletes this one user, nobody else notices «revoke»
print(user, "works after the leak:", works(user, 91))
fresh = ask("badge-1", 91)
vault["sealed"] = True
print("sealed:", ask("badge-1", 95), "| but", fresh, "still works:", works(fresh, 95))
vault["sealed"] = len({"key 1", "key 4", "key 5"}) < 3  # any 3 of the 5 keys open it «unseal»
print("the pod is gone, nobody renews:", works(fresh, 152)) «expire»
print("log:", audit)
`,
  go: `
package main

import ("encoding/base64"; "fmt")

var realBadges = map[string]string{"badge-1": "shop-api", "badge-2": "blog"} // Kubernetes knows them
var mayAskFor = map[string]string{"shop-api": "shop-db"} // Vault's policies: who may get what
var dbUsers = map[string]int{} // user -> the minute it stops working
var audit []string
var sealed bool

func ask(badge string, now int) string { // a pod shows its badge to Vault «login»
	if sealed { return "503: Vault is sealed" } «sealed»
	who := realBadges[badge] // Kubernetes, is this badge real? «check»
	if mayAskFor[who] == "" { return "403: " + who + " may not have this" }
	user := fmt.Sprintf("v-%s-%d", who, len(audit)+1)
	dbUsers[user] = now + 60 // a new user, only for this pod, for 60 minutes «lease»
	audit = append(audit, fmt.Sprintf("%d: %s got %s", now, who, user)) // all written down «audit»
	return user
}

func works(user string, now int) bool { return dbUsers[user] > now } // the database checks «use»

func main() {
	secret := base64.StdEncoding.EncodeToString([]byte("shop-fake-pw")) «secret»
	plain, _ := base64.StdEncoding.DecodeString(secret) // no key needed: this is not a lock «base64»
	fmt.Println("Secret:", secret, "-> anyone can turn it back:", string(plain))
	fmt.Println("the blog asks:", ask("badge-2", 0))
	user := ask("badge-1", 0)
	dbUsers[user] = 40 + 60 // after 40 minutes the pod asks for one more hour «renew»
	fmt.Println(user, "works at minute 90:", works(user, 90))
	delete(dbUsers, user) // it leaked: Vault deletes this one user, nobody else notices «revoke»
	fmt.Println(user, "works after the leak:", works(user, 91))
	fresh := ask("badge-1", 91)
	sealed = true
	fmt.Println("sealed:", ask("badge-1", 95), "| but", fresh, "still works:", works(fresh, 95))
	keys := []string{"key 1", "key 4", "key 5"}
	sealed = len(keys) < 3 // any 3 of the 5 keys open it «unseal»
	fmt.Println("the pod is gone, nobody renews:", works(fresh, 152)) «expire»
	fmt.Println("log:", audit)
}
`,
  yaml: `
apiVersion: v1
kind: ServiceAccount                 # the pod's badge «login»
metadata: { name: shop-api, namespace: shop }
---
apiVersion: apps/v1
kind: Deployment
metadata: { name: shop-api, namespace: shop }
spec:
  replicas: 1
  selector: { matchLabels: { app: shop-api } }
  template:
    metadata:
      labels: { app: shop-api }
      annotations:                   # Way 1: Vault adds a helper (agent) to the pod
        vault.hashicorp.com/agent-inject: "true"
        vault.hashicorp.com/role: shop-api «check»
        vault.hashicorp.com/agent-inject-secret-db: database/creds/shop-db «lease»
        # The app reads the file /vault/secrets/db, and reads it again when it changes «use»
        vault.hashicorp.com/agent-inject-template-db: |
          {{- with secret "database/creds/shop-db" -}}
          postgresql://{{ .Data.username }}:{{ .Data.password }}@db.shop:5432/shop
          {{- end }}
    spec:
      serviceAccountName: shop-api
      containers:
        - { name: api, image: "ghcr.io/example/shop-api:1.0" }
---
# Way 2: the Vault Secrets Operator writes a normal Kubernetes Secret and keeps it fresh «secret»
apiVersion: secrets.hashicorp.com/v1beta1
kind: VaultDynamicSecret
metadata: { name: shop-db, namespace: shop }
spec:
  vaultAuthRef: shop-api             # a VaultAuth with the role above
  mount: database
  path: creds/shop-db
  destination: { name: shop-db, create: true }
  rolloutRestartTargets:             # restart the app when the password changes «renew»
    - { kind: Deployment, name: shop-api }
`,
  shell: `
# The plain way. base64 is only another way to write it, not a lock «secret»
kubectl create secret generic shop-db -n shop --from-literal=password=shop-fake-pw
kubectl get secret shop-db -n shop -o jsonpath='{.data.password}' | base64 -d «base64»

# Who may log in to Vault: only this service account «check»
vault auth enable kubernetes
vault write auth/kubernetes/config kubernetes_host=https://kubernetes.default.svc
vault write auth/kubernetes/role/shop-api audience=https://kubernetes.default.svc \\
  bound_service_account_names=shop-api bound_service_account_namespaces=shop \\
  policies=shop-db ttl=1h

# What it may do there: read this one path
echo 'path "database/creds/shop-db" { capabilities = ["read"] }' | vault policy write shop-db -

# Let Vault make users in the database, for 1 hour each «lease»
vault secrets enable database
vault write database/config/shop allowed_roles=shop-db \\
  plugin_name=postgresql-database-plugin username=vault password=not-a-real-one \\
  connection_url='postgresql://{{username}}:{{password}}@db.shop:5432/shop'
vault write database/roles/shop-db db_name=shop default_ttl=1h max_ttl=24h \\
  creation_statements="CREATE ROLE \\"{{name}}\\" LOGIN PASSWORD '{{password}}' VALID UNTIL '{{expiration}}';
    GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA public TO \\"{{name}}\\";"

vault read database/creds/shop-db              # a new user and a lease_id «use»
vault lease renew LEASE_ID                     # one more hour «renew»
vault lease revoke LEASE_ID                    # it leaked: delete this one now «revoke»
vault lease revoke -prefix database/creds/shop-db   # or all of them

vault audit enable file file_path=/vault/audit/audit.log   # write down every request «audit»

vault status                                   # is it sealed? «sealed»
vault operator unseal                          # run it 3 times, with 3 different keys «unseal»
`,
};

const anti = {
  python: `
repo = {"config.yaml": "db_password: shop-fake-pw"}  # committed "just for now" «git»
password = repo["config.yaml"].split(": ")[1]
services = {f"service-{n}": password for n in range(1, 13)}  # all 12 use the same one «same»
copies = ["Git", "12 images", "the build logs", "9 old laptops"]
print("copies nobody can count:", copies)
print("age of the password:", 3, "years")  # changing it is scary, so nobody does «years»

stolen = password  # an old laptop is sold, with the code still on it «leak»
db_password = password
print("stranger gets in:", stolen == db_password)
print("the database log says:", ["shop"] * 3, "- who of these was the stranger?")

db_password = "new-fake-pw"  # change it now, everywhere, at once «change»
updated = ["service-1", "service-2", "service-3", "service-4"]
for name in updated:
    services[name] = db_password
down = [name for name, pw in services.items() if pw != db_password]
print("down until someone updates them:", len(down), "of", len(services))
`,
  go: `
package main

import "fmt"

func main() {
	password := "shop-fake-pw" // committed to Git "just for now" «git»
	services := map[int]string{}
	for n := 1; n <= 12; n++ {
		services[n] = password // all 12 use the same one «same»
	}
	fmt.Println("age of the password: 3 years") // changing it is scary, so nobody does «years»

	stolen, dbPassword := password, password // an old laptop is sold, with the code on it «leak»
	fmt.Println("stranger gets in:", stolen == dbPassword)

	dbPassword = "new-fake-pw" // change it now, everywhere, at once «change»
	for n := 1; n <= 4; n++ {
		services[n] = dbPassword
	}
	down := 0
	for _, pw := range services {
		if pw != dbPassword {
			down++
		}
	}
	fmt.Println("down until someone updates them:", down, "of", len(services))
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
