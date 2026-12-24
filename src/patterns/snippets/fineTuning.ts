import type { PatternSnippets } from "../types";

const code = {
  python: `
# A fake model, no real AI: for question i it uses what it was given, or its old habit.
def ask(i, given, old, sure):
    return given[i % len(given)] if given and i < sure else old

def good(want, old, given=(), sure=19):  # the same 20 test questions every time «measure»
    return sum(ask(i, given, old, sure) == want for i in range(20))

WAYS = {"note": ("2 hours", 0), "look up": ("3 days", 20), "train": ("2 weeks", 200)}  # examples «ways»
def show(way, score):
    print(f"  {way:8} {score:2}/20  {WAYS[way][0]}, \${WAYS[way][1]}")

print("simple rule: answer in one sentence")
show("note", good("one sentence", "a long letter", ["one sentence"])) «note»
print("  good enough, stop here") «enough»

print("house style: open with 'Hi there!'")
show("note", good("Hi there!", "Dear customer,", ["Hi there!"], sure=14))  # it slips back «habit»
examples = ["Hi there!"] * 300  # good answers, checked by people; no test questions in them «collect»
show("train", good("Hi there!", "Dear customer,", examples)) «train»
messy = ["Hi there!", "Dear customer,"] * 150  # it copies whatever you show it «messy»
show("train", good("Hi there!", "Dear customer,", messy))  # worse than the note alone «retest»

print("new facts: returns within 14 days, since yesterday")
show("note", good("14 days", "30 days", []))  # a note can't hold 300 pages «knowledge»
shelf = ["14 days"]  # the policy pages, and the bot looks up the right one «shelf»
show("look up", good("14 days", "30 days", shelf)) «lookup»
shelf[0] = "21 days"  # changed again: edit the page, done «edit»
show("look up", good("21 days", "30 days", shelf))

def price(answers, dollars_in, dollars_out):  # 500 tokens in, 200 out; prices per million, for example
    return answers * (500 * dollars_in + 200 * dollars_out) / 1_000_000 «small»

print("1 million answers: big model $", price(1_000_000, 2, 10), "small one $", price(1_000_000, 0.2, 1))
print("the trained version goes live, the old one stays ready") «ship»
`,
  java: `
import java.util.*;

class Main {
    // A fake model, no real AI: for question i it uses what it was given, or its old habit.
    static String ask(int i, List<String> given, String old, int sure) {
        return !given.isEmpty() && i < sure ? given.get(i % given.size()) : old;
    }
    static int good(String want, String old, List<String> given, int sure) {
        int score = 0;
        for (int i = 0; i < 20; i++) if (ask(i, given, old, sure).equals(want)) score++; // the same 20 tests «measure»
        return score;
    }
    static final Map<String, String> WAYS = Map.of("note", "2 hours, $0", "look up", "3 days, $20", "train", "2 weeks, $200"); «ways»
    static void show(String way, int score) { System.out.printf("  %-8s %2d/20  %s%n", way, score, WAYS.get(way)); }
    static double price(int answers, double in, double out) { // 500 tokens in, 200 out; prices per million
        return answers * (500 * in + 200 * out) / 1e6; «small»
    }
    public static void main(String[] args) {
        String hi = "Hi there!", dear = "Dear customer,";
        System.out.println("simple rule: answer in one sentence");
        show("note", good("one sentence", "a long letter", List.of("one sentence"), 19)); «note»
        System.out.println("  good enough, stop here"); «enough»
        System.out.println("house style: open with 'Hi there!'");
        show("note", good(hi, dear, List.of(hi), 14)); // it slips back «habit»
        List<String> examples = Collections.nCopies(300, hi); // checked by people, no test questions «collect»
        show("train", good(hi, dear, examples, 19)); «train»
        List<String> messy = List.of(hi, dear); // half and half: it copies whatever you show it «messy»
        show("train", good(hi, dear, messy, 19)); // worse than the note alone «retest»
        System.out.println("new facts: returns within 14 days, since yesterday");
        show("note", good("14 days", "30 days", List.of(), 19)); // a note can't hold 300 pages «knowledge»
        List<String> shelf = new ArrayList<>(List.of("14 days")); // the bot looks up the right page «shelf»
        show("look up", good("14 days", "30 days", shelf, 19)); «lookup»
        shelf.set(0, "21 days"); // changed again: edit the page, done «edit»
        show("look up", good("21 days", "30 days", shelf, 19));
        System.out.printf("1 million answers: big $%.0f, small $%.0f%n", price(1_000_000, 2, 10), price(1_000_000, .2, 1));
        System.out.println("the trained version goes live, the old one stays ready"); «ship»
    }
}
`,
  yaml: `
# Fine-tune an open model with LoRA, on your own GPU. Tool: TRL from Hugging Face
# Run it with:  trl sft --config sft.yaml
#
# train.jsonl has one checked example per line: «collect»
# {"prompt": [{"role": "user", "content": "Can I return my lamp?"}],
#  "completion": [{"role": "assistant", "content": "Hi there! Sure, ..."}]}

model_name_or_path: your-org/open-chat-model    # the model you start from
output_dir: ./support-style-v1                  # only the small add-on is saved here «ship»

datasets:
  - path: json
    data_files: train.jsonl
test_split_size: 0.1                            # keep 10% aside, to spot learning by heart «measure»

use_peft: true                                  # LoRA: the big model stays frozen «train»
lora_r: 16                                      # size of the add-on; small numbers are often enough
lora_alpha: 32                                  # how strongly the add-on counts

num_train_epochs: 3                             # how often it reads all examples
learning_rate: 0.0001
eval_strategy: epoch                            # test after each round «retest»
save_strategy: epoch
seed: 42
`,
};

const anti = {
  python: `
class Trained:  # a fake model: facts are baked in on training day
    def __init__(self, rules):
        self.memory = dict(rules) «train»

    def answer(self, topic):
        return f"You have {self.memory[topic]} days."  # no source, no doubt «answer»

rules = {"returns": 30}  # the shop's real rules
model, spent = Trained(rules), 200 «bake»
print("Monday: ", model.answer("returns"))

rules["returns"] = 14  # the rule changes, the model doesn't «change»
print("Tuesday:", model.answer("returns"), "Real rule:", rules["returns"])

for week in range(1, 11):  # so it's trained again, and again
    rules["returns"] = 14 + week
    model, spent = Trained(rules), spent + 200 «again»
print("spent: $", spent)
rules["returns"] = 40
print("Next day:", model.answer("returns"), "Real rule:", rules["returns"]) «lost»
`,
  java: `
import java.util.*;

class Main {
    static class Trained { // a fake model: facts are baked in on training day
        final Map<String, Integer> memory;
        Trained(Map<String, Integer> rules) { memory = new HashMap<>(rules); } «train»
        String answer(String topic) {
            return "You have " + memory.get(topic) + " days."; // no source, no doubt «answer»
        }
    }
    public static void main(String[] args) {
        Map<String, Integer> rules = new HashMap<>(Map.of("returns", 30)); // the shop's real rules
        Trained model = new Trained(rules); «bake»
        int spent = 200;
        System.out.println("Monday:   " + model.answer("returns"));
        rules.put("returns", 14); // the rule changes, the model doesn't «change»
        System.out.println("Tuesday:  " + model.answer("returns") + " Real rule: " + rules.get("returns"));
        for (int week = 1; week <= 10; week++) { // so it's trained again, and again
            rules.put("returns", 14 + week);
            model = new Trained(rules); «again»
            spent += 200;
        }
        System.out.println("spent: $" + spent);
        rules.put("returns", 40);
        System.out.println("Next day: " + model.answer("returns") + " Real rule: " + rules.get("returns")); «lost»
    }
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
