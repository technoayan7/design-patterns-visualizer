import type { PatternSnippets } from "../types";

const code = {
  python: `
git = [{"shop-api": ("1.4.0", 3), "old-worker": ("1.0", 1)}]  # every commit, newest last «wish»
cluster = dict(git[0])
auto_sync, broken = True, {"1.6.0"}


def look(who=None):  # Argo CD does this every few minutes, or when a webhook rings
    wish = git[-1]
    if wish == cluster: «compare»
        return print("  Synced")
    print("  OutOfSync:", {app for app in wish | cluster if wish.get(app) != cluster.get(app)}) «notice»
    if not auto_sync and not who:
        return print("  waiting for somebody to click Sync") «wait»
    cluster.update(wish)  # Kubernetes swaps the copies one by one «sync»
    for app in cluster.keys() - wish.keys():
        del cluster[app]  # not on the list anymore «prune»
    image, copies = cluster["shop-api"]
    print(f"  Synced, {'Degraded' if image in broken else 'Healthy'}: {image} x{copies}") «health»


def commit(message, **apps):
    wish = {**git[-1], **{name.replace("_", "-"): value for name, value in apps.items()}}
    git.append({name: value for name, value in wish.items() if value})
    print("commit:", message)


look()
commit("shop-api 1.5.0", shop_api=("1.5.0", 3))  # all the pipeline does «commit»
look()
commit("remove old-worker", old_worker=None)
look()
print("Ravi: kubectl scale --replicas=1")
cluster["shop-api"] = ("1.5.0", 1) «drift»
look()  # back to 3, without anybody asking «heal»
commit("shop-api 1.6.0", shop_api=("1.6.0", 3)) «bad»
look()
commit("Revert 1.6.0", shop_api=git[-2]["shop-api"]) «revert»
look()
print("history:", [wish["shop-api"][0] for wish in git]) «log»
`,
  go: `
package main

import "fmt"

type App struct {
	Image  string
	Copies int
}

var git = []map[string]App{{"shop-api": {"1.4.0", 3}, "old-worker": {"1.0", 1}}} // newest last «wish»
var cluster = map[string]App{"shop-api": {"1.4.0", 3}, "old-worker": {"1.0", 1}}
var autoSync = true

func look() { // Argo CD does this every few minutes, or when a webhook rings
	wish := git[len(git)-1]
	for _, name := range []string{"shop-api", "old-worker"} {
		have := cluster[name]
		want, listed := wish[name]
		if want == have { «compare»
			continue
		}
		fmt.Printf("  OutOfSync: %s is %v, list says %v\\n", name, have, want) «notice»
		if !autoSync {
			fmt.Println("  waiting for somebody to click Sync") «wait»
		} else if !listed {
			delete(cluster, name) // not on the list anymore «prune»
		} else {
			cluster[name] = want // Kubernetes swaps the copies one by one «sync»
		}
	}
	fmt.Println("  Synced, healthy:", cluster["shop-api"].Image != "1.6.0") «health»
}

func main() {
	look()
	git = append(git, map[string]App{"shop-api": {"1.5.0", 3}}) // the pipeline's only job «commit»
	look()
	cluster["shop-api"] = App{"1.5.0", 1} // Ravi: kubectl scale --replicas=1 «drift»
	look() «heal»
	git = append(git, map[string]App{"shop-api": {"1.6.0", 3}}) // crashes at start «bad»
	look()
	git = append(git, git[len(git)-2]) // git revert «revert»
	look()
	fmt.Println("commits in the diary:", len(git)) «log»
}
`,
  yaml: `
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: shop-api
  namespace: argocd            # where Argo CD itself lives
spec:
  project: default
  source:                      # the list «wish»
    repoURL: https://github.com/example/shop-config.git
    targetRevision: main
    path: apps/shop-api/production
  destination:                 # the house «compare»
    server: https://kubernetes.default.svc
    namespace: shop
  syncPolicy:
    automated:                 # leave this out and it waits for a click «sync»
      prune: true              # delete what's no longer in Git «prune»
      selfHeal: true           # undo changes made by hand «heal»
    syncOptions:
      - CreateNamespace=true
    retry:
      limit: 5
      backoff: { duration: 5s, factor: 2, maxDuration: 3m }
---
# apps/shop-api/production/kustomization.yaml, in the config repo
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
  - deployment.yaml
  - service.yaml
images:
  - name: shop-api
    newName: 123456789012.dkr.ecr.eu-west-1.amazonaws.com/shop-api
    newTag: "1.5.0"            # the one line the pipeline changes «commit»
`,
  shell: `
# last step of the pipeline: one commit, no key to the cluster
$ cd shop-config/apps/shop-api/production
$ kustomize edit set image shop-api=$REGISTRY/shop-api:1.5.0
$ git commit -am "shop-api 1.5.0" && git push «commit»

$ argocd app get shop-api «notice»
Sync Status:    OutOfSync from main (4e1c9a2)
Health Status:  Healthy

$ argocd app diff shop-api       # what would change? «compare»
<         image: .../shop-api:1.4.0
>         image: .../shop-api:1.5.0

# only needed when auto-sync is off
$ argocd app sync shop-api --prune «wait»
$ argocd app wait shop-api --health --timeout 300 «health»

# a bad version: undo it in Git, not in the cluster
$ git revert --no-edit HEAD && git push «revert»

$ argocd app history shop-api «log»
`,
};

const anti = {
  python: `
files_in_git = {"image": "1.4.0", "memory": 256}
cluster = {}
pipeline_secrets = {"KUBECONFIG": "cluster-admin"}  # the master key «key»


def pipeline(change):  # runs only when somebody pushes; never looks at the cluster
    files_in_git.update(change)
    cluster.update(files_in_git) «undo»
    print("pipeline applied:", cluster, "->", "ok" if cluster["memory"] >= 300 else "too little at night")


pipeline({})
cluster["memory"] = 512  # Ravi at 2 am: kubectl edit «edit»
print("Ravi's fix:", cluster)
print("does anybody compare? no. Git says", files_in_git["memory"], "for five days") «nobody»
pipeline({"image": "1.4.1"})  # a typo fix
print("a bad add-on prints:", pipeline_secrets) «leak»
`,
  go: `
package main

import "fmt"

type App struct {
	Image  string
	Memory int
}

var filesInGit = App{"1.4.0", 256}
var cluster App
var pipelineKey = "cluster-admin" // the master key «key»

func pipeline() { // runs only when somebody pushes; never looks at the cluster
	cluster = filesInGit «undo»
	fmt.Printf("pipeline applied: %+v, enough at night: %v\\n", cluster, cluster.Memory >= 300)
}

func main() {
	pipeline()
	cluster.Memory = 512 // Ravi at 2 am: kubectl edit «edit»
	fmt.Printf("Ravi's fix: %+v\\n", cluster)
	fmt.Println("does anybody compare? no. Git says", filesInGit.Memory, "for five days") «nobody»
	filesInGit.Image = "1.4.1" // a typo fix
	pipeline()
	fmt.Println("a bad add-on prints:", pipelineKey) «leak»
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
