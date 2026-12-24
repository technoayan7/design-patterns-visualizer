import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const DELETE = ["no", "Delete", "Retain"] as const;
type DeleteChoice = (typeof DELETE)[number];

function build(config: PatternConfig): SimStep[] {
  const move = readBool(config, "move");
  const share = readBool(config, "share");
  const del: DeleteChoice = readString(config, "del", DELETE, "no");
  const s = new Scene();

  const onDisk = (n: number) => {
    s.prop("disk0", "orders", n, "success");
    s.metric("orders on the disk", n, { tone: "success" });
  };

  s.infra("sts", 0, 0, { caption: "statefulset", title: "db", icon: "layers", props: [{ key: "wants", value: "1 pod, 1 disk" }] });
  s.infra("db0", 0, 0, { caption: "pod · postgres", title: "db-0", icon: "database", status: "busy", props: [{ key: "state", value: "waiting" }] });
  s.infra("claim0", 0, 0, {
    caption: "claim · the wish",
    title: "data-db-0",
    icon: "doc",
    props: [
      { key: "wants", value: "10 GB" },
      { key: "has", value: "nothing yet", tone: "warning" },
    ],
  });
  s.edge("sts-db0", "sts", "db0", { label: "creates" });
  s.edge("db0-claim0", "db0", "claim0", { label: "uses" });
  s.group("node1", { title: "node-1", members: ["db0"], icon: "server" });
  s.group("node2", { title: "node-2", members: [], icon: "server" });
  s.group("cluster", { title: "kubernetes cluster", members: ["sts", "claim0", "node1", "node2"], icon: "network" });
  s.metric("orders on the disk", "0");
  s.mem("db-0", "waiting for a disk", "null");
  s.step({
    title: "Write down the wish",
    narrative: "In a small shop the cashier changes every day, but the **order book** stays on the desk. The pod `db-0` is the cashier. It asks for a book with a **claim**: *10 GB, please*.",
    insight: "The claim (PersistentVolumeClaim) says *what* you need, not which disk. So the same file works in every cloud.",
    code: "claim",
    active: ["sts", "db0", "claim0"],
    packet: { edge: "sts-db0", label: "create db-0" },
    traffic: [{ edge: "db0-claim0", label: "10 GB, please", delay: 0.6 }],
  });

  s.infra("sc", 0, 0, {
    caption: "storage class",
    title: "fast",
    icon: "factory",
    props: [
      { key: "makes", value: "SSD disks" },
      { key: "policy", value: del === "Retain" ? "Retain" : "Delete" },
    ],
  });
  s.infra("disk0", 0, 0, {
    caption: "volume · cloud disk",
    title: "disk-A",
    icon: "disk",
    status: "up",
    props: [
      { key: "size", value: "10 GB" },
      { key: "orders", value: "0" },
    ],
  });
  s.group("cloud", { title: "cloud disks · zone a", members: ["disk0"], icon: "cloud" });
  s.groupMembers("cluster", ["sts", "claim0", "sc", "node1", "node2"]);
  s.edge("claim0-disk0", "claim0", "disk0", { label: "gets" });
  s.edge("sc-disk0", "sc", "disk0", { label: "makes" });
  s.prop("claim0", "has", "disk-A", "success");
  s.mem("data-db-0", "→ disk-A", "ref");
  s.step({
    title: "A real disk is made",
    narrative: "The **StorageClass** knows how to order disks from the cloud. It gets a real one, disk-A, and ties it to the claim. Kubernetes calls the real disk a **PersistentVolume**.",
    insight: "Nobody clicks in the cloud console. This class first waits to see where the pod will run, because a cloud disk usually works only in its own zone.",
    code: "class",
    active: ["sc", "disk0", "claim0"],
    packet: { edge: "sc-disk0", label: "make 10 GB" },
    traffic: [{ edge: "claim0-disk0", label: "it's mine", tone: "success", delay: 0.6 }],
  });

  s.patchInfra("db0", { status: "up" }).prop("db0", "state", "running", "success");
  s.prop("disk0", "plugged into", "node-1", "accent");
  s.mem("db-0", "running on node-1", "value");
  s.step({
    title: "Plug it in, then start",
    narrative: "The cloud **attaches** disk-A to node-1, like plugging in a USB drive. Inside the pod it's a normal folder, and only then does Postgres start.",
    insight: "Postgres notices nothing special. It writes files to a folder, as always.",
    code: "mount",
    active: ["db0", "claim0", "disk0"],
    packet: { edge: "claim0-disk0", label: "attach", reverse: true },
    traffic: [{ edge: "db0-claim0", label: "a folder", reverse: true, delay: 0.5 }],
  });

  s.infra("app", 0, 0, { caption: "pod", title: "Shop", icon: "cart", status: "up", props: [{ key: "saves", value: "orders" }] });
  s.edge("app-db0", "app", "db0", { label: "save" });
  s.groupMembers("cluster", ["app", "sts", "claim0", "sc", "node1", "node2"]);
  onDisk(3);
  s.step({
    title: "Three orders come in",
    narrative: "The shop saves 3 orders. Postgres writes them to its folder, so they land on **disk-A**, outside the pod and even outside the server.",
    insight: "The pod does the work. The disk does the remembering.",
    code: "write",
    active: ["app", "db0", "claim0", "disk0"],
    packet: { edge: "app-db0", label: "3 orders" },
    traffic: [
      { edge: "db0-claim0", label: "write", delay: 0.4 },
      { edge: "claim0-disk0", label: "write", tone: "success", delay: 0.8 },
    ],
  });

  s.patchInfra("db0", { status: "down", tone: "danger" }).prop("db0", "state", "gone", "danger");
  s.mem("db-0", "gone", "error");
  s.step({
    title: "The pod dies",
    narrative: "Someone deletes db-0 by mistake. For a moment the shop gets no answer. But look at disk-A: **3 orders**, nothing lost.",
    insight: "The disk has a life of its own. It doesn't care what happens to the pod.",
    code: "crash",
    active: ["app", "db0", "disk0"],
    packet: { edge: "app-db0", label: "no answer", tone: "danger", reverse: true },
  });

  s.patchInfra("db0", { status: "up", tone: undefined }).prop("db0", "state", "running (new)", "success");
  s.mem("db-0", "a new pod, the same name", "new");
  s.step({
    title: "The new pod finds the same book",
    narrative: "The StatefulSet makes a new pod with the **same name**, db-0. The same name means the same claim, and so the same disk. Postgres finds all 3 orders.",
    insight: "That's why databases use a **StatefulSet**. Pods of a Deployment get random names, and nobody knows whose disk is whose.",
    code: "back",
    active: ["sts", "db0", "claim0", "disk0"],
    packet: { edge: "sts-db0", label: "create db-0" },
    traffic: [
      { edge: "claim0-disk0", label: "3 orders", tone: "success", reverse: true, delay: 0.5 },
      { edge: "db0-claim0", label: "3 orders", tone: "success", reverse: true, delay: 0.9 },
    ],
  });

  // After a move, db-0 lives on node-2 as a new box; the old one is gone.
  const pod0 = move ? "db0b" : "db0";
  if (move) {
    s.patchInfra("db0", { status: "down", tone: "warning" }).prop("db0", "state", "stopped", "warning");
    s.prop("disk0", "plugged into", "nothing", "warning");
    s.mem("db-0", "between two servers", "null");
    s.step({
      title: "Node-1 needs a repair",
      narrative: "You empty node-1 with `kubectl drain`. Postgres saves its work and stops. Then the cloud **unplugs** disk-A from node-1.",
      insight: "This disk can be plugged into **one server at a time**, so it must be let go before another server can have it.",
      code: "move",
      active: ["db0", "claim0", "disk0"],
      packet: { edge: "db0-claim0", label: "done, let go", tone: "warning" },
      traffic: [{ edge: "claim0-disk0", label: "detach", tone: "warning", delay: 0.6 }],
    });

    s.remove("db0");
    s.infra("db0b", 0, 0, { caption: "pod · postgres", title: "db-0", icon: "database", status: "up", props: [{ key: "state", value: "running (moved)", tone: "success" }] });
    s.groupMembers("node2", ["db0b"]);
    s.edge("sts-db0b", "sts", "db0b", { label: "creates" });
    s.edge("db0b-claim0", "db0b", "claim0", { label: "uses" });
    s.edge("app-db0b", "app", "db0b", { label: "save" });
    s.prop("disk0", "plugged into", "node-2", "accent");
    s.mem("db-0", "running on node-2", "new");
    s.step({
      title: "The disk follows the pod",
      narrative: "The new db-0 starts on **node-2**. Kubernetes has disk-A plugged in there, and Postgres finds the 3 orders again. The move often takes about a minute.",
      insight: "Node-2 must be in the **same zone** as the disk. If no server there has room, the pod waits.",
      code: "back",
      active: ["db0b", "claim0", "disk0"],
      packet: { edge: "claim0-disk0", label: "attach", reverse: true },
      traffic: [{ edge: "db0b-claim0", label: "3 orders", tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  s.infra("db1", 0, 0, { caption: "pod · postgres", title: "db-1", icon: "database", status: "up", props: [{ key: "state", value: "running", tone: "success" }] });
  s.infra("disk1", 0, 0, {
    caption: "volume · cloud disk",
    title: "disk-B",
    icon: "disk",
    status: "up",
    props: [
      { key: "size", value: "10 GB" },
      { key: "plugged into", value: move ? "node-1" : "node-2", tone: "accent" },
    ],
  });
  s.groupMembers(move ? "node1" : "node2", ["db1"]);
  s.groupMembers("cloud", ["disk0", "disk1"]);
  s.edge("sts-db1", "sts", "db1", { label: "creates" });
  s.edge("db1-disk1", "db1", "disk1", { label: "data-db-1" });
  s.prop("sts", "wants", "2 pods, 2 disks");
  s.mem("data-db-1", "→ disk-B", "ref");
  s.step({
    title: "Each pod gets its own disk",
    narrative: "You ask for a second database pod. db-1 gets its **own claim and its own disk**, disk-B. The two never write to the same files.",
    insight: "Kubernetes hands out disks, but it doesn't copy the data. Sending the orders from db-0 to db-1 is the **database's** job, and you must set that up.",
    code: "each",
    active: ["sts", "db1", "disk1"],
    packet: { edge: "sts-db1", label: "create db-1" },
    traffic: [{ edge: "db1-disk1", label: "its own", tone: "success", delay: 0.6 }],
  });

  if (share) {
    const node = move ? "node1" : "node2";
    s.infra("report", 0, 0, { caption: "pod", title: "report", icon: "chart", status: "busy", tone: "warning", props: [{ key: "state", value: "can't start", tone: "danger" }] });
    s.groupMembers(node, ["db1", "report"]);
    s.edge("report-claim0", "report", "claim0", { label: "me too", variant: "chaos" });
    s.mem("report", "Multi-Attach error", "error");
    s.step({
      title: "Two pods want the same disk",
      narrative: `A report pod on **${move ? "node-1" : "node-2"}** asks for the same claim. The disk is already plugged into another server, so the new pod hangs with a *Multi-Attach error*.`,
      insight: "The access mode here is **ReadWriteOnce**: one *server* at a time. Two pods on the same server could both get in. **ReadWriteOncePod** allows one pod only.",
      code: "share",
      active: ["report", "claim0", pod0],
      packet: { edge: "report-claim0", label: "me too!", tone: "warning" },
      traffic: [{ edge: "report-claim0", label: "already in use", tone: "danger", reverse: true, delay: 0.7 }],
    });
    s.remove("report");
    s.free("report");
  }

  s.infra("snap", 0, 0, { caption: "snapshot", title: "disk-A, 02:00", icon: "bucket", props: [{ key: "orders", value: "3", tone: "success" }] });
  s.edge("disk0-snap", "disk0", "snap", { label: "copy" });
  s.mem("snapshot", "3 orders, 02:00", "new");
  s.step({
    title: "Take a photo of the disk",
    narrative: "Every night at 02:00 a **snapshot** is taken: a copy of the whole disk at one moment. From it you can make a new disk with the same data.",
    insight: "A disk that stays is not a backup. If someone runs `DELETE FROM orders`, the disk remembers that too.",
    code: "snapshot",
    active: ["disk0", "snap"],
    packet: { edge: "disk0-snap", label: "3 orders", tone: "success" },
  });

  if (del !== "no") {
    onDisk(5);
    for (const id of [pod0, "db1"]) s.patchInfra(id, { status: "down" }).prop(id, "state", "deleted", "danger");
    s.prop("sts", "wants", "deleted", "danger");
    for (const id of ["disk0", "disk1"]) s.prop(id, "plugged into", "nothing", "warning");
    s.mem("db-0", "deleted", "error");
    s.step({
      title: "Someone cleans up too much",
      narrative: "It's noon, and there are 5 orders now. A colleague deletes the StatefulSet. The pods go, but the **claims and disks stay**, on purpose. Then they delete the claim of db-0 too.",
      insight: "While a pod still uses a claim, Kubernetes holds the deletion back. Here nothing uses it any more.",
      code: "delete",
      active: ["sts", pod0, "claim0"],
      packet: { edge: `sts-${pod0}`, label: "delete", tone: "danger" },
      traffic: [{ edge: `${pod0}-claim0`, label: "delete claim", tone: "danger", delay: 0.6 }],
    });

    s.prop("claim0", "has", "deleted", "danger").patchInfra("claim0", { status: "down" });
    if (del === "Delete") {
      s.patchInfra("disk0", { status: "down", tone: "danger" }).prop("disk0", "orders", "erased", "danger");
      s.metric("orders on the disk", "0", { tone: "danger" }).metric("in the snapshot", "3 of 5", { tone: "warning", bar: 0.6 });
      s.mem("data-db-0", "deleted, disk-A erased", "error");
      s.step({
        title: "Policy Delete: the disk goes too",
        narrative: "The StorageClass says **Delete**, which is the default. When the claim goes, the cloud disk is **erased**. The snapshot from 02:00 still has 3 of the 5 orders.",
        insight: "Good for test data, dangerous for a real database. There, set `reclaimPolicy: Retain`.",
        code: "reclaim",
        active: ["claim0", "disk0", "snap"],
        packet: { edge: "claim0-disk0", label: "erase", tone: "danger" },
        traffic: [{ edge: "disk0-snap", label: "3 are safe", tone: "success", reverse: true, delay: 0.8 }],
      });
    } else {
      s.prop("disk0", "state", "Released", "warning");
      s.mem("data-db-0", "deleted, disk-A kept", "value");
      s.step({
        title: "Policy Retain: the disk is kept",
        narrative: "The StorageClass says **Retain**. The claim is gone, but disk-A stays with all **5 orders**. Kubernetes marks it *Released* and gives it to nobody else.",
        insight: "To use it again, a person must connect it to a new claim by hand. Remove old ones too, because you keep paying for them.",
        code: "reclaim",
        active: ["claim0", "disk0"],
        packet: { edge: "claim0-disk0", label: "keep it", tone: "success" },
      });
    }
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("app", 0, 0, { caption: "pod", title: "Shop", icon: "cart", status: "up", props: [{ key: "saves", value: "orders" }] });
  s.infra("db0", 0, 0, { caption: "pod · postgres", title: "db-0", icon: "database", status: "up", props: [{ key: "state", value: "running", tone: "success" }] });
  s.infra("inside", 0, 0, { caption: "in the container", title: "Its own files", icon: "container", props: [{ key: "orders", value: "3" }] });
  s.group("node1", { title: "node-1", members: ["db0", "inside"], icon: "server" });
  s.edge("app-db0", "app", "db0", { variant: "chaos" });
  s.edge("db0-inside", "db0", "inside", { variant: "chaos" });
  s.metric("orders saved", "3").metric("orders lost", "0");
  s.step({
    title: "Start a database, forget the disk",
    narrative: "You run Postgres in a pod and say nothing about storage. It works at once. The 3 orders are written **inside the container**.",
    insight: "It's like writing orders on your hand instead of in the book.",
    code: "inside",
    active: ["app", "db0", "inside"],
    packet: { edge: "app-db0", label: "3 orders" },
    traffic: [{ edge: "db0-inside", label: "write", delay: 0.5 }],
  });

  s.prop("inside", "orders", "0", "danger").prop("db0", "state", "restarted", "warning");
  s.metric("orders saved", "0", { tone: "danger" }).metric("orders lost", "3", { tone: "danger" });
  s.step({
    title: "One crash, and it's all gone",
    narrative: "Postgres runs out of memory. Kubernetes starts a **fresh container** from the image, and the image has never heard of your orders.",
    insight: "Kubernetes brings back the *program*, not what it had written.",
    code: "restart",
    active: ["db0", "inside"],
    packet: { edge: "db0-inside", label: "empty!", tone: "danger", reverse: true },
  });

  s.infra("temp", 0, 0, { caption: "emptyDir", title: "Scratch folder", icon: "folder", props: [{ key: "orders", value: "5", tone: "success" }] });
  s.groupMembers("node1", ["db0", "inside", "temp"]);
  s.edge("db0-temp", "db0", "temp", { variant: "chaos" });
  s.prop("db0", "state", "running", "success");
  s.metric("orders saved", "5", { tone: "warning" });
  s.step({
    title: "Try again, with a scratch folder",
    narrative: "You add an **emptyDir**, a folder that belongs to the pod. Now 5 new orders survive when the container crashes. It looks solved.",
    insight: "It lives as long as the *pod*. It's meant for temporary files, not for things you want to keep.",
    code: "emptydir",
    active: ["db0", "temp"],
    packet: { edge: "db0-temp", label: "5 orders" },
  });

  s.patchInfra("db0", { status: "down", tone: "danger" }).prop("db0", "state", "deleted", "danger");
  s.patchInfra("temp", { status: "down", tone: "danger" }).prop("temp", "orders", "0", "danger");
  s.metric("orders saved", "0", { tone: "danger" }).metric("orders lost", "8", { tone: "danger" });
  s.step({
    title: "The server is updated, the pod moves",
    narrative: "On Friday the node gets an update. The pod is deleted and starts again on another node. The scratch folder is deleted **with it**, and all 5 orders are gone.",
    insight: "Moving pods around is normal, everyday work for Kubernetes. It will happen to you.",
    code: "gone",
    active: ["db0", "temp"],
    packet: { edge: "db0-temp", label: "deleted", tone: "danger" },
  });

  s.prop("app", "phone", "8 angry calls", "danger");
  s.mem("backup", "none", "error");
  s.step({
    title: "Eight customers call",
    narrative: "They paid, but the shop has no trace of their orders. There's no disk to look at and no copy to bring back.",
    insight: "If you can't afford to lose it, it must live **outside** the pod.",
    code: "calls",
    active: ["app", "db0"],
    packet: { edge: "app-db0", label: "where's order 7?", tone: "danger" },
  });
  return s.steps;
}

export const k8sVolumes: PatternDefinition = {
  ...lessonInfo("k8sVolumes"),
  intent: "Keep the data on a disk that lives outside the pod. The pod asks for it with a claim, and a new copy of the pod gets the same disk back.",
  controls: [
    { type: "toggle", key: "move", label: "Move to another node", icon: "truck" },
    { type: "toggle", key: "share", label: "Two pods, one disk", icon: "users" },
    {
      type: "select",
      key: "del",
      label: "Delete the claim",
      options: [
        { value: "no", label: "Keep the claim", icon: "shield" },
        { value: "Delete", label: "Delete it · Delete", icon: "flame" },
        { value: "Retain", label: "Delete it · Retain", icon: "lock" },
      ],
    },
  ],
  defaultConfig: { move: false, share: false, del: "no" },
  build,
  layout: "auto",
  snippets: () => import("./snippets/k8sVolumes"),
  anti: { title: "Write into the container's own files", build: buildAnti },
  guide: {
    useWhen: [
      "A pod must keep its data after a restart or a move: databases, queues, search engines.",
      "Each copy needs its **own** disk and a steady name (`db-0`, `db-1`): use a **StatefulSet**.",
      "Two cousins that are not for keeping data: a **ConfigMap** brings settings into a pod as files, and an **emptyDir** is a scratch folder that is deleted with the pod.",
    ],
    avoidWhen: [
      "You can use a **managed database** (RDS, Cloud SQL). If you run your own, upgrades, copies and backups are your job.",
      "User uploads and other files: use object storage such as S3. Every pod can reach it, and it doesn't fill up.",
      "Normal web servers: keep them stateless, so any copy can be thrown away at any time.",
    ],
    related: [
      { id: "k8sBasics", note: "Why pods are thrown away and replaced all the time." },
      { id: "s3", note: "The better home for files: no disk to plug in, and all pods can use it." },
      { id: "dbReplication", note: "How the database itself keeps db-0 and db-1 the same." },
    ],
  },
  interview: {
    pitch:
      "Pods are disposable, so data must live **outside** them. A pod asks for storage with a **PersistentVolumeClaim**. A **StorageClass** makes the real disk, the **PersistentVolume**, and ties it to the claim. For databases I use a **StatefulSet**: each pod has a fixed name and its own claim, so when db-0 dies, the new db-0 gets the same disk back. Then I check three things: the reclaim policy, the zone of the disk, and that **backups** exist.",
    followUps: [
      {
        level: "beginner",
        q: "What are a PV, a PVC and a StorageClass?",
        a: "The **PVC** is the wish: *10 GB, for one server at a time*. The **PV** is the real disk that fulfils it. The **StorageClass** is the factory that makes such disks when somebody asks.",
      },
      {
        level: "beginner",
        q: "What happens to data in a pod with no volume?",
        a: "It's written inside the container and lost at the next restart. An `emptyDir` survives a container restart, but it's deleted with the pod. Only a persistent volume outlives the pod.",
      },
      {
        level: "experienced",
        q: "StatefulSet or Deployment for a database?",
        a: "**StatefulSet**. Its pods have fixed names (`db-0`), start one after the other, and each gets its own claim. With a Deployment, all copies would share one claim, and during an update the old and the new pod can fight over the same disk.",
      },
      {
        level: "experienced",
        q: "Explain the access modes.",
        a: "**ReadWriteOnce**: one *node* can write, so two pods on that node could both use it. **ReadWriteOncePod**: exactly one pod. **ReadOnlyMany**: many nodes, read only. **ReadWriteMany**: many nodes can write, which needs shared file storage such as NFS or EFS. A normal cloud disk with a file system can't do that.",
      },
      {
        level: "experienced",
        q: "A pod hangs in `Pending` or `ContainerCreating`. What do you check?",
        a: "`kubectl describe pod`, and read the events. **Pending**: the claim has no disk, or no node in the disk's zone has room. **ContainerCreating** with a *Multi-Attach error*: the disk is still plugged into another node. Then look at the claim with `kubectl describe pvc`.",
      },
      {
        level: "senior",
        q: "The node with db-0 dies without warning. Does db-0 come back by itself?",
        a: "Not right away. Kubernetes can't tell a dead node from one it just can't reach. Two pods writing to one disk could destroy the data, so it **waits**. If you're sure the node is off, delete the Node or give it the `out-of-service` taint, and the disk is freed. For a fast switch, keep database copies in several zones and let an operator move the leader.",
      },
      {
        level: "senior",
        q: "How would you run a real database on Kubernetes safely?",
        a: "Use an **operator** made for that database, one copy per zone, and `Retain` as the policy. Send backups **out of the cluster**, and practise restoring them. A snapshot of a running database is like the disk after a power cut: Postgres can recover from it, but test that. If nobody has time for all this, take the managed one.",
      },
    ],
    tradeoffs: [
      "A cloud disk survives any pod or server, but it's usually tied to one zone and one server at a time.",
      "`Delete` keeps things tidy and cheap. `Retain` keeps you safe, but someone must clean up.",
      "Your own database in the cluster gives you control in every cloud. A managed one costs more and saves you a lot of work.",
    ],
    numbers: [
      "Default reclaim policy of a StorageClass: `Delete`",
      "On an unhealthy node, Kubernetes takes the disk away by force once deleting the pod has failed for 6 minutes",
    ],
  },
  refactor: [
    {
      title: "Ask for a real disk",
      narrative: "Add a claim for 10 GB. The storage class makes a cloud disk and ties it to the claim, and the database writes there.",
      insight: "The data now lives outside the pod, so the pod can die.",
      code: "claim",
      cut: ["inside", "temp"],
      add: ["db0", "claim0", "sc", "disk0"],
      wire: ["db0-claim0", "claim0-disk0", "sc-disk0"],
    },
    {
      title: "Give the pod a fixed name",
      narrative: "A StatefulSet always calls the pod db-0, so a new copy finds its old claim. A second pod gets a second disk.",
      insight: "Same name, same claim, same data.",
      code: "each",
      add: ["sts", "db1", "disk1"],
      wire: ["sts-db0", "sts-db1", "db1-disk1"],
    },
    {
      title: "Take snapshots",
      narrative: "A snapshot every night protects you from the mistakes that a disk remembers too.",
      insight: "The disk protects you from crashes. The backup protects you from people.",
      code: "snapshot",
      add: ["snap"],
      wire: ["disk0-snap"],
    },
  ],
};
