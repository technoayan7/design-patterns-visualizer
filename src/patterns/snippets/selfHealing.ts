import type { PatternSnippets } from "../types";

const code = {
  python: `
LIMIT_MB, FAILURE_THRESHOLD, MAX_BACKOFF = 512, 3, 300  # memory limit, probe and back-off settings «limit»

def healthz(state):  # liveness probe: GET /healthz «liveness»
    return state == "ok"

def kubelet(scenario):
    print(scenario + ":")
    state, mem, fails, restarts, backoff = "ok", 100, 0, 0, 10
    for t in range(7):  # the kubelet's loop: one probe every 10 s «probes»
        if scenario == "stuck" and t == 1:
            state = "deadlocked"  # still Running, answers nothing «stuck»
        elif scenario == "leak":
            mem += 150  # memory grows a little every tick «leak»
        elif scenario == "crash":
            state = "crashed"  # exits at startup: KeyError DATABASE_URL «crash»
        ready, reason = healthz(state), ""  # not ready: removed from the Service «readiness»
        fails = 0 if ready else fails + 1
        if mem > LIMIT_MB:
            reason = "OOMKilled, exit code 137" «oom»
        elif state == "crashed":
            reason = f"CrashLoopBackOff, next try in {backoff}s" «backoff»
            backoff = min(backoff * 2, MAX_BACKOFF)
        elif fails >= FAILURE_THRESHOLD:
            reason = "liveness failed 3 times" «threshold»
        if reason:
            state, mem, fails, restarts = "ok", 100, 0, restarts + 1  # fresh container «restart»
        print(f"  t={t * 10:>2}s ready={ready!s:<5} restarts={restarts}  {reason}") «ready»

for scenario in ["stuck", "leak", "crash"]:
    kubelet(scenario)
print("$ kubectl logs web-1 --previous  ->  KeyError: 'DATABASE_URL'") «logs»
`,
  go: `
package main

import "fmt"

const limitMB, failureThreshold, maxBackoff = 512, 3, 300 // memory limit, probe and back-off settings «limit»

func healthz(state string) bool { return state == "ok" } // liveness probe: GET /healthz «liveness»

func kubelet(scenario string) {
	state, mem, fails, restarts, backoff := "ok", 100, 0, 0, 10
	for t := 0; t < 7; t++ { // the kubelet's loop: one probe every 10 s «probes»
		switch {
		case scenario == "stuck" && t == 1:
			state = "deadlocked" // still Running, answers nothing «stuck»
		case scenario == "leak":
			mem += 150 // memory grows a little every tick «leak»
		case scenario == "crash":
			state = "crashed" // exits at startup: KeyError DATABASE_URL «crash»
		}
		ready, reason := healthz(state), "" // not ready: removed from the Service «readiness»
		if fails++; ready {
			fails = 0
		}
		switch {
		case mem > limitMB:
			reason = "OOMKilled, exit code 137" «oom»
		case state == "crashed":
			reason = fmt.Sprintf("CrashLoopBackOff, next try in %ds", backoff) «backoff»
			backoff = min(backoff*2, maxBackoff)
		case fails >= failureThreshold:
			reason = "liveness failed 3 times" «threshold»
		}
		if reason != "" {
			state, mem, fails, restarts = "ok", 100, 0, restarts+1 // fresh container «restart»
		}
		fmt.Printf("%-5s t=%2ds ready=%-5v restarts=%d  %s\\n", scenario, t*10, ready, restarts, reason) «ready»
	}
}

func main() {
	for _, s := range []string{"stuck", "leak", "crash"} {
		kubelet(s)
	}
	fmt.Println("$ kubectl logs web-1 --previous  ->  KeyError: 'DATABASE_URL'") «logs»
}
`,
  yaml: `
apiVersion: v1
kind: Pod
metadata:
  name: web-1
spec:
  restartPolicy: Always          # restart with back-off: 10 s, 20 s … 5 min «backoff»
  containers:
    - name: api
      image: shop-api:v1
      livenessProbe:             # stuck? restart me «liveness»
        httpGet: { path: /healthz, port: 8000 }
        periodSeconds: 10
        failureThreshold: 3      # 3 misses in a row = restart «threshold»
      readinessProbe:            # not ready? no traffic «readiness»
        httpGet: { path: /ready, port: 8000 }
        periodSeconds: 5
      resources:
        requests: { cpu: 250m, memory: 256Mi }
        limits: { memory: 512Mi }  # above this: OOMKilled «limit»
`,
  shell: `
$ kubectl get pods «probes»
NAME    READY   STATUS             RESTARTS      AGE
web-1   0/1     CrashLoopBackOff   4 (80s ago)   6m «backoff»
web-2   1/1     Running            0             6m

$ kubectl describe pod web-1 «oom»
    Last State:  Terminated
      Reason:    OOMKilled
      Exit Code: 137
  Warning  Unhealthy  kubelet  Liveness probe failed: context deadline exceeded «threshold»
  Normal   Killing    kubelet  Container api failed liveness probe, will be restarted «restart»

$ kubectl logs web-1 --previous «logs»
KeyError: 'DATABASE_URL'
`,
};

const anti = {
  python: `
NODE_MEMORY_MB = 8000  # no limits: every app shares this «noprobes»

def status(app):
    return "Running" if app["process"] else "killed"  # all Kubernetes can see

apps = {name: {"process": True, "answers": True, "mem": 200} for name in ["web-1", "web-2", "reports"]}

apps["web-1"]["answers"] = False  # deadlocked, but the process is alive «stuck»
for hour in [1, 2, 8]:
    print(f"after {hour}h: web-1 {status(apps['web-1'])}, restarts 0, still gets traffic") «forever»

apps["web-2"]["mem"] = 6800  # leaks, and nothing stops it «leak»
used = sum(a["mem"] for a in apps.values())
print(f"node memory: {used} of {NODE_MEMORY_MB} MB")
if used > NODE_MEMORY_MB * 0.9:
    for name in ["web-2", "reports"]:
        apps[name]["process"] = False  # the kernel kills processes, innocent ones too «node»
print({name: status(a) for name, a in apps.items()})
`,
  go: `
package main

import "fmt"

const nodeMemoryMB = 8000 // no limits: every app shares this «noprobes»

type App struct {
	Process bool
	MemMB   int
}

func status(a *App) string {
	if a.Process {
		return "Running" // all Kubernetes can see
	}
	return "killed"
}

func main() {
	web1, web2, reports := &App{true, 200}, &App{true, 200}, &App{true, 200}
	answers := false // web-1 deadlocked, but the process is alive «stuck»
	for _, hour := range []int{1, 2, 8} {
		fmt.Printf("after %dh: web-1 %s, answers=%v, restarts 0\\n", hour, status(web1), answers) «forever»
	}
	web2.MemMB = 6800 // leaks, and nothing stops it «leak»
	used := web1.MemMB + web2.MemMB + reports.MemMB
	fmt.Printf("node memory: %d of %d MB\\n", used, nodeMemoryMB)
	if used > nodeMemoryMB*9/10 {
		web2.Process, reports.Process = false, false // the kernel kills innocent apps too «node»
	}
	fmt.Println("web-2:", status(web2), " reports:", status(reports))
}
`,
  yaml: `
apiVersion: v1
kind: Pod
metadata:
  name: web-1
spec:
  containers:
    - name: api
      image: shop-api:v1
      # no livenessProbe: a deadlocked app stays "Running" «forever»
      # no readinessProbe: it keeps getting traffic «stuck»
      # no resources.limits: a leak can use the whole node «leak»
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
