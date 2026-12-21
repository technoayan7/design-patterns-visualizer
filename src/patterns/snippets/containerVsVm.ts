import type { PatternSnippets } from "../types";

const code = {
  python: `
SERVER_GB = 16.0  # RAM of one physical server «server»
HYPERVISOR_GB = 2.0  # VMs: a hypervisor slices up the hardware «hypervisor»
GUEST_OS_GB = 2.0  # every VM boots its own full OS and kernel «guest-os»
HOST_OS_GB = 1.5  # containers: one host OS, one shared kernel «kernel»
RUNTIME_GB = 0.5  # namespaces + cgroups fence off each container «runtime»
APP_GB = 0.5  # libraries + the app itself, needed either way
START_SECONDS = {"vm": 60, "container": 1}  # boot an OS vs start a process «start»


def base(kind):  # paid once per server
    return HYPERVISOR_GB if kind == "vm" else HOST_OS_GB + RUNTIME_GB


def per_copy(kind):  # paid for every copy
    return GUEST_OS_GB + APP_GB if kind == "vm" else APP_GB


def capacity(kind):
    return int((SERVER_GB - base(kind)) // per_copy(kind)) «density»


def kernel_bug_hits(kind, copies):
    return copies if kind == "container" else 1  # one kernel shared by all, or one per VM «isolation»


for kind in ("vm", "container"):
    print(f"{kind}: {per_copy(kind)} GB per copy, starts in ~{START_SECONDS[kind]} s, {capacity(kind)} copies fit")
    started = min(10, capacity(kind) - 2)  # 2 copies running, start 10 more «more»
    print(f"  start 10 more: {started} started, {10 - started} out of memory")
    print(f"  a kernel bug hits {kernel_bug_hits(kind, 2 + started)} copies")
`,
  go: `
package main

import "fmt"

const (
	serverGB     = 16.0 // RAM of one physical server «server»
	hypervisorGB = 2.0  // VMs: a hypervisor slices up the hardware «hypervisor»
	guestOSGB    = 2.0  // every VM boots its own full OS and kernel «guest-os»
	hostOSGB     = 1.5  // containers: one host OS, one shared kernel «kernel»
	runtimeGB    = 0.5  // namespaces + cgroups fence off each container «runtime»
	appGB        = 0.5  // libraries + the app itself, needed either way
)

var startSeconds = map[string]int{"vm": 60, "container": 1} // boot an OS vs start a process «start»

func base(kind string) float64 { // paid once per server
	if kind == "vm" {
		return hypervisorGB
	}
	return hostOSGB + runtimeGB
}

func perCopy(kind string) float64 { // paid for every copy
	if kind == "vm" {
		return guestOSGB + appGB
	}
	return appGB
}

func capacity(kind string) int {
	return int((serverGB - base(kind)) / perCopy(kind)) «density»
}

func kernelBugHits(kind string, copies int) int {
	if kind == "container" {
		return copies // one kernel shared by all containers «isolation»
	}
	return 1 // each VM has its own kernel
}

func main() {
	for _, kind := range []string{"vm", "container"} {
		fmt.Printf("%s: %.1f GB per copy, starts in ~%d s, %d copies fit\\n", kind, perCopy(kind), startSeconds[kind], capacity(kind))
		started := min(10, capacity(kind)-2) // 2 copies running, start 10 more «more»
		fmt.Printf("  start 10 more: %d started, %d out of memory\\n", started, 10-started)
		fmt.Printf("  a kernel bug hits %d copies\\n", kernelBugHits(kind, 2+started))
	}
}
`,
  shell: `
# A VM boots a whole operating system first
$ time virsh start shop-vm && ssh shop-vm 'python3 app.py' «guest-os»
Domain 'shop-vm' started
real    0m58.214s

# A container is just a process on the host's kernel
$ time docker run --rm shop-api:1 python -c "print('up')" «start»
up
real    0m0.812s

$ docker run --rm alpine uname -r     # same kernel as the host «kernel»
6.8.0-45-generic
$ uname -r
6.8.0-45-generic

$ docker run -d --memory=512m --cpus=0.5 shop-api:1   # cgroups cap it «runtime»
$ docker stats --no-stream «density»
NAME         CPU %   MEM USAGE / LIMIT
shop-api-1   0.4%    61MiB / 512MiB
shop-api-2   0.3%    58MiB / 512MiB
`,
};

const anti = {
  python: `
server = {"python": "3.8"}  # ONE Python, shared by every app on the box «install»
laptop = {"python": "3.12"}
apps = {"shop-api": "3.12", "reports": "3.8"}  # the Python each app needs «versions»


def check(where, machine, names):
    for name in names:
        needs = apps[name]
        ok = machine["python"] == needs
        print(f"  {where} {name}: needs {needs}, has {machine['python']} -> {'ok' if ok else 'CRASH'}")


print("install both apps on the bare server:")
check("prod-1", server, apps)
check("laptop", laptop, ["shop-api"])  # works on my machine «laptop»
print("upgrade the server's Python for shop-api:")
server["python"] = "3.12"  # fixes one app, breaks the other «upgrade»
check("prod-1", server, apps)
print("now repeat every change by hand on prod-2, prod-3 ...") «manual»
`,
  go: `
package main

import "fmt"

var apps = map[string]string{"shop-api": "3.12", "reports": "3.8"} // the Python each app needs «versions»
var names = []string{"shop-api", "reports"}

func check(where, python string, list []string) {
	for _, name := range list {
		needs := apps[name]
		status := "ok"
		if python != needs {
			status = "CRASH"
		}
		fmt.Printf("  %s %s: needs %s, has %s -> %s\\n", where, name, needs, python, status)
	}
}

func main() {
	server := "3.8" // ONE Python, shared by every app on the box «install»
	check("prod-1", server, names)
	check("laptop", "3.12", names[:1]) // works on my machine «laptop»
	server = "3.12"                    // fixes one app, breaks the other «upgrade»
	check("prod-1", server, names)
	fmt.Println("now repeat every change by hand on prod-2, prod-3 ...") «manual»
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
