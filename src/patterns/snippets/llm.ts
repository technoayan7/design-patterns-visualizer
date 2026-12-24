import type { PatternSnippets } from "../types";

const code = {
  python: `
from collections import Counter, defaultdict

# A tiny model: it only counts which word follows which. A real one learns billions of numbers.
practice = ["the sky is blue today <end>"] * 7 + ["the sky is clear tonight <end>"] * 2 + ["the sky is grey <end>"]
practice += ["the cup was won by anna <end>"] * 2 + ["the cup was won by tom <end>"] * 2 + ["the cup was won by mia <end>"]
follows = defaultdict(Counter)
for text in practice:  # training: done once, before any question «train»
    words = text.split()
    for word, after in zip(words, words[1:]):
        follows[word][after] += 1

DICE = 0.6  # a real app rolls a new number between 0 and 1 for every token

def scores(words):
    last = words[-1]  # ours sees one word; a real model looks at all of them (attention) «look»
    return follows[last]  # a real one works through dozens of layers here «layers»

def chances(found, temperature):
    weight = {w: n ** (1 / temperature) for w, n in found.items()} «temperature»
    total = sum(weight.values())
    return {w: x / total for w, x in weight.items()}  # one chance for every next word «chances»

def pick(options):
    left = DICE
    for word, chance in options.items():  # big chances cover more of the dice «pick»
        left -= chance
        if left < 0:
            return word

def answer(prompt, temperature=1.0):
    words = prompt.split() «tokens»
    while words[-1] != "<end>":  # one run of the model per word «repeat»
        options = chances(scores(words), temperature)
        words.append(pick(options)) «add»
        print("  ", words[-1], {w: f"{c:.0%}" for w, c in options.items()})
    return " ".join(words[:-1]) «stop»

for temperature in (0.2, 1.0, 2.0):
    print("temperature", temperature, "→", answer("the sky is", temperature))
print("it never says I don't know →", answer("the 1987 cup was won by")) «guess»
print("a new chat starts empty →", answer("the sky is")) «memory»
`,
  java: `
import java.util.*;

class Main {
    // A tiny model: it only counts which word follows which. A real one learns billions of numbers.
    static final Map<String, Map<String, Integer>> follows = new HashMap<>();
    static final double DICE = 0.6; // a real app rolls a new number between 0 and 1 for every token

    static void train(String text, int times) { // done once, before any question «train»
        String[] w = text.split(" ");
        for (int i = 1; i < w.length; i++)
            follows.computeIfAbsent(w[i - 1], k -> new LinkedHashMap<>()).merge(w[i], times, Integer::sum);
    }
    static Map<String, Integer> scores(List<String> words) {
        String last = words.getLast(); // ours sees one word; a real model looks at all of them (attention) «look»
        return follows.get(last); // a real one works through dozens of layers here «layers»
    }
    static Map<String, Double> chances(Map<String, Integer> found, double temperature) {
        Map<String, Double> out = new LinkedHashMap<>();
        found.forEach((w, n) -> out.put(w, Math.pow(n, 1 / temperature))); «temperature»
        double total = out.values().stream().mapToDouble(x -> x).sum();
        out.replaceAll((w, x) -> x / total); // one chance for every next word «chances»
        return out;
    }
    static String pick(Map<String, Double> options) {
        double left = DICE;
        for (var o : options.entrySet()) if ((left -= o.getValue()) < 0) return o.getKey(); «pick»
        return "<end>";
    }
    static String answer(String prompt, double temperature) {
        List<String> words = new ArrayList<>(List.of(prompt.split(" "))); «tokens»
        while (!words.getLast().equals("<end>")) // one run of the model per word «repeat»
            words.add(pick(chances(scores(words), temperature))); «add»
        return String.join(" ", words.subList(0, words.size() - 1)); «stop»
    }
    public static void main(String[] args) {
        train("the sky is blue today <end>", 7); train("the sky is clear tonight <end>", 2); train("the sky is grey <end>", 1);
        for (var w : List.of("anna", "tom", "tom", "anna", "mia")) train("the cup was won by " + w + " <end>", 1);
        for (double t : new double[]{0.2, 1, 2}) System.out.println(t + ": " + answer("the sky is", t));
        System.out.println("never says I don't know: " + answer("the 1987 cup was won by", 1)); «guess»
        System.out.println("a new chat starts empty: " + answer("the sky is", 1)); «memory»
    }
}
`,
  shell: `
# Ask for a stream, and watch the answer arrive in small pieces
$ curl -sN https://api.anthropic.com/v1/messages \\ «tokens»
    -H "x-api-key: $ANTHROPIC_API_KEY" \\
    -H "anthropic-version: 2026-10-21" \\
    -H "content-type: application/json" \\
    -d '{"model": "'"$MODEL"'", "max_tokens": 100, "stream": true,
         "messages": [{"role": "user", "content": "Finish this: the sky is"}]}' | grep ^data
# (shortened) every event brings the next few tokens «add»
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"blue"}}
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":" today"}}
# end_turn: the model chose to stop. max_tokens would mean that it was cut off «stop»
data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":3}}
data: {"type":"message_stop"}

# The model keeps nothing. For the next question, send the old messages again «memory»
#   "messages": [{"role": "user", …}, {"role": "assistant", …}, {"role": "user", …}]
# Some services let you set "temperature". Newer ones may not: then ask for the style in words. «temperature»
`,
};

const anti = {
  python: `
answers = {  # every question and its answer, written by hand «table»
    "how is the sky?": "The sky is blue today.",
    "when do you open?": "We open at 9.",
    "where is my order?": "Please send us your order number.",
}

def bot(question):
    found = answers.get(question.lower()) «match»
    return found or "Sorry, I don't understand." «miss»

print(bot("How is the sky?"))
print(bot("What does the sky look like?"))
for i in range(5_000):  # so the team adds more and more rows «grow»
    answers[f"question {i}"] = f"answer {i}"
print(len(answers), "rows")
print(bot("Is it nice outside, and are you open?"))  # two things at once «end»
`,
  java: `
import java.util.*;

class Main {
    static final Map<String, String> answers = new HashMap<>(Map.of( // every question, written by hand «table»
        "how is the sky?", "The sky is blue today.",
        "when do you open?", "We open at 9.",
        "where is my order?", "Please send us your order number."));

    static String bot(String question) {
        String found = answers.get(question.toLowerCase()); «match»
        return found != null ? found : "Sorry, I don't understand."; «miss»
    }
    public static void main(String[] args) {
        System.out.println(bot("How is the sky?"));
        System.out.println(bot("What does the sky look like?"));
        for (int i = 0; i < 5_000; i++) answers.put("question " + i, "answer " + i); // more and more rows «grow»
        System.out.println(answers.size() + " rows");
        System.out.println(bot("Is it nice outside, and are you open?")); // two things at once «end»
    }
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
