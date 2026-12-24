import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const KEY = "photos/42/cat.jpg";
const ZONES = ["za", "zb", "zc"];

function build(config: PatternConfig): SimStep[] {
  const oops = readBool(config, "oops");
  const big = readBool(config, "big");
  const share = readBool(config, "share");
  const s = new Scene();

  s.infra("phone", 0, 0, { caption: "browser", title: "Asha's phone", icon: "phone", props: [{ key: "wants to save", value: "cat.jpg, 6 MB" }] });
  s.infra("s3", 0, 0, { caption: "S3 bucket", title: "shop-photos", icon: "bucket", status: "up", props: [{ key: "objects", value: "0" }, { key: "open to all", value: "no" }] });
  s.edge("phone-s3", "phone", "s3", { label: "the bytes" });
  s.metric("in the bucket", "0 MB");
  s.mem("bucket", "shop-photos", "ref").mem("key", KEY, "ref");
  s.step({
    title: "A room full of lockers",
    narrative: `A **bucket** is a room of lockers. Each locker holds one file, called an **object**. The label on its door is the **key**: \`${KEY}\`.`,
    insight: "The key looks like folders, but it's just one long name. S3 has no real folders inside.",
    code: "bucket",
    active: ["s3"],
  });

  s.step({
    title: "The room is locked",
    narrative: "The phone goes straight to a locker, without asking anybody. S3 answers **403, Access Denied**.",
    insight: "New buckets are **private**. Almost every leaked bucket in the news was opened by a person, by mistake.",
    code: "private",
    active: ["phone", "s3"],
    packet: { edge: "phone-s3", label: "GET cat.jpg" },
    traffic: [{ edge: "phone-s3", label: "403 denied", tone: "danger", reverse: true, delay: 0.7 }],
  });

  s.infra("api", 0, 0, { caption: "your server", title: "Shop API", icon: "server", status: "up", props: [{ key: "photo bytes seen", value: "0" }] });
  s.edge("phone-api", "phone", "api", { label: "may I upload?" });
  s.prop("phone", "has", "a pass, 5 minutes", "accent");
  s.mem("signed link", "PUT, this key, 5 min", "new");
  s.step({
    title: "Your server writes a visitor pass",
    narrative: "The phone asks **your** server. It checks the login and signs a link: *this person may put this one file in this one locker, for 5 minutes*. That's a **presigned URL**.",
    insight: "Signing is only a bit of maths on your server. It doesn't even call S3, so it takes no time.",
    code: "sign",
    active: ["phone", "api"],
    packet: { edge: "phone-api", label: "may I upload?" },
    traffic: [{ edge: "phone-api", label: "signed link", tone: "success", reverse: true, delay: 0.7 }],
  });

  s.step({
    title: "The phone uploads straight to S3",
    narrative: "The phone sends the 6 MB directly to S3, with the signed link. S3 checks the signature and the time, and lets it in.",
    insight: "The photo never passes your server. So a tiny server can handle uploads for millions of people.",
    code: "upload",
    active: ["phone", "s3"],
    packet: { edge: "phone-s3", label: "PUT cat.jpg" },
    traffic: [0.25, 0.5, 0.75].map((delay) => ({ edge: "phone-s3", label: "bytes", delay })),
  });

  for (const [i, id] of ZONES.entries()) {
    s.infra(id, 0, 0, { caption: "building", title: `Zone ${"ABC"[i]}`, icon: "disk", status: "up", props: [{ key: "holds", value: "cat.jpg", tone: "success" }] });
    s.edge(`s3-${id}`, "s3", id);
  }
  s.group("region", { title: "one region, three buildings", members: ZONES, icon: "globe" });
  s.prop("s3", "objects", "1", "success").metric("in the bucket", "6 MB", { tone: "success" }).metric("lost in a year", "1 in 100 billion", { tone: "success" });
  s.step({
    title: "Safe in three buildings, then OK",
    narrative: "S3 spreads the photo over at least **three buildings**, many kilometres apart. The *200 OK* means: it's safely stored.",
    insight: "This is the famous **eleven nines**, and it's about not *losing* files. Being *reachable* is another promise: 99.99%, so some minutes a year it may not answer.",
    code: "copies",
    active: ["s3", ...ZONES],
    traffic: [
      ...ZONES.map((id) => ({ edge: `s3-${id}`, label: "store", tone: "success" as const })),
      { edge: "phone-s3", label: "200 OK", tone: "success", reverse: true, delay: 0.8 },
    ],
  });

  s.step({
    title: "Read it a moment later",
    narrative: "The phone asks for the photo right away, with a signed link for reading. It gets the **new** photo, every time.",
    insight: "S3 is strongly consistent: after an OK, every read sees that version. (Years ago you could get an old one.)",
    code: "read",
    active: ["phone", "s3"],
    packet: { edge: "phone-s3", label: "GET cat.jpg" },
    traffic: [{ edge: "phone-s3", label: "6 MB", tone: "success", reverse: true, delay: 0.7 }],
  });

  s.infra("worker", 0, 0, { caption: "small function", title: "Thumbnail maker", icon: "zap", props: [{ key: "made", value: "thumbs/42/cat.jpg" }] });
  s.edge("s3-worker", "s3", "worker", { label: "new file!" });
  s.prop("s3", "objects", "2", "success");
  s.step({
    title: "A new file rings a bell",
    narrative: "S3 can send an **event** for each new object. Here it wakes a small function, which makes a thumbnail and puts it back under `thumbs/`.",
    insight: "Listen only to `photos/`. If the function also woke up for its own thumbnails, it would run forever.",
    code: "event",
    active: ["s3", "worker"],
    packet: { edge: "s3-worker", label: "new: cat.jpg" },
    traffic: [{ edge: "s3-worker", label: "PUT thumbnail", tone: "success", reverse: true, delay: 0.7 }],
  });

  s.prop("s3", "after 30 days", "cheaper shelf", "accent");
  s.mem("lifecycle rule", "photos/ → STANDARD_IA after 30 days", "new");
  s.step({
    title: "Old files move to a cheaper shelf",
    narrative: "Most photos are looked at in the first weeks. One **lifecycle rule** moves them to a cheaper class after 30 days. The key stays the same.",
    insight: "Cheap shelves cost less to keep and more to open. The very cheapest, deep archive, can need **hours** until you get the file.",
    code: "lifecycle",
    active: ["s3"],
  });

  if (oops) {
    s.prop("s3", "cat.jpg", "v2: deleted sign", "danger");
    s.mem("versions", "v1: the photo · v2: delete marker", "error");
    s.step({
      title: "Delete, by mistake",
      narrative: "A bug deletes `cat.jpg`. **Versioning** is on, so S3 only hangs a sign on the door: *deleted*. A normal read now answers 404, but the photo is still inside.",
      insight: "That sign is called a **delete marker**. The file is hidden, not gone, and you still pay for it.",
      code: "marker",
      active: ["phone", "s3"],
      packet: { edge: "phone-s3", label: "DELETE cat.jpg", tone: "danger" },
      traffic: [{ edge: "phone-s3", label: "404", tone: "danger", reverse: true, delay: 0.7 }],
    });
    s.prop("s3", "cat.jpg", "v1 is back", "success");
    s.mem("versions", "v1: the photo", "new");
    s.step({
      title: "Take the sign down",
      narrative: "You delete the **marker** itself, by its version id. Version 1 is the newest again, and the photo is back.",
      insight: "Copies in three buildings don't help against a wrong delete. Versioning does.",
      code: "undo",
      active: ["s3", "phone"],
      packet: { edge: "phone-s3", label: "cat.jpg is back", tone: "success", reverse: true },
    });
  }

  if (big) {
    s.prop("phone", "wants to save", "trip.mp4, 5 GB");
    s.mem("upload", "49 of 50 parts, part 7 missing", "error");
    s.step({
      title: "A 5 GB video goes in pieces",
      narrative: "The phone cuts the video into **50 parts** of 100 MB and sends several at a time. The Wi-Fi drops, and part 7 is lost. Only **part 7** is sent again.",
      insight: "This is a **multipart upload**. In one piece, a drop at 95% would mean starting again at zero.",
      code: "parts",
      active: ["phone", "s3"],
      packet: { edge: "phone-s3", label: "part 6", tone: "success" },
      traffic: [
        { edge: "phone-s3", label: "part 7 lost", tone: "danger", delay: 0.25 },
        { edge: "phone-s3", label: "part 8", tone: "success", delay: 0.5 },
        { edge: "phone-s3", label: "part 7 again", tone: "warning", delay: 0.9 },
      ],
    });
    s.prop("s3", "objects", "3", "success").metric("in the bucket", "5 GB + 6 MB", { tone: "success" }).mem("upload", "50 of 50, joined", "new");
    s.step({
      title: "\"That was all, join them\"",
      narrative: "The phone says it's done, with the list of parts. S3 joins them, and only now the video **appears** in the bucket.",
      insight: "Parts of uploads that never finish stay hidden and cost money. Add a lifecycle rule that clears them after a week.",
      code: "join",
      active: ["phone", "s3"],
      packet: { edge: "phone-s3", label: "complete, 50 parts" },
      traffic: [{ edge: "phone-s3", label: "200 OK", tone: "success", reverse: true, delay: 0.7 }],
    });
  }

  if (share) {
    s.infra("friend", 0, 0, { caption: "browser", title: "Asha's friend", icon: "user", props: [{ key: "has", value: "a link, 10 min", tone: "accent" }] });
    s.edge("friend-s3", "friend", "s3", { label: "with the link" });
    s.mem("shared link", "GET, cat.jpg, 10 min", "new");
    s.step({
      title: "Share it for ten minutes",
      narrative: "Asha sends a friend a signed link for reading. The friend has no account, but the link works. The bucket stays private.",
      insight: "Whoever holds the link can use it, like a cinema ticket. So keep the time short.",
      code: "share",
      active: ["friend", "s3"],
      packet: { edge: "friend-s3", label: "GET + signature" },
      traffic: [{ edge: "friend-s3", label: "6 MB", tone: "success", reverse: true, delay: 0.7 }],
    });
    s.prop("friend", "has", "an old link", "danger").mem("shared link", "expired", "error");
    s.step({
      title: "Eleven minutes later",
      narrative: "The friend posts the link in a big group chat. Everyone gets **403, Request has expired**.",
      insight: "The end time is part of the signature. Change it in the link, and the signature no longer fits.",
      code: "expired",
      active: ["friend", "s3"],
      packet: { edge: "friend-s3", label: "GET + signature" },
      traffic: [{ edge: "friend-s3", label: "403 expired", tone: "danger", reverse: true, delay: 0.7 }],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("phone", 0, 0, { caption: "browser", title: "Asha's phone", icon: "phone", props: [{ key: "wants to save", value: "cat.jpg, 6 MB" }] });
  s.infra("api", 0, 0, { caption: "your server", title: "Shop API 1", icon: "server", status: "up", props: [{ key: "disk", value: "cat.jpg" }], load: 0.3 });
  s.edge("phone-api-x", "phone", "api", { label: "the bytes", variant: "chaos" });
  s.metric("disk used", "30%", { bar: 0.3 });
  s.step({
    title: "Just save it on the server",
    narrative: "The phone sends the photo to your server, and the server writes it to **its own disk**. Three lines of code, and it works.",
    insight: "It really is fine, for one server that never changes. That's not how servers live.",
    code: "save",
    active: ["phone", "api"],
    packet: { edge: "phone-api-x", label: "6 MB" },
  });

  s.infra("api2", 0, 0, { caption: "your server", title: "Shop API 2", icon: "server", status: "up", props: [{ key: "disk", value: "empty", tone: "warning" }], load: 0.2 });
  s.edge("phone-api2", "phone", "api2", { label: "the bytes", variant: "chaos" });
  s.metric("broken pictures", "1 in 2", { tone: "danger", bar: 0.5 });
  s.step({
    title: "A second server can't see it",
    narrative: "The shop grows and you add a second server. Now every other request lands there, and its disk is **empty**: 404.",
    insight: "The photo is on one machine. All the others don't know it exists.",
    code: "second",
    active: ["phone", "api2"],
    packet: { edge: "phone-api2", label: "GET cat.jpg" },
    traffic: [{ edge: "phone-api2", label: "404", tone: "danger", reverse: true, delay: 0.6 }],
  });

  s.patchInfra("api", { status: "busy", load: 0.95 });
  s.metric("disk used", "100%", { tone: "danger", bar: 1 });
  s.prop("api", "disk", "full", "danger");
  s.step({
    title: "The disk is full",
    narrative: "People upload videos. On Saturday night the disk is **full**, and now the server can't even write its own logs. The whole shop stops, not only the photos.",
    insight: "Files grow without end, and a server's disk doesn't.",
    code: "full",
    active: ["phone", "api"],
    packet: { edge: "phone-api-x", label: "5 GB", tone: "danger" },
    traffic: [{ edge: "phone-api-x", label: "500 disk full", tone: "danger", reverse: true, delay: 0.6 }],
  });

  s.patchInfra("api", { status: "down", load: 0 }).prop("api", "disk", "gone", "danger");
  s.mem("40,000 photos", "gone", "error");
  s.metric("broken pictures", "all", { tone: "danger", bar: 1 });
  s.metric("disk used", "0%, new disk", { tone: "neutral", bar: 0 });
  s.step({
    title: "The server is replaced",
    narrative: "You start a bigger server and remove the old one. Its disk goes with it, and so do **40,000 photos**.",
    insight: "In the cloud, servers and containers are replaced all the time. Never keep the only copy of anything on them.",
    code: "replaced",
    active: ["phone", "api"],
    packet: { edge: "phone-api-x", label: "GET cat.jpg" },
    traffic: [{ edge: "phone-api-x", label: "404", tone: "danger", reverse: true, delay: 0.6 }],
  });
  return s.steps;
}

export const s3: PatternDefinition = {
  ...lessonInfo("s3"),
  intent: "Keep files outside your servers, in a store that never fills up, keeps copies in several buildings, and opens only with permission.",
  controls: [
    { type: "toggle", key: "oops", label: "Delete by mistake", icon: "reset" },
    { type: "toggle", key: "big", label: "A 5 GB video", icon: "package" },
    { type: "toggle", key: "share", label: "Link expires", icon: "timer" },
  ],
  defaultConfig: { oops: false, big: false, share: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/s3"),
  anti: { title: "Save uploads on the server's own disk", build: buildAnti },
  guide: {
    useWhen: [
      "Users upload photos, videos or documents, or you create reports, exports and backups.",
      "You have **more than one server**, or your containers come and go.",
      "You host static files. Put a CDN in front, so people far away get them fast.",
    ],
    avoidWhen: [
      "You change small parts of a file again and again. An object is replaced **as a whole**.",
      "You need to search or join data. Keep the facts in a database, and only the key of the file next to them.",
      "A program needs a normal disk with quick, tiny writes, such as a database. Use a disk volume.",
    ],
    related: [
      { id: "cdn", note: "Copies of your public files near the users, with the bucket as the original." },
      { id: "fileStorage", note: "A whole Dropbox built on top of this: blocks, versions and sync." },
      { id: "terraform", note: "Create the bucket and its rules from a file, not by clicking." },
    ],
  },
  interview: {
    pitch:
      "S3 is **object storage**: a bucket holds objects, and each one has a key. I keep the files there and only the key in my database. For an upload, my server checks the user and hands out a **presigned URL**, and the browser sends the bytes **straight to S3**. The bucket stays private. **Versioning** protects against wrong deletes, and a **lifecycle rule** moves old files to a cheaper class. An event on each new object starts jobs such as thumbnails.",
    followUps: [
      {
        level: "beginner",
        q: "How is S3 different from a disk?",
        a: "A disk belongs to one server and has a size. S3 is a service that all servers reach over the network, and it never gets full. You read and write **whole objects** by their key. You can't open one and change a few bytes in the middle.",
      },
      {
        level: "beginner",
        q: "Are there folders in S3?",
        a: "Not in a normal bucket. The key `photos/42/cat.jpg` is one long name. The console draws folders by cutting names at the slash. That's why \"renaming a folder\" really means copying every object to a new key and deleting the old one.",
      },
      {
        level: "experienced",
        q: "Why let the browser upload directly?",
        a: "Otherwise each file passes your server twice: in and out. That costs memory, time and network. With a presigned URL the server only says yes or no. I fix the **key** myself, keep the time short, and check size and type afterwards, because a plain signed PUT doesn't limit the size.",
      },
      {
        level: "experienced",
        q: "What's the difference between durability and availability?",
        a: "**Durability**: is my file still there? S3 is built for eleven nines. **Availability**: can I reach it right now? For the standard class it's designed for 99.99%. A short outage breaks the second promise, not the first. So my app should still handle an error from S3.",
      },
      {
        level: "experienced",
        q: "Versioning is on and the bill grows. Why?",
        a: "Every overwrite and every delete **keeps the old version**, and you pay for all of them. I add a rule that removes old versions after, for example, 30 days, and one that clears unfinished multipart uploads.",
      },
      {
        level: "senior",
        q: "How do you protect against ransomware or a stolen admin key?",
        a: "Versioning alone isn't enough: somebody with enough rights can delete versions too. I copy the bucket to a **separate account** that the normal admins can't enter, and use **Object Lock**, which refuses deletes until a date. Deleting versions needs its own rare permission. And I practise the restore.",
      },
      {
        level: "senior",
        q: "Your service reads 50,000 small objects per second. What do you check?",
        a: "S3 gives at least 5,500 reads and 3,500 writes per second **per prefix** (the first part of the key). It grows by splitting busy prefixes, but that takes time, and until then you see *503 Slow Down*. I spread keys over several prefixes, retry with growing waits, and put a CDN or cache in front. Many tiny objects are also expensive per request, so I might pack them together.",
      },
    ],
    tradeoffs: [
      "It holds any amount and rarely loses anything, but each request takes tens of milliseconds. A local disk is much faster.",
      "Direct uploads save your server a lot of work. The price: you check the file after it has landed, not before.",
      "Cheaper classes save money on storage, and charge for reading and for a minimum time (30 to 180 days).",
    ],
    numbers: [
      "Eleven nines: with 10 million files you'd lose one about every 10,000 years",
      "One object: up to about 50 TB. One plain PUT: up to 5 GB, above that multipart",
      "Multipart: up to 10,000 parts of 5 MB to 5 GB. Worth using from about 100 MB",
      "A presigned URL lives 7 days at most, and never longer than the login that signed it",
    ],
  },
  refactor: [
    {
      title: "Move the files out of the server",
      narrative: "A bucket takes the files. Servers come and go, the photos stay.",
      insight: "Every server sees the same files, so a second one is no problem anymore.",
      code: "bucket",
      cut: ["phone-api2", "api2"],
      add: ["s3"],
    },
    {
      title: "Hand out passes, not bytes",
      narrative: "The server checks the login and signs a link. The bytes go around it, straight to the bucket.",
      insight: "The server's disk and memory are no longer part of the story.",
      code: "sign",
      cut: ["phone-api-x"],
      add: ["api", "phone"],
      wire: ["phone-api", "phone-s3"],
    },
    {
      title: "Let S3 keep it safe",
      narrative: "Each object is spread over three buildings before S3 says OK.",
      insight: "One broken disk, or even one building, no longer loses a photo.",
      code: "copies",
      add: ["za", "zb", "zc", "region"],
      wire: ["s3-za", "s3-zb", "s3-zc"],
    },
    {
      title: "Start jobs from events",
      narrative: "A new object wakes the thumbnail maker.",
      insight: "The upload is fast, because the slow work happens after it.",
      code: "event",
      add: ["worker"],
      wire: ["s3-worker"],
    },
  ],
};
