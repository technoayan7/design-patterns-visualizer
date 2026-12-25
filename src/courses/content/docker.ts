import { sketch } from "../sketch";
import type { CourseContent } from "../types";

export const content: CourseContent = {
  containerization: {
    points: [
      "A **container** is a running program that brings its own files with it: the app, its libraries, and the right Java or Python.",
      "It thinks it's alone. It sees only its own files and its own programs, and you can limit how much memory and CPU it gets.",
      "So the app runs the same way on your laptop, in the tests and on the server. \"It works on my machine\" stops being a problem.",
      "Containers don't bring an operating system of their own. They share the **kernel** (the core of the system) of the machine they run on.",
    ],
    compare: {
      heads: ["Container", "Virtual machine"],
      rows: [
        ["Brings along", "App and libraries", "App, libraries and a whole operating system"],
        ["Starts in", "About a second", "About a minute"],
        ["Kernel", "Shared with the machine", "Its own"],
        ["Separation", "Good", "Stronger"],
      ],
    },
    mixup: "**A container isn't a small virtual machine.** It's a normal process that the kernel keeps apart from the others. That's why a Linux container needs a Linux kernel. On a Mac or on Windows, Docker Desktop runs a small Linux in the background for this.",
    ask: { q: "The container holds the right Java version. What can still differ between your laptop and the server?", a: "Everything that comes from outside: settings, passwords, the data, the amount of memory, and other services such as the database. The type of processor can differ too. An image built on a Mac with Apple silicon is for ARM, and many servers need `linux/amd64`. So test with settings close to the real ones." },
  },
  "images-containers": {
    points: [
      "An **image** is the packed app: a read-only package of files, plus the command that starts it.",
      "A **container** is one running copy of an image. You can start many containers from one image.",
      "Think of a recipe and the cakes: one recipe, many cakes, and eating a cake doesn't change the recipe.",
      "Each container gets a thin layer of its own for the files it writes. Delete the container, and that layer is gone.",
    ],
    diagram: sketch((s) => {
      s.box("image", "shop-api:1.0", "Image, read-only", "package", { files: "app + Java" });
      s.box("c1", "shop-1", "Container", "container", { "own files": "none" }).box("c2", "shop-2", "Container", "container", { "own files": "none" });
      s.line("image", "c1").line("image", "c2");
      s.show("One image, two containers", "Both start from the same files. The files aren't copied, so it takes about a second.", { send: [["image", "c1", "docker run"], ["image", "c2", "docker run"]] });
      s.prop("c1", "own files", "photo.jpg", "accent");
      s.show("One container writes a file", "The file goes into the layer of shop-1. The other container and the image don't see it.", { lit: ["c1"] });
      s.patchInfra("c1", { status: "down" }).prop("c1", "own files", "gone", "danger");
      s.show("Someone deletes shop-1", "The photo is deleted with it. The image is still the same.", { lit: ["c1"] });
      s.patchInfra("c1", { status: undefined, title: "shop-3" }).prop("c1", "own files", "none");
      s.show("A new container starts clean", "It has everything from the image and nothing from shop-1. Files that must stay belong in a volume.", { send: [["image", "c1", "docker run", "success"]] });
    }),
    mixup: "**Stopped isn't deleted.** After `docker stop`, the container and its files are still there, and `docker start` brings it back. Only `docker rm` deletes them.",
  },
  "docker-engine": {
    points: [
      "The `docker` command does almost nothing itself. It sends your wish to a program in the background, the **daemon** (`dockerd`).",
      "The daemon builds images, downloads them, and looks after networks and volumes.",
      "To start a container, it asks two smaller programs: **containerd** looks after running containers, and **runc** creates each one.",
      "Kubernetes usually talks to containerd or a similar program directly. It runs your Docker images without Docker.",
    ],
    diagram: sketch((s) => {
      s.box("cli", "docker", "The command you type", "code").box("d", "dockerd", "Daemon", "settings", { "nginx image": "not here" });
      s.box("hub", "Docker Hub", "Registry", "cloud").box("ctd", "containerd", "With runc", "boxes").box("web", "web", "Container", "container", { state: "not there yet" });
      s.line("cli", "d").line("d", "hub").line("d", "ctd").line("ctd", "web");
      s.prop("d", "nginx image", "here", "success");
      s.show("You type docker run nginx", "The command only passes it on. The daemon doesn't have the image yet, so it downloads it.", { send: [["cli", "d", "run nginx"], ["d", "hub", "nginx?"], ["hub", "d", "image", "success"]] });
      s.prop("web", "state", "running", "success");
      s.show("The container starts", "The daemon asks containerd, and runc creates the container.", { send: [["d", "ctd", "start it"], ["ctd", "web", "start", "success"]] });
      s.patchInfra("cli", { status: "down" });
      s.show("You close the terminal", "A container started with `-d` goes on running. It belongs to the engine, not to your terminal.", { lit: ["d", "ctd", "web"] });
    }),
    mixup: "**\"Cannot connect to the Docker daemon.\"** Your command is fine, but nobody is listening: the daemon isn't running, or you aren't allowed to talk to it. On a laptop, start Docker Desktop first.",
  },
  "docker-hub": {
    points: [
      "A **registry** is a place on the network that stores images. `docker push` uploads one, `docker pull` downloads one.",
      "**Docker Hub** is the default. `nginx` is short for `docker.io/library/nginx`.",
      "Companies often use a private registry, such as Amazon ECR or GitHub's `ghcr.io`. The address then comes first in the image name.",
      "Prefer images marked **Docker Official Image** or **Verified Publisher**. Anyone can upload the others.",
    ],
    diagram: sketch((s) => {
      s.box("dev", "Your laptop", "Builds the image", "code", { "shop-api": "1.0" });
      s.box("hub", "Docker Hub", "Registry", "cloud", { "shop-api": "nothing" });
      s.box("srv", "Server", "Runs the app", "server", { runs: "nothing" });
      s.line("dev", "hub").line("hub", "srv");
      s.prop("hub", "shop-api", "1.0", "success");
      s.show("Push: upload the image", "The registry stores it, layer by layer.", { send: [["dev", "hub", "push 1.0", "success"]] });
      s.prop("srv", "runs", "1.0", "success");
      s.show("Pull: download and run it", "The server needs no source code and no Java. Everything is in the image.", { send: [["srv", "hub", "1.0?"], ["hub", "srv", "all layers", "success"]] });
      s.prop("dev", "shop-api", "1.1", "accent").prop("hub", "shop-api", "1.0 and 1.1", "success").prop("srv", "runs", "1.1", "success");
      s.show("The next version is a small trip", "Only your code changed. The other layers are already there, so only the new one travels.", { send: [["dev", "hub", "1 new layer"], ["hub", "srv", "1 new layer", "success"]] });
    }),
    ask: { q: "Your build server suddenly fails with `toomanyrequests`. Why?", a: "Docker Hub limits downloads. Without a login, it's 100 pulls in 6 hours for one internet address, and all build machines in an office often share one address. With a free account it's 200, and paid plans have no such limit. Log in on the build server, or keep copies of common images in your own registry." },
  },
  install: {
    points: [
      "**Docker Desktop** is the easy way on a Mac or on Windows. It brings the engine, the `docker` command, Compose and a window to click in.",
      "On Windows it uses WSL 2, a Linux that runs inside Windows.",
      "On a Linux server, install only **Docker Engine**. It's free and has no window.",
      "Check it with `hello-world`. That tests the command, the daemon and the download in one go.",
    ],
    code: { lang: "shell", text: `# on a Mac, with Homebrew
brew install --cask docker-desktop

# start Docker Desktop once, then check
docker version                  # shows a Client and a Server part
docker compose version
docker run --rm hello-world     # "Hello from Docker!"` },
    mixup: "**\"Docker is free, so we can all use it.\"** Docker Desktop is free for personal use, education, open source and small companies. A company with 250 or more employees, *or* 10 million dollars or more in yearly revenue, has to pay for it. Ask at work before you install it.",
  },
  "basic-commands": {
    points: [
      "`docker run` creates a **new** container from an image and starts it. If the image isn't there, it's downloaded first.",
      "`docker ps` shows what is running. Add `-a` to see the stopped ones too.",
      "`docker logs` shows what the app printed. It also works after the app has crashed.",
      "`docker exec -it … sh` opens a shell inside a running container, to look around.",
    ],
    code: { lang: "shell", text: `docker pull nginx:1.30                    # download an image
docker images                             # which images are here?
docker run -d --name web nginx:1.30       # -d = in the background
docker ps                                 # what is running?
docker logs -f web                        # follow the output, Ctrl+C to end
docker exec -it web sh                    # look inside, "exit" to leave

docker stop web                           # asks it to end, kills it after 10 s
docker ps -a                              # stopped, but still there
docker start web                          # the same container again
docker rm -f web                          # stop and delete the container
docker rmi nginx:1.30                     # delete the image` },
    mixup: "**`docker run` twice gives two containers.** The second time you get \"name is already in use\", or without a name a new container that knows nothing of the first. To go on with the old one, use `docker start`.",
    ask: { q: "`docker run -d my-app` prints an id, but `docker ps` is empty. What happened?", a: "The container started and ended again. A container lives only as long as its main program. If the app crashes or simply finishes, the container stops. `docker ps -a` shows it with its exit code: 0 means it finished normally, anything else is an error. Then read `docker logs` for the reason." },
  },
  "run-nginx": {
    points: [
      "**nginx** is a web server. Its image is ready to use, so you can have a website in one line, with nothing to install.",
      "`-p 8080:80` connects port 8080 of your laptop to port 80 in the container. Without it, your browser can't get in.",
      "`-v folder:path` shows a folder of your laptop inside the container. You change a file and reload the page.",
      "The page of each image on Docker Hub says which port, folders and settings it uses.",
    ],
    code: { lang: "shell", text: `mkdir site && echo '<h1>Hello from a container</h1>' > site/index.html

docker run -d --name web -p 8080:80 \\
  -v "$PWD/site":/usr/share/nginx/html:ro \\
  nginx:1.30                           # :ro = the container may only read

curl http://localhost:8080             # <h1>Hello from a container</h1>
docker logs web                        # one line for each request
docker rm -f web                       # tidy up; your folder stays` },
    mixup: "**The options go before the image name.** In `docker run nginx:1.30 -p 8080:80`, Docker gives `-p 8080:80` to the program in the container, as if it were a command for nginx.",
  },
  dockerfile: {
    points: [
      "A **Dockerfile** is a text file with the steps to build an image. It lives in Git next to your code.",
      "`docker build -t my-site:1.0 .` reads it from top to bottom. Most steps that change files add a **layer**.",
      "The dot at the end is the **build context**: the folder whose files the build may use. `COPY` can't reach files outside it.",
      "A `.dockerignore` file keeps things out, such as `.git`, `target/` and `.env`. The build gets faster, and passwords don't end up in the image.",
    ],
    code: { lang: "dockerfile", text: `# Start from an image that already has a web server
FROM nginx:1.30

# Put our pages where nginx looks for them
COPY site/ /usr/share/nginx/html/

# No CMD needed: the nginx image already says how to start` },
    mixup: "**A comment needs its own line.** In `COPY app.jar . # my app`, everything after the `#` counts as more file names, and the build fails. Only a line that *starts* with `#` is a comment.",
    ask: { q: "You change one line of code, and the build downloads all libraries again. Why?", a: "Docker reuses a finished step only if its files and all steps before it are the same. If you copy all your code first and get the libraries after that, each code change makes the library step run again. Copy the list of libraries first, such as `pom.xml`, download them, and copy your code after that." },
  },
  instructions: {
    points: [
      "`RUN` works while the image is **built**. `CMD` and `ENTRYPOINT` work when a container **starts**.",
      "Order the steps from \"rarely changes\" to \"changes all the time\". Then most of them come from the cache.",
      "Write the start command as a list: `[\"java\", \"-jar\", \"app.jar\"]`. This is the **exec form**. Your app then gets the stop signal and can finish its work.",
    ],
    compare: {
      heads: ["What it does", "When"],
      rows: [
        ["FROM", "Which image to start from", "Build"],
        ["WORKDIR", "Changes to this folder, creates it if needed", "Build and start"],
        ["COPY", "Copies files from your project into the image", "Build"],
        ["RUN", "Runs a command and keeps the result", "Build"],
        ["EXPOSE", "A note: the app listens on this port", "Never does anything alone"],
        ["ENTRYPOINT", "The program to start", "Start"],
        ["CMD", "The start command, or default arguments for ENTRYPOINT", "Start"],
      ],
    },
    code: { lang: "dockerfile", text: `FROM eclipse-temurin:25-jre
WORKDIR /app
COPY app.jar .
EXPOSE 8080

# Always this program ...
ENTRYPOINT ["java", "-jar", "app.jar"]
# ... with this argument, unless you give another one:
# docker run my-app --server.port=9000
CMD ["--server.port=8080"]` },
    mixup: "**`EXPOSE 8080` doesn't open the port.** It's only a note for the reader. To reach the app from your laptop, you still need `-p 8080:8080` when you start the container.",
    ask: { q: "`docker stop` always takes 10 seconds, and the app never shuts down cleanly. What do you check?", a: "Look at how the app is started. With `CMD java -jar app.jar`, without the brackets, Docker starts a shell, and the shell starts Java. The stop signal (`SIGTERM`) goes to the shell, which often doesn't pass it on. After 10 seconds, Docker kills everything. With the list form, Java is the main program and gets the signal itself." },
  },
  "spring-boot-image": {
    points: [
      "Build in two **stages**. The first has Maven and the full JDK. The second has only a small Java runtime (JRE) and your app.",
      "Only the last stage becomes your image. Maven and the source code stay out, so it's smaller and safer.",
      "A Spring Boot jar holds your few classes and many libraries. Split it into **layers**, and a code change uploads only the small part.",
      "Don't run as `root`. `USER` with a number switches to a user with few rights.",
    ],
    code: { lang: "dockerfile", text: `# Stage 1: build the jar and split it into layers
FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -q dependency:go-offline
COPY src src
RUN mvn -q package -DskipTests && cp target/*.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --destination out

# Stage 2: only what the app needs to run
FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /src/out/dependencies/ ./
COPY --from=build /src/out/spring-boot-loader/ ./
COPY --from=build /src/out/snapshot-dependencies/ ./
COPY --from=build /src/out/application/ ./
USER 1001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]` },
    mixup: "**Older examples use `-Djarmode=layertools` and start `JarLauncher`.** Since Spring Boot 3.3 the command is `-Djarmode=tools … extract --layers`, and you start the small `app.jar` that it leaves behind. If your project uses Java 21, take the images with `21` in the name.",
    ask: { q: "Can you get an image without writing a Dockerfile?", a: "Yes. `./mvnw spring-boot:build-image` (or `./gradlew bootBuildImage`) builds one with **buildpacks**, tools that already know how to pack a Java app. You get layers and a user with few rights for free. A Dockerfile gives you more control and works the same way for every language, so many teams still write one." },
  },
  tags: {
    points: [
      "A full image name is `registry/owner/name:tag`. The **tag** after the colon usually says the version.",
      "Without a tag, Docker takes `latest`.",
      "One image can have several tags. They're only labels, like stickers on the same box.",
      "For servers, use a tag that never moves, such as a version (`1.4.2`) or the Git commit. Then you know exactly what is running, and you can go back.",
    ],
    code: { lang: "shell", text: `docker build -t shop-api:1.0 .                    # build and tag
docker tag shop-api:1.0 yourname/shop-api:1.0     # a second name, same image

docker login                                      # asks for your account
docker push yourname/shop-api:1.0

docker images                                     # two names, one IMAGE ID` },
    mixup: "**`latest` doesn't mean newest.** It's just the name Docker uses when you give none. If you push `1.5` and forget `latest`, then `latest` still points to the old version. And a machine that already has a `latest` runs its old copy with `docker run`, without asking the registry.",
    ask: { q: "Can the same tag give you two different images?", a: "Yes. Anyone who may push can move a tag to another image. The official `nginx:1.30` moves too, whenever there's a bug fix. That's good for security fixes and bad if you need exactly the same files. Then use the **digest**: `nginx@sha256:…` is made from the content, so it can never mean something else." },
  },
  ports: {
    points: [
      "Each container has its own network, with its own ports. From outside, nobody gets in at first.",
      "`-p 8080:80` opens a way: port **8080 on your machine** leads to port **80 in the container**. Outside first, inside second.",
      "Two containers can both use port 80 inside. Only the outside numbers must be different.",
      "In a network that you create, or that Compose creates, containers reach each other **by name**: `http://web:80`. They don't need `-p` for that.",
    ],
    diagram: sketch((s) => {
      s.box("you", "Browser", "On your laptop", "globe").box("host", "Your laptop", "localhost", "door", { "port 8080": "closed" });
      s.box("web", "web", "Container, nginx", "container", { "listens on": "80" }).box("app", "report", "Container", "container");
      s.line("you", "host").line("host", "web").line("app", "web");
      s.prop("host", "port 8080", "closed", "danger");
      s.show("Without -p: no way in", "nginx is running, but only inside its own network. Your laptop has nothing on port 8080.", { send: [["you", "host", "localhost:8080"], ["host", "you", "refused", "danger"]] });
      s.prop("host", "port 8080", "to web, port 80", "success");
      s.show("With -p 8080:80", "Docker listens on 8080 and passes everything on to port 80 in the container.", { send: [["you", "host", "localhost:8080"], ["host", "web", "port 80"], ["web", "host", "the page", "success"], ["host", "you", "the page", "success"]] });
      s.show("Container to container", "In the same network, the report container uses the name and the **inside** port. Your laptop isn't involved.", { send: [["app", "web", "web:80"], ["web", "app", "the page", "success"]] });
    }),
    mixup: "**Inside a container, `localhost` is the container itself.** An app in a container that looks for a database on `localhost:3306` looks in its own empty room. Use the name of the other container. For something that runs directly on your laptop, Docker Desktop offers `host.docker.internal`.",
    ask: { q: "The container runs, `-p 8080:8080` is right, and still the browser gets no answer. What could it be?", a: "The app may listen on `127.0.0.1` inside the container. Then it only accepts callers from the same container, and Docker's traffic comes from outside. It has to listen on `0.0.0.0`, which means all addresses. Spring Boot does this by default, but many development servers for Node or Python don't. Also check that the second number is the port the app really uses." },
  },
  volumes: {
    points: [
      "Files written in a container are deleted with it. For a database, that would be all your data.",
      "A **volume** is storage outside the container that Docker looks after. A new container can use it again.",
      "A **bind mount** shows a folder of your machine inside the container. Handy for code and settings while you develop.",
      "Volumes stay until you delete them yourself, and they fill the disk quietly. `docker volume ls` shows them.",
    ],
    compare: {
      heads: ["Volume", "Bind mount"],
      rows: [
        ["Written as", "`-v shop-data:/var/lib/mysql`", "`-v \"$PWD/site\":/app/site`"],
        ["Where it is", "Docker decides", "The folder you name"],
        ["Good for", "Data of a database", "Your code, a settings file"],
      ],
    },
    code: { lang: "shell", text: `docker run -d --name db -e MYSQL_ROOT_PASSWORD=dev-only \\
  -v shop-data:/var/lib/mysql mysql:8.4

docker rm -f db              # the container is gone ...
docker volume ls             # ... shop-data is still here

docker run -d --name db -e MYSQL_ROOT_PASSWORD=dev-only \\
  -v shop-data:/var/lib/mysql mysql:8.4     # all tables are back` },
    diagram: sketch((s) => {
      s.box("app", "Shop app", "Writes orders", "server");
      s.box("db", "db", "MySQL container", "container", { image: "mysql:8.4.8" }).box("vol", "shop-data", "Volume", "disk", { orders: "0" });
      s.line("app", "db").line("db", "vol");
      s.prop("vol", "orders", "200", "success");
      s.show("The data goes to the volume", "MySQL writes to its usual folder. Behind that folder is the volume.", { send: [["app", "db", "200 orders"], ["db", "vol", "save", "success"]] });
      s.patchInfra("db", { status: "down" });
      s.show("The container is deleted", "You want a newer MySQL, so you remove the old container. The volume doesn't notice.", { lit: ["db", "vol"] });
      s.patchInfra("db", { status: undefined }).prop("db", "image", "mysql:8.4.9", "accent");
      s.show("A new container, the same data", "It gets the same volume and finds all 200 orders.", { send: [["vol", "db", "200 orders", "success"], ["db", "app", "ready", "success"]] });
    }),
    mixup: "**A new password in `MYSQL_ROOT_PASSWORD` does nothing?** The MySQL image reads it only when the volume is empty, at the very first start. After that, the password is part of the data. Change it in MySQL, or delete the volume if you don't need what's in it.",
  },
  "what-is-compose": {
    points: [
      "**Docker Compose** starts several containers together. You describe them in one file, and `docker compose up` does the rest.",
      "It replaces a page of long `docker run` commands. New people on the team need one command to get everything running.",
      "It also creates a network for your project, where every container can be reached by its name.",
      "It works on **one machine**. That's perfect for development and tests, and enough for small servers.",
    ],
    code: { lang: "shell", text: `docker compose up -d          # start everything in the background
docker compose ps             # what is running?
docker compose logs -f app    # follow one service
docker compose up -d --build  # build your image again, then start
docker compose down           # stop and delete containers and network` },
    mixup: "**`docker compose down -v` also deletes your data.** Without `-v`, the volumes stay, and the next `up` finds the database as it was. With `-v`, they're gone, and there's no way back.",
    ask: { q: "Is `docker-compose` with a hyphen the same thing?", a: "It's the old version 1, a separate program that gets no more updates. Today, Compose is part of the `docker` command: `docker compose`, with a space. Your old files still work. If you find `docker-compose` in a script, you can usually just replace the hyphen with a space." },
  },
  "compose-file": {
    points: [
      "The file is called **`compose.yaml`**. The old name `docker-compose.yml` still works.",
      "Under `services`, each block is one container: either `image` (a ready one) or `build` (your Dockerfile).",
      "The name of a service is also its **address**. The app below reaches MySQL at `db:3306`.",
      "Passwords come from a `.env` file next to it. Compose reads it by itself. Keep it out of Git.",
    ],
    code: { lang: "yaml", text: `services:
  app:
    build: .                      # the Dockerfile in this folder
    ports:
      - "8080:8080"               # laptop:container
    environment:
      SPRING_DATASOURCE_URL: jdbc:mysql://db:3306/shop
      SPRING_DATASOURCE_USERNAME: root
      SPRING_DATASOURCE_PASSWORD: \${DB_PASSWORD}

  db:
    image: mysql:8.4
    environment:
      MYSQL_DATABASE: shop
      MYSQL_ROOT_PASSWORD: \${DB_PASSWORD}
    volumes:
      - db-data:/var/lib/mysql

volumes:
  db-data:                        # a named volume, kept after "down"` },
    mixup: "**You don't need `version: \"3.8\"` any more.** Many examples still start with it. Compose ignores the line and warns that it's obsolete. Just delete it.",
    ask: { q: "You want to look into the database with a tool on your laptop. What do you add?", a: "A port for `db`, for example `\"127.0.0.1:3307:3306\"`. Your tool then connects to `localhost:3307`. The app still uses `db:3306`, because inside the network the inside port counts. With `127.0.0.1` in front, only your own laptop can connect. Without it, others in the same network may reach your database too." },
  },
  "multi-container": {
    points: [
      "`depends_on` alone only sets the **order**: first start the database, then the app. It doesn't wait until the database can answer.",
      "MySQL needs some seconds, and much longer at the first start. An app that connects too early fails and ends.",
      "Give the database a **healthcheck**, a small test that Compose repeats. With `condition: service_healthy`, the app starts after the test passes.",
    ],
    code: { lang: "yaml", text: `services:
  app:
    build: .
    ports: ["8080:8080"]
    environment:
      SPRING_DATASOURCE_URL: jdbc:mysql://db:3306/shop
      SPRING_DATASOURCE_USERNAME: root
      SPRING_DATASOURCE_PASSWORD: \${DB_PASSWORD}
    depends_on:
      db:
        condition: service_healthy     # wait for the test below
  db:
    image: mysql:8.4
    environment:
      MYSQL_DATABASE: shop
      MYSQL_ROOT_PASSWORD: \${DB_PASSWORD}
    volumes: ["db-data:/var/lib/mysql"]
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1", "--silent"]
      interval: 5s
      timeout: 3s
      retries: 5
      start_period: 60s                # failures don't count yet
volumes:
  db-data:` },
    diagram: sketch((s) => {
      s.box("c", "Docker Compose", "Starts everything", "layers", { "waits for": "only the start" });
      s.box("app", "app", "Spring Boot", "server", { state: "not started" }).box("db", "db", "MySQL", "database", { state: "not started" });
      s.line("c", "db").line("c", "app").line("app", "db");
      s.prop("db", "state", "preparing files", "warning").prop("app", "state", "starting");
      s.show("Only depends_on: db", "Compose starts the database, and right after it the app.", { send: [["c", "db", "start"], ["c", "app", "start"]] });
      s.patchInfra("app", { status: "down" }).prop("app", "state", "ended with an error", "danger");
      s.show("The app is too early", "MySQL runs, but it can't take connections yet. The app gives up.", { send: [["app", "db", "connect"], ["db", "app", "refused", "danger"]] });
      s.patchInfra("app", { status: undefined }).prop("app", "state", "not started").prop("c", "waits for", "healthy", "accent").prop("db", "state", "healthy", "success");
      s.show("Now with a healthcheck", "Compose holds the app back and asks again and again, until MySQL answers.", { send: [["c", "db", "ready?"], ["db", "c", "yes", "success"]], lit: ["c", "db"] });
      s.prop("app", "state", "running", "success");
      s.show("The app starts at the right time", "The first connection works.", { send: [["c", "app", "start"], ["app", "db", "connect"], ["db", "app", "welcome", "success"]] });
    }),
    mixup: "**Why `127.0.0.1` and not `localhost` in the test?** At the first start, MySQL runs for a moment only to set itself up, and closes the network. With `localhost`, the test uses a file on the disk instead of the network and says \"ready\" too early.",
    ask: { q: "With the healthcheck in place, is the app now safe from a missing database?", a: "Only at the start. If the database restarts an hour later, `depends_on` doesn't help. The app should cope with that itself: try again after a short wait, and answer with a clear error until the connection is back. In production you need that anyway, because there's often no Compose there." },
  },
};
