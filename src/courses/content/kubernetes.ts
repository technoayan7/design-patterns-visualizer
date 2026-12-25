import { sketch } from "../sketch";
import type { CourseContent } from "../types";

export const content: CourseContent = {
  orchestration: {
    points: [
      "Docker starts containers on **one** machine. With many machines, someone has to decide what runs where, and act when something breaks.",
      "That's **orchestration**, and Kubernetes (short: **K8s**) does it. All its machines together are called a **cluster**.",
      "It puts containers on machines with free space, restarts them when they crash, spreads the requests, and replaces versions step by step.",
      "It doesn't build your app, and it doesn't repair bugs. A broken app is only restarted again and again.",
    ],
    diagram: sketch((s) => {
      s.box("k", "Kubernetes", "Looks after the shop", "helm", { wanted: "4 copies", running: "4" });
      s.box("a", "Server A", "Runs containers", "server", { copies: "2" }).box("b", "Server B", "Runs containers", "server", { copies: "2" });
      s.line("k", "a").line("k", "b");
      s.show("A normal day", "You asked for four copies of the shop. Kubernetes spread them over two servers and keeps checking.", { send: [["k", "a", "all fine?"], ["a", "k", "2 copies", "success"], ["k", "b", "all fine?"], ["b", "k", "2 copies", "success"]] });
      s.patchInfra("a", { status: "down" }).prop("a", "copies", "0", "danger").prop("k", "running", "2", "danger");
      s.show("Server A loses power", "Half of the copies are gone. The other two carry on alone. Kubernetes waits a few minutes, in case the server comes back.", { send: [["k", "a", "all fine?", "danger"]] });
      s.prop("b", "copies", "4", "success").prop("k", "running", "4", "success");
      s.show("The missing copies move", "Two new copies start on server B. Nobody had to do anything.", { send: [["k", "b", "start 2 more", "success"]] });
    }),
    ask: { q: "Does every app need Kubernetes?", a: "No. For one small app, a single server with Docker Compose, or a service where the cloud runs the container for you, is much less work. Kubernetes starts to pay off with many services, several servers, or a team that releases often. It's a big tool, and someone has to update it and understand it." },
  },
  architecture: {
    points: [
      "A cluster has two parts: the **control plane** decides, and the **worker nodes** run your containers. Older texts call the control plane \"master\".",
      "In the control plane, the **API server** is the front desk, **etcd** is the memory, the **scheduler** picks a node, and the **controllers** compare \"wanted\" with \"running\".",
      "On each node, the **kubelet** starts containers and reports how they are. **kube-proxy** usually takes care of the way to the Services.",
      "In a managed cluster such as EKS or GKE, the cloud runs the control plane for you.",
    ],
    diagram: sketch((s) => {
      s.box("api", "API server", "Front desk", "door");
      s.box("etcd", "etcd", "Memory", "database", { saved: "nothing" });
      s.box("ctrl", "Controllers", "Compare", "scale").box("sched", "Scheduler", "Picks a node", "signpost");
      s.box("node", "Node 1", "With a kubelet", "server", { pods: "0" });
      s.line("api", "etcd").line("api", "ctrl").line("api", "sched").line("api", "node");
      s.prop("etcd", "saved", "2 copies wanted", "success");
      s.show("Your wish is saved", "`kubectl apply` sends your file to the API server, which checks it and stores it in etcd. Nothing is running yet.", { send: [["api", "etcd", "save: 2 copies", "success"]] });
      s.show("A controller sees the difference", "Two wanted, zero there. So it asks the API server to create two pods. A pod is one copy of your app.", { send: [["api", "ctrl", "something new"], ["ctrl", "api", "create 2 pods"]] });
      s.show("The scheduler picks a node", "It looks for a node with enough free memory and CPU, and writes down its choice.", { send: [["api", "sched", "2 pods, no node"], ["sched", "api", "use node 1"]] });
      s.prop("node", "pods", "2 running", "success");
      s.show("The kubelet does the work", "It sees that two pods are meant for its node, downloads the image, starts them and reports back.", { send: [["api", "node", "2 pods for you"], ["node", "api", "running", "success"]] });
    }),
    mixup: "**The parts don't call each other.** The scheduler never tells a node to start something. Each part watches the API server and does its own small job there. That's why one part can be restarted without stopping the rest.",
    ask: { q: "The control plane is down for ten minutes. Is your shop offline?", a: "Usually not. The containers on the nodes go on running, and requests still find them. But nothing can change: no deployment, no scaling, and nobody replaces the pods of a node that dies in that time. That's why important clusters run several copies of the control plane, and etcd on three or five machines." },
  },
  declarative: {
    points: [
      "You don't say \"start one more container\". You write down the **result**: \"there should be three\".",
      "Kubernetes compares this wish with what is really there, again and again, and repairs the difference. This is called **reconciling**.",
      "It works like a heater with a thermostat: you set 21 degrees, and it switches on and off by itself.",
      "The files live in Git, so everyone can see what should run, who changed it, and how to go back.",
    ],
    diagram: sketch((s) => {
      s.box("file", "deployment.yaml", "Your wish", "doc", { copies: "3" });
      s.box("ctrl", "Controller", "Compares all the time", "scale", { wanted: "3", running: "3" });
      s.box("pods", "Pods", "What is really there", "boxes", { running: "3" });
      s.line("file", "ctrl").line("ctrl", "pods");
      s.show("Wish and reality match", "Three wanted, three running. The controller has nothing to do, but it keeps watching.", { send: [["file", "ctrl", "I want 3"], ["pods", "ctrl", "3 running", "success"]] });
      s.prop("pods", "running", "2", "danger").prop("ctrl", "running", "2", "danger");
      s.show("Someone deletes a pod", "Now there are only two. Nobody has to report it, the controller notices.", { send: [["pods", "ctrl", "2 running", "danger"]] });
      s.prop("pods", "running", "3", "success").prop("ctrl", "running", "3", "success");
      s.show("The difference is repaired", "It creates one pod. Not because someone said \"start one\", but because two isn't three.", { send: [["ctrl", "pods", "create 1", "success"]] });
    }),
    mixup: "**\"I deleted the pod, and it came back!\"** That's the system doing its job: the wish still says three. To really stop the app, change the wish. Set `replicas: 0`, or delete the Deployment, not the pod.",
    ask: { q: "Someone changes the number of copies by hand with `kubectl scale`. What happens at the next deployment?", a: "If the file has a `replicas` line, the next `kubectl apply` sets the number back to what the file says, and the change is lost. So put every lasting change into the file. If an autoscaler (HPA) controls the number, leave `replicas` out of the file, otherwise the two work against each other." },
  },
  "local-cluster": {
    points: [
      "To learn, you don't need a cloud. A cluster with one node fits on your laptop.",
      "**minikube** is made for learning. It has simple commands to open your app and to load your own images.",
      "The small cluster behaves like a real one: the same `kubectl`, the same files.",
      "Missing are the cloud's parts. There's no real load balancer, and one node can't show you what happens when a node dies.",
    ],
    compare: {
      heads: ["What it is", "Good for"],
      rows: [
        ["minikube", "One command, many extras you can switch on", "Learning, trying things out"],
        ["kind", "Each node is a Docker container", "Automatic tests, several nodes"],
        ["Docker Desktop", "A switch in its window", "You already have it installed"],
      ],
    },
    code: { lang: "shell", text: `brew install minikube kubectl      # on a Mac; Docker must be running

minikube start                     # creates the cluster, takes some minutes
kubectl get nodes                  # one node, STATUS Ready

minikube stop                      # pause it, everything is kept
minikube delete                    # throw the whole cluster away` },
    mixup: "**minikube doesn't see the images on your laptop.** It has its own image store. After `docker build`, bring the image in with `minikube image load my-app:1.0`. If you don't, the pod shows `ImagePullBackOff`, although `docker images` lists your image.",
  },
  "kubectl-intro": {
    points: [
      "**kubectl** is the command line for Kubernetes. Many people say \"kube control\" or \"kube C T L\".",
      "It has no power of its own. Each command becomes a request to the API server, which checks who you are and what you may do.",
      "The addresses and logins are in `~/.kube/config`, the **kubeconfig**. Treat this file like a password.",
      "A **context** is one entry in it: which cluster, which user, which namespace. All commands go to the current context.",
    ],
    code: { lang: "shell", text: `kubectl version                           # your version and the cluster's
kubectl config get-contexts               # which clusters do I know?
kubectl config current-context            # where am I right now?
kubectl config use-context minikube       # switch

kubectl --context minikube get pods       # only for this one command
kubectl explain deployment.spec.replicas  # help for any field` },
    mixup: "**The wrong cluster.** The current context stays until you change it, in all your terminal windows. You think you're deleting something in the test cluster, and it's production. Look at `current-context` first, or show it in your prompt.",
    ask: { q: "Your `kubectl` is much newer than the cluster. Is that a problem?", a: "It can be. Officially, `kubectl` may be one minor version older or newer than the API server. With a cluster at 1.37, that means 1.36 to 1.38. With a bigger gap most commands still work, but some fields or commands can be missing or behave differently." },
  },
  "kubectl-commands": {
    points: [
      "`get` lists things, `describe` tells the story of one thing, `logs` shows what the app printed.",
      "`apply -f` creates or updates what's in a file. `delete -f` removes it.",
      "When a pod doesn't work, always go the same way: `get pods`, then `describe pod`, then `logs`.",
      "The **Events** at the end of `describe` often name the reason in plain words, such as \"image not found\" or \"not enough memory\".",
    ],
    code: { lang: "shell", text: `kubectl get pods                       # add -o wide for node and IP
kubectl get pods -A                    # in all namespaces
kubectl get deploy,svc                 # several kinds at once

kubectl describe pod shop-api-7c9f-x2x # read the Events at the end
kubectl logs -f deploy/shop-api        # follow the output of one pod
kubectl logs shop-api-7c9f-x2x --previous   # the container before the crash
kubectl exec -it deploy/shop-api -- sh      # a shell inside

kubectl apply -f k8s/                  # all files in a folder
kubectl delete -f k8s/                 # remove what's in them` },
    mixup: "**`kubectl logs` is empty, although the app crashed.** After a crash you see the *new* container, which has only just started. The error is in the one before it: add `--previous`.",
    ask: { q: "When does `kubectl logs` not help at all?", a: "When the container has never started. With `Pending` or `ImagePullBackOff` there's no app yet, so there's no output either. `kubectl describe pod` shows the reason. Logs are also gone when the pod is deleted. That's why real clusters collect them in a separate place, such as Loki or Elasticsearch." },
  },
  pod: {
    points: [
      "A **pod** is the smallest thing Kubernetes runs: usually one container, with its own IP address.",
      "Several containers in one pod share the address and can share files. Only do this for helpers that belong to the app, called **sidecars**.",
      "Pods are throwaway. A replaced pod has a new name, a new address and empty files.",
      "You rarely create pods yourself. A Deployment does it, and replaces them when they're gone.",
    ],
    compare: {
      heads: ["What it means", "Look at"],
      rows: [
        ["`Pending`", "Not started yet. Often no node has enough free memory or CPU", "`describe`: Events"],
        ["`ImagePullBackOff`", "The image can't be downloaded: typo, missing tag, no login", "`describe`: Events"],
        ["`CrashLoopBackOff`", "The app starts and ends, again and again", "`logs --previous`"],
        ["`OOMKilled`", "It used more memory than its limit", "The limit, then the app"],
        ["`Running`, but `0/1`", "It runs, but isn't ready for requests", "The readiness check"],
      ],
    },
    mixup: "**`CrashLoopBackOff` isn't the error.** It only says that Kubernetes is waiting before the next try: 10 seconds, then 20, then 40, up to 5 minutes. The real reason is in the logs, for example a missing setting or a database that can't be reached.",
    ask: { q: "Should the app and its database be in the same pod?", a: "No. Everything in a pod starts, moves and grows together. With three copies of the app you'd have three databases with different data, and each new version of the app would restart the database too. Give each its own pods, and connect them with a Service." },
  },
  deployment: {
    points: [
      "A **Deployment** keeps the number of copies you want, and brings new versions out without a break.",
      "For each version it creates a **ReplicaSet**, which has one job: keep N pods of exactly this version.",
      "At an update, the new ReplicaSet grows while the old one shrinks. This is a **rolling update**.",
      "The old ReplicaSet stays with 0 pods. That's why `kubectl rollout undo` is so quick.",
    ],
    diagram: sketch((s) => {
      s.box("d", "Deployment", "For shop-api", "helm", { version: "1.0" });
      s.box("r1", "ReplicaSet 1.0", "Old version", "boxes", { ready: "3 pods" });
      s.line("d", "r1");
      s.prop("d", "version", "1.1", "accent").box("r2", "ReplicaSet 1.1", "New version", "boxes", { ready: "0 of 1" }).line("d", "r2");
      s.show("You change the image to 1.1", "The Deployment creates a second ReplicaSet with one pod. All three old pods still answer the customers.", { send: [["d", "r2", "start 1 pod"]] });
      s.prop("r2", "ready", "1 of 1", "success").prop("r1", "ready", "2 pods");
      s.show("First new pod ready, one old pod leaves", "This goes on, one pod at a time. An old pod only leaves when a new one is ready.", { send: [["r2", "d", "1 is ready", "success"], ["d", "r1", "stop 1 pod"]] });
      s.prop("r2", "ready", "3 pods", "success").prop("r1", "ready", "0, kept for undo");
      s.show("Done, without a break", "The old ReplicaSet is empty but still there.", { lit: ["d", "r1", "r2"] });
      s.prop("d", "version", "1.0", "accent").prop("r1", "ready", "3 pods", "success").prop("r2", "ready", "0");
      s.show("Undo: the same thing backwards", "Version 1.1 has a bug. The old ReplicaSet grows again, and the new one shrinks.", { send: [["d", "r1", "3 pods", "success"], ["d", "r2", "0 pods"]] });
    }),
    mixup: "**Without a readiness check, a rolling update protects nobody.** Kubernetes then thinks a pod is ready as soon as its container runs. It removes the old pods while your app is still starting, and the customers see errors.",
    ask: { q: "You release a version that can't start. What do your customers notice?", a: "With several copies and a readiness check, usually nothing. The new pod never gets ready, so the old ones stay, and the update stops there. After 10 minutes the Deployment reports that it isn't making progress, but it doesn't go back by itself. You run `kubectl rollout undo`, or fix the version and apply again." },
  },
  service: {
    points: [
      "Pods come and go, and each new one has a new address. A **Service** is one name and one address that stay.",
      "It finds its pods by their **labels**: every ready pod with `app: shop-api` belongs to it.",
      "It spreads the connections over these pods. A pod that isn't ready gets none.",
      "Inside the cluster, other apps just call `http://shop-api`. The cluster's own DNS knows the name.",
    ],
    diagram: sketch((s) => {
      s.box("cart", "Cart app", "Another pod", "cart", { calls: "http://shop-api" });
      s.box("svc", "shop-api", "Service", "split", { "looks for": "app=shop-api", found: "2 pods" });
      s.box("a", "Pod A", "Label app=shop-api", "box", { ip: "10.1.0.5" }).box("b", "Pod B", "Label app=shop-api", "box", { ip: "10.1.0.6" });
      s.line("cart", "svc").line("svc", "a").line("svc", "b");
      s.show("One name in front, two pods behind", "The cart app knows only the name. Each connection goes to one of the pods.", { send: [["cart", "svc", "GET /mugs"], ["svc", "a", "GET /mugs"], ["cart", "svc", "GET /cups"], ["svc", "b", "GET /cups"]] });
      s.patchInfra("b", { title: "Pod C" }).prop("b", "ip", "10.1.0.9", "accent");
      s.show("Pod B is replaced by pod C", "The new pod has another address. The Service finds it by its label, and the cart app changes nothing.", { send: [["cart", "svc", "GET /mugs"], ["svc", "b", "GET /mugs", "success"]] });
      s.prop("svc", "looks for", "app=shop", "danger").prop("svc", "found", "0 pods", "danger");
      s.show("One wrong label, and nobody is found", "The Service exists and there's no error message. But no pod has this label, so every call fails.", { send: [["cart", "svc", "GET /mugs"], ["svc", "cart", "refused", "danger"]] });
    }),
    mixup: "**A Service isn't a program that runs somewhere.** It's a set of network rules on every node. So it has no logs, and you often can't `ping` it, even when it works. Test it with a real request, such as `curl http://shop-api`.",
    ask: { q: "The pods are running, but the Service doesn't answer. Where do you look first?", a: "At the list of pods it found: `kubectl get endpointslices -l kubernetes.io/service-name=shop-api`. If the list is empty, the labels don't match, or no pod is ready. Compare the Service's `selector` with `kubectl get pods --show-labels`. If there are addresses, check that `targetPort` is the port the app really listens on." },
  },
  "configmap-secret": {
    points: [
      "Settings don't belong in the image. Then the same image can run in test and in production.",
      "A **ConfigMap** holds normal settings, a **Secret** holds passwords and keys. A pod gets them as environment variables or as files.",
      "A Secret is **not encrypted** by default, neither for people who may read it nor in the cluster's memory (etcd). It only keeps passwords apart, so you can allow fewer people to read them.",
      "Don't put a Secret file into Git. Teams keep the values in Vault or the cloud's secret store.",
    ],
    code: { lang: "yaml", text: `apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-config
data:
  LOG_LEVEL: info
---
apiVersion: v1
kind: Secret
metadata:
  name: shop-secret
stringData:                  # you write plain text, it's stored as base64
  DB_PASSWORD: only-for-my-laptop
---
apiVersion: v1
kind: Pod
metadata:
  name: shop-api
spec:
  containers:
    - name: shop-api
      image: yourname/shop-api:1.0
      envFrom:               # every key becomes an environment variable
        - configMapRef: { name: shop-config }
        - secretRef: { name: shop-secret }` },
    diagram: sketch((s) => {
      s.box("you", "You", "With kubectl", "code").box("cm", "shop-config", "ConfigMap", "settings", { LOG_LEVEL: "info" });
      s.box("pod", "shop-api", "Pod", "box", { LOG_LEVEL: "not started" });
      s.line("you", "cm").line("cm", "pod").line("you", "pod");
      s.prop("pod", "LOG_LEVEL", "info", "success");
      s.show("The pod starts", "It gets a copy of the settings, once, at the start.", { send: [["cm", "pod", "LOG_LEVEL=info"]] });
      s.prop("cm", "LOG_LEVEL", "debug", "accent").prop("pod", "LOG_LEVEL", "still info", "warning");
      s.show("You change the setting", "The ConfigMap is new, but the pod still has its old copy. A running program doesn't get new environment variables.", { send: [["you", "cm", "debug"]], lit: ["you", "cm", "pod"] });
      s.prop("pod", "LOG_LEVEL", "debug", "success");
      s.show("New pods get the new value", "`kubectl rollout restart deployment/shop-api` replaces the pods one by one, and each new one reads the settings again.", { send: [["you", "pod", "rollout restart"], ["cm", "pod", "LOG_LEVEL=debug", "success"]] });
    }),
    mixup: "**Base64 isn't encryption.** `aHVudGVyMg==` looks secret, but `base64 -d` turns it back into `hunter2` without any key. It's only another way to write the same text. What protects a Secret is who may read it.",
    ask: { q: "Is it different if the settings are files instead of variables?", a: "Yes. If the ConfigMap is mounted as a folder, Kubernetes updates the files after a short time, usually within a minute or two. But the app has to notice and read them again, and many don't. A single file mounted with `subPath` is never updated. Restarting the pods is the simplest way that always works." },
  },
  namespace: {
    points: [
      "A **namespace** is like a folder in the cluster. The same name can exist once in each folder.",
      "Teams use them to separate projects or stages: `shop-dev`, `shop-test`.",
      "You can give each one its own rights and its own limit for CPU and memory (a **ResourceQuota**).",
      "Without `-n`, `kubectl` uses the namespace of your current context, at first `default`.",
      "Some things belong to the whole cluster and have no namespace, such as nodes.",
    ],
    code: { lang: "shell", text: `kubectl create namespace shop-dev
kubectl apply -f k8s/ -n shop-dev
kubectl get pods -n shop-dev

# make it the default for this context
kubectl config set-context --current --namespace=shop-dev

kubectl delete namespace shop-dev     # deletes EVERYTHING in it` },
    diagram: sketch((s) => {
      s.box("app", "shop-api", "Pod in shop-dev", "box");
      s.box("d1", "db", "Service in shop-dev", "database", { data: "test orders" }).box("d2", "db", "Service in shop-test", "database", { data: "other orders" });
      s.line("app", "d1").line("app", "d2");
      s.show("The short name stays at home", "`db` means the `db` in your own namespace. So the same file works in every namespace.", { send: [["app", "d1", "db:3306"], ["d1", "app", "test orders", "success"]] });
      s.show("The longer name goes next door", "`db.shop-test` is the one in the other namespace. It answers. A namespace is no wall.", { send: [["app", "d2", "db.shop-test:3306"], ["d2", "app", "other orders", "warning"]] });
      s.prop("d2", "guarded by", "NetworkPolicy", "success");
      s.show("A NetworkPolicy builds the wall", "It says who may talk to whom. The cluster's network must support it, and not every one does.", { send: [["app", "d2", "db.shop-test:3306", "danger"]] });
    }),
    mixup: "**\"My pod is gone!\"** Often it's just in another namespace. `kubectl get pods -A` shows all of them.",
  },
  "yaml-structure": {
    points: [
      "Almost every manifest has the same four parts: `apiVersion`, `kind`, `metadata` and `spec`.",
      "`kind` says what it is. `apiVersion` says which version of that kind: `v1` for a Pod or Service, `apps/v1` for a Deployment.",
      "`metadata` holds the name and the **labels**. `spec` is your wish.",
      "Kubernetes adds a fifth part itself, `status`: how things really are. You never write it.",
    ],
    code: { lang: "yaml", text: `apiVersion: v1            # which version of the format
kind: Pod                 # what it is
metadata:                 # who it is
  name: shop-api
  labels:                 # free words, to find it later
    app: shop-api
    team: checkout
spec:                     # what you want
  containers:             # a list: each item starts with "-"
    - name: shop-api
      image: yourname/shop-api:1.0
      env:
        - name: MAX_ITEMS
          value: "50"     # quotes: this must be text` },
    mixup: "**`value: 50` without quotes fails.** YAML reads it as a number, but environment variables must be text. The same happens with `true`. Another trap is the indentation: only spaces, never tabs, and one level too many or too few puts a field in the wrong place.",
    ask: { q: "How can you check a manifest before it changes anything?", a: "`kubectl apply --dry-run=server -f deployment.yaml` lets the cluster check the file without saving it. It finds typos such as `replica` instead of `replicas`. `kubectl diff -f deployment.yaml` shows what would change compared to now. And `kubectl explain deployment.spec` tells you which fields exist." },
  },
  "deployment-manifest": {
    points: [
      "The file has two parts in one: the Deployment, and inside it the **template** for its pods.",
      "`selector.matchLabels` must match the labels in the template, or the cluster refuses the file.",
      "**Requests** are what the pod needs: the scheduler looks for a node with that much free. **Limits** are the most it may use.",
      "**Probes** are small checks, so Kubernetes knows how the app is. Spring Boot answers them with Actuator.",
    ],
    compare: {
      heads: ["The question", "If the answer is no"],
      rows: [
        ["Startup probe", "Have you finished starting?", "Wait. After too many tries, restart"],
        ["Readiness probe", "Can you take requests now?", "Send no requests, don't restart"],
        ["Liveness probe", "Are you stuck?", "Restart the container"],
      ],
    },
    code: { lang: "yaml", text: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop-api
spec:
  replicas: 3
  selector:
    matchLabels: { app: shop-api }        # these two ...
  template:
    metadata:
      labels: { app: shop-api }           # ... must match
    spec:
      containers:
        - name: shop-api
          image: yourname/shop-api:1.0
          ports:
            - containerPort: 8080
          resources:
            requests: { cpu: 250m, memory: 512Mi }   # 250m = a quarter of a CPU
            limits: { memory: 768Mi }
          startupProbe:                   # up to 60 seconds to start
            httpGet: { path: /actuator/health/liveness, port: 8080 }
            periodSeconds: 2
            failureThreshold: 30
          livenessProbe:
            httpGet: { path: /actuator/health/liveness, port: 8080 }
          readinessProbe:
            httpGet: { path: /actuator/health/readiness, port: 8080 }` },
    mixup: "**Don't check the database in the liveness probe.** If the database is slow for a minute, Kubernetes restarts all your pods, and that makes things worse. A restart only helps when the app itself is stuck.",
    ask: { q: "A pod shows `OOMKilled` and exit code 137. What does that mean, and what about CPU?", a: "The container used more memory than its limit, so the system killed it. Raise the limit, or find out why the app needs so much. Java by default uses only about a quarter of the limit for its heap. You can change that with `-XX:MaxRAMPercentage`, but leave room for the rest of Java. Too much CPU kills nobody: the app is only slowed down." },
  },
  "service-manifest": {
    points: [
      "**ClusterIP** is the default: the Service can be reached only inside the cluster. Right for most apps and all databases.",
      "**NodePort** also opens a port from **30000 to 32767** on every node. Good for learning.",
      "**LoadBalancer** also asks the cloud for a load balancer with a public address.",
      "For websites, most teams put one **Ingress** or **Gateway** in front of many ClusterIP Services.",
    ],
    compare: {
      heads: ["Where the port is", "Who uses it"],
      rows: [
        ["`port`", "On the Service", "Other apps in the cluster"],
        ["`targetPort`", "In the container", "The Service, to reach your app"],
        ["`nodePort`", "On every node", "Callers from outside"],
      ],
    },
    code: { lang: "yaml", text: `apiVersion: v1
kind: Service
metadata:
  name: shop-api          # also its DNS name in the cluster
spec:
  type: NodePort          # leave this out for ClusterIP
  selector:
    app: shop-api         # the label of the pods, not of the Deployment
  ports:
    - port: 80            # http://shop-api
      targetPort: 8080    # where Spring Boot listens
      nodePort: 30080     # leave it out to get a free one` },
    mixup: "**`port` and `targetPort` are easy to swap.** `port` is the door that callers see, `targetPort` is the app behind it. If you leave out `targetPort`, it's the same as `port`. Then the Service tries port 80 in a container that listens on 8080, and callers get \"connection refused\".",
  },
  dockerize: {
    points: [
      "From here on, we take one small app the whole way. It's called **shop-api**, listens on port **8080**, and needs no database.",
      "Add `spring-boot-starter-actuator`. It gives you `/actuator/health/readiness`, which Kubernetes will ask later.",
      "Build the jar, then the image. The name `yourname/shop-api:1.0` stays the same in all the next steps.",
      "Try it with plain Docker first. If it doesn't run there, it won't run in Kubernetes either.",
    ],
    code: { lang: "dockerfile", text: `# First, in the project folder:  ./mvnw package
# Then:  docker build -t yourname/shop-api:1.0 .
# Try it:  docker run --rm -p 8080:8080 yourname/shop-api:1.0

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY target/*.jar app.jar
USER 1001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]` },
    mixup: "**`/actuator/health/readiness` gives 404?** Spring Boot 4 has this page by default. Spring Boot 3 switches it on only when it notices that it runs in Kubernetes. To see it on your laptop too, set `management.endpoint.health.probes.enabled=true`.",
    ask: { q: "Why a number in `USER 1001` and not a name?", a: "Many clusters refuse containers that run as `root`, with the setting `runAsNonRoot: true`. Kubernetes checks this before the start, and it can only be sure if the image gives a number. With a name, it can't tell which user that is, and the pod doesn't start. A number also works without creating the user first." },
  },
  "push-image": {
    points: [
      "The cluster can't see your laptop. Each node downloads the image itself, so it has to be in a **registry**.",
      "The name says where it goes: `yourname/shop-api:1.0` goes to Docker Hub. Replace `yourname` with your account.",
      "If the image is private, the cluster needs a login too, as an `imagePullSecret`.",
      "For minikube there's a shortcut without a registry: load the image straight into the cluster.",
    ],
    code: { lang: "shell", text: `# the normal way: through a registry
docker login
docker push yourname/shop-api:1.0

# the shortcut, only for minikube
minikube image load yourname/shop-api:1.0
minikube image ls | grep shop-api       # is it there?` },
    mixup: "**The image is loaded, and minikube still tries to download it?** Look at the tag. With `latest` or no tag, `imagePullPolicy` is `Always`, so Kubernetes asks the registry every time. With a tag like `1.0` it's `IfNotPresent`, and the loaded image is used.",
    ask: { q: "The image was downloaded, but the pod crashes with `exec format error`. Why?", a: "The image is for another type of processor. A Mac with Apple silicon builds ARM images by default, and many servers have Intel or AMD processors. Build for the server: `docker build --platform linux/amd64 -t yourname/shop-api:1.0 .` In minikube on the same Mac, the normal image is the right one." },
  },
  "write-yaml": {
    points: [
      "Two files: `deployment.yaml` runs the app, `service.yaml` makes it reachable. Keep them in a folder `k8s/`, next to the code.",
      "Three things must fit together: the **image name** is the one you pushed, the **label** `app: shop-api` is the same in all three places, and **8080** is the port of the app.",
      "To keep it short, `resources` and the other probes are missing here. A real app needs them, see \"A Deployment manifest\".",
    ],
    code: { lang: "yaml", text: `# k8s/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop-api
spec:
  replicas: 2
  selector:
    matchLabels: { app: shop-api }
  template:
    metadata:
      labels: { app: shop-api }
    spec:
      containers:
        - name: shop-api
          image: yourname/shop-api:1.0
          ports:
            - containerPort: 8080
          readinessProbe:
            httpGet: { path: /actuator/health/readiness, port: 8080 }
---
# k8s/service.yaml
apiVersion: v1
kind: Service
metadata:
  name: shop-api
spec:
  type: NodePort
  selector: { app: shop-api }
  ports:
    - { port: 80, targetPort: 8080, nodePort: 30080 }` },
    mixup: "**`containerPort` doesn't open anything.** Like `EXPOSE` in a Dockerfile, it's a note for the reader. If you write 9090 there and the app listens on 8080, the app still listens on 8080. What counts is the `targetPort` in the Service.",
    ask: { q: "Can both objects be in one file?", a: "Yes. A line with `---` separates them, and `kubectl apply` handles each one. Small apps often do it that way. Two files are easier to find and to review. For Kubernetes there's no difference, and the order rarely matters: a Service may exist before its pods, it just finds nobody yet." },
  },
  apply: {
    points: [
      "`kubectl apply -f k8s/` sends all files in the folder to the cluster.",
      "\"created\" only means that your wish is **saved**. The pods start afterwards.",
      "`kubectl rollout status` waits until the new pods are ready. Use it in your pipeline too, so that a failed start stops the release.",
      "For a new version: build and push `1.1`, change the tag in the file, and apply again.",
    ],
    code: { lang: "shell", text: `kubectl apply -f k8s/
# deployment.apps/shop-api created
# service/shop-api created

kubectl rollout status deployment/shop-api --timeout=120s
kubectl get pods -l app=shop-api          # 2 pods, READY 1/1

# not ready? ask why
kubectl describe pod -l app=shop-api      # read the Events
kubectl logs -l app=shop-api

kubectl rollout undo deployment/shop-api  # back to the version before` },
    diagram: sketch((s) => {
      s.box("you", "kubectl apply", "Your laptop", "code", { image: "shop-api:1.O" }).box("k", "Control plane", "minikube", "helm", { saved: "nothing" });
      s.box("node", "Pods", "On the node", "boxes", { status: "none" }).box("reg", "Docker Hub", "Registry", "cloud", { "shop-api": "1.0" });
      s.line("you", "k").line("k", "node").line("node", "reg");
      s.prop("k", "saved", "2 copies of 1.O", "success").prop("node", "status", "Pending");
      s.show("\"created\"", "The wish is saved, and the command is finished. It looks like a success, but no pod is running yet.", { send: [["you", "k", "2 copies"], ["k", "you", "created", "success"], ["k", "node", "2 pods"]] });
      s.prop("node", "status", "ImagePullBackOff", "danger");
      s.show("The image can't be found", "There's a letter O in the tag instead of a zero. The node asks for it again and again. `describe` shows this in the Events.", { send: [["node", "reg", "shop-api:1.O?"], ["reg", "node", "not found", "danger"]] });
      s.prop("you", "image", "shop-api:1.0", "accent").prop("k", "saved", "2 copies of 1.0", "success").prop("node", "status", "Running, 1/1 ready", "success");
      s.show("Fix the file, apply again", "New pods replace the broken ones. This time the image is there, and both get ready.", { send: [["you", "k", "2 copies of 1.0"], ["k", "node", "2 new pods"], ["node", "reg", "shop-api:1.0?"], ["reg", "node", "image", "success"]] });
    }),
    mixup: "**You built the image again with the same tag, and `apply` says \"unchanged\".** Kubernetes compares only your file, and the file still says `1.0`. So the old pods stay. Give each build a new tag. `kubectl rollout restart` isn't a safe way out, because the node may still use its old `1.0`.",
    ask: { q: "Why `apply` and not `create`?", a: "`kubectl create -f` only works if the object doesn't exist yet. The second time you get an error. `apply` creates it the first time and changes it after that, so the same command works every time. That makes it right for files in Git and for pipelines." },
  },
  access: {
    points: [
      "**`kubectl port-forward`** is the quickest way. It makes a tunnel from your laptop, only for you. Good for a look, not for customers.",
      "**`minikube service shop-api`** opens the NodePort of your Service in the browser.",
      "In a real cluster, customers come in through a load balancer and an **Ingress** or **Gateway**, with a real name and HTTPS.",
      "To take it all away again: `kubectl delete -f k8s/`.",
    ],
    code: { lang: "shell", text: `# 1. a tunnel, works with every cluster
kubectl port-forward service/shop-api 8080:80
curl http://localhost:8080/actuator/health/readiness   # in a second terminal
# {"status":"UP"}

# 2. through the NodePort, in minikube
minikube service shop-api --url        # prints the address to open

# tidy up
kubectl delete -f k8s/` },
    diagram: sketch((s) => {
      s.box("you", "Browser", "Outside", "globe").box("node", "Node", "NodePort 30080", "server");
      s.box("svc", "shop-api", "Service, port 80", "split").box("a", "Pod A", "Port 8080", "box").box("b", "Pod B", "Port 8080", "box");
      s.line("you", "node").line("node", "svc").line("svc", "a").line("svc", "b");
      s.show("In: three ports, one after the other", "The request comes to port 30080 of the node, goes to the Service on 80, and to a pod on 8080.", { send: [["you", "node", "30080"], ["node", "svc", "80"], ["svc", "a", "8080"]] });
      s.show("And back the same way", "The browser only ever sees the first address. It doesn't know that there are pods.", { send: [["a", "svc", "the page", "success"], ["svc", "node", "the page", "success"], ["node", "you", "the page", "success"]] });
      s.patchInfra("a", { status: "down" });
      s.show("Pod A crashes", "The Service sends the next request to pod B. The address in the browser stays the same.", { send: [["you", "node", "30080"], ["node", "svc", "80"], ["svc", "b", "8080", "success"]] });
    }),
    mixup: "**`localhost:30080` doesn't work with minikube on a Mac or on Windows.** There, the node usually lives inside Docker, and your laptop can't reach its ports directly. `minikube service shop-api --url` makes a tunnel and prints an address with another port. Keep that terminal open, because the tunnel ends with it.",
    ask: { q: "The page doesn't open. How do you find the broken place?", a: "Go from the inside to the outside. Are the pods `1/1` ready? If not, look at `describe` and `logs`. Then try `kubectl port-forward` to a pod: if that works, the app is fine. Next, the same with the Service: if that fails, compare `targetPort` and the labels. If both work, the problem is further out, at the NodePort, the Ingress or the DNS name." },
  },
};
