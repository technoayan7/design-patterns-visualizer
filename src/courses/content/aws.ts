import { sketch } from "../sketch";
import type { CourseContent } from "../types";

export const content: CourseContent = {
  "regions-zones": {
    points: [
      "A **Region** is a place in the world where AWS has data centres, such as `ap-south-1` (Mumbai) or `eu-central-1` (Frankfurt). You choose one for almost everything you create.",
      "Each Region has at least three **Availability Zones** (AZs). A zone is one or more data centres with their own power and network, so a fire or power cut in one doesn't stop the others.",
      "Zones in a Region are close to each other (within 100 km), so talking between them is fast. Regions are far apart, so talking between them is slow.",
      "Pick the Region near your users, and check what the law says about where the data may live. Prices differ too.",
    ],
    diagram: sketch((s) => {
      s.box("users", "Users", "Browsers", "users");
      s.box("lb", "Load balancer", "In both zones", "split", { "sends to": "A and B" });
      s.box("a", "Shop app 1", "Zone A", "server").box("b", "Shop app 2", "Zone B", "server");
      s.line("users", "lb").line("lb", "a").line("lb", "b");
      s.show("A normal day", "The app runs twice, in two zones. The load balancer shares the work.", { send: [["users", "lb", "open shop"], ["lb", "a", "request 1"], ["lb", "b", "request 2"]] });
      s.patchInfra("a", { status: "down" });
      s.show("Zone A loses power", "The first requests to app 1 fail. The load balancer notices that nobody answers there.", { send: [["lb", "a", "are you OK?", "danger"]] });
      s.prop("lb", "sends to", "only B", "success");
      s.show("The shop stays open", "All requests go to zone B. It needs enough room to carry the whole load for a while.", { send: [["users", "lb", "open shop"], ["lb", "b", "all requests", "success"]] });
    }),
    mixup: "**\"We're in the cloud, so we're safe if a data centre fails.\"** Only if your app runs in more than one zone. One server lives in one zone, and it goes down together with that zone.",
    ask: { q: "Two zones or two Regions: what do you start with?", a: "Two or three zones in one Region. That covers the usual failures, and the data can be copied between zones without much delay. A second Region costs much more work: you have to copy the data over a long distance and decide who may write where. Do it when the business can't accept that a whole Region is down." },
  },
  iam: {
    points: [
      "IAM decides **who may do what** in your AWS account. Every request to AWS is checked.",
      "Everything is forbidden until a policy allows it. If one policy allows and another one says `Deny`, **`Deny` wins**.",
      "Give only the rights that are needed (**least privilege**): \"read this one bucket\", not \"do everything in S3\".",
      "The **root user** is the email address that opened the account. It can do everything, so protect it with MFA (a second step at login) and don't use it for daily work.",
    ],
    compare: {
      heads: ["What it is", "Example"],
      rows: [
        ["User", "One person or tool, with long-lived credentials", "An old tool that can't use roles"],
        ["Group", "A list of users who get the same rights", "All developers"],
        ["Role", "Rights that someone puts on for a while, like a visitor badge", "Your app on EC2, a person after SSO login"],
        ["Policy", "The text with the rules, attached to one of the others", "May read the bucket shop-photos"],
      ],
    },
    code: { lang: "text", text: `{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::shop-photos/*"
  }]
}` },
    diagram: sketch((s) => {
      s.box("app", "Shop app", "On EC2", "server", { credentials: "key in the code" });
      s.box("git", "Git repo", "Public by mistake", "branch");
      s.box("thief", "Stranger", "Reads the repo", "bug");
      s.box("role", "Role shop-app", "IAM", "badge", { allows: "read photos" });
      s.box("s3", "Bucket shop-photos", "S3", "bucket");
      s.line("app", "git").line("thief", "git").line("thief", "s3").line("app", "role").line("app", "s3");
      s.show("A key in the code", "The key gets into Git. Anybody who finds it can use it, until someone notices and switches it off.", { send: [["app", "git", "code + key", "danger"], ["git", "thief", "key", "danger"], ["thief", "s3", "download all", "danger"]] });
      s.prop("app", "credentials", "from the role", "success").unline("app", "git").unline("thief", "git").unline("thief", "s3");
      s.show("A role instead of a key", "The app has the role. AWS gives it temporary credentials and replaces them before they end. There's nothing to put in Git.", { send: [["role", "app", "temporary", "success"], ["app", "s3", "read photo", "success"]] });
      s.show("The role allows only one thing", "The policy says \"read\". Deleting isn't mentioned, so it's refused.", { send: [["app", "s3", "delete photo", "danger"], ["s3", "app", "AccessDenied", "warning"]] });
    }),
    mixup: "**A role isn't a kind of user.** It has no password and no permanent key. A person or an app *takes on* the role and gets credentials that end by themselves. AWS recommends roles for apps, and SSO login for people.",
  },
  "free-tier": {
    points: [
      "The rules changed in **July 2025**. A new customer gets 100 USD in credits, and up to 100 USD more for trying out some services.",
      "You choose a plan. On the **free plan** nobody charges you, but it ends after 6 months or when the credits are used up, whichever comes first. Not every service is available on it.",
      "On the **paid plan** you can use everything. The credits are used first, and then you pay.",
      "More than 30 services are also **always free** up to a monthly limit, on both plans.",
      "Set up a budget in AWS Budgets on the first day. It sends you an email when the cost grows.",
    ],
    compare: {
      heads: ["Free plan", "Paid plan"],
      rows: [
        ["Can you get a bill?", "No", "Yes, after the credits"],
        ["Services", "A selection", "All"],
        ["Credits used up", "The account closes", "You pay for what you use"],
      ],
    },
    mixup: "**\"You get a small server free for 12 months.\"** Many articles still say this. It was the rule for accounts opened before the change. If your account is new, plan with credits and 6 months.",
    ask: { q: "Your free plan ended yesterday. Is everything lost?", a: "Not yet. The account closes and you can't reach your data, but AWS keeps it for 90 days. If you move to the paid plan in that time, you get it back. After that, it's deleted. So copy what you need before the end." },
  },
  ec2: {
    points: [
      "An EC2 **instance** is a computer you rent by the second. You choose the size, start it, and can install whatever you want.",
      "It starts from an **AMI**: a template with the operating system and, if you like, your software.",
      "A **security group** is its firewall. By default, nothing from outside gets in, and you open only the ports you need.",
      "You look after everything on it: updates, logs, restarts. If you only want to run a container or a function, ECS or Lambda is less work.",
    ],
    compare: {
      heads: ["Stop", "Terminate"],
      rows: [
        ["What happens", "Switched off, you can start it again", "Deleted for good"],
        ["Pay for the computer", "No", "No"],
        ["Main disk (EBS)", "Stays, and you still pay for it", "Deleted by default"],
        ["Public IP address", "Usually a new one after the start", "Gone"],
      ],
    },
    mixup: "**Don't open SSH (port 22) to the whole internet.** `0.0.0.0/0` means \"everybody\", and bots try it all day. Allow only your own network, or use **Session Manager**, which gives you a shell in the browser or terminal without any open port.",
    ask: { q: "You can't reach your new server. What do you check?", a: "First the security group: is the port open for your address? Then the network: does the server have a public IP address, and does its subnet have a route to the internet? Last, the server itself: is the program running, and does it listen on `0.0.0.0` and not only on `localhost`? A timeout usually means firewall or network. \"Connection refused\" usually means the program isn't listening." },
  },
  lambda: {
    points: [
      "You give AWS a function, and AWS runs it **when something happens**: an HTTP request, a new file in S3, a message in a queue, a time of day.",
      "There's no server for you to look after. No calls, no cost for running it: you pay per request and for the time your code runs.",
      "When many events come at once, Lambda runs many copies side by side. A normal function handles one event per copy at a time.",
      "One run can take at most **30 minutes**. Older articles say 15, which was the limit before.",
    ],
    diagram: sketch((s) => {
      s.box("u1", "Customer 1", "Browser", "user").box("u2", "Customer 2", "Browser", "user");
      s.box("lambda", "Lambda", "Runs your function", "zap", { copies: "0" });
      s.box("c1", "Copy 1", "Your code", "code", { state: "not there" }).box("c2", "Copy 2", "Your code", "code", { state: "not there" });
      s.line("u1", "lambda").line("u2", "lambda").line("lambda", "c1").line("lambda", "c2");
      s.prop("lambda", "copies", "1").prop("c1", "state", "starting…", "warning");
      s.show("The first call: a cold start", "No copy is running yet. AWS has to prepare one, load your code and start Java. Only then does your function run.", { send: [["u1", "lambda", "GET /price"], ["lambda", "c1", "start + run", "warning"]] });
      s.prop("c1", "state", "warm", "success");
      s.show("The next call: warm", "The copy is still there, so the function answers straight away.", { send: [["u1", "lambda", "GET /price"], ["lambda", "c1", "run", "success"]] });
      s.prop("lambda", "copies", "2").prop("c1", "state", "busy").prop("c2", "state", "starting…", "warning");
      s.show("Two calls at the same moment", "Copy 1 is busy, so AWS starts a second one. Customer 2 waits for a cold start, even though a warm copy exists.", { send: [["u1", "lambda", "GET /price"], ["lambda", "c1", "run"], ["u2", "lambda", "GET /price"], ["lambda", "c2", "start + run", "warning"]] });
    }),
    code: { lang: "java", text: `public class PriceHandler implements RequestHandler<Map<String, String>, String> {
    // Runs once per copy, during the cold start. Later calls use it again.
    private final DynamoDbClient db = DynamoDbClient.create();

    @Override
    public String handleRequest(Map<String, String> event, Context context) {
        // Runs for every call.
        return findPrice(db, event.get("productId"));
    }
}` },
    mixup: "**Don't keep data in the function's memory.** The next call may reach another copy, and an unused copy disappears without a warning. Put anything that must stay into a database or S3. Connections and clients are fine to keep, because you can make them again.",
    ask: { q: "Java takes seconds to start. How do you make cold starts shorter?", a: "Turn on **SnapStart** (Java 11 and later): AWS starts your function once, saves a picture of its memory, and begins from that picture later. If that's still too slow, **provisioned concurrency** keeps some copies ready, but you pay for them all the time. Fewer libraries and more memory help too, because more memory also brings more CPU." },
  },
  rds: {
    points: [
      "RDS runs a normal database for you: MySQL, PostgreSQL, MariaDB and others. AWS does the installation, the backups, and the updates of the database software.",
      "You still choose the tables, the indexes and the size. A slow query stays slow.",
      "You connect with a **name** (the endpoint), not with an IP address. The name stays the same when another server takes over.",
      "**Aurora** is Amazon's own database, made to work with MySQL and PostgreSQL programs. It keeps copies of the data in three zones by itself.",
    ],
    diagram: sketch((s) => {
      s.box("app", "Shop app", "Client", "server");
      s.box("main", "Primary", "Zone A", "database", { orders: "100" });
      s.box("stand", "Standby", "Zone B, no reads", "shield", { orders: "100" });
      s.box("read", "Read replica", "For reports", "eye", { orders: "100" });
      s.line("app", "main").line("main", "stand").line("main", "read").line("app", "read").line("app", "stand");
      s.prop("main", "orders", "101", "success").prop("stand", "orders", "101", "success");
      s.show("A new order", "The primary waits until the standby has it too, and then says \"saved\". The read replica gets it a moment later.", { send: [["app", "main", "new order"], ["main", "stand", "copy, wait", "success"], ["main", "read", "copy, later", "warning"]] });
      s.prop("read", "orders", "101", "success");
      s.show("Reports go to the replica", "The big report doesn't slow down the shop. The standby can't help here: nobody may read from it.", { send: [["app", "read", "monthly report"], ["read", "app", "numbers", "success"]] });
      s.patchInfra("main", { status: "down" }).patchInfra("stand", { caption: "New primary, zone B" });
      s.show("The primary fails", "RDS moves the name to the standby. This usually takes 1 to 2 minutes, and no saved order is missing. The app has to connect again.", { send: [["app", "stand", "same name", "success"]], lit: ["app", "main", "stand"] });
    }),
    compare: {
      heads: ["Multi-AZ standby", "Read replica"],
      rows: [
        ["Solves", "The database server or its zone fails", "Too many reads"],
        ["Copy", "Before the write is confirmed", "A bit later, so it can be behind"],
        ["Can you read from it?", "No", "Yes"],
        ["Takes over by itself?", "Yes", "No, someone has to promote it"],
      ],
    },
    ask: { q: "After a failover, your Java app still tries the old server. Why?", a: "Java remembers which IP address belongs to a name. If it remembers for too long, it keeps calling the dead server. Set `networkaddress.cache.ttl` to 60 seconds or less. Also make sure the connection pool throws away broken connections, because all old ones are dead after a failover." },
  },
  s3: {
    points: [
      "S3 stores **objects** (files) in **buckets**. You upload, download and delete whole objects over HTTPS. One object can be up to 50 TB.",
      "It's not a disk. You can't change one line in the middle of a file: you upload the object again.",
      "New buckets are **private**. To share one file for a short time, create a **presigned URL**: a link that ends by itself.",
      "Cheaper storage classes exist for data you rarely read. A **lifecycle rule** moves or deletes old objects for you.",
    ],
    code: { lang: "shell", text: `aws s3 cp mug.jpg s3://shop-photos/products/7/mug.jpg      # upload
aws s3 ls s3://shop-photos/products/7/                     # list
aws s3 presign s3://shop-photos/products/7/mug.jpg --expires-in 300   # link for 5 minutes` },
    compare: {
      heads: ["The question it answers", "S3 Standard"],
      rows: [
        ["Durability", "Will my file still exist next year?", "99.999999999 % (\"11 nines\")"],
        ["Availability", "Can I read it right now?", "Designed for 99.99 %"],
      ],
    },
    mixup: "**11 nines don't protect you from yourself.** S3 keeps copies in at least three zones, so a broken disk doesn't matter. But if your script deletes the object, all copies are deleted. Turn on **versioning** to get old versions back.",
    ask: { q: "Is `products/7/` a folder?", a: "No. A normal bucket is one flat list of names, and `products/7/mug.jpg` is simply a long name with slashes in it. The console shows it as folders to help you. That's why \"renaming a folder\" is slow: every object has to be copied to a new name and the old one deleted." },
  },
  dynamodb: {
    points: [
      "DynamoDB is a **NoSQL database** without servers for you to manage. You find items by their key, in a few milliseconds, also when the table is huge.",
      "The **partition key** decides on which part of the storage an item lives. All items with the same partition key belong together.",
      "The optional **sort key** puts these items in order, so you can ask for \"the last 10 orders of customer 42\".",
      "There are no joins. Write down your questions first, and design the keys for them.",
    ],
    diagram: sketch((s) => {
      s.box("app", "Shop app", "Client", "server", { key: "customer id" });
      s.box("p1", "Partition 1", "Storage part", "partition", { writes: "300 per s" }).box("p2", "Partition 2", "Storage part", "partition", { writes: "300 per s" }).box("p3", "Partition 3", "Storage part", "partition", { writes: "300 per s" });
      s.line("app", "p1").line("app", "p2").line("app", "p3");
      s.show("A good key spreads the work", "DynamoDB calculates the place from the key. Many customers means many places.", { send: [["app", "p1", "order, customer 42"], ["app", "p2", "order, customer 43"], ["app", "p3", "order, customer 44"]] });
      s.show("One question, one place", "All orders of customer 42 are next to each other, sorted by date. One `Query` gets them.", { send: [["app", "p1", "orders of 42?"], ["p1", "app", "8 orders", "success"]] });
      s.prop("app", "key", "order date", "danger").prop("p1", "writes", "0 per s").prop("p2", "writes", "1,200 per s", "danger").prop("p3", "writes", "0 per s");
      s.show("A bad key: today's date", "Every new order has the same key, so all of them go to one place. One partition takes 1,000 small writes per second, and the rest is refused.", { send: [["app", "p2", "all of today", "danger"], ["p2", "app", "too many writes", "danger"]] });
    }),
    mixup: "**A filter doesn't make a query cheaper.** DynamoDB first reads the items and then throws away what doesn't fit. You pay for everything it read. `Scan` with a filter reads the whole table. Use the key, or add a **secondary index** for the other question.",
    ask: { q: "You save an item and read it straight away, but you get the old one. Is it a bug?", a: "No. A normal read is **eventually consistent**: it may come from a copy that is a moment behind. If you need the newest value, set `ConsistentRead` to true. It costs twice as much, and it doesn't work on a global secondary index." },
  },
  vpc: {
    points: [
      "A VPC is **your own private network** inside AWS. Your servers and databases live in it.",
      "You cut it into **subnets**. Each subnet is in one Availability Zone.",
      "A **route table** says where traffic goes. A subnet with a route to the **internet gateway** is public. Without it, the subnet is private.",
      "A **NAT gateway** lets private servers call out, for example to a payment service. Nobody outside can start a connection to them. It costs money per hour and per GB, so it often surprises people on the bill.",
    ],
    diagram: sketch((s) => {
      s.box("igw", "Internet gateway", "The door to the internet", "door");
      s.box("alb", "Load balancer", "Public subnet", "split").box("nat", "NAT gateway", "Public subnet", "signpost");
      s.box("app", "Shop app", "Private subnet", "server");
      s.box("db", "Database", "Private subnet", "database", { "public address": "none" });
      s.line("igw", "alb").line("igw", "nat").line("alb", "app").line("nat", "app").line("app", "db");
      s.show("A request comes in", "Only the load balancer can be reached from outside. It passes the request on to the app, which asks the database.", { send: [["igw", "alb", "GET /cart"], ["alb", "app", "GET /cart"], ["app", "db", "SELECT cart"]] });
      s.show("The app needs something outside", "It calls the payment service through the NAT gateway. The answer comes back the same way.", { send: [["app", "nat", "pay 9 €"], ["nat", "igw", "pay 9 €", "success"]] });
      s.show("A stranger looks for the database", "There's no way in. The database has no public address, and its subnet has no route from the internet.", { lit: ["igw", "db"] });
    }),
    compare: {
      heads: ["Security group", "Network ACL"],
      rows: [
        ["Protects", "One server or database", "A whole subnet"],
        ["Answers to allowed requests", "Go out automatically", "Need their own rule"],
        ["Rules", "Only \"allow\"", "\"Allow\" and \"deny\""],
        ["Use", "Every day", "Rarely changed"],
      ],
    },
    mixup: "**A subnet isn't public because of its name.** `public-subnet-1` without a route to the internet gateway is private. And a server in a real public subnet also needs a public IP address before anyone can reach it.",
  },
  elb: {
    points: [
      "A load balancer is the **one address** in front of many copies of your app. It shares the requests among them.",
      "The copies are in a **target group**: servers, containers or IP addresses.",
      "It sends a **health check** to each copy, for example `GET /health`. Copies that don't answer well get no requests.",
      "It can also do HTTPS for you, so the certificate lives in one place.",
    ],
    diagram: sketch((s) => {
      s.box("users", "Users", "Browsers", "users");
      s.box("alb", "Load balancer", "ALB", "split", { "in use": "app 1, app 2" });
      s.box("a", "App 1", "Healthy", "server").box("b", "App 2", "Healthy", "server");
      s.line("users", "alb").line("alb", "a").line("alb", "b");
      s.show("Both copies are fine", "Requests go to both. Every 30 seconds, each copy also gets a health check.", { send: [["users", "alb", "GET /cart"], ["alb", "a", "GET /cart"], ["alb", "b", "GET /health"], ["b", "alb", "200 OK", "success"]] });
      s.patchInfra("b", { caption: "Hangs", status: "down" });
      s.show("App 2 hangs", "It gives no answer within 5 seconds. One failed check isn't enough: with the usual settings, two in a row are.", { send: [["alb", "b", "GET /health", "danger"]] });
      s.prop("alb", "in use", "app 1", "warning");
      s.show("App 2 gets nothing more", "All users go to app 1. They don't notice, if app 1 is strong enough.", { send: [["users", "alb", "GET /cart"], ["alb", "a", "GET /cart", "success"]] });
      s.patchInfra("b", { caption: "Healthy", status: undefined }).prop("alb", "in use", "app 1, app 2", "success");
      s.show("It comes back by itself", "After a restart and five good checks in a row, app 2 gets requests again.", { send: [["alb", "b", "GET /health"], ["b", "alb", "200 OK", "success"]] });
    }),
    compare: {
      heads: ["Application (ALB)", "Network (NLB)"],
      rows: [
        ["Understands", "HTTP: path, host, headers", "Only TCP, UDP and TLS"],
        ["Can do", "Send /api to one group and /images to another", "Very many connections, one fixed IP per zone"],
        ["Use it for", "Web apps and APIs", "Other protocols, or when a fixed IP is needed"],
      ],
    },
    ask: { q: "Should `/health` also check the database?", a: "Better not. If the database is slow for a minute, *all* copies fail the check at once. The load balancer then sends requests to all of them anyway, but a service like ECS starts to replace healthy containers, and a small problem becomes a big one. Let the check answer one question: can this copy work? Watch the database with its own alarm." },
  },
  "elastic-beanstalk": {
    points: [
      "You hand over a jar, and Beanstalk builds the rest: servers, load balancer, automatic scaling, logs and updates.",
      "Beanstalk itself costs nothing. You pay for the servers and other things it creates.",
      "These are normal AWS resources in your account. You can look at them and change settings, so it's a gentle way to start.",
      "For Java, choose a platform such as **Corretto 21 on Amazon Linux 2023**. Corretto is Amazon's free Java. A Tomcat platform exists for `war` files.",
    ],
    code: { lang: "shell", text: `# .elasticbeanstalk/config.yml says which file to send:
#   deploy:
#     artifact: target/shop.jar

eb init shop --platform corretto-21 --region eu-central-1
eb create shop-test          # builds the environment, takes some minutes
eb setenv PORT=8080          # Spring Boot listens on 8080
eb deploy                    # send a new version
eb logs` },
    mixup: "**\"502 Bad Gateway\" on the first try.** Beanstalk puts the web server nginx in front of your app and sends requests to port **5000**. Spring Boot listens on 8080. Set `PORT=8080` in Beanstalk, or `server.port=5000` in the app.",
    ask: { q: "Beanstalk offers to create a database too. Do you say yes?", a: "For a quick test, fine. For real data, no. A database that belongs to the environment is tied to its life, and environments are made to be thrown away and built again. Create the database separately in RDS, and give the app its address with an environment variable." },
  },
  ecs: {
    points: [
      "ECS runs your **containers** and keeps them running. It's Amazon's own system and simpler than Kubernetes.",
      "A **task definition** is the recipe: which image, how much CPU and memory, which ports. A **task** is one running copy of it.",
      "A **service** keeps the number of tasks you want, and connects them to the load balancer. A **cluster** is the place they run in.",
      "The images usually come from **ECR**, Amazon's store for container images.",
    ],
    diagram: sketch((s) => {
      s.box("ecr", "ECR", "Image shop:1.4", "package");
      s.box("svc", "Service shop", "ECS", "settings", { wanted: "2 tasks", running: "0" });
      s.box("t1", "Task 1", "Container", "container", { state: "not there" }).box("t2", "Task 2", "Container", "container", { state: "not there" });
      s.line("svc", "t1").line("svc", "t2").line("ecr", "t1").line("ecr", "t2");
      s.prop("svc", "running", "2", "success").prop("t1", "state", "running", "success").prop("t2", "state", "running", "success");
      s.show("You ask for two tasks", "The service starts them, and each one gets the image from ECR.", { send: [["svc", "t1", "start"], ["ecr", "t1", "image"], ["svc", "t2", "start"], ["ecr", "t2", "image"]] });
      s.patchInfra("t2", { status: "down" }).prop("t2", "state", "out of memory", "danger").prop("svc", "running", "1", "danger");
      s.show("One task dies", "The service sees one running task, but two are wanted.", { send: [["t2", "svc", "stopped", "danger"]] });
      s.patchInfra("t2", { status: undefined, title: "Task 3" }).prop("t2", "state", "running", "success").prop("svc", "running", "2", "success");
      s.show("A new one takes its place", "It isn't repaired. The service starts a fresh task from the same recipe.", { send: [["svc", "t2", "start"], ["ecr", "t2", "image", "success"]] });
    }),
    compare: {
      heads: ["Fargate", "EC2"],
      rows: [
        ["Servers", "You never see them", "Your own, in the cluster"],
        ["You pay for", "CPU and memory of each task", "The servers, full or empty"],
        ["Your work", "Almost none", "Updates and the right number of servers"],
        ["Good for", "Most teams, and to start with", "Special hardware, or a large steady load"],
      ],
    },
    mixup: "**A task has two roles, and people swap them.** The *task execution role* is for ECS itself: get the image, write the logs. The *task role* is for your code: read a bucket, write to DynamoDB. `AccessDenied` in your app log? Look at the task role.",
  },
  eks: {
    points: [
      "EKS gives you a normal **Kubernetes** cluster. AWS runs its brain, the **control plane**, in several zones and repairs it.",
      "Your containers run on **nodes** (servers). You can manage them in a node group, let **EKS Auto Mode** do it, or use Fargate.",
      "Everything you know from Kubernetes works: `kubectl`, Deployments, Helm.",
      "The control plane costs 0.10 USD per hour for each cluster, about 73 USD a month, even when it's empty. The nodes come on top.",
    ],
    compare: {
      heads: ["ECS", "EKS"],
      rows: [
        ["Made by", "Amazon, only for AWS", "The Kubernetes project, runs in every cloud"],
        ["To learn", "Little", "A lot"],
        ["Control plane", "Free", "0.10 USD per hour"],
        ["Take it when", "You want containers with little work", "Your team knows Kubernetes, or needs its tools"],
      ],
    },
    code: { lang: "shell", text: `aws eks update-kubeconfig --name shop --region eu-central-1   # kubectl can find the cluster now
kubectl get nodes
kubectl get pods --all-namespaces` },
    mixup: "**\"Managed\" doesn't mean \"never touch it\".** You still have to move to a newer Kubernetes version. Each version has normal support for 14 months. After that, you can stay for 12 more, but the cluster costs 0.60 USD per hour instead of 0.10.",
    ask: { q: "How does a pod get the right to read a bucket?", a: "With an IAM role, as everywhere in AWS. You connect the role to the pod's Kubernetes **service account**, for example with EKS Pod Identity. Then only this pod gets the rights. If you give the rights to the node instead, every pod on that node may have them." },
  },
  "aws-cli": {
    points: [
      "`aws` is the command line for all services: `aws <service> <action>`. Use version 2.",
      "**Log in with the browser** and get credentials that end by themselves. At work, that's usually `aws configure sso`. With your own small account, use `aws login` (version 2.32 or later).",
      "A **profile** is a named set of settings, such as `dev` or `prod`. Choose one with `--profile` or the variable `AWS_PROFILE`.",
      "Many commands that create or change something on EC2 know `--dry-run`: it only checks whether you'd be allowed to.",
    ],
    code: { lang: "shell", text: `# At work: once, answer the questions and call the profile "dev"
aws configure sso
aws sso login --profile dev            # every morning

# With your own account, without SSO:
aws login --profile private

# Who am I? Ask this before you change anything.
aws sts get-caller-identity --profile dev

aws s3 ls --profile dev
aws ec2 describe-instances --profile dev --output table \\
  --query 'Reservations[].Instances[].[InstanceId,State.Name]'` },
    mixup: "**Old guides start with `aws configure` and an access key.** Such a key doesn't end, and it lies as plain text in a file on your laptop. Use it only when nothing else works, and never put it into Git or a chat.",
    ask: { q: "\"Unable to locate credentials\", but you logged in a minute ago. Why?", a: "Most likely you logged in with one profile and run the command with another. Without `--profile`, the CLI takes the one called `default`. Look at `echo $AWS_PROFILE` and `aws configure list`. The second command also shows where the credentials come from, for example from an old environment variable, which counts more than your login." },
  },
  "sdk-java": {
    points: [
      "The SDK lets your Java code call AWS. There's one client per service, such as `S3Client` or `DynamoDbClient`.",
      "Use **version 2** (packages start with `software.amazon.awssdk`). Version 1 (`com.amazonaws`) gets no more updates since the end of 2025.",
      "Don't write credentials in the code. The SDK **looks for them by itself**: in environment variables, in your profile, and then in the role of the container or server.",
      "Create a client once and share it. It's safe for many threads, and it keeps connections open.",
    ],
    code: { lang: "java", text: `S3Client s3 = S3Client.builder()
        .region(Region.EU_CENTRAL_1)
        .build();                       // finds the credentials by itself

s3.putObject(
        r -> r.bucket("shop-photos").key("products/7/mug.jpg"),
        RequestBody.fromFile(Path.of("mug.jpg")));

try {
    byte[] photo = s3.getObjectAsBytes(
            r -> r.bucket("shop-photos").key("products/8/cup.jpg")).asByteArray();
} catch (NoSuchKeyException e) {
    // there is no object with this name
}` },
    mixup: "**\"Works on my laptop, `AccessDenied` on the server.\"** The code is the same, but the SDK finds other credentials: on the laptop your own login, on the server the role of the app. Add the missing right to that role. Don't copy your credentials to the server.",
    ask: { q: "Why is a new `S3Client` for every request a bad idea?", a: "Each client has its own pool of connections. A new one has to connect to AWS again and set up encryption, which makes every call slower. If you don't close it, connections and memory leak. In Spring, make it a `@Bean`, and everybody shares one." },
  },
};
