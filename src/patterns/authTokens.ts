import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const KINDS = ["jwt", "session"] as const;
type Kind = (typeof KINDS)[number];

function build(config: PatternConfig): SimStep[] {
  const kind: Kind = readString(config, "kind", KINDS, "jwt");
  const jwt = kind === "jwt";
  const expired = readBool(config, "expired");
  const stolen = readBool(config, "stolen");
  const s = new Scene();

  s.infra("phone", 0, 0, { caption: jwt ? "app" : "browser", title: "Maya", icon: jwt ? "phone" : "globe", props: [{ key: "holds", value: "a password" }] });
  s.infra("auth", 0, 0, { caption: "service", title: "Login", icon: "lock", status: "up", props: [{ key: "job", value: "check who you are" }] });
  s.infra("users", 0, 0, { caption: "table", title: "users", icon: "database", props: [{ key: "maya", value: "$argon2id$… (hash)" }] });
  s.infra("photos", 0, 0, { caption: "service", title: "Photos API", icon: "server", status: "up", props: [{ key: "needs", value: "proof of login" }] });
  s.infra("sessions", 0, 0, {
    caption: jwt ? "table" : "redis",
    title: jwt ? "refresh tokens" : "sessions",
    icon: "key",
    props: [{ key: "maya", value: "—" }],
  });
  s.edge("phone-auth", "phone", "auth", { label: "HTTPS" });
  s.edge("phone-photos", "phone", "photos");
  s.edge("auth-users", "auth", "users", { label: "find user" });
  s.edge("auth-sessions", "auth", "sessions", { label: "save" });
  if (!jwt) s.edge("photos-sessions", "photos", "sessions", { label: "who is this?" });

  s.metric("password sent", "0 times", { tone: "success" });
  s.step({
    title: "Log in with a password, once",
    narrative: "Maya types her email and password. The app sends them to the login service over **HTTPS**, so nobody on the way can read them.",
    insight: "It's like a hotel. You show your passport **once** at the desk. After that you use a key card.",
    code: "login",
    active: ["phone", "auth"],
    packet: { edge: "phone-auth", label: "email + password" },
  });

  s.metric("password sent", "1 time", { tone: "success" });
  s.mem("password", "never stored, only its hash", "value");
  s.step({
    title: "Compare hashes, not passwords",
    narrative: "The database never holds the password. It holds a **hash**: a scrambled form that can't be turned back. The service hashes what Maya typed and compares.",
    insight: "Use a hash that is slow on purpose, like **Argon2id** or bcrypt. If the table leaks, guessing each password takes a long time.",
    code: "hash",
    active: ["auth", "users"],
    packet: { edge: "auth-users", label: "maya?" },
    traffic: [{ edge: "auth-users", label: "hash", reverse: true, delay: 0.6 }],
  });

  if (jwt) {
    s.prop("sessions", "maya", "refresh #1", "success");
    s.prop("phone", "holds", "2 tokens", "success");
    s.metric("access token", "15 min left", { tone: "success", bar: 1 });
    s.mem("access token", "maya · until 10:15 · signed", "new").mem("refresh token", "#1, for 30 days", "new");
    s.step({
      title: "Get two tokens back",
      narrative: "The **access token** is a small signed note: *this is Maya, until 10:15*. The **refresh token** lasts 30 days and does one thing: it gets a new access token.",
      insight: "The one you show all the time dies soon. The one that lives long is shown only to the login service.",
      code: "issue",
      active: ["phone", "auth", "sessions"],
      packet: { edge: "phone-auth", label: "2 tokens", tone: "success", reverse: true },
      traffic: [{ edge: "auth-sessions", label: "refresh #1", tone: "success", delay: 0.3 }],
    });
    s.step({
      title: "Show the access token",
      narrative: "Maya opens her album. The app sends the access token along: `Authorization: Bearer …`. **No password** this time.",
      insight: "The password travels once, not with every request. There are far fewer chances to lose it.",
      code: "call",
      active: ["phone", "photos"],
      packet: { edge: "phone-photos", label: "GET /album + token" },
    });
    s.prop("photos", "checks", "signature and time", "success");
    s.metric("lookups per request", "0", { tone: "success" });
    s.step({
      title: "Check the signature, ask nobody",
      narrative: "The Photos API checks the **signature** and the end time by itself. If someone changed even one letter of the token, the signature no longer fits.",
      insight: "No database call is needed, so this works well with many services. A token like this is often a **JWT**.",
      code: "verify",
      active: ["photos"],
      packet: { edge: "phone-photos", label: "album ✓", tone: "success", reverse: true },
    });
  } else {
    s.prop("sessions", "maya", "id s9f2… → maya", "success");
    s.prop("phone", "holds", "a cookie: s9f2…", "success");
    s.mem("cookie", "s9f2… · HttpOnly · Secure", "new");
    s.step({
      title: "Get a session cookie back",
      narrative: "The service makes up a long **random id**, saves *id → Maya* in Redis, and sends the id back in a cookie. The id alone says nothing about Maya.",
      insight: "`HttpOnly` hides the cookie from scripts on the page. `Secure` sends it only over HTTPS. `SameSite` keeps other sites from using it.",
      code: "issue",
      active: ["phone", "auth", "sessions"],
      packet: { edge: "phone-auth", label: "cookie s9f2…", tone: "success", reverse: true },
      traffic: [{ edge: "auth-sessions", label: "s9f2… = maya", tone: "success", delay: 0.3 }],
    });
    s.step({
      title: "The browser sends the cookie",
      narrative: "Maya opens her album. The browser adds the cookie to the request **by itself**. No password this time.",
      insight: "Sessions are simple and well tested. For one normal website they're often the best choice.",
      code: "call",
      active: ["phone", "photos"],
      packet: { edge: "phone-photos", label: "GET /album + cookie" },
    });
    s.metric("lookups per request", "1", { tone: "warning", bar: 0.5 });
    s.step({
      title: "Look the session up",
      narrative: "The Photos API asks Redis: *who is s9f2…?* The answer is Maya, and the session is still good.",
      insight: "It costs one quick lookup for every request. In return, you can end a session at **any moment**.",
      code: "verify",
      active: ["photos", "sessions"],
      packet: { edge: "photos-sessions", label: "s9f2…?" },
      traffic: [
        { edge: "photos-sessions", label: "maya ✓", tone: "success", reverse: true, delay: 0.45 },
        { edge: "phone-photos", label: "album ✓", tone: "success", reverse: true, delay: 0.9 },
      ],
    });
  }

  s.prop("photos", "album 43", "belongs to Ravi", "warning");
  s.step({
    title: "Known is not the same as allowed",
    narrative: "Maya now asks for album 43, which is **Ravi's**. She is logged in, but the API checks the owner and answers **403 Forbidden**.",
    insight: "**Authentication** asks *who are you?* **Authorization** asks *may you do this?* You need both, on every request.",
    code: "allow",
    active: ["phone", "photos"],
    packet: { edge: "phone-photos", label: "GET /album/43" },
    traffic: [{ edge: "phone-photos", label: "403", tone: "danger", reverse: true, delay: 0.6 }],
  });

  if (expired) {
    if (jwt) {
      s.metric("access token", "run out", { tone: "danger", bar: 0 });
      s.mem("access token", "ended at 10:15", "error");
      s.step({
        title: "At 10:15 the token runs out",
        narrative: "The API sees that the time is over and answers **401 Unauthorized**. Maya notices nothing, because the app handles it.",
        insight: "401 means *I don't know who you are, log in again*. 403 means *I know you, but no*.",
        code: "verify",
        active: ["phone", "photos"],
        packet: { edge: "phone-photos", label: "401", tone: "danger", reverse: true },
      });
      s.prop("sessions", "maya", "refresh #2", "success");
      s.metric("access token", "15 min left", { tone: "success", bar: 1 });
      s.mem("access token", "maya · until 10:30 · signed", "new").mem("refresh token", "#2 (#1 is used up)", "new");
      s.step({
        title: "Swap the refresh token for a new pair",
        narrative: "The app sends refresh token #1 and gets a new access token **and** refresh token #2. Number 1 now stops working.",
        insight: "Each refresh token works **once**. This is called *rotation*, and it helps to catch thieves.",
        code: "refresh",
        active: ["phone", "auth", "sessions"],
        packet: { edge: "phone-auth", label: "refresh #1" },
        traffic: [
          { edge: "auth-sessions", label: "#1 → #2", tone: "success", delay: 0.4 },
          { edge: "phone-auth", label: "new pair", tone: "success", reverse: true, delay: 0.8 },
        ],
      });
    } else {
      s.prop("sessions", "maya", "run out", "danger");
      s.mem("cookie", "too old", "error");
      s.step({
        title: "The session runs out",
        narrative: "Maya was away for two weeks, so Redis deleted the session. The API finds nothing and answers **401**. She logs in again and gets a **new** id.",
        insight: "Each visit can push the end time further out. Active users stay logged in, and forgotten sessions clean themselves up.",
        code: "refresh",
        active: ["phone", "photos", "sessions"],
        packet: { edge: "photos-sessions", label: "nothing", tone: "danger", reverse: true },
        traffic: [{ edge: "phone-photos", label: "401", tone: "danger", reverse: true, delay: 0.5 }],
      });
      s.prop("sessions", "maya", "id k2x8… → maya", "success");
      s.prop("phone", "holds", "a cookie: k2x8…", "success");
      s.mem("cookie", "k2x8… · HttpOnly · Secure", "new");
    }
  }

  if (stolen) {
    s.infra("thief", 0, 0, { caption: "attacker", title: "Thief", icon: "unplug", tone: "danger", props: [{ key: "has", value: jwt ? "a copy of both tokens" : "a copy of the cookie", tone: "danger" }] });
    s.edge("thief-photos", "thief", "photos", { variant: "chaos" });
    if (jwt) s.edge("thief-auth", "thief", "auth", { variant: "chaos" });
    s.mem("thief", jwt ? "has Maya's tokens" : "has Maya's cookie", "error");
    s.step({
      title: jwt ? "Someone copies the tokens" : "Someone copies the cookie",
      narrative: `A bad program on Maya's ${jwt ? "phone" : "laptop"} copies ${jwt ? "both tokens" : "the cookie"}. To the API, the thief looks **exactly like Maya**.`,
      insight: jwt
        ? "The access token can't be called back, so it works until it runs out. That's why it lasts minutes, not days."
        : "Whoever holds the cookie is Maya. That's why it must be hidden from scripts and never sent without HTTPS.",
      code: "stolen",
      active: ["thief", "photos"],
      packet: { edge: "thief-photos", label: jwt ? "copied token" : "copied cookie", tone: "danger" },
    });
    s.prop("sessions", "maya", "all deleted", "danger");
    s.prop("thief", "has", "nothing that works", "success");
    s.mem("thief", "locked out", "new");
    s.step({
      title: jwt ? "The same refresh token, used twice" : "Delete the session, and it's over",
      narrative: jwt
        ? "The thief uses a refresh token that Maya's app has **already used**. Two people hold the same token, so the service deletes Maya's whole login."
        : "Maya presses **Log out everywhere**. The service deletes her sessions in Redis. The very next request from the thief gets a **401**.",
      insight: jwt
        ? "Both have to log in again. Maya can, the thief can't."
        : "This is the strong side of sessions: you can stop one at once.",
      code: "reuse",
      active: jwt ? ["thief", "auth", "sessions"] : ["auth", "sessions", "thief"],
      packet: { edge: jwt ? "thief-auth" : "auth-sessions", label: jwt ? "old refresh token" : "DELETE", tone: "danger" },
      traffic: jwt ? [{ edge: "auth-sessions", label: "delete all", tone: "danger", delay: 0.6 }] : [{ edge: "thief-photos", label: "401", tone: "success", reverse: true, delay: 0.6 }],
    });
    s.remove("thief");
    s.free("thief");
  }

  s.prop("sessions", "maya", "—").prop("phone", "holds", "nothing");
  s.mem(jwt ? "refresh token" : "cookie", "deleted", "null");
  if (jwt) s.mem("access token", "thrown away by the app", "null");
  s.step({
    title: "Log out",
    narrative: (stolen ? "Maya logs in again. Later she logs out. " : "") + (jwt
      ? "The app throws both tokens away, and the service deletes the refresh token. No new access token can be made."
      : "The service deletes the session and clears the cookie. The old id means nothing now."),
    insight: jwt
      ? "Short access tokens and stored refresh tokens give you both: fast checks, and a way to end a login."
      : "Always delete the session on the server too. Clearing only the cookie leaves a door open.",
    code: "logout",
    active: ["phone", "auth", "sessions"],
    packet: { edge: "phone-auth", label: "log out" },
    traffic: [{ edge: "auth-sessions", label: "delete", tone: "warning", delay: 0.6 }],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("phone", 0, 0, { caption: "app", title: "Maya", icon: "phone", props: [{ key: "holds", value: "the password", tone: "danger" }] });
  s.infra("photos", 0, 0, { caption: "service", title: "Photos API", icon: "server", status: "up", props: [{ key: "checks", value: "the password, each time" }] });
  s.infra("users", 0, 0, { caption: "table", title: "users", icon: "database", props: [{ key: "maya", value: "sunshine1", tone: "danger" }] });
  s.edge("phone-photos-x", "phone", "photos", { variant: "chaos", label: "password every time" });
  s.edge("photos-users-x", "photos", "users", { variant: "chaos" });
  s.metric("password sent", "1 time");
  s.step({
    title: "Save the password as it is",
    narrative: "Maya signs up. The table stores her password in plain text: `sunshine1`.",
    insight: "Everyone who can read this table, or a backup of it, can now log in as Maya.",
    code: "plain",
    active: ["photos", "users"],
    packet: { edge: "photos-users-x", label: "sunshine1", tone: "danger" },
  });
  s.metric("password sent", "400 times a day", { tone: "danger", bar: 0.9 });
  s.step({
    title: "Send it with every request",
    narrative: "The app remembers the password and sends it **every time**: for the album, for each photo, for each like.",
    insight: "It ends up in logs, in error reports and in the phone's memory. One slip is enough.",
    code: "every",
    active: ["phone", "photos"],
    packet: { edge: "phone-photos-x", label: "sunshine1", tone: "danger" },
    traffic: [0.2, 0.4, 0.6].map((delay) => ({ edge: "phone-photos-x", label: "sunshine1", tone: "danger" as const, delay })),
  });
  s.prop("photos", "trusts", "user=42 in the request", "danger");
  s.mem("?user=43", "shows Ravi's photos", "error");
  s.step({
    title: "Change 42 to 43",
    narrative: "To save time, someone lets the app just say `user=42`. A curious user types `user=43` and sees **Ravi's photos**.",
    insight: "Never trust an id that the user can edit. This is one of the most common holes in real apps.",
    code: "trust",
    active: ["phone", "photos"],
    packet: { edge: "phone-photos-x", label: "user=43", tone: "danger" },
    traffic: [{ edge: "phone-photos-x", label: "Ravi's photos", tone: "danger", reverse: true, delay: 0.6 }],
  });
  s.patchInfra("users", { tone: "danger" });
  s.mem("leaked", "2 million passwords", "error");
  s.metric("accounts at risk", "2 million", { tone: "danger", bar: 1 });
  s.step({
    title: "The table leaks",
    narrative: "An old backup gets out. All 2 million passwords can be read **straight away**. Many people use the same one for their email too.",
    insight: "With slow, salted hashes, the thief would have to guess each password one by one.",
    code: "leak",
    active: ["users"],
  });
  return s.steps;
}

export const authTokens: PatternDefinition = {
  id: "authTokens",
  name: "Login & Tokens",
  category: "security",
  tagline: "Show your password once, then use a key card",
  intent: "Check a password one time, then give the user a token that proves who they are. Every service can check it, it ends soon, and it can be taken back.",
  controls: [
    {
      type: "select",
      key: "kind",
      label: "Stay logged in with",
      options: [
        { value: "jwt", label: "Tokens (JWT)", icon: "key" },
        { value: "session", label: "Session cookie", icon: "database" },
      ],
    },
    { type: "toggle", key: "expired", label: "The time runs out", icon: "timer" },
    { type: "toggle", key: "stolen", label: "Someone steals it", icon: "unplug" },
  ],
  defaultConfig: { kind: "jwt", expired: false, stolen: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 50], [48, 25], [48, 75], [88, 12], [88, 50]],
    edges: [[0, 1], [0, 2], [1, 3], [1, 4]],
  },
  snippets: () => import("./snippets/authTokens"),
  anti: { title: "Send the password every time", build: buildAnti },
  guide: {
    useWhen: [
      "**Session cookie**: one website with its own server. It's simple, and you can end a login at once.",
      "**Tokens**: phone apps, public APIs, or many services that must each check the user.",
      "**Log in with Google** and similar: you don't want to store passwords at all.",
    ],
    avoidWhen: [
      "Don't write your own password hashing or token format. Use a well-known library or a login provider.",
      "Don't put secrets inside a JWT. It's signed, not hidden, so anyone who has it can read it.",
      "Don't pick JWTs only because they're popular. If you need to log people out at once, sessions are easier.",
    ],
    related: [
      { id: "apiGateway", note: "The gateway can check the token once, at the front door, before a request reaches any service." },
      { id: "rateLimiter", note: "Limit login tries, so nobody can guess thousands of passwords." },
      { id: "cacheAside", note: "Sessions usually live in Redis, which is fast and can delete old ones by itself." },
      { id: "microservices", note: "With many services, a signed token saves a call to the login service on each step." },
    ],
  },
  interview: {
    pitch:
      "The user sends the password **once**, over HTTPS. I compare it with a slow, salted **hash**. Then I hand out proof. For a website that's a random **session id** in a secure cookie, looked up in Redis. For apps and many services it's a short **access token**, signed so any service can check it alone, plus a long **refresh token** I can take back. Each request is also checked for what this user *may do*.",
    followUps: [
      {
        level: "beginner",
        q: "Authentication vs authorization?",
        a: "**Authentication** is *who are you?* Logging in answers that. **Authorization** is *are you allowed to do this?* Maya can be logged in and still not be allowed to open Ravi's album.",
      },
      {
        level: "beginner",
        q: "Why hash passwords? Why not encrypt them?",
        a: "Encryption can be undone by anyone who gets the key. A **hash** only goes one way. Add a **salt**, a random value for each user, so two people with the same password get different hashes.",
      },
      {
        level: "experienced",
        q: "Session or JWT?",
        a: "A **session** needs a lookup for each request, but you can end it at once. A **JWT** needs no lookup, but it works until it runs out. I'd use sessions for a normal website, and short JWTs with refresh tokens for phone apps and many services.",
      },
      {
        level: "experienced",
        q: "Where should a browser keep the token?",
        a: "In an `HttpOnly`, `Secure`, `SameSite` cookie. In `localStorage`, any bad script on the page can read it (**XSS**). Cookies are sent automatically, so also protect against other sites using them (**CSRF**), with `SameSite` and a CSRF token.",
      },
      {
        level: "experienced",
        q: "How does \"Log in with Google\" work?",
        a: "Your app sends the user to Google. They log in **there**, so you never see the password. Google sends them back with a short code, and your server swaps it for tokens. That flow is **OAuth 2**, and the part that says who the user is is **OpenID Connect**. Use it with PKCE.",
      },
      {
        level: "senior",
        q: "You must log a user out of 50 services right now, but you use JWTs. How?",
        a: "Delete the refresh tokens, so no new access tokens are made. With 5–15 minute access tokens, that's often enough. If it must be instant, keep a small list of blocked users or token ids, push it to all services, and drop entries once those tokens would have ended anyway.",
      },
      {
        level: "senior",
        q: "How do you change the signing key without logging everyone out?",
        a: "Give each key an id and put it in the token (`kid`). First publish the new public key next to the old one. When every service has it, start **signing** with the new key. Remove the old one after its last token has run out. Do it on a schedule, so it's already routine on the day a key leaks.",
      },
      {
        level: "senior",
        q: "How should services trust each other inside the system?",
        a: "Don't trust a call just because it comes from the inside network. Give each service its own identity, often with **mTLS**, where both sides show a certificate. Pass the user's identity along as a short token made for that one service, so a leaked token can't be used everywhere.",
      },
    ],
    tradeoffs: [
      "Sessions can be ended at once, but every request needs a lookup.",
      "Signed tokens need no lookup, but you can't take one back before it runs out.",
      "Shorter tokens are safer when stolen, but the app has to refresh more often.",
    ],
    numbers: [
      "Access token: 5–15 minutes. Refresh token: days to weeks",
      "Password hash: tune it to take roughly 100–500 ms",
      "Session id: at least 128 random bits, from a secure random source",
    ],
  },
  refactor: [
    {
      title: "Give login its own service",
      narrative: "Only this service ever sees a password. The table now stores a slow, salted hash instead of `sunshine1`.",
      insight: "Fewer places that touch passwords means fewer places that can leak them.",
      code: "hash",
      cut: ["photos-users-x"],
      add: ["auth", "users"],
      wire: ["phone-auth", "auth-users"],
    },
    {
      title: "Hand out tokens",
      narrative: "After the check, the service gives a short signed access token and a refresh token. It keeps a record of the refresh token.",
      insight: "The app can now throw the password away.",
      code: "issue",
      add: ["sessions"],
      wire: ["auth-sessions"],
    },
    {
      title: "Services check the token",
      narrative: "The Photos API stops asking for the password. It checks the signature, the end time, and whether the album belongs to this user.",
      insight: "The user id comes from the signed token, not from something the user can type.",
      code: "verify",
      cut: ["phone-photos-x"],
      add: ["phone", "photos"],
      wire: ["phone-photos"],
    },
  ],
};
