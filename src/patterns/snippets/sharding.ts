import type { PatternSnippets } from "../types";

const code = {
  python: `
from bisect import bisect_left

def by_mod(user_id, n):
    return user_id % n  # shard number «route»

def by_ring(user_id, ring):  # ring: sorted list of (point, shard)
    pos = user_id * 57 % 360  # where the user lands on a 0..359 circle
    i = bisect_left([p for p, _ in ring], pos) % len(ring)  # next shard clockwise «ring»
    return ring[i][1]

users = range(1, 13)
shards = 3 «shards»
print("user 7 lives on shard", by_mod(7, shards)) «lookup»

moved = sum(by_mod(u, 3) != by_mod(u, 4) for u in users)  # a 4th shard joins «add»
print("hash % N moved", moved, "of 12 users") «mod»

ring3 = [(0, 0), (120, 1), (240, 2)]
ring4 = ring3 + [(330, 3)]  # shard-3 sits between 240 and 360
moved = sum(by_ring(u, ring3) != by_ring(u, ring4) for u in users)
print("hash ring moved", moved, "of 12 users")

load = [0, 0, 0]
for _ in range(1000):
    load[by_mod(7, 3)] += 1  # everyone opens the celebrity's profile «hot»
print("reads per shard:", load)

cache = {7: "celebrity profile"}  # serve hot keys before touching a shard «hotfix»
print("user 7 from cache:", cache[7])
`,
  java: `
import java.util.*;

class Main {
    static int byMod(int userId, int n) {
        return userId % n; // shard number «route»
    }

    static int byRing(int userId, int[][] ring) { // ring: sorted {point, shard}
        int pos = userId * 57 % 360; // where the user lands on a 0..359 circle
        for (int[] node : ring) if (node[0] >= pos) return node[1]; // next shard clockwise «ring»
        return ring[0][1];
    }

    public static void main(String[] args) {
        int shards = 3; «shards»
        System.out.println("user 7 lives on shard " + byMod(7, shards)); «lookup»

        int moved = 0;
        for (int u = 1; u <= 12; u++) if (byMod(u, 3) != byMod(u, 4)) moved++; // a 4th shard joins «add»
        System.out.println("hash % N moved " + moved + " of 12 users"); «mod»

        int[][] ring3 = {{0, 0}, {120, 1}, {240, 2}};
        int[][] ring4 = {{0, 0}, {120, 1}, {240, 2}, {330, 3}}; // shard-3 sits between 240 and 360
        moved = 0;
        for (int u = 1; u <= 12; u++) if (byRing(u, ring3) != byRing(u, ring4)) moved++;
        System.out.println("hash ring moved " + moved + " of 12 users");

        int[] load = new int[3];
        for (int i = 0; i < 1000; i++) load[byMod(7, 3)]++; // everyone opens the celebrity's profile «hot»
        System.out.println("reads per shard: " + Arrays.toString(load));

        Map<Integer, String> cache = Map.of(7, "celebrity profile"); // serve hot keys before touching a shard «hotfix»
        System.out.println("user 7 from cache: " + cache.get(7));
    }
}
`,
  go: `
package main

import "fmt"

func byMod(userID, n int) int {
	return userID % n // shard number «route»
}

func byRing(userID int, ring [][2]int) int { // ring: sorted {point, shard}
	pos := userID * 57 % 360 // where the user lands on a 0..359 circle
	for _, node := range ring {
		if node[0] >= pos {
			return node[1] // next shard clockwise «ring»
		}
	}
	return ring[0][1]
}

func main() {
	shards := 3 «shards»
	fmt.Println("user 7 lives on shard", byMod(7, shards)) «lookup»
	ring3 := [][2]int{{0, 0}, {120, 1}, {240, 2}}
	ring4 := append(ring3, [2]int{330, 3}) // shard-3 sits between 240 and 360
	modMoved, ringMoved := 0, 0
	for u := 1; u <= 12; u++ {
		if byMod(u, 3) != byMod(u, 4) { // a 4th shard joins «add»
			modMoved++
		}
		if byRing(u, ring3) != byRing(u, ring4) {
			ringMoved++
		}
	}
	fmt.Println("hash % N moved", modMoved, "of 12, hash ring moved", ringMoved) «mod»

	load := make([]int, 3)
	for i := 0; i < 1000; i++ {
		load[byMod(7, 3)]++ // everyone opens the celebrity's profile «hot»
	}
	cache := map[int]string{7: "celebrity profile"} // serve hot keys before touching a shard «hotfix»
	fmt.Println("reads per shard:", load, "| user 7 from cache:", cache[7])
}
`,
  sql: `
-- Citus (a PostgreSQL extension) spreads one table across machines
SELECT citus_add_node('shard-1', 5432); «shards»
SELECT create_distributed_table('users', 'id');  -- shard key = id «route»

-- Has the shard key: the router sends it to exactly one shard «lookup»
SELECT name FROM users WHERE id = 7;

-- No shard key: every shard is asked, then results are merged
SELECT count(*) FROM users WHERE country = 'IN';

-- Out of room? Add a machine and move only some shards onto it «add»
SELECT citus_add_node('shard-4', 5432);
SELECT citus_rebalance_start();
`,
};

const anti = {
  python: `
class Database:
    DISK_TB = 4

    def __init__(self):
        self.rows = 0

    def insert(self, n):
        if self.rows + n > self.DISK_TB * 200_000_000:
            raise IOError("disk full: no more sign-ups") «full»
        self.rows += n «grow»

    def lookup_ms(self):
        return 15 if self.rows < 300_000_000 else 1800  # index no longer fits in RAM «slow»

db = Database()  # every user in one table on one machine «one»
try:
    for month in range(1, 13):
        db.insert(100_000_000)
        print(f"month {month}: {db.rows:,} rows, lookup {db.lookup_ms()} ms")
except IOError as e:
    print(e)
`,
  go: `
package main

import "fmt"

const diskRows = 4 * 200_000_000

type Database struct{ Rows int }

func (db *Database) Insert(n int) error {
	if db.Rows+n > diskRows {
		return fmt.Errorf("disk full: no more sign-ups") «full»
	}
	db.Rows += n «grow»
	return nil
}

func (db *Database) LookupMs() int {
	if db.Rows < 300_000_000 {
		return 15
	}
	return 1800 // index no longer fits in RAM «slow»
}

func main() {
	db := &Database{} // every user in one table on one machine «one»
	for month := 1; month <= 12; month++ {
		if err := db.Insert(100_000_000); err != nil {
			fmt.Println(err)
			return
		}
		fmt.Printf("month %d: %d rows, lookup %d ms\\n", month, db.Rows, db.LookupMs())
	}
}
`,
  java: `
class Database {
    static final long DISK_ROWS = 4L * 200_000_000;
    long rows = 0;

    void insert(long n) {
        if (rows + n > DISK_ROWS) throw new IllegalStateException("disk full: no more sign-ups"); «full»
        rows += n; «grow»
    }

    int lookupMs() {
        return rows < 300_000_000 ? 15 : 1800; // index no longer fits in RAM «slow»
    }
}

class Main {
    public static void main(String[] args) {
        Database db = new Database(); // every user in one table on one machine «one»
        try {
            for (int month = 1; month <= 12; month++) {
                db.insert(100_000_000);
                System.out.printf("month %d: %,d rows, lookup %d ms%n", month, db.rows, db.lookupMs());
            }
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage());
        }
    }
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
