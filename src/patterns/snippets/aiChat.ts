import type { PatternSnippets } from "../types";

const code = {
  python: `
from collections import deque

SEATS, LIMIT, KEEP = 3, 3, 4  # people per GPU at once, messages per hour, messages sent in full «size»
ANSWER = "Day 1: walk through the old town. Day 2: take a boat.".split()
chats, used, line = {}, {}, deque()

def fake_model(words):  # a script, not a real model: gives the next word
    return ANSWER[len(words)] if len(words) < len(ANSWER) else None

def build_prompt(chat):
    old, new = chat[:-1], chat[-1:]
    if len(old) > KEEP:
        old = [f"(summary of {len(old) - KEEP} messages)"] + old[-KEEP:]  # full chat stays stored «shorten»
    return old + new  # new text goes last, so the start stays the same and is cached «cache»

def post_message(user, text):
    used[user] = used.get(user, 0) + 1
    if used[user] > LIMIT: return print(user, "-> 429, try again later") «limit»
    chats.setdefault(user, []).append(text) «store»
    if "harmful" in text: return print(user, "-> sorry, I can't help with that") «moderate»
    if len(text) < 15: return print(user, "-> small model: 96") «route»
    line.append((user, build_prompt(chats[user]), []))

def run_gpu(name, stop=None, dies_at=None):
    seats, tick = [], 0
    while line or seats:
        tick += 1
        if tick == dies_at:
            line.extendleft(reversed(seats))  # the words so far are kept, another GPU goes on «resume»
            return print(f"{name} died at word {tick}")
        while line and len(seats) < SEATS: seats.append(line.popleft())  # a free seat is taken at once «batch»
        for job in list(seats):
            user, prompt, words = job
            word = fake_model(words)
            if word: words.append(word)  # a real server sends it to the browser now «stream»
            if word is None or (user == stop and len(words) == 3):
                seats.remove(job)
                chats[user].append(" ".join(words))  # finished or stopped: save, free the seat «save»
                print(f"{name} tick {tick:2}: {user} got '{chats[user][-1]}'")

for who in ["Lina", "Omar", "Mei", "Tom"]: post_message(who, "Plan two days in Porto")
post_message("Ana", "12 x 8?")
run_gpu("gpu-1", dies_at=6)
run_gpu("gpu-2", stop="Tom")
`,
  java: `
import java.util.*;

class Main {
    static final int SEATS = 3, LIMIT = 3, KEEP = 4, WORDS = 12; // people per GPU, messages per hour, messages sent in full «size»
    record Job(String user, List<String> prompt, List<String> words) {}
    static final Map<String, List<String>> chats = new HashMap<>();
    static final Map<String, Integer> used = new HashMap<>();
    static final LinkedList<Job> line = new LinkedList<>();

    static String fakeModel(int n) { return "Day 1: walk through the old town. Day 2: take a boat.".split(" ")[n]; } // a script

    static List<String> buildPrompt(List<String> chat) {
        int cut = Math.max(0, chat.size() - 1 - KEEP);
        List<String> prompt = new ArrayList<>(chat.subList(cut, chat.size())); // new text last: the start stays cached «cache»
        if (cut > 0) prompt.add(0, "(summary of " + cut + " messages)"); // full chat stays stored «shorten»
        return prompt;
    }
    static String postMessage(String user, String text) {
        if (used.merge(user, 1, Integer::sum) > LIMIT) return "429, try again later"; «limit»
        chats.computeIfAbsent(user, u -> new ArrayList<>()).add(text); «store»
        if (text.contains("harmful")) return "sorry, I can't help with that"; «moderate»
        if (text.length() < 15) return "small model: 96"; «route»
        line.add(new Job(user, buildPrompt(chats.get(user)), new ArrayList<>()));
        return "in line";
    }
    static void runGpu(String name, int diesAt) {
        List<Job> seats = new ArrayList<>();
        for (int tick = 1; !line.isEmpty() || !seats.isEmpty(); tick++) {
            if (tick == diesAt) { line.addAll(0, seats); System.out.println(name + " died"); return; } // words so far are kept «resume»
            while (!line.isEmpty() && seats.size() < SEATS) seats.add(line.poll()); // a free seat is taken at once «batch»
            for (Job job : List.copyOf(seats)) {
                if (job.words().size() < WORDS) { job.words().add(fakeModel(job.words().size())); continue; } // goes to the browser now «stream»
                chats.get(job.user()).add(String.join(" ", job.words())); // finished: save the answer «save»
                if (seats.remove(job)) System.out.println(name + " tick " + tick + ": " + job.user() + " got " + job.words().size() + " words");
            }
        }
    }
    public static void main(String[] args) {
        for (String who : List.of("Lina", "Omar", "Mei", "Tom")) postMessage(who, "Plan two days in Porto");
        System.out.println("Ana: " + postMessage("Ana", "12 x 8?"));
        for (int gpu = 1; gpu <= 2; gpu++) runGpu("gpu-" + gpu, gpu == 1 ? 6 : -1); // gpu-1 breaks at word 6
    }
}
`,
  shell: `
# Ask, and keep the connection open (-N: show each piece as it arrives)
curl -N https://chat.example.com/v1/chats/42/messages \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -H "Accept: text/event-stream" \\
  -d '{"text": "Plan two days in Porto"}'

# The answer is one long response. Each event ends with an empty line.
# HTTP/2 200
# content-type: text/event-stream
# cache-control: no-cache
#
# id: 1
# event: token
# data: {"text": "Day"}
#
# id: 2
# event: token
# data: {"text": " 1:"}
#
# event: done
# data: {"reason": "finished", "tokens": 300}

# The stop button: the server frees the seat and saves the text so far
curl -X POST https://chat.example.com/v1/chats/42/stop \\
  -H "Authorization: Bearer $TOKEN"

# Too many messages
# HTTP/2 429
# retry-after: 1200
`,
};

const anti = {
  python: `
ANSWER_SECONDS = 6
BROWSER_GIVES_UP = 60
free_at = 0  # the one model is busy until this second «one»

def fake_model(question):  # a script, not a real model
    return "Day 1: walk through the old town ..."

def ask(user, now):
    global free_at
    start = max(now, free_at)  # everybody waits for the person before «pile»
    free_at = start + ANSWER_SECONDS
    answer = fake_model("Plan two days in Porto")  # returned only when it's complete «blank»
    waited = free_at - now
    if waited > BROWSER_GIVES_UP:
        return None  # nobody is there any more, but the GPU did all the work «timeout»
    return f"{user} looked at an empty page for {waited} s"

lost = 0
for n in range(1, 21):  # 20 people press Send in the same second
    result = ask(f"person {n}", now=0)
    if result is None:
        lost += 1
        ask(f"person {n} again", now=60)  # they press Send once more «retry»
    elif n in (1, 10):
        print(result)
print(f"{lost} people gave up. The model is busy for {free_at} s with 20 questions.")
`,
  java: `
class Main {
    static final int ANSWER_SECONDS = 6, BROWSER_GIVES_UP = 60;
    static int freeAt = 0; // the one model is busy until this second «one»

    static String fakeModel(String question) { return "Day 1: walk through the old town ..."; } // a script

    static int ask(int now) {
        int start = Math.max(now, freeAt); // everybody waits for the person before «pile»
        freeAt = start + ANSWER_SECONDS;
        fakeModel("Plan two days in Porto"); // returned only when it's complete «blank»
        return freeAt - now;
    }

    public static void main(String[] args) {
        int lost = 0;
        for (int n = 1; n <= 20; n++) { // 20 people press Send in the same second
            int waited = ask(0);
            if (waited > BROWSER_GIVES_UP) { // nobody is there any more, but the GPU did all the work «timeout»
                lost++;
                ask(60); // they press Send once more «retry»
            } else if (n == 1 || n == 10) {
                System.out.println("person " + n + " looked at an empty page for " + waited + " s");
            }
        }
        System.out.println(lost + " people gave up. The model is busy for " + freeAt + " s with 20 questions.");
    }
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
