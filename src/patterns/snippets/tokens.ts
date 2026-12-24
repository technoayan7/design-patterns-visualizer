import type { PatternSnippets } from "../types";

const code = {
  python: `
from collections import Counter

def join(ids, pair, new):  # wherever the pair stands, put the new piece
    out = []
    for i in ids:
        if out and (out[-1], i) == pair:
            out[-1] = new
        else:
            out.append(i)
    return out

practice = "the the the the then then cat cat hat".split()
words = [list(w.encode()) for w in practice]  # small pieces first: bytes, numbered 0 to 255 «start»
text = {i: bytes([i]) for i in range(256)}
merges = {}  # (left, right) → number of the new piece
for new in range(256, 261):  # a real tokenizer learns 100,000 or more «learn»
    pairs = Counter(p for w in words for p in zip(w, w[1:]))
    best = max(pairs, key=pairs.get)  # the most common pair of neighbours «merge»
    merges[best], text[new] = new, text[best[0]] + text[best[1]]
    words = [join(w, best, new) for w in words]
    print(f"{text[new].decode()} ({pairs[best]}x) = {new}, practice text is {sum(map(len, words))} tokens")

def encode(message):
    ids = []
    for word in message.split():  # real ones keep the space, as part of a piece
        part = list(word.encode())
        for pair, new in merges.items():  # the same merges, in the same order «cut»
            part = join(part, pair, new)
        ids += part
    return ids

for message in ["the chat", "the hatchet", "टोपी", "then", "t h e n"]:
    print(message, "→", encode(message)) «numbers»
print(" | ".join(text[i].decode() for i in encode("the chat"))) «back»
print("bill: $", (1000 * 2 + 500 * 10) / 1_000_000)  # 1,000 in, 500 out, $2 and $10 per million «bill»
chat = [35_000] * 6  # six turns, each with a long file
while sum(chat) > 200_000:  # the context window
    chat.pop(0)  # the oldest turn is forgotten «window»
print("tokens sent:", sum(chat))
`,
  java: `
import java.util.*;
import java.nio.charset.StandardCharsets;

class Main {
    record Pair(int left, int right) {}
    static final Map<Pair, Integer> merges = new LinkedHashMap<>(); // pair → number of the new piece

    static List<Integer> join(List<Integer> ids, Pair pair, int piece) { // wherever the pair stands, put the new piece
        List<Integer> out = new ArrayList<>();
        for (int id : ids) {
            if (!out.isEmpty() && new Pair(out.getLast(), id).equals(pair)) out.set(out.size() - 1, piece);
            else out.add(id);
        }
        return out;
    }
    static List<Integer> encode(String word) {
        List<Integer> ids = new ArrayList<>();
        for (byte b : word.getBytes(StandardCharsets.UTF_8)) ids.add(b & 255); // small pieces: 0 to 255 «start»
        for (var m : merges.entrySet()) ids = join(ids, m.getKey(), m.getValue()); // same merges, same order «cut»
        return ids;
    }
    public static void main(String[] args) {
        String[] practice = "the the the the then then cat cat hat".split(" ");
        for (int piece = 256; piece < 261; piece++) { // a real tokenizer learns 100,000 or more «learn»
            Map<Pair, Integer> pairs = new LinkedHashMap<>();
            for (String word : practice) {
                List<Integer> w = encode(word);
                for (int i = 1; i < w.size(); i++) pairs.merge(new Pair(w.get(i - 1), w.get(i)), 1, Integer::sum);
            }
            int most = Collections.max(pairs.values());
            for (Pair p : pairs.keySet()) if (pairs.get(p) == most) { merges.put(p, piece); break; } // most common «merge»
        }
        System.out.println(merges);
        for (String w : List.of("the", "chat", "hatchet", "टोपी")) System.out.println(encode(w)); «numbers»
        System.out.println("model answers 260: " + encode("cat").equals(List.of(260))); // the way back «back»
        System.out.println("bill: $" + (1000 * 2 + 500 * 10) / 1e6); // $2 and $10 per million, for example «bill»
        Deque<Integer> chat = new ArrayDeque<>(Collections.nCopies(6, 35_000));
        while (chat.stream().mapToInt(t -> t).sum() > 200_000) chat.pop(); // the oldest turn is forgotten «window»
    }
}
`,
  shell: `
# How many tokens is this? Ask before you send it (counting is free here)
$ curl -s https://api.anthropic.com/v1/messages/count_tokens \\ «numbers»
    -H "x-api-key: $ANTHROPIC_API_KEY" \\
    -H "anthropic-version: 2026-10-21" \\
    -H "content-type: application/json" \\
    -d '{"model": "'"$MODEL"'",
         "messages": [{"role": "user", "content": "Is my order on its way?"}]}'
{"input_tokens": 14}                 # an example: every model counts in its own way

# After a real call, the answer tells you what you pay for
$ jq .usage answer.json «bill»
{
  "input_tokens": 1000,              # your text, and the whole chat so far
  "output_tokens": 500               # the answer, usually the dearer part
}

# More than the context window holds: the request is refused
$ jq -r .error.message too_long.json «window»
prompt is too long: 210000 tokens > 200000 maximum
`,
};

const anti = {
  python: `
def words(text_words):
    return text_words  # "a word is a token, right?" «count»

def real_tokens(text_words, per_word):
    return round(text_words * per_word) «real»

print("English: guess", words(900), "real", real_tokens(900, 4 / 3))
print("Hindi:   guess", words(900), "real", real_tokens(900, 4))  # an example «language»

sent = 0
for turn in range(1, 21):
    sent += 2_000 * turn  # every turn sends the whole chat again «resend»
print("20 short turns:", sent, "input tokens, not", 20 * 2_000)

book = 160_000  # words. Fits in 200,000... or not?
print("guess says it fits:", words(book) <= 200_000)
print("it really fits:", real_tokens(book, 4 / 3) <= 200_000) «refused»
`,
  java: `
class Main {
    static long words(long words) {
        return words; // "a word is a token, right?" «count»
    }
    static long realTokens(long words, double perWord) {
        return Math.round(words * perWord); «real»
    }
    public static void main(String[] args) {
        System.out.println("English: guess " + words(900) + " real " + realTokens(900, 4 / 3.0));
        System.out.println("Hindi:   guess " + words(900) + " real " + realTokens(900, 4)); // an example «language»

        long sent = 0;
        for (int turn = 1; turn <= 20; turn++) sent += 2_000 * turn; // the whole chat, again and again «resend»
        System.out.println("20 short turns: " + sent + " input tokens, not " + 20 * 2_000);

        long book = 160_000; // words. Fits in 200,000... or not?
        System.out.println("guess says it fits: " + (words(book) <= 200_000));
        System.out.println("it really fits: " + (realTokens(book, 4 / 3.0) <= 200_000)); «refused»
    }
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
