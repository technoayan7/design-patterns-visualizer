import type { PatternSnippets } from "../types";

const code = {
  python: `
from bisect import bisect_left, insort

N = 100_000
users = [f"user{(i * 7919) % N:06d}@mail.com" for i in range(N)]  # in sign-up order

index = sorted((email, row) for row, email in enumerate(users))  # sorted copy + row number «create»

def find(email):
    lo, hi, looks = 0, len(index), 0
    while lo < hi:
        looks += 1
        mid = (lo + hi) // 2  # look in the middle, drop the other half «root»
        if index[mid][0] < email: lo = mid + 1
        else: hi = mid
    row = index[lo][1]  # the index entry holds the row number «leaf»
    return users[row], looks  # open just that row «fetch»

email = users[72_041]
rows_read = sum(1 for _ in users)  # without the index: read them all «scan»
print("scan read", rows_read, "rows, the index needed", find(email)[1], "looks")

start = bisect_left(index, ("user000100", 0))  # sorted, so a range is one walk «range»
print("range:", [e for e, _ in index[start:start + 3]])

print("sorted by email, not by e.upper():", email.upper() in dict(index)) «wrapped»
by_upper = {e.upper(): row for e, row in index}  # index what you search for «fix»
print("after indexing upper(email):", email.upper() in by_upper)

names = {email: "Maya"}  # keep the name in the index, skip the table «cover»
print("covering index says", names[email])

users.append("zoe@mail.com")  # one new user = one table write...
insort(index, ("zoe@mail.com", N))  # ...plus one write for each index «insert»
print("plan:", "index scan" if find("zoe@mail.com")[1] < 100 else "full scan") «explain»
`,
  go: `
package main

import (
	"fmt"
	"slices"
	"strings"
)

type Entry struct { Email string; Row int }

func byEmail(e Entry, email string) int { return strings.Compare(e.Email, email) }

func main() {
	const n = 100_000
	users := make([]string, n) // in sign-up order
	index := make([]Entry, n)
	for i := range users {
		users[i] = fmt.Sprintf("user%06d@mail.com", i*7919%n)
		index[i] = Entry{users[i], i}
	}
	slices.SortFunc(index, func(a, b Entry) int { return strings.Compare(a.Email, b.Email) }) // sorted copy «create»

	email, read := users[72041], 0
	for range users { read++ } // without the index: read every row «scan»
	looks := 0
	at, _ := slices.BinarySearchFunc(index, email, func(e Entry, want string) int {
		looks++ // look in the middle, drop the other half «root»
		return byEmail(e, want)
	})
	row := index[at].Row // the index entry holds the row number «leaf»
	fmt.Println("scan read", read, "rows, index needed", looks, "looks, found", users[row]) «fetch»
	fmt.Println("range:", index[at], index[at+1]) // sorted, so just keep walking «range»

	_, found := slices.BinarySearchFunc(index, strings.ToUpper(email), byEmail)
	fmt.Println("upper(email) in the index?", found) // sorted by email, not by upper(email) «wrapped»
	upper := map[string]int{strings.ToUpper(email): row} // index what you search for «fix»
	fmt.Println("after indexing upper(email): row", upper[strings.ToUpper(email)])
	names := map[string]string{email: "Maya"} // keep the name in the index, skip the table «cover»
	fmt.Println("covering index says", names[email])

	users = append(users, "zoe@mail.com") // one table write, plus one for each index «insert»
	at, _ = slices.BinarySearchFunc(index, "zoe@mail.com", byEmail)
	index = slices.Insert(index, at, Entry{"zoe@mail.com", n})
	fmt.Println("plan: index scan, entries:", len(index)) «explain»
}
`,
  java: `
import java.util.*;

class Main {
    public static void main(String[] args) {
        int n = 100_000;
        List<String> users = new ArrayList<>(); // in sign-up order
        for (int i = 0; i < n; i++) users.add(String.format("user%06d@mail.com", (long) i * 7919 % n));

        TreeMap<String, Integer> index = new TreeMap<>(); // a sorted tree: email -> row number «create»
        for (int row = 0; row < n; row++) index.put(users.get(row), row);

        String email = users.get(72_041);
        int read = 0;
        for (String u : users) read++; // without the index: read every row «scan»
        System.out.println("scan read " + read + " rows");

        int row = index.get(email); // walks down from the root, about 17 looks «root»
        System.out.println("the index says row " + row); «leaf»
        System.out.println("open one row: " + users.get(row)); «fetch»

        var range = index.subMap("user000100", "user000103"); // sorted, so a range is one walk «range»
        System.out.println("range: " + range.keySet());

        String shout = email.toUpperCase(); // the tree is sorted by email, not by upper(email) «wrapped»
        System.out.println("upper(email) in the index? " + index.containsKey(shout));
        Map<String, Integer> upper = Map.of(shout, row); // index what you search for «fix»
        System.out.println("after indexing upper(email): row " + upper.get(shout));

        Map<String, String> names = Map.of(email, "Maya"); // keep the name in the index «cover»
        System.out.println("no table trip: " + names.get(email));

        users.add("zoe@mail.com"); // one table write, plus one for each index «insert»
        index.put("zoe@mail.com", n);
        System.out.println("plan: index scan, entries: " + index.size()); «explain»
    }
}
`,
  sql: `
-- PostgreSQL. Without an index: Seq Scan on users «scan»
EXPLAIN ANALYZE SELECT name FROM users WHERE email = 'maya@mail.com';

-- CONCURRENTLY keeps the table writable while it builds «create»
CREATE INDEX CONCURRENTLY users_email ON users (email);

-- Now the plan says: Index Scan using users_email «fetch»
EXPLAIN ANALYZE SELECT name FROM users WHERE email = 'maya@mail.com';

-- Sorted, so ranges are fast too «range»
SELECT email FROM users WHERE email BETWEEN 'maya' AND 'mo' ORDER BY email;

-- This one can't use users_email... «wrapped»
SELECT name FROM users WHERE lower(email) = 'maya@mail.com';
-- ...so index the same expression «fix»
CREATE INDEX users_email_lower ON users (lower(email));

-- Keep the name inside the index: Index Only Scan «cover»
CREATE INDEX users_email_name ON users (email) INCLUDE (name);

-- Which indexes does nobody use? Each one slows down writes «insert»
SELECT indexrelname, idx_scan FROM pg_stat_user_indexes ORDER BY idx_scan;
`,
};

const anti = {
  python: `
def sign_up(n):  # rows are kept in the order people joined «table»
    return [f"user{(i * 7919) % n:07d}@mail.com" for i in range(n)]


def find(users, email):
    rows_read, hits = 0, []
    for row in users:  # no index: look at every single row «scan»
        rows_read += 1
        if row == email:
            hits.append(row)
    return rows_read


users = sign_up(10_000)
print("one login reads", find(users, users[42]), "rows")

total = sum(find(users, users[i]) for i in range(50))  # 50 people at once «crowd»
print("50 logins read", total, "rows")

users = sign_up(20_000)  # twice the users... «grow»
print("now one login reads", find(users, users[42]), "rows")
`,
  go: `
package main

import "fmt"

func signUp(n int) []string { // rows are kept in the order people joined «table»
	users := make([]string, n)
	for i := range users {
		users[i] = fmt.Sprintf("user%07d@mail.com", i*7919%n)
	}
	return users
}

func find(users []string, email string) (rowsRead int) {
	for _, row := range users { // no index: look at every single row «scan»
		rowsRead++
		_ = row == email
	}
	return rowsRead
}

func main() {
	users := signUp(10_000)
	fmt.Println("one login reads", find(users, users[42]), "rows")
	total := 0
	for i := 0; i < 50; i++ { total += find(users, users[i]) } // 50 people at once «crowd»
	fmt.Println("50 logins read", total, "rows")
	users = signUp(20_000) // twice the users... «grow»
	fmt.Println("now one login reads", find(users, users[42]), "rows")
}
`,
  java: `
import java.util.*;

class Main {
    static List<String> signUp(int n) { // rows are kept in the order people joined «table»
        List<String> users = new ArrayList<>();
        for (int i = 0; i < n; i++) users.add("user" + (long) i * 7919 % n + "@mail.com");
        return users;
    }

    static int find(List<String> users, String email) {
        int rowsRead = 0;
        List<String> hits = new ArrayList<>();
        for (String row : users) { // no index: look at every single row «scan»
            rowsRead++;
            if (row.equals(email)) hits.add(row);
        }
        return rowsRead;
    }

    public static void main(String[] args) {
        List<String> users = signUp(10_000);
        System.out.println("one login reads " + find(users, users.get(42)) + " rows");
        int total = 0;
        for (int i = 0; i < 50; i++) total += find(users, users.get(i)); // 50 people at once «crowd»
        System.out.println("50 logins read " + total + " rows");
        users = signUp(20_000); // twice the users... «grow»
        System.out.println("now one login reads " + find(users, users.get(42)) + " rows");
    }
}
`,
};

export default { code, anti } satisfies PatternSnippets;
