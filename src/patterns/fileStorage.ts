import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function devices(s: Scene) {
  s.infra("laptop", 0, 0, { caption: "laptop", title: "Maya's laptop", icon: "code", props: [{ key: "talk.pptx", value: "20 MB" }] });
  s.infra("phone", 0, 0, { caption: "phone", title: "Maya's phone", icon: "phone", props: [{ key: "talk.pptx", value: "not here yet" }] });
}

function build(config: PatternConfig): SimStep[] {
  const conflict = readBool(config, "conflict");
  const same = readBool(config, "same");
  const s = new Scene();
  devices(s);
  s.infra("api", 0, 0, { caption: "service", title: "File service", icon: "folder", status: "up", props: [{ key: "knows", value: "names and versions" }], load: 0.2 });
  s.edge("laptop-api", "laptop", "api", { label: "about files" });
  s.metric("sent over the network", "0 MB");
  s.step({
    title: "Ask what matters most",
    narrative: "Maya puts a **20 MB** file in a folder, and it should show up on her phone. Files must **never** be lost, uploads must survive bad Wi-Fi, and small changes should be quick.",
    insight: "Split the problem in two: the **facts** about a file (name, version) and the **bytes** inside it. They need very different storage.",
    code: "save",
    active: ["laptop", "phone", "api"],
  });

  s.prop("laptop", "blocks", "a1 b2 c3 d4 e5", "accent");
  s.mem("talk.pptx", "a1 b2 c3 d4 e5", "new");
  s.step({
    title: "Cut the file into blocks",
    narrative: "The laptop cuts it into **5 blocks** of 4 MB. Each block gets a name made from its content: a **hash**. The same bytes always give the same name.",
    insight: "If the Wi-Fi drops, you send one block again and not the whole file.",
    code: "cut",
    active: ["laptop"],
  });

  s.infra("db", 0, 0, { caption: "SQL database", title: "File list", icon: "database", status: "up", props: [{ key: "talk.pptx", value: "no version yet" }] });
  s.edge("api-db", "api", "db", { label: "who, what, version" });
  s.step({
    title: "\"Which of these do you need?\"",
    narrative: "The laptop sends only the five **names**. The service checks its list and answers: *I need all five*. It also gives a short-lived link for each.",
    insight: "A name is tiny, about 32 bytes. Asking first can save megabytes.",
    code: "ask",
    active: ["laptop", "api", "db"],
    packet: { edge: "laptop-api", label: "a1 b2 c3 d4 e5?" },
    traffic: [{ edge: "laptop-api", label: "need all 5", reverse: true, delay: 0.6 }],
  });

  s.infra("blocks", 0, 0, { caption: "object storage · S3", title: "Blocks", icon: "boxes", status: "up", props: [{ key: "stored", value: "a1 b2 c3 d4 e5", tone: "success" }, { key: "copies", value: "in 3 buildings" }] });
  s.edge("laptop-blocks", "laptop", "blocks", { label: "the bytes" });
  s.metric("sent over the network", "20 MB");
  s.step({
    title: "Send the bytes straight to storage",
    narrative: "The laptop uploads the blocks **directly** to object storage, several at a time. The file service never touches them.",
    insight: "So a few small servers are enough, even with millions of users. The storage does the heavy work.",
    code: "upload",
    active: ["laptop", "blocks"],
    packet: { edge: "laptop-blocks", label: "a1" },
    traffic: [{ edge: "laptop-blocks", label: "b2", delay: 0.2 }, { edge: "laptop-blocks", label: "c3", delay: 0.4 }, { edge: "laptop-blocks", label: "d4", delay: 0.6 }, { edge: "laptop-blocks", label: "e5", delay: 0.8 }],
  });

  s.prop("db", "talk.pptx", "v1: a1 b2 c3 d4 e5", "success");
  s.mem("version 1", "a1 b2 c3 d4 e5", "new");
  s.step({
    title: "Now save version 1",
    narrative: "Only when **all** blocks have arrived does the service save version 1: a list of five names, in order.",
    insight: "Bytes first, facts last. So the list never points to something that isn't there.",
    code: "save",
    active: ["api", "db", "blocks"],
    packet: { edge: "laptop-api", label: "all sent" },
    traffic: [{ edge: "api-db", label: "v1", tone: "success", delay: 0.5 }],
  });

  s.infra("notify", 0, 0, { caption: "open lines", title: "Notifier", icon: "bell", status: "up", props: [{ key: "listening", value: "Maya's phone" }] });
  s.edge("api-notify", "api", "notify", { label: "changed" }).edge("notify-phone", "notify", "phone", { label: "something is new" }).edge("phone-blocks", "phone", "blocks", { label: "the bytes" });
  s.prop("phone", "talk.pptx", "v1", "success");
  s.step({
    title: "Tell the phone, and it fetches the file",
    narrative: "The phone keeps a line open. It hears *something is new*, asks for the block list, and downloads the blocks from storage.",
    insight: "The message carries no data, only a hint. If it gets lost, the phone still catches up the next time it asks.",
    code: "notify",
    active: ["api", "notify", "phone", "blocks"],
    packet: { edge: "api-notify", label: "v1" },
    traffic: [{ edge: "notify-phone", label: "new", delay: 0.4 }, { edge: "phone-blocks", label: "5 blocks", tone: "success", reverse: true, delay: 0.8 }],
  });

  s.prop("laptop", "blocks", "a1 b2 X9 d4 e5", "accent");
  s.prop("blocks", "stored", "a1 b2 c3 X9 d4 e5", "success");
  s.prop("db", "talk.pptx", "v2: a1 b2 X9 d4 e5", "success");
  s.prop("phone", "talk.pptx", "v2", "success");
  s.metric("sent over the network", "20 + 4 MB", { tone: "success" });
  s.mem("version 2", "a1 b2 X9 d4 e5", "new");
  s.step({
    title: "Maya changes one slide",
    narrative: "Four blocks still have the same name. Only the third is different. So the laptop sends **4 MB** and not 20, and the phone fetches only that one block.",
    insight: "The old block *c3* stays, so version 1 still works. That's how *go back to yesterday* is almost free.",
    code: "change",
    active: ["laptop", "blocks", "db", "phone"],
    packet: { edge: "laptop-blocks", label: "X9", tone: "success" },
    traffic: [{ edge: "phone-blocks", label: "X9", tone: "success", reverse: true, delay: 0.6 }],
  });

  if (same) {
    s.infra("leo", 0, 0, { caption: "laptop", title: "Leo's laptop", icon: "users", props: [{ key: "copy.pptx", value: "same 20 MB" }] });
    s.edge("leo-api", "leo", "api", { label: "about files" });
    s.prop("db", "copy.pptx (Leo)", "v1: a1 b2 c3 d4 e5", "success");
    s.mem("Leo's upload", "0 MB", "new");
    s.step({
      title: "Leo uploads the same file",
      narrative: "Leo works in the same team and has a copy of version 1. His laptop asks about the five names, and the service says: *I have them all*. **Nothing** is sent.",
      insight: "Do this only inside one team. With strangers, a fast upload would tell you that somebody else already has this file.",
      code: "same",
      active: ["leo", "api", "db"],
      packet: { edge: "leo-api", label: "a1 b2 c3 d4 e5?" },
      traffic: [{ edge: "leo-api", label: "need none", tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  if (conflict) {
    s.prop("phone", "talk.pptx", "v2 + own change", "warning").prop("laptop", "talk.pptx", "v3");
    s.prop("db", "talk.pptx", "v3");
    s.prop("db", "talk (phone copy)", "v1", "warning");
    s.mem("phone sends", "based on v2, but v3 is newest", "error");
    s.step({
      title: "Both were changed on a flight",
      narrative: "Laptop and phone changed the file while they were offline. The laptop came back first and saved **v3**. The phone's change is based on v2, so the service refuses to overwrite. It keeps **both** files.",
      insight: "A computer can't merge two slide decks. Two files are annoying, but a lost evening of work is worse.",
      code: "conflict",
      active: ["phone", "laptop", "api", "db"],
      packet: { edge: "laptop-api", label: "v3", tone: "success" },
      traffic: [{ edge: "api-db", label: "keep both", tone: "warning", delay: 0.5 }],
    });
  }

  s.mem("facts", "small, in a database", "ref").mem("bytes", "huge, in object storage", "ref");
  s.step({
    title: "Facts here, bytes there",
    narrative: "The database holds small facts and is always right. Object storage holds the bytes and never forgets. The devices do the cutting and comparing.",
    insight: "The same split works for photos, videos and email attachments.",
    code: "save",
    active: ["api", "db", "blocks"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  devices(s);
  s.infra("server", 0, 0, { caption: "app server", title: "Web server", icon: "server", status: "up", props: [{ key: "disk", value: "talk.pptx" }], load: 0.5 });
  s.edge("laptop-server-x", "laptop", "server", { variant: "chaos" }).edge("phone-server-x", "phone", "server", { variant: "chaos" });
  s.metric("sent over the network", "20 MB");
  s.step({
    title: "One big upload",
    narrative: "The laptop sends the whole file to the web server, which writes it to its **own disk**. At 95% the Wi-Fi drops, and it starts again at zero.",
    insight: "The larger the file, the less likely it ever arrives.",
    code: "whole",
    active: ["laptop", "server"],
    packet: { edge: "laptop-server-x", label: "20 MB", tone: "danger" },
  });
  s.metric("sent over the network", "40 MB", { tone: "danger" });
  s.step({
    title: "One small change, 20 MB again",
    narrative: "Maya fixes a typo on one slide. The laptop sends **all of it** again, and the phone downloads all of it again.",
    insight: "People save every few minutes. That adds up to gigabytes for a few changed letters.",
    code: "again",
    active: ["laptop", "server", "phone"],
    packet: { edge: "laptop-server-x", label: "20 MB", tone: "danger" },
    traffic: [{ edge: "phone-server-x", label: "20 MB", tone: "danger", reverse: true, delay: 0.5 }],
  });
  s.prop("server", "disk", "phone's version only", "danger");
  s.mem("laptop's change", "overwritten", "error");
  s.step({
    title: "The last one to save wins",
    narrative: "Laptop and phone both changed the file. The phone saves last, and the laptop's work is **gone**. Nobody gets a warning.",
    insight: "The server has no idea which version a change was based on.",
    code: "lost",
    active: ["laptop", "server", "phone"],
    packet: { edge: "phone-server-x", label: "my version", tone: "danger" },
  });
  s.patchInfra("server", { status: "down" });
  s.mem("all files", "gone with the disk", "error");
  s.step({
    title: "The disk breaks",
    narrative: "All files were on **one disk**. Disks fail every day somewhere. This one took everything with it.",
    insight: "And a second web server wouldn't have found the files either: they were on the first one.",
    code: "disk",
    active: ["server"],
  });
  return s.steps;
}

export const fileStorage: PatternDefinition = {
  ...lessonInfo("fileStorage"),
  intent: "Keep a folder the same on every device, as Google Drive or Dropbox do. Cut files into blocks, send only the ones that changed, and never lose anything.",
  controls: [
    { type: "toggle", key: "same", label: "Leo has the same file", icon: "users" },
    { type: "toggle", key: "conflict", label: "Two devices, two changes", icon: "split" },
  ],
  defaultConfig: { same: false, conflict: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/fileStorage"),
  anti: { title: "Send the whole file every time", build: buildAnti },
  guide: {
    useWhen: [
      "An interviewer asks for Google Drive, Dropbox, photo backup or a video upload.",
      "Files are big, the network is bad, and people change small parts of them.",
      "The same file must appear on several devices.",
    ],
    avoidWhen: [
      "Files are small and never change, such as profile pictures. Upload them in one piece to object storage.",
      "Several people type in the same text **at the same time**. That's Google Docs, and it syncs letters, not blocks.",
      "You need a normal disk for a program. Use one: a synced folder is slower.",
    ],
    related: [
      { id: "cdn", note: "Files that many people open are served from a copy near them." },
      { id: "realtime", note: "The open line that tells your other devices about a change." },
      { id: "transactions", note: "A new version is saved all at once, and only if nobody was faster." },
      { id: "dockerLayers", note: "The same trick: named by their content, unchanged layers are never sent twice." },
    ],
  },
  interview: {
    pitch:
      "I split **facts** from **bytes**. The device cuts a file into 4 MB blocks and names each by its hash. It asks the file service which blocks are missing, and uploads only those, **directly** to object storage. When all have arrived, the service saves a new version: a list of block names. Other devices get a short *something is new* and download only the blocks they don't have. If two devices changed the same version, I keep both files.",
    followUps: [
      {
        level: "beginner",
        q: "Why not keep the files in the database?",
        a: "Databases are made for many small facts. Big files make them slow, and backups take forever. **Object storage** is far cheaper, holds as much as you want, and keeps copies in several buildings.",
      },
      {
        level: "beginner",
        q: "What is a hash?",
        a: "A short text worked out from the content. The same content always gives the same hash, and a tiny change gives a completely different one. So comparing two hashes tells you if two blocks are the same.",
      },
      {
        level: "beginner",
        q: "What happens if the Wi-Fi drops during the upload?",
        a: "Finished blocks are safe. The device asks again which ones are missing and sends only those. The new version isn't saved until all blocks are there, so nobody sees half a file.",
      },
      {
        level: "experienced",
        q: "Why upload directly to storage? Isn't that unsafe?",
        a: "The service first checks the login, and then gives out a **signed link**. It works for one block, for a few minutes. So the bytes skip our servers, but nobody can upload without asking us first.",
      },
      {
        level: "experienced",
        q: "How big should a block be?",
        a: "Around 4 MB. Smaller blocks save more when little changes, but there are more names to store and more requests. Larger blocks are the opposite.",
      },
      {
        level: "experienced",
        q: "Somebody adds one letter at the start. Don't all blocks change?",
        a: "With fixed cuts, yes: everything moves by one. The fix is to cut **by content**: start a new block where the bytes match a certain pattern. Then only the first block changes, and the rest keep their names. For office files and photos the simple way is often fine, as they are saved again as a whole anyway.",
      },
      {
        level: "senior",
        q: "When can you delete a block?",
        a: "Only when **no version of any file** uses it. Counting users of each block live is risky: one mistake deletes data. I'd run a slow job that lists all used blocks, marks the rest, waits some days, checks again, and only then deletes.",
      },
      {
        level: "senior",
        q: "How do you make sure nothing is ever lost?",
        a: "Storage keeps several copies in different buildings. But copies don't help against **bugs**, because a wrong delete is copied too. So blocks are never changed, deleting has a waiting time, and the file list has backups that we restore for practice. A job also reads old blocks and compares their hash.",
      },
      {
        level: "senior",
        q: "A company shares a folder with 50,000 people. What gets hard?",
        a: "One change would send 50,000 messages, and all devices would ask at once. I'd send the hint in small groups over a minute or so, and let devices ask *what changed since number 812?*. Rights are stored on the **folder** and not on each file, or one change of rights would touch millions of rows.",
      },
    ],
    tradeoffs: [
      "Small blocks save network, but mean more names, more requests and a bigger database.",
      "Sharing equal blocks saves a lot of space. But between strangers it can show who has which file.",
      "Keeping both files after a clash is safe, but someone has to clean up. Merging works only for simple text.",
    ],
    numbers: [
      "10 million users × 10 GB each = 100 PB. Only object storage does this at a fair price",
      "20 MB in blocks of 4 MB = 5 names of 32 bytes. That's 160 bytes to ask \"what's missing?\"",
      "S3 is built so that of 10 million files, you'd lose one about every 10,000 years",
    ],
  },
  refactor: [
    {
      title: "Cut, name and ask first",
      narrative: "The laptop no longer sends the whole file. It cuts it into blocks and asks a file service which ones are missing.",
      insight: "A broken upload costs one block, not everything.",
      code: "ask",
      cut: ["laptop-server-x"],
      add: ["laptop", "api"],
      wire: ["laptop-api"],
    },
    {
      title: "Move the bytes off the server",
      narrative: "Blocks go straight to object storage, which keeps several copies.",
      insight: "One broken disk no longer matters.",
      code: "upload",
      cut: ["server"],
      add: ["blocks", "phone"],
      wire: ["laptop-blocks", "phone-blocks"],
    },
    {
      title: "Keep a list of versions",
      narrative: "A database stores, for each version, the list of its blocks.",
      insight: "Two changes to the same version are noticed, and you can go back in time.",
      code: "save",
      add: ["db"],
      wire: ["api-db"],
    },
    {
      title: "Tell the other devices",
      narrative: "A notifier keeps lines open and says *something is new*.",
      insight: "The phone doesn't have to ask every minute.",
      code: "notify",
      add: ["notify"],
      wire: ["api-notify", "notify-phone"],
    },
  ],
};
