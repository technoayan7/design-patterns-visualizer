import type { PatternSnippets } from "../types";

const code = {
  python: `
posts = []  # (author, text); the id is the position in this list
follows = {"Ben": ["Asha", "Eli", "Star"], "Chen": ["Asha", "Eli"]}
feeds = {}  # Redis: user -> post ids, newest first «feeds»
famous = {"Star"}  # too many followers to copy to
queue = []  # Kafka topic

def post(author, text):
    posts.append((author, text))
    queue.append(len(posts) - 1)  # the author is done here «post»

def fan_out(pid):  # runs in a background worker
    author = posts[pid][0]
    if author in famous:
        return  # merged in at read time instead «celebrity»
    for user in feeds:
        if author in follows[user] and pid not in feeds[user]:  # safe to repeat «followers»
            feeds[user].insert(0, pid) «fanout»

def find(user, stars):  # the slow way: look through every post
    return [i for i in reversed(range(len(posts)))
            if posts[i][0] in follows[user] and (posts[i][0] in famous) == stars]

def open_feed(user):
    if user not in feeds:  # away too long: build the list once
        feeds[user] = find(user, stars=False) «rebuild»
    ids = feeds[user] «read»
    ids = sorted(ids + find(user, stars=True), reverse=True) «merge»
    return [posts[i][1] for i in ids[:3]]  # ids -> real posts «hydrate»

post("Eli", "Rain")
open_feed("Chen")  # Chen visits daily and has a list; Ben doesn't
post("Asha", "Beach day!")
post("Star", "New album!")
while queue:
    fan_out(queue.pop(0))
print("lists after fan-out:", feeds)
for user in ("Ben", "Chen"):
    print(user, "sees", open_feed(user))
`,
  java: `
import java.util.*;

class Main {
    record Post(String author, String text) {}
    static List<Post> posts = new ArrayList<>(); // the id is the position in this list
    static Map<String, List<String>> follows = Map.of("Ben", List.of("Asha", "Eli", "Star"), "Chen", List.of("Asha", "Eli"));
    static Map<String, TreeSet<Integer>> feeds = new TreeMap<>(); // Redis: user -> post ids «feeds»
    static Set<String> famous = Set.of("Star"); // too many followers to copy to
    static Queue<Integer> queue = new ArrayDeque<>(); // Kafka topic

    static String author(int id) { return posts.get(id).author(); }

    static void post(String author, String text) {
        posts.add(new Post(author, text));
        queue.add(posts.size() - 1); // the author is done here «post»
    }

    static void fanOut(int id) { // runs in a background worker
        if (famous.contains(author(id))) return; // merged in at read time instead «celebrity»
        for (String user : feeds.keySet())
            if (follows.get(user).contains(author(id))) «followers»
                feeds.get(user).add(id); // a set, so repeating the job is safe «fanout»
    }

    static TreeSet<Integer> find(String user, boolean stars) { // the slow way: look through every post
        TreeSet<Integer> ids = new TreeSet<>(Comparator.reverseOrder()); // newest first
        for (int id = 0; id < posts.size(); id++)
            if (follows.get(user).contains(author(id)) && famous.contains(author(id)) == stars) ids.add(id);
        return ids;
    }

    static List<String> open(String user) {
        if (!feeds.containsKey(user)) feeds.put(user, find(user, false)); // away too long «rebuild»
        TreeSet<Integer> ids = new TreeSet<>(feeds.get(user)); «read»
        ids.addAll(find(user, true)); // add the famous accounts «merge»
        return ids.stream().limit(3).map(id -> posts.get(id).text()).toList(); // ids -> real posts «hydrate»
    }

    public static void main(String[] args) {
        post("Eli", "Rain");
        open("Chen"); // Chen visits daily and has a list; Ben doesn't
        post("Asha", "Beach day!");
        post("Star", "New album!");
        while (!queue.isEmpty()) fanOut(queue.poll());
        for (String user : List.of("Ben", "Chen")) System.out.println(user + " sees " + open(user));
    }
}
`,
  go: `
package main

import "fmt"

var authors, texts []string // posts; the id is the position
var follows = map[string]bool{"Ben>Asha": true, "Ben>Eli": true, "Ben>Star": true, "Chen>Asha": true, "Chen>Eli": true}
var feeds = map[string]map[int]bool{} // Redis: user -> set of post ids «feeds»

func post(author, text string) int {
	authors, texts = append(authors, author), append(texts, text)
	return len(texts) - 1 // this id goes on the queue; the author is done «post»
}

func fanOut(id int) { // runs in a background worker
	famous := authors[id] == "Star" // too many followers: merge at read time «celebrity»
	for user, feed := range feeds {
		if !famous && follows[user+">"+authors[id]] { «followers»
			feed[id] = true // a set, so repeating the job is safe «fanout»
		}
	}
}

func open(user string) (seen []string) {
	if feeds[user] == nil { // away too long: go through the old posts once
		feeds[user] = map[int]bool{}
		for id := range texts {
			fanOut(id) «rebuild»
		}
	}
	feed := feeds[user] «read»
	for id := len(texts) - 1; id >= 0; id-- { // newest first
		if feed[id] || authors[id] == "Star" && follows[user+">Star"] { «merge»
			seen = append(seen, texts[id]) // id -> real post «hydrate»
		}
	}
	return seen
}

func main() {
	post("Eli", "Rain")
	open("Chen") // Chen visits daily and has a list; Ben doesn't
	fanOut(post("Asha", "Beach day!"))
	fanOut(post("Star", "New album!"))
	fmt.Println("Ben sees", open("Ben"))
	fmt.Println("Chen sees", open("Chen"))
}
`,
  redis: `
# Fan-out: add post 101 to each follower's feed. The score is the post id, so newest sorts first «fanout»
127.0.0.1:6379> ZADD feed:ben 101 p101
(integer) 1
127.0.0.1:6379> ZADD feed:ben 101 p101           # a retry changes nothing
(integer) 0
127.0.0.1:6379> ZREMRANGEBYRANK feed:ben 0 -801  # keep only the newest 800
(integer) 0

# Ben opens the app: newest 20 ids in one read «read»
127.0.0.1:6379> ZRANGE feed:ben 0 19 REV
1) "p101"
2) "p100"
3) "p98"

# Forget feeds of people who stop visiting
127.0.0.1:6379> EXPIRE feed:ben 2592000
(integer) 1
`,
};

const anti = {
  python: `
posts = []  # (author, text), oldest first
follows = {"Ben": [f"user{i}" for i in range(200)]}
rows_read = 0

def post(author, text):
    posts.append((author, text))  # cheap: one row «post»

def open_feed(user):
    global rows_read
    found = []
    for author, text in posts:  # go through everyone's posts «query»
        rows_read += 1
        if author in follows[user]:
            found.append(text)
    return found[-2:][::-1]  # keep the newest 2, throw the rest away

for n in range(50):
    for i in range(200):
        post(f"user{i}", f"post {n} by user{i}")
print("Ben sees", open_feed("Ben"), "| rows read:", rows_read)
open_feed("Ben")  # nothing new, same work «refresh»
print("after a refresh:", rows_read)
for _ in range(100):  # 8 pm: everyone opens the app «rush»
    open_feed("Ben")
print("after the evening rush:", rows_read)
`,
  java: `
import java.util.*;

class Main {
    record Post(int author, String text) {}
    static List<Post> posts = new ArrayList<>(); // oldest first
    static int rowsRead = 0;

    static void post(int author, String text) {
        posts.add(new Post(author, text)); // cheap: one row «post»
    }

    static List<String> openFeed(Set<Integer> follows) {
        List<String> found = new ArrayList<>();
        for (Post p : posts) { // go through everyone's posts «query»
            rowsRead++;
            if (follows.contains(p.author())) found.add(p.text());
        }
        return found.subList(found.size() - 2, found.size()); // keep 2, throw the rest away
    }

    public static void main(String[] args) {
        Set<Integer> ben = new HashSet<>();
        for (int i = 0; i < 200; i++) ben.add(i);
        for (int n = 0; n < 10_000; n++) post(n % 200, "post " + n);
        System.out.println("Ben sees " + openFeed(ben) + " | rows read: " + rowsRead);
        openFeed(ben); // nothing new, same work «refresh»
        System.out.println("after a refresh: " + rowsRead);
        for (int i = 0; i < 100; i++) openFeed(ben); // 8 pm: everyone opens the app «rush»
        System.out.println("after the evening rush: " + rowsRead);
    }
}
`,
  go: `
package main

import "fmt"

var posts []int // who wrote each post, oldest first
var rowsRead int

func openFeed(follows int) (newest int) { // follows users 0..follows-1
	for id, author := range posts { // go through everyone's posts «query»
		rowsRead++
		if author < follows {
			newest = id
		}
	}
	return newest
}

func main() {
	for n := 0; n < 10_000; n++ {
		posts = append(posts, n%200) // cheap: one row «post»
	}
	fmt.Println("Ben sees post", openFeed(200), "| rows read:", rowsRead)
	openFeed(200) // nothing new, same work «refresh»
	fmt.Println("after a refresh:", rowsRead)
	for i := 0; i < 100; i++ {
		openFeed(200) // 8 pm: everyone opens the app «rush»
	}
	fmt.Println("after the evening rush:", rowsRead)
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
