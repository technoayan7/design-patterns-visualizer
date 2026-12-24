import type { PatternSnippets } from "../types";

const code = {
  python: `
import math

def noise(n):
    return math.sin(n) * 1e4 % 1

# A real vector has about 1,000 numbers per recipe. Two are enough to see the idea
points = [(noise(i), noise(i + 5000)) for i in range(1000)] «store»
warm_food = (0.45, 0.55)  # the question, turned into numbers by the same model «embed»
compared = 0

def dist(i):
    global compared
    compared += 1
    return math.dist(warm_food, points[i])

def level(step):  # every point here knows its 4 nearest neighbours on this level
    ids = range(0, len(points), step)
    return {a: sorted(ids, key=lambda b: math.dist(points[a], points[b]))[1:5] for a in ids}

motorways, main_roads, streets = level(100), level(10), level(1)  # 10, 100, 1000 recipes «build»

def walk(roads, start, effort):  # keep the best few, and look at their neighbours
    best, seen, done = [(dist(start), start)], {start}, set()
    while todo := [i for _, i in best if i not in done]:
        done.add(todo[0])
        new = [n for n in roads[todo[0]] if n not in seen]
        seen.update(new)
        best = sorted(best + [(dist(n), n) for n in new])[:effort]
    return [i for _, i in best]

exact = sorted(range(len(points)), key=dist)[:3]  # compare with every recipe «brute»
print("compare all:", compared, "comparisons, best 3 =", exact)
for effort in (3, 10):
    compared = 0
    near = walk(motorways, 0, 1)[0]  # big jumps «top»
    near = walk(main_roads, near, 1)[0]  # smaller jumps «mid»
    found = walk(streets, near, effort)  # the last few metres «bottom»
    vegan = [i for i in found if i % 3 == 0]  # filtering afterwards leaves too few «filter»
    hits = len(set(found[:3]) & set(exact))  # recall: how many of the true best 3? «recall»
    print(f"effort {effort}: {compared} comparisons, found {hits} of the best 3 | vegan: {len(vegan)}") «rows»
`,
  java: `
import java.util.*;
import java.util.stream.*;

class Main {
    static double noise(double n) { return Math.sin(n) * 1e4 - Math.floor(Math.sin(n) * 1e4); } // real vectors: 1,000 numbers, here 2
    static final double[][] POINTS = IntStream.range(0, 1000)
        .mapToObj(i -> new double[] {noise(i), noise(i + 5000)}).toArray(double[][]::new); «store»
    static final double[] WARM_FOOD = {0.45, 0.55}; // the question, as numbers from the same model «embed»
    static int compared = 0;

    static double gap(double[] a, int i) { return Math.hypot(a[0] - POINTS[i][0], a[1] - POINTS[i][1]); }
    static List<Integer> nearestFirst(List<Integer> ids, double[] to) { return ids.stream().sorted(Comparator.comparingDouble(i -> gap(to, i))).toList(); }
    static Map<Integer, List<Integer>> level(int step) { // every point here knows its 4 nearest neighbours
        List<Integer> ids = IntStream.range(0, 1000).filter(i -> i % step == 0).boxed().toList(); «build»
        return ids.stream().collect(Collectors.toMap(a -> a, a -> nearestFirst(ids, POINTS[a]).subList(1, 5)));
    }
    static List<Integer> walk(Map<Integer, List<Integer>> roads, int start, int effort) { // keep the best few
        List<Integer> best = List.of(start);
        Set<Integer> seen = new HashSet<>(best), done = new HashSet<>();
        compared++; // the start
        for (Optional<Integer> next; (next = best.stream().filter(i -> !done.contains(i)).findFirst()).isPresent(); ) {
            done.add(next.get());
            List<Integer> all = new ArrayList<>(best); // look at the neighbours of the best one
            for (int n : roads.get(next.get())) if (seen.add(n)) { all.add(n); compared++; }
            best = nearestFirst(all, WARM_FOOD).subList(0, Math.min(effort, all.size()));
        }
        return best;
    }
    public static void main(String[] args) {
        List<Integer> exact = nearestFirst(IntStream.range(0, 1000).boxed().toList(), WARM_FOOD).subList(0, 3); «brute»
        System.out.println("compare all: 1000 comparisons, best 3 = " + exact);
        for (int effort : new int[] {3, 10}) {
            compared = 0;
            int near = walk(level(100), 0, 1).get(0); // motorways: big jumps «top»
            near = walk(level(10), near, 1).get(0); // main roads: smaller jumps «mid»
            List<Integer> found = walk(level(1), near, effort); // streets: the last few metres «bottom»
            long vegan = found.stream().filter(i -> i % 3 == 0).count(); // filtering afterwards leaves too few «filter»
            long hits = found.subList(0, 3).stream().filter(exact::contains).count(); // of the true best 3 «recall»
            System.out.printf("effort %d: %d comparisons, found %d of the best 3 | vegan: %d%n", effort, compared, hits, vegan); «rows»
        }
    }
}
`,
  sql: `
CREATE EXTENSION IF NOT EXISTS vector;  -- pgvector, inside your normal Postgres

CREATE TABLE recipes ( «store»
  id        bigserial PRIMARY KEY,
  title     text NOT NULL,
  diet      text NOT NULL,
  embedding vector(1024) NOT NULL        -- as many numbers as your embedding model gives
);

-- $1 is the question as a vector: '[0.12,-0.03,...]', made by the same model «embed»

-- Without an index: exact, but it compares every row «brute»
SELECT id, title FROM recipes ORDER BY embedding <=> $1 LIMIT 10;

-- Build the map. <=> is cosine distance, so the index must use vector_cosine_ops «build»
CREATE INDEX ON recipes USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);   -- these are the defaults

-- Same query, now approximate and fast. Smaller distance = closer meaning «rows»
SELECT id, title, embedding <=> $1 AS distance
FROM recipes ORDER BY embedding <=> $1 LIMIT 10;

-- Search with more effort, for this query only (default 40) «recall»
BEGIN;
SET LOCAL hnsw.ef_search = 100;
SELECT id, title FROM recipes ORDER BY embedding <=> $1 LIMIT 10;
COMMIT;

-- With a filter. A normal index helps when few rows match «filter»
CREATE INDEX ON recipes (diet);
SELECT id, title FROM recipes
WHERE diet = 'vegan' ORDER BY embedding <=> $1 LIMIT 10;
`,
};

const anti = {
  python: `
import math

# Two numbers per recipe: how warm it is, how sweet it is
recipes = {"Tomato soup": (0.9, 0.1), "Iced tea": (0.0, 0.7), "Bean chilli": (0.9, 0.0), "Fruit salad": (0.1, 0.9)}
question, numbers = "something hot for a cold day", (0.95, 0.05)

def by_words(text):
    words = set(text.split())  # only the exact same words count «words»
    return [t for t in recipes if words & set(t.lower().split())]

def by_meaning(point):  # reads every single recipe «all»
    return min(recipes, key=lambda t: math.dist(point, recipes[t]))

print("by words:  ", by_words(question) or "nothing found")
print("by meaning:", by_meaning(numbers))
MS_PER_MILLION = 400
for millions in (1, 5):  # the wait grows with the table «grow»
    print(millions, "million recipes:", MS_PER_MILLION * millions, "ms per search")
cores, per_core = 8, 1000 / (MS_PER_MILLION * 5)  # searches one core can do per second
print("the server manages", cores * per_core, "searches a second, 50 arrive") «busy»
print("waiting after 10 s:", int((50 - cores * per_core) * 10), "people") «down»
`,
  java: `
import java.util.*;

class Main {
    record Recipe(String title, double warm, double sweet) {}
    static final List<Recipe> RECIPES = List.of(new Recipe("Tomato soup", 0.9, 0.1), new Recipe("Iced tea", 0.0, 0.7),
        new Recipe("Bean chilli", 0.9, 0.0), new Recipe("Fruit salad", 0.1, 0.9));

    static List<String> byWords(String text) {
        List<String> words = List.of(text.split(" ")); // only the exact same words count «words»
        return RECIPES.stream().map(Recipe::title).filter(t -> words.stream().anyMatch(w -> List.of(t.toLowerCase().split(" ")).contains(w))).toList();
    }
    static Recipe byMeaning(double warm, double sweet) { // reads every single recipe «all»
        return Collections.min(RECIPES, Comparator.comparingDouble(r -> Math.hypot(r.warm() - warm, r.sweet() - sweet)));
    }

    public static void main(String[] args) {
        System.out.println("by words:   " + byWords("something hot for a cold day"));
        System.out.println("by meaning: " + byMeaning(0.95, 0.05).title());
        int msPerMillion = 400, cores = 8;
        for (int millions : new int[] {1, 5}) // the wait grows with the table «grow»
            System.out.println(millions + " million recipes: " + msPerMillion * millions + " ms per search");
        double perSecond = cores * 1000.0 / (msPerMillion * 5);
        System.out.println("the server manages " + perSecond + " searches a second, 50 arrive"); «busy»
        System.out.println("waiting after 10 s: " + (int) ((50 - perSecond) * 10) + " people"); «down»
    }
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
