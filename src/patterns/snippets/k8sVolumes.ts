import type { PatternSnippets } from "../types";

const code = {
  python: `
disks = {}  # in the cloud, outside every pod: disk name -> data
claims = {}  # claim name -> disk name
plugged = {}  # disk name -> the one node that uses it now
snapshots = {}


def claim(pod):  # each pod name has its own claim «claim»
    name = f"data-{pod}"
    if name not in claims:
        disk = f"disk-{'AB'[len(disks)]}"  # the StorageClass makes a new disk «class»
        disks[disk], claims[name] = [], disk
    return claims[name]


def start(pod, node):
    disk = claim(pod)
    if plugged.get(disk, node) != node:
        print(f"{pod} on {node}: {disk} is in use on {plugged[disk]}") «share»
        return None
    plugged[disk] = node  # attach the disk, then start «mount»
    print(f"{pod} on {node} finds {len(disks[disk])} orders on {disk}") «back»
    return disks[disk]


def stop(pod):  # the pod is gone, its claim and its disk are not «crash»
    plugged.pop(claims[f"data-{pod}"], None)


db = start("db-0", "node-1")
db += ["order 1", "order 2", "order 3"] «write»
stop("db-0")
start("db-0", "node-1")
start("db-0", "node-2")  # someone else wants it while it's in use
stop("db-0")  # drain node-1: let go of the disk first «move»
start("db-0", "node-2")
start("db-1", "node-1")  # the second pod gets its own, empty disk «each»
snapshots["02:00"] = list(disks["disk-A"])  # a copy at one moment «snapshot»
stop("db-0")
disk, policy = claims.pop("data-db-0"), "Delete"  # someone deletes the claim «delete»
if policy == "Delete":  # with "Retain" the disk would stay «reclaim»
    del disks[disk]
print("disks left:", list(disks), "| in the snapshot:", len(snapshots["02:00"]), "orders")
`,
  go: `
package main

import "fmt"

var disks = map[string][]string{} // in the cloud, outside every pod: disk name -> data
var claims = map[string]string{}  // claim name -> disk name
var plugged = map[string]string{} // disk name -> the one node that uses it now

func claim(pod string) string { // each pod name has its own claim «claim»
	name := "data-" + pod
	if claims[name] == "" {
		claims[name] = "disk-" + string("AB"[len(claims)]) // the StorageClass makes a new disk «class»
	}
	return claims[name]
}

func start(pod, node string) {
	disk := claim(pod)
	if at := plugged[disk]; at != "" && at != node {
		fmt.Printf("%s on %s: %s is in use on %s\\n", pod, node, disk, at) «share»
		return
	}
	plugged[disk] = node // attach the disk, then start «mount»
	fmt.Printf("%s on %s finds %d orders on %s\\n", pod, node, len(disks[disk]), disk) «back»
}

func stop(pod string) { delete(plugged, claims["data-"+pod]) } // the disk is not deleted «crash»

func main() {
	start("db-0", "node-1")
	disks["disk-A"] = append(disks["disk-A"], "order 1", "order 2", "order 3") «write»
	stop("db-0")
	start("db-0", "node-1")
	start("db-0", "node-2") // someone else wants it while it's in use
	stop("db-0") // drain node-1: let go of the disk first «move»
	start("db-0", "node-2")
	start("db-1", "node-1") // the second pod gets its own, empty disk «each»
	snapshot := append([]string{}, disks["disk-A"]...) // a copy at one moment «snapshot»
	delete(claims, "data-db-0") // someone deletes the claim «delete»
	delete(disks, "disk-A") // policy "Delete". With "Retain" it would stay «reclaim»
	fmt.Println("orders on the disk:", len(disks["disk-A"]), "| in the snapshot:", len(snapshot))
}
`,
  yaml: `
apiVersion: storage.k8s.io/v1
kind: StorageClass «class»
metadata: { name: fast }
provisioner: ebs.csi.aws.com             # who makes the disk (here: AWS)
parameters: { type: gp3, encrypted: "true" }
reclaimPolicy: Retain                    # keep the disk if the claim is deleted «reclaim»
volumeBindingMode: WaitForFirstConsumer  # make it in the zone where the pod runs
allowVolumeExpansion: true               # you can ask for more space later
---
apiVersion: v1
kind: Service                            # gives each pod a steady address: db-0.db
metadata: { name: db }
spec: { clusterIP: None, selector: { app: db }, ports: [{ port: 5432 }] }
---
apiVersion: apps/v1
kind: StatefulSet «back»
metadata: { name: db }
spec:
  serviceName: db
  replicas: 2                            # db-0 and db-1. Copying data is up to Postgres
  selector: { matchLabels: { app: db } }
  template:
    metadata: { labels: { app: db } }
    spec:
      containers:
        - name: postgres
          image: postgres:18
          env:
            - name: POSTGRES_PASSWORD
              valueFrom: { secretKeyRef: { name: db-login, key: password } }
          volumeMounts:                  # the disk shows up as this folder «mount»
            - { name: data, mountPath: /var/lib/postgresql }
  volumeClaimTemplates:                  # one claim per pod: data-db-0, data-db-1 «each»
    - metadata: { name: data }
      spec: «claim»
        accessModes: [ReadWriteOnce]     # one node. ReadWriteOncePod = one pod only «share»
        storageClassName: fast
        resources: { requests: { storage: 10Gi } }
`,
  shell: `
# The wish, the real disk, and who made it «claim»
kubectl get pvc,pv
kubectl get storageclass

# Prove it: write something, delete the pod, look again «write»
kubectl exec db-0 -- psql -U postgres -c "CREATE TABLE orders (id int)"
kubectl delete pod db-0 «crash»
kubectl wait --for=condition=Ready pod/db-0 --timeout=2m
kubectl exec db-0 -- psql -U postgres -c '\\dt' «back»

# Empty a node for a repair. The disk moves along «move»
kubectl drain node-1 --ignore-daemonsets --delete-emptydir-data
kubectl get volumeattachments            # which disk is plugged into which node

# Stuck? The events tell you why (Multi-Attach, wrong zone, ...) «share»
kubectl describe pod db-0

# A snapshot (needs the snapshot controller and a VolumeSnapshotClass) «snapshot»
kubectl apply -f - <<'EOF'
apiVersion: snapshot.storage.k8s.io/v1
kind: VolumeSnapshot
metadata: { name: db-0-monday }
spec:
  volumeSnapshotClassName: ebs-snapshots
  source: { persistentVolumeClaimName: data-db-0 }
EOF

# Keep this disk even if its claim is deleted «reclaim»
kubectl patch pv NAME_OF_THE_VOLUME \\
  -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'
`,
};

const anti = {
  python: `
class Container:
    def __init__(self):
        self.files = []  # a fresh container starts with only the image


class Pod:
    def __init__(self):
        self.container = Container()
        self.empty_dir = []  # lives as long as the pod


pod, lost = Pod(), 0
pod.container.files += ["order 1", "order 2", "order 3"]  # written inside the container «inside»
print("saved:", len(pod.container.files))
lost += len(pod.container.files)
pod.container = Container()  # crash: a new container from the image «restart»
print("after the crash:", len(pod.container.files))

pod.empty_dir += [f"order {n}" for n in range(4, 9)]  # second try: a scratch folder «emptydir»
pod.container = Container()
print("scratch folder after a crash:", len(pod.empty_dir))
lost += len(pod.empty_dir)
pod = Pod()  # the node is updated: a new pod somewhere else «gone»
print("scratch folder after a move:", len(pod.empty_dir))
print("customers who call:", lost) «calls»
`,
  go: `
package main

import "fmt"

type Pod struct {
	files    []string // inside the container: gone when the container restarts
	emptyDir []string // a scratch folder: gone when the pod goes
}

func main() {
	pod, lost := Pod{}, 0
	pod.files = append(pod.files, "order 1", "order 2", "order 3") «inside»
	fmt.Println("saved:", len(pod.files))
	lost += len(pod.files)
	pod.files = nil // crash: a new container from the image «restart»
	fmt.Println("after the crash:", len(pod.files))

	pod.emptyDir = make([]string, 5) // second try: 5 orders in a scratch folder «emptydir»
	pod.files = nil
	fmt.Println("scratch folder after a crash:", len(pod.emptyDir))
	lost += len(pod.emptyDir)
	pod = Pod{} // the node is updated: a new pod somewhere else «gone»
	fmt.Println("scratch folder after a move:", len(pod.emptyDir))
	fmt.Println("customers who call:", lost) «calls»
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
