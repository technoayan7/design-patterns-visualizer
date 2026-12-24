import type { PatternSnippets } from "../types";

const code = {
  python: `
from math import sqrt

# A fake embedding model: these numbers are made up, so you can follow the sums.
# Here they mean animal, money, outdoors. Real ones have hundreds or thousands, without names.
MODEL = {  # meaning as a place on a map «map»
    "Caring for your dog": (8, 1, 4), "Pay an invoice": (0, 5, 0), "Walks by the river": (0, 0, 5),
    "puppy": (4, 0, 3), "bank": (0, 3, 3), "a seat on the river bank": (0, 5, 12), "form F-12": (2, 2, 1),
}
TEXT = {"Pay an invoice": "Fill in form F-12 and send it to us."}

def embed(text):
    return MODEL[text]

def other_model(text):  # the same meaning, but another order of the numbers
    animal, money, outdoors = MODEL[text]
    return (money, animal, outdoors)

def cosine(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    return dot / (sqrt(sum(x * x for x in a)) * sqrt(sum(y * y for y in b))) «cosine»

pages = ["Caring for your dog", "Pay an invoice", "Walks by the river"]
index = {page: embed(page) for page in pages}  # once per page «embed»
print(len(index), "pages saved with their numbers") «save»

def search(query):
    place = embed(query)  # the same model as for the pages «ask»
    scores = {page: round(cosine(place, index[page]), 2) for page in index} «compare»
    return max(scores, key=scores.get), scores  # the nearest page «best»

print("puppy:", search("puppy")) «query»
print("bank:", search("bank")[1])  # two meanings: a tie
print("a seat on the river bank:", search("a seat on the river bank")) «meaning»
wrong = {page: round(cosine(other_model("puppy"), index[page]), 2) for page in index} «mix»
print("puppy, other model:", max(wrong, key=wrong.get), wrong)
index = {page: other_model(page) for page in pages}  # new model: do all pages again «redo»
print("dog page again:", round(cosine(other_model("puppy"), index["Caring for your dog"]), 2))
print("exact words:", [page for page in pages if "F-12" in TEXT.get(page, "")]) «exact»
`,
  java: `
import java.util.*;

class Main {
    // A fake embedding model: made-up numbers for animal, money, outdoors. Real ones have hundreds or thousands.
    static final Map<String, double[]> MODEL = Map.of( // meaning as a place on a map «map»
        "Caring for your dog", new double[]{8, 1, 4}, "Pay an invoice", new double[]{0, 5, 0},
        "Walks by the river", new double[]{0, 0, 5}, "puppy", new double[]{4, 0, 3},
        "a seat on the river bank", new double[]{0, 5, 12}, "form F-12", new double[]{2, 2, 1});
    static final Map<String, double[]> index = new TreeMap<>();

    static double[] embed(String text) { return MODEL.get(text); }
    static double[] otherModel(String text) { // the same meaning, but another order of the numbers
        double[] v = MODEL.get(text);
        return new double[]{v[1], v[0], v[2]};
    }
    static double dot(double[] a, double[] b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    static double cosine(double[] a, double[] b) {
        return dot(a, b) / (Math.sqrt(dot(a, a)) * Math.sqrt(dot(b, b))); «cosine»
    }
    static String nearest(double[] place) {
        String best = null;
        for (String page : index.keySet()) {
            double score = cosine(place, index.get(page)); «compare»
            System.out.printf("   %.2f %s%n", score, page);
            if (best == null || score > cosine(place, index.get(best))) best = page; // the nearest page «best»
        }
        return best;
    }
    public static void main(String[] args) {
        List<String> pages = List.of("Caring for your dog", "Pay an invoice", "Walks by the river");
        for (String page : pages) index.put(page, embed(page)); // once per page «embed»
        System.out.println(index.size() + " pages saved with their numbers"); «save»
        double[] place = embed("puppy"); // the same model as for the pages «ask»
        System.out.println("puppy → " + nearest(place)); «query»
        System.out.println("river bank → " + nearest(embed("a seat on the river bank"))); «meaning»
        System.out.println("puppy, other model → " + nearest(otherModel("puppy"))); // wrong page, no error «mix»
        for (String page : pages) index.put(page, otherModel(page)); // new model: do all pages again «redo»
        System.out.println("fixed → " + nearest(otherModel("puppy")));
        System.out.println("exact: " + "Fill in form F-12 and send it to us.".contains("F-12")); «exact»
    }
}
`,
  shell: `
# Text in, numbers out. Many providers offer an endpoint that looks like this
$ curl -s "$EMBEDDINGS_URL/v1/embeddings" \\ «ask»
    -H "Authorization: Bearer $API_KEY" \\
    -H "Content-Type: application/json" \\
    -d '{"model": "'"$EMBEDDING_MODEL"'", "input": "puppy"}' > puppy.json

$ jq '.data[0].embedding | length' puppy.json
1024                                 # one text, 1,024 numbers (an example)

$ jq -c '.data[0].embedding[:4]' puppy.json «map»
[-0.0131,0.0198,-0.0074,0.0312]      # no single number has a meaning you can name

# Send many texts in one call when you prepare your pages
$ jq -n --arg m "$EMBEDDING_MODEL" \\ «embed»
    '{model: $m, input: ["Caring for your dog", "Pay an invoice", "Walks by the river"]}' |
  curl -s "$EMBEDDINGS_URL/v1/embeddings" -H "Authorization: Bearer $API_KEY" \\
    -H "Content-Type: application/json" -d @- > pages.json
# Save the name of the model next to every vector: you can only compare vectors from the same one «save»
`,
};

const anti = {
  python: `
pages = {"Caring for your dog": "food and sleep for a young dog", "Pay an invoice": "how to send us money"} «pages»
same = {}  # a list of words that mean the same, written by hand

def search(word):
    words = {word, *same.get(word, [])}
    return [title for title, text in pages.items() if words & set((title + " " + text).lower().split())] «match»

print("dog:", search("dog"))
print("puppy:", search("puppy")) «none»
same["puppy"] = ["dog"]  # someone adds it after a complaint «synonym»
print("puppy:", search("puppy"))
for word in ["pup", "doggy", "bill", "perro"]:
    print(word + ":", search(word))  # and the next word is missing again «endless»
`,
  java: `
import java.util.*;

class Main {
    static final Map<String, String> pages = Map.of("Caring for your dog", "food and sleep for a young dog", "Pay an invoice", "how to send us money"); «pages»
    static final Map<String, List<String>> same = new HashMap<>(); // words that mean the same, written by hand

    static List<String> search(String word) {
        Set<String> words = new HashSet<>(same.getOrDefault(word, List.of()));
        words.add(word);
        return pages.keySet().stream()
            .filter(t -> Arrays.stream((t + " " + pages.get(t)).toLowerCase().split(" ")).anyMatch(words::contains)) «match»
            .toList();
    }
    public static void main(String[] args) {
        System.out.println("dog: " + search("dog"));
        System.out.println("puppy: " + search("puppy")); «none»
        same.put("puppy", List.of("dog")); // someone adds it after a complaint «synonym»
        System.out.println("puppy: " + search("puppy"));
        for (String word : List.of("pup", "doggy", "bill", "perro"))
            System.out.println(word + ": " + search(word)); // and the next word is missing again «endless»
    }
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
