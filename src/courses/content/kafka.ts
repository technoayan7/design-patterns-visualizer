import { sketch } from "../sketch";
import type { CourseContent } from "../types";

export const content: CourseContent = {
  "what-is-kafka": {
    points: [
      "Kafka is a **shared diary**: services write down what happened (\"order 7 was placed\"), and other services read it. Each entry is called an event, a message or a record.",
      "The writer doesn't know who reads. A new reader can join later without any change to the writer.",
      "Reading doesn't delete anything. Messages stay for a set time, 7 days by default.",
      "Typical jobs: telling other services about changes, collecting logs and clicks, moving data between systems, counting things as they happen.",
    ],
    diagram: sketch((s) => {
      s.box("shop", "Order service", "Writes", "cart");
      s.box("topic", "Topic orders", "Kafka", "partition", { messages: "0" });
      s.box("mail", "Mail service", "Reads", "mail", { "has read": "0" }).box("stock", "Stock service", "Reads", "boxes", { "has read": "0" });
      s.line("shop", "topic").line("topic", "mail").line("topic", "stock");
      s.prop("topic", "messages", "1").prop("mail", "has read", "1", "success").prop("stock", "has read", "1", "success");
      s.show("One event, two readers", "The order service writes it down once. Mail and stock each read it for themselves.", { send: [["shop", "topic", "order 7 placed"], ["topic", "mail", "order 7 placed"], ["topic", "stock", "order 7 placed"]] });
      s.patchInfra("mail", { status: "down" }).prop("topic", "messages", "3").prop("stock", "has read", "3", "success").prop("mail", "has read", "1", "warning");
      s.show("One reader is down", "The shop keeps selling, and stock keeps reading. The messages for mail simply wait in the diary.", { send: [["shop", "topic", "orders 8 and 9"], ["topic", "stock", "orders 8 and 9"]] });
      s.patchInfra("mail", { status: undefined }).prop("mail", "has read", "3", "success");
      s.show("It's back and catches up", "Mail goes on after the last message it finished. Nothing is lost.", { send: [["topic", "mail", "orders 8 and 9", "success"]] });
    }),
    mixup: "**\"Kafka is a queue: read it, and it's gone.\"** In a classic queue such as RabbitMQ, a finished message disappears. In Kafka it stays, and each group of readers keeps its own bookmark. That's why you can read old messages again after fixing a bug.",
    ask: { q: "When is Kafka the wrong choice?", a: "When you need an answer right now: \"is this card valid?\" is a normal request, not an event. Also when you have a few jobs per minute and one reader. A simple queue or a table in your database is less work to run. Kafka pays off when several services need the same events, when there are very many, or when you want to read them again." },
  },
  "topics-partitions-offsets": {
    points: [
      "A **topic** is a named diary, such as `orders`.",
      "Each topic is split into **partitions**. They can be on different servers and be read at the same time, so more partitions means more work in parallel.",
      "In a partition, every message gets the next number, its **offset**: 0, 1, 2 … Offsets never change and are never used again.",
      "A message can have a **key**. The same key always goes to the same partition, so messages about one order stay in order.",
    ],
    diagram: sketch((s) => {
      s.box("shop", "Order service", "Producer", "cart");
      s.box("p0", "Partition 0", "Topic orders", "partition", { "offset 0": "—" }).box("p1", "Partition 1", "Topic orders", "partition", { "offset 0": "—", "offset 1": "—" }).box("p2", "Partition 2", "Topic orders", "partition", { "offset 0": "—" });
      s.line("shop", "p0").line("shop", "p1").line("shop", "p2");
      s.prop("p1", "offset 0", "order-7 placed", "accent").prop("p2", "offset 0", "order-8 placed", "accent").prop("p0", "offset 0", "order-10 placed", "accent");
      s.show("The key chooses the partition", "Kafka turns each key into a number, and that gives the partition. The orders spread out.", { send: [["shop", "p1", "order-7 placed"], ["shop", "p2", "order-8 placed"], ["shop", "p0", "order-10 placed"]] });
      s.prop("p1", "offset 1", "order-7 paid", "success");
      s.show("Same key, same partition", "\"Paid\" lands right behind \"placed\". Whoever reads partition 1 sees them in the right order.", { send: [["shop", "p1", "order-7 paid", "success"]] });
      s.show("Between partitions there's no order", "Was `order-7 paid` before `order-10 placed`? The offsets can't tell you: each partition counts for itself.", { lit: ["p0", "p1"] });
    }),
    mixup: "**\"I'll just add partitions later.\"** You can, but the keys then move. In a test with 3 partitions, `order-8` went to partition 2. After changing to 6, it went to partition 5, so its old and new messages were in different places. Start with a few more than you need today.",
    ask: { q: "What happens to messages without a key?", a: "The producer spreads them over the partitions, one batch here and the next batch there. That's good for logs, where the order doesn't matter. If two messages belong together, such as \"placed\" and \"cancelled\", give them the same key." },
  },
  "brokers-clusters": {
    points: [
      "A **broker** is one Kafka server. Several together are a **cluster**.",
      "Each partition has copies (**replicas**) on several brokers. One copy is the **leader** and takes all writes. The others follow it. Three copies are usual.",
      "Followers that keep up are called **in-sync** (ISR). When the leader dies, one of them takes over.",
      "Some servers are **controllers**: they know who leads what, and choose new leaders. They agree among themselves, which is called **KRaft**.",
      "Older clusters needed a second system for that, **ZooKeeper**. Kafka 4.0 removed it.",
    ],
    diagram: sketch((s) => {
      s.box("app", "Order service", "Producer", "cart", { "writes to": "broker 1" }).box("ctrl", "Controllers", "KRaft", "helm", { "leader of orders-0": "broker 1" });
      s.box("b1", "Broker 1", "Leader", "server", { "orders-0": "100" }).box("b2", "Broker 2", "Follower", "server", { "orders-0": "100" }).box("b3", "Broker 3", "Follower", "server", { "orders-0": "100" });
      s.line("app", "b1").line("app", "b2").line("b1", "b2").line("b1", "b3").line("ctrl", "b1").line("ctrl", "b2");
      s.prop("b1", "orders-0", "101").prop("b2", "orders-0", "101", "success").prop("b3", "orders-0", "101", "success");
      s.show("The leader writes, the others copy", "With `acks=all`, the producer gets its \"ok\" only after the in-sync copies have the message.", { send: [["app", "b1", "order-7"], ["b1", "b2", "copy"], ["b1", "b3", "copy"], ["b1", "app", "ok", "success"]] });
      s.patchInfra("b1", { status: "down" }).prop("ctrl", "leader of orders-0", "nobody!", "danger");
      s.show("Broker 1 dies", "The controllers no longer hear from it. For a few seconds, nobody can write to this partition.", { send: [["b1", "ctrl", "no sign of life", "danger"]] });
      s.patchInfra("b2", { caption: "New leader" }).prop("ctrl", "leader of orders-0", "broker 2", "success").prop("app", "writes to", "broker 2", "success").prop("b2", "orders-0", "102", "success");
      s.show("A follower takes over", "Broker 2 had everything, so no message is lost. The producer asks who leads now and tries again by itself.", { send: [["ctrl", "b2", "you lead now", "success"], ["app", "b2", "order-8"]] });
    }),
    compare: {
      heads: ["With ZooKeeper", "With KRaft"],
      rows: [
        ["Versions", "Up to 3.9", "Ready since 3.3, the only way since 4.0"],
        ["Who keeps the cluster's notes", "3 or 5 extra ZooKeeper servers", "3 or 5 Kafka controllers"],
        ["You run", "Two systems", "One"],
        ["Tools connect with", "Very old ones: `--zookeeper`", "`--bootstrap-server`"],
      ],
    },
    ask: { q: "Your cluster still runs ZooKeeper. Can you go straight to Kafka 4?", a: "No. Move to version 3.9 first, the last one that knows both. There you migrate the notes from ZooKeeper to KRaft while the cluster keeps running, and only then upgrade to 4.x. Your producers and consumers don't talk to ZooKeeper, so their code doesn't care." },
  },
  "producers-consumers": {
    points: [
      "A **producer** writes messages, a **consumer** reads them. Both are just your app with the Kafka library in it.",
      "The producer collects messages for a few milliseconds and sends them together, as a **batch**. That makes it fast.",
      "The consumer *asks* for new messages, again and again (`poll`). Kafka never pushes, so a slow reader isn't flooded.",
      "After its work, the consumer **commits** the offset: \"I'm done up to here\". That's its bookmark after a restart.",
      "`acks` decides when a write counts as done. The default is `all`, the safest.",
    ],
    code: { lang: "java", text: `try (var producer = new KafkaProducer<String, String>(sending)) {
    producer.send(new ProducerRecord<>("orders", "order-7", "placed"));   // topic, key, value
}   // close() waits until everything is sent

try (var consumer = new KafkaConsumer<String, String>(reading)) {
    consumer.subscribe(List.of("orders"));
    while (running) {
        for (var message : consumer.poll(Duration.ofSeconds(1)))
            System.out.println(message.key() + " " + message.value());    // order-7 placed
        consumer.commitSync();                                            // done up to here
    }
}` },
    compare: {
      heads: ["The producer waits for", "Can you lose a message?"],
      rows: [
        ["`acks=0`", "Nobody", "Yes, easily, and you won't know"],
        ["`acks=1`", "The leader", "Yes, if it dies before the others copy"],
        ["`acks=all`", "All in-sync copies", "No, as long as one of them survives"],
      ],
    },
    mixup: "**\"`acks=all` means three copies, always.\"** It means all copies that are in sync *right now*, and that can be only one. Set `min.insync.replicas=2` on the topic (the default is 1). Then Kafka refuses a write when fewer than two copies are there.",
    ask: { q: "Commit before the work or after it?", a: "Commit first and then crash: the message counts as done, but the work never happened. Work first and crash before the commit: the message comes again, and the work happens twice. Usually twice is better than never, so commit after the work and make the work safe to repeat." },
  },
  "consumer-groups": {
    points: [
      "Consumers with the same `group.id` are one team. They share the partitions, and **each partition has exactly one reader in the team**.",
      "Different groups don't disturb each other. Each gets all messages and has its own bookmarks.",
      "When someone joins, leaves or dies, the partitions are shared out again. That's a **rebalance**.",
      "**Lag** is how many messages the group still has to read. If it keeps growing, you're too slow.",
    ],
    diagram: sketch((s) => {
      s.box("topic", "Topic orders", "3 partitions", "partition", { "P0, P1, P2": "new messages" });
      s.box("a", "Worker A", "Group shipping", "server", { reads: "P0, P1, P2" });
      s.line("topic", "a");
      s.show("One worker reads everything", "There's nobody else in the group, so all three partitions are its job.", { send: [["topic", "a", "P0, P1, P2"]] });
      s.box("b", "Worker B", "Group shipping", "server", { reads: "P2" }).line("topic", "b").prop("a", "reads", "P0, P1").prop("b", "reads", "P2", "success");
      s.show("A second one joins", "Kafka shares the partitions out again. Each partition still has only one reader.", { send: [["topic", "a", "P0, P1"], ["topic", "b", "P2", "success"]] });
      s.patchInfra("a", { status: "down" }).prop("a", "reads", "—").prop("topic", "P0, P1, P2", "P0 and P1 wait", "warning");
      s.show("Worker A crashes", "Kafka hears nothing from it. By default it waits 45 seconds before it believes that A is gone.", { send: [["a", "topic", "no sign of life", "danger"]] });
      s.prop("b", "reads", "P0, P1, P2", "success").prop("topic", "P0, P1, P2", "all read again", "success");
      s.show("B takes over", "It starts at A's last bookmark. What A had done but not committed is done again.", { send: [["topic", "b", "P0, P1, P2", "success"]] });
    }),
    mixup: "**\"We're too slow, let's start ten consumers.\"** With 3 partitions, only three get work, and seven wait for nothing. The number of partitions is the limit. Newer Kafka also has **share groups** (ready since 4.2): there, many readers can share a partition, but you give up the order.",
    ask: { q: "Your consumer is alive but keeps being thrown out of the group. Why?", a: "Between two calls of `poll` it may take 5 minutes at most (`max.poll.interval.ms`). By default it can get 500 messages at once. If each takes a second, that's more than 8 minutes, so Kafka thinks it's stuck and gives its partitions to someone else. Fetch fewer messages at once (`max.poll.records`) or make the work faster." },
  },
  install: {
    points: [
      "The quickest way is Docker: one line, and Kafka runs on port **9092**.",
      "Or download the archive from kafka.apache.org. The broker and its tools need Java 17 or later.",
      "On a Mac, `brew install kafka` works too. There the commands have no `.sh` at the end.",
      "The tools are small scripts in the `bin` folder. For Windows they're in `bin/windows`.",
    ],
    code: { lang: "shell", text: `docker run -d --name kafka -p 9092:9092 apache/kafka:4.4.0
docker exec kafka /opt/kafka/bin/kafka-topics.sh --list --bootstrap-server localhost:9092

# or without Docker: download kafka_2.13-4.4.0.tgz from kafka.apache.org, then
tar -xzf kafka_2.13-4.4.0.tgz
cd kafka_2.13-4.4.0` },
    mixup: "**\"It works from my laptop, but not from my other container.\"** The broker tells every client: \"reach me at `localhost:9092`\". Inside another container, `localhost` is that container. Set `advertised.listeners` to a name that the client can reach, such as `kafka:9092`.",
    ask: { q: "What does 2.13 mean in kafka_2.13-4.4.0?", a: "It's the version of Scala, the language that parts of the broker are written in. The Kafka version is the second number, 4.4.0. If you don't write Scala yourself, you can ignore the first one." },
  },
  start: {
    points: [
      "**Kafka 4 and later**: give the storage folder an id once (`format`), then start the broker. There's nothing else to start.",
      "For learning, one server plays both roles, broker and controller. In production they're separate, with three controllers.",
      "**Up to 3.9**, many guides start **ZooKeeper** first, in its own terminal, and then Kafka. In version 4 those scripts are gone.",
      "The normal settings store data under `/tmp`, so it can disappear after a restart of your computer. Change `log.dirs` to keep it.",
    ],
    code: { lang: "shell", text: `# Kafka 4: only once, before the first start
KAFKA_CLUSTER_ID="$(bin/kafka-storage.sh random-uuid)"
bin/kafka-storage.sh format --standalone -t $KAFKA_CLUSTER_ID -c config/server.properties

# every time (stop it with Ctrl+C)
bin/kafka-server-start.sh config/server.properties

# the old way, only for 3.9 and earlier, in two terminals:
#   bin/zookeeper-server-start.sh config/zookeeper.properties
#   bin/kafka-server-start.sh config/server.properties` },
    mixup: "**\"My guide says `config/kraft/server.properties`, and I don't have it.\"** That was the KRaft file in version 3, when `config/server.properties` was still for ZooKeeper. In version 4, `config/server.properties` is the KRaft one.",
  },
  "create-topic": {
    points: [
      "`--partitions` sets how many readers of one group can work at the same time.",
      "`--replication-factor` sets how many copies there are. It can't be more than the number of brokers: 1 on your laptop, usually 3 in production.",
      "`retention.ms` sets how long messages stay. The default is 7 days.",
      "`--describe` shows the leader and the in-sync copies of each partition. Look here first when something is wrong.",
    ],
    code: { lang: "shell", text: `bin/kafka-topics.sh --create --topic orders --partitions 3 --replication-factor 1 \\
  --config retention.ms=86400000 --bootstrap-server localhost:9092      # keep for 1 day

bin/kafka-topics.sh --list --bootstrap-server localhost:9092
bin/kafka-topics.sh --describe --topic orders --bootstrap-server localhost:9092
#   Topic: orders  Partition: 0  Leader: 1  Replicas: 1  Isr: 1  …

# more partitions: yes. Fewer: never.
bin/kafka-topics.sh --alter --topic orders --partitions 6 --bootstrap-server localhost:9092` },
    mixup: "**\"I made a typing mistake, and Kafka didn't complain.\"** By default, a broker creates a missing topic when someone writes to it. So `ordres` quietly becomes a new topic with one partition, and nobody reads it. On shared clusters, set `auto.create.topics.enable=false`.",
  },
  "cli-producer": {
    points: [
      "`kafka-console-producer.sh` sends what you type. **Each line is one message.** Stop with Ctrl+C.",
      "Without more options there's no key.",
      "To send a key, switch on `parse.key` and choose the sign between key and value.",
      "You can also send a file, one message per line.",
    ],
    code: { lang: "shell", text: `bin/kafka-console-producer.sh --topic orders --bootstrap-server localhost:9092
>hello
>a second message

# with a key: everything before the ":" is the key
bin/kafka-console-producer.sh --topic orders --bootstrap-server localhost:9092 \\
  --reader-property parse.key=true --reader-property key.separator=:
>order-7:placed
>order-7:paid

# a whole file
bin/kafka-console-producer.sh --topic orders --bootstrap-server localhost:9092 < orders.txt` },
    mixup: "**\"`--reader-property` isn't a known option.\"** Then your Kafka is older than 4.2, and the option is called `--property`. The old name still works in version 4, with a warning, and goes away in version 5.",
  },
  "cli-consumer": {
    points: [
      "`kafka-console-consumer.sh` prints messages as they come in. Without more options you only see **new** ones.",
      "`--from-beginning` starts with the oldest message that's still there.",
      "`--group` joins a named group, and Kafka remembers how far you got.",
      "`kafka-consumer-groups.sh --describe` shows the bookmarks and the lag of a group. It's the first thing to check when \"nothing arrives\".",
    ],
    code: { lang: "shell", text: `bin/kafka-console-consumer.sh --topic orders --from-beginning \\
  --bootstrap-server localhost:9092

# also show key, partition and offset (before 4.2: --property)
bin/kafka-console-consumer.sh --topic orders --from-beginning \\
  --bootstrap-server localhost:9092 \\
  --formatter-property print.key=true \\
  --formatter-property print.partition=true --formatter-property print.offset=true
# Partition:1  Offset:0  order-7  placed
# Partition:1  Offset:1  order-7  paid

# how far is a group?
bin/kafka-consumer-groups.sh --describe --group invoices --bootstrap-server localhost:9092
# GROUP     TOPIC   PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
# invoices  orders  1          2               3               1` },
    mixup: "**\"`--from-beginning` shows nothing the second time.\"** With `--group`, it only counts when the group has no bookmark yet. After that, the group goes on where it stopped. Use another group name, or move the bookmark with `--reset-offsets` while the group isn't running.",
    ask: { q: "You test with --group shipping on the real topic. Why is that a bad idea?", a: "You join the real team. Kafka gives you some of its partitions, so real orders land on your screen instead of being shipped, and your bookmark says they're done. Leave `--group` out: then you get a group of your own and disturb nobody." },
  },
  "spring-dependency": {
    points: [
      "In Spring Boot 4, add the Kafka **starter**. It brings Spring Kafka, the Kafka client and the automatic setup.",
      "Boot chooses versions that fit together, so you don't write any.",
      "The test starter can run a small Kafka broker inside your tests, with `@EmbeddedKafka`.",
    ],
    code: { lang: "text", text: `// build.gradle, Spring Boot 4
implementation 'org.springframework.boot:spring-boot-starter-kafka'
testImplementation 'org.springframework.boot:spring-boot-starter-kafka-test'

// Spring Boot 3
implementation 'org.springframework.kafka:spring-kafka'
testImplementation 'org.springframework.kafka:spring-kafka-test'` },
    mixup: "**\"I upgraded to Boot 4, and now there's no `KafkaTemplate`.\"** With only `spring-kafka`, the code compiles, but the app doesn't start, because Boot 4 moved the automatic setup into its own module. Replace the dependency with the starter.",
  },
  "spring-config": {
    points: [
      "`bootstrap-servers` is only the first address. From it, the client learns about all brokers. Give two or three, in case one is down.",
      "`group-id` is the name of your team. Use the name of the service, the same on every copy of it.",
      "**Serializers** turn your objects into bytes, **deserializers** turn them back. Without settings, both work with plain text only.",
      "`acks=all` and protection against double sending are already on by default.",
    ],
    code: { lang: "yaml", text: `spring:
  kafka:
    bootstrap-servers: \${KAFKA_SERVERS:localhost:9092}
    producer:
      value-serializer: org.springframework.kafka.support.serializer.JacksonJsonSerializer
    consumer:
      group-id: shipping
      auto-offset-reset: earliest
      value-deserializer: org.springframework.kafka.support.serializer.JacksonJsonDeserializer
      properties:
        "[spring.json.trusted.packages]": com.example.shop
# Spring Boot 3: JsonSerializer and JsonDeserializer, without "Jackson"` },
    mixup: "**\"`earliest` means: read everything again at each start.\"** It only counts when the group has **no bookmark** yet. Then `earliest` starts with the oldest message, and `latest`, the default, only takes new ones. With a bookmark, the setting is ignored.",
    ask: { q: "Why must you list trusted packages?", a: "The JSON message carries the name of a Java class in its headers, and the reader creates an object of it. If any class were allowed, someone who can write to the topic could make your app create dangerous objects. So Spring only accepts classes from packages that you name. `*` allows all of them, which is fine for a try but not for a real service." },
  },
  "kafka-template": {
    points: [
      "`KafkaTemplate` sends messages: topic, key, value. Boot creates it, and you take it in the constructor.",
      "Choose the key by what must stay in order, usually the id of the order or customer.",
      "`send` comes back **before** the message has arrived. The real result comes later, in a `CompletableFuture`.",
      "If a broker is away for a moment, the client tries again by itself, for up to 2 minutes.",
    ],
    code: { lang: "java", text: `@Service
class OrderEvents {
    private static final Logger log = LoggerFactory.getLogger(OrderEvents.class);
    private final KafkaTemplate<String, Object> kafka;

    OrderEvents(KafkaTemplate<String, Object> kafka) { this.kafka = kafka; }

    void placed(OrderPlaced event) {
        String key = String.valueOf(event.orderId());       // same order, same partition
        kafka.send("orders", key, event).whenComplete((result, error) -> {
            if (error != null) log.error("Order {} was not sent", key, error);
            else log.info("Order {} is at offset {}", key, result.getRecordMetadata().offset());
        });
    }
}

record OrderPlaced(long orderId, String item) {}` },
    mixup: "**\"No exception, so it was sent.\"** `send` only puts the message into a buffer in your app. If it fails later, you hear about it only in the future. Look at the result, at least with a log line.",
    ask: { q: "You save the order, then send the event. The app crashes in between. What now?", a: "The order is in the database, but nobody hears about it. Sending first isn't better: then others hear about an order that may never be saved. The usual fix is the **outbox**: write the event into a table, in the same transaction as the order. A separate job reads that table and sends the events. Some can go out twice, so readers must cope with that." },
  },
  "kafka-listener": {
    points: [
      "Put `@KafkaListener` on a method, and Spring calls it for every message. It does the polling and the commits for you.",
      "The bookmark moves only after your method has returned, by default after each batch from `poll`.",
      "If the method throws, Spring tries **again**: by default 9 more times, without a pause. Then it writes an error in the log and **skips** the message.",
      "To keep such messages, send them to a **dead letter topic**, a side topic for things a person should look at.",
    ],
    code: { lang: "java", text: `@Component
class ShippingListener {
    private final ShippingService shipping;
    ShippingListener(ShippingService shipping) { this.shipping = shipping; }

    @KafkaListener(topics = "orders", groupId = "shipping")
    void onOrder(OrderPlaced event) { shipping.prepare(event); }
}

@Configuration
class KafkaErrors {
    @Bean      // Boot gives it to all listeners
    DefaultErrorHandler errorHandler(KafkaTemplate<String, Object> kafka) {
        var deadLetters = new DeadLetterPublishingRecoverer(kafka);          // to "orders-dlt"
        var handler = new DefaultErrorHandler(deadLetters, new FixedBackOff(1000, 2));
        handler.addNotRetryableExceptions(BadAddressException.class);        // won't get better
        return handler;
    }
}` },
    diagram: sketch((s) => {
      s.box("topic", "orders, partition 0", "Topic", "partition", { waiting: "42, 43, 44" }).box("lis", "ShippingListener", "Your method", "code", { "working on": "—" }).box("dlt", "orders-dlt", "Dead letter topic", "bucket", { messages: "0" });
      s.line("topic", "lis").line("lis", "dlt");
      s.prop("topic", "waiting", "43, 44").prop("lis", "working on", "42: done", "success");
      s.show("The normal case", "Order 42 comes in, the method returns, and the listener takes the next one.", { send: [["topic", "lis", "order 42", "success"]] });
      s.prop("topic", "waiting", "44", "warning").prop("lis", "working on", "43: try 3 of 3", "danger");
      s.show("Order 43 has no address", "The method throws. Spring waits a second and tries again, three times in all. Meanwhile order 44 has to wait.", { send: [["topic", "lis", "order 43", "danger"]] });
      s.prop("dlt", "messages", "1: order 43", "warning").prop("lis", "working on", "44: done", "success").prop("topic", "waiting", "—");
      s.show("Put it aside and go on", "Order 43 goes to `orders-dlt` with the error in its headers. The line moves again, and someone can repair 43 later.", { send: [["lis", "dlt", "order 43", "warning"], ["topic", "lis", "order 44", "success"]] });
    }),
    mixup: "**\"While one message is tried again, the others go on.\"** Not in the same partition: they wait behind it. For long pauses use `@RetryableTopic`. It moves the message to a separate retry topic, so the rest goes on, but then the order is lost.",
    ask: { q: "The database is down for a minute. What do 10 tries without a pause do?", a: "They're over in less than a second, so the message is skipped or put aside, then the next one, and the next. After a minute, thousands of good messages are in the wrong place. Use a pause that grows, such as `ExponentialBackOff`, for problems that go away by themselves. Go to the dead letter topic at once only when trying again can't help, as with a missing address." },
  },
  serdes: {
    points: [
      "Kafka only stores bytes. It never looks inside, so writer and reader must agree on the format.",
      "A **serializer** turns an object into bytes, a **deserializer** turns bytes into an object. Kafka Streams needs both together and calls the pair a **SerDe**.",
      "A **schema** is the exact list of fields and their types. A **schema registry** keeps all versions of it and refuses a change that would break readers.",
      "The registry isn't part of Kafka. It's a separate service.",
    ],
    compare: {
      heads: ["Good", "Not so good"],
      rows: [
        ["Text", "Simplest, easy to read", "No fields"],
        ["JSON", "Easy to read, every language knows it", "Large, and nobody checks the fields"],
        ["Avro, Protobuf", "Small, with a checked schema", "Not readable by eye, needs a bit more setup"],
      ],
    },
    code: { lang: "yaml", text: `# Without this, one broken message stops the consumer for good
spring:
  kafka:
    consumer:
      value-deserializer: org.springframework.kafka.support.serializer.ErrorHandlingDeserializer
      properties:
        "[spring.deserializer.value.delegate.class]": >-
          org.springframework.kafka.support.serializer.JacksonJsonDeserializer
        "[spring.json.value.default.type]": com.example.shop.OrderPlaced` },
    mixup: "**\"A broken message throws in my listener, so I can catch it there.\"** Your method isn't even called: the bytes can't become an object. The consumer fails, asks again and gets the same message, forever. This is a **poison pill**. `ErrorHandlingDeserializer` catches it and passes it to your error handler.",
    ask: { q: "Which changes to a message are safe?", a: "Adding a field that may be missing is safe: old readers ignore it, and new readers use a default for old messages. Removing or renaming a field, or changing its type, breaks readers. Remember that old messages stay in the topic for days. For a big change, add the new field beside the old one, move all readers, then remove the old one." },
  },
  connect: {
    points: [
      "**Kafka Connect** moves data between Kafka and other systems without your own code. It's part of Kafka and runs as its own service.",
      "A **source** connector brings data in, for example from a database. A **sink** connector takes it out, for example into a search engine.",
      "You choose a ready-made connector (a plugin) and send its settings to Connect over HTTP, port 8083.",
      "**CDC** means change data capture: reading each change from a database's own log. **Debezium** is the best-known connector for it.",
    ],
    code: { lang: "shell", text: `# watch the table "orders" with Debezium (its plugin must be installed)
curl -X PUT http://localhost:8083/connectors/shop-orders/config \\
  -H "Content-Type: application/json" -d '{
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "plugin.name": "pgoutput",
    "database.hostname": "db", "database.port": "5432", "database.dbname": "shop",
    "database.user": "debezium", "database.password": "change-me",
    "topic.prefix": "shop",
    "table.include.list": "public.orders"
  }'
# changes now go to the topic shop.public.orders

curl http://localhost:8083/connectors/shop-orders/status` },
    diagram: sketch((s) => {
      s.box("db", "PostgreSQL", "Table orders", "database", { rows: "100" }).box("src", "Debezium", "Source connector", "plug").box("topic", "shop.public.orders", "Topic", "partition", { changes: "100" }).box("sink", "Sink connector", "Ready-made", "plug", { "has read": "100" }).box("search", "Search engine", "For the website", "search", { orders: "100" });
      s.line("db", "src").line("src", "topic").line("topic", "sink").line("sink", "search");
      s.prop("db", "rows", "101").prop("topic", "changes", "101").prop("sink", "has read", "101").prop("search", "orders", "101", "success");
      s.show("A new row travels by itself", "The shop only writes to its database. Debezium sees the change in the database's log and passes it on.", { send: [["db", "src", "new row"], ["src", "topic", "order 101"], ["topic", "sink", "order 101"], ["sink", "search", "order 101", "success"]] });
      s.patchInfra("search", { status: "down" }).prop("db", "rows", "105").prop("topic", "changes", "105", "warning");
      s.show("The search engine is down", "The shop doesn't notice. The changes wait in the topic.", { send: [["db", "src", "4 new rows"], ["src", "topic", "4 orders"], ["topic", "sink", "4 orders"], ["sink", "search", "no answer", "danger"]] });
      s.patchInfra("search", { status: undefined }).prop("search", "orders", "105", "success").prop("sink", "has read", "105", "success").prop("topic", "changes", "105");
      s.show("Restarted, and it catches up", "The connector starts at its bookmark and brings the missing four. Some may be sent twice, so it writes them under the order's id.", { send: [["topic", "sink", "4 orders"], ["sink", "search", "4 orders", "success"]] });
    }),
    ask: { q: "Why not let the app write to the database and to Kafka itself?", a: "Those are two separate steps, and a crash between them leaves one side without the change. CDC reads the database's log, which only has changes that were really saved. So Kafka can be a bit behind, but it doesn't miss one. The price is one more service to run, and messages that look like your tables." },
  },
  streams: {
    points: [
      "**Kafka Streams** is a Java library for working on messages as they arrive: filter, change, count, join. The results go to another topic.",
      "It runs inside your normal app. You don't need a separate cluster for it.",
      "Counting needs a memory. Streams keeps it on local disk and writes a copy to a Kafka topic, so another machine can take over.",
      "A **window** cuts time into pieces: \"orders per shop in 5 minutes\".",
    ],
    code: { lang: "java", text: `StreamsBuilder builder = new StreamsBuilder();

builder.<String, String>stream("orders")                    // key: shop, value: item
    .filter((shop, item) -> !item.isBlank())
    .groupByKey()
    .windowedBy(TimeWindows.ofSizeWithNoGrace(Duration.ofMinutes(5)))
    .count()                                                // a KTable: the count so far
    .toStream()
    .map((window, count) -> KeyValue.pair(window.key(), "orders in 5 min: " + count))
    .to("orders-per-shop");

// in:   berlin a, berlin b, pune b       (all in the first 5 minutes)
// out:  berlin 1, berlin 2, pune 1       (a new count after each message)` },
    compare: {
      heads: ["KStream", "KTable"],
      rows: [
        ["It is", "Every event, one after the other", "The newest value for each key"],
        ["Like", "All bookings on your account", "Your balance"],
        ["Same key twice", "Two events", "The second replaces the first"],
      ],
    },
    diagram: sketch((s) => {
      s.box("in", "Topic orders", "Key: shop", "partition").box("app", "Streams app", "Your Java app", "workflow", { "berlin 12:00–12:05": "0" }).box("log", "Changelog topic", "Copy of the memory", "disk", { "berlin 12:00–12:05": "0" }).box("out", "orders-per-shop", "Result topic", "chart", { berlin: "—" });
      s.line("in", "app").line("app", "log").line("app", "out");
      s.prop("app", "berlin 12:00–12:05", "2").prop("log", "berlin 12:00–12:05", "2", "success").prop("out", "berlin", "2", "success");
      s.show("Count while they arrive", "Two orders from Berlin come in. After each one, the new count goes to the result topic, and a copy to the changelog.", { send: [["in", "app", "2 orders, berlin"], ["app", "log", "berlin: 2"], ["app", "out", "berlin: 2", "success"]] });
      s.patchInfra("app", { status: "down" }).prop("app", "berlin 12:00–12:05", "gone", "danger");
      s.show("The machine dies", "Its local memory is lost. The changelog in Kafka still knows the count.", { lit: ["app", "log"] });
      s.patchInfra("app", { status: undefined, caption: "On a new machine" }).prop("app", "berlin 12:00–12:05", "3", "success").prop("log", "berlin 12:00–12:05", "3", "success").prop("out", "berlin", "3", "success");
      s.show("Another machine goes on", "It reads the changelog, knows that Berlin has 2, and counts the next order as 3.", { send: [["log", "app", "berlin: 2"], ["in", "app", "1 order, berlin"], ["app", "out", "berlin: 3", "success"]] });
    }),
    mixup: "**\"The window goes by the clock on my server.\"** It goes by the time *in the message*, normally when it was sent. An order that was sent at 12:04 but arrives at 12:07 still belongs to 12:00–12:05. The *grace* time says how long to wait for such late ones. In the example it's zero, so they're dropped.",
  },
  "ordering-guarantees": {
    points: [
      "Order is only promised **inside one partition**. So messages that belong together need the same key.",
      "Normally you get **at least once**: nothing is lost, but some messages come twice, for example after a crash.",
      "The producer doesn't write doubles when it tries again. Each message has a number, and the broker drops the second one (`enable.idempotence`, on by default).",
      "The reader must protect itself. Make the work **idempotent**: doing it twice has the same result as doing it once.",
    ],
    compare: {
      heads: ["How", "What can happen"],
      rows: [
        ["At most once", "Commit first, then work", "Some are lost"],
        ["At least once", "Work first, then commit", "Some come twice"],
        ["Exactly once", "Kafka transactions, or Kafka Streams with `exactly_once_v2`", "Neither, but only from Kafka to Kafka"],
      ],
    },
    diagram: sketch((s) => {
      s.box("topic", "Topic payments", "Kafka", "partition", { bookmark: "before evt-7" }).box("app", "Wallet service", "Consumer", "server").box("db", "Wallet database", "Maya's balance", "wallet", { balance: "100 €" });
      s.line("topic", "app").line("app", "db");
      s.patchInfra("app", { status: "down" }).prop("db", "balance", "110 €", "success");
      s.show("Work done, then a crash", "The service adds 10 € and crashes before it can move its bookmark.", { send: [["topic", "app", "evt-7: +10 €"], ["app", "db", "+10 €"]] });
      s.patchInfra("app", { status: undefined }).prop("db", "balance", "120 €", "danger").prop("topic", "bookmark", "after evt-7");
      s.show("After the restart it comes again", "For Kafka, `evt-7` was never finished. Maya gets the money twice.", { send: [["topic", "app", "evt-7: +10 €", "warning"], ["app", "db", "+10 €", "danger"], ["app", "topic", "commit"]] });
      s.prop("db", "balance", "110 €", "success").prop("db", "seen", "evt-7", "success").prop("topic", "bookmark", "before evt-7");
      s.show("The fix: write down what you've seen", "Now the service saves the money and the id `evt-7` in one database transaction. Same crash as before.", { send: [["topic", "app", "evt-7: +10 €"], ["app", "db", "+10 € and evt-7"]] });
      s.prop("topic", "bookmark", "after evt-7", "success");
      s.show("The second time, nothing happens", "The id is already there, so the service skips the message and moves on.", { send: [["topic", "app", "evt-7: +10 €"], ["app", "db", "seen evt-7?"], ["db", "app", "yes", "success"], ["app", "topic", "commit", "success"]] });
    }),
    mixup: "**\"We switched on exactly once, so no customer is charged twice.\"** Kafka's promise ends at Kafka. An email, a card payment or a row in your own database isn't part of its transaction. There you still need an id that says \"already done\".",
    ask: { q: "How do you keep the order and still go fast?", a: "Ask what really needs an order. Usually it's the messages of *one* customer or *one* order, not all of them. Use that id as the key, and you can have many partitions and many readers. If you really need one order for everything, you need one partition, and so only one reader at a time." },
  },
};
