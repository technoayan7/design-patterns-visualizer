import type { PatternSnippets } from "../types";

const code = {
  python: `
class Cluster:
    def __init__(self):
        self.leader = {"ayan": "Ayan"}
        self.replicas = [dict(self.leader), dict(self.leader)] «setup»
        self.wrote_at = {}  # user -> time of their last write

    def write(self, user, name, now):
        self.leader[user] = name «write»
        self.wrote_at[user] = now  # answer now, replicas copy it later «async»

    def replicate(self):
        for r in self.replicas:
            r.update(self.leader) «replicate»

    def read(self, user, viewer, now):
        if viewer == user and now - self.wrote_at.get(user, -99) < 5:
            return self.leader[user] + " (leader)" «ryow»
        return self.replicas[now % len(self.replicas)][user] + " (replica)" «read»

    def failover(self):
        new_leader = self.replicas.pop(0)  # the old leader is gone «fail»
        self.leader = new_leader  # writes it never copied are lost «promote»

db = Cluster()
db.write("ayan", "Ayan Ahmad", now=10)
print("ayan sees:  ", db.read("ayan", "ayan", now=11))
print("friend sees:", db.read("ayan", "riya", now=11)) «lag»
db.replicate()
db.write("ayan", "Ayan K.", now=20)
db.failover()
print("new leader has:", db.leader["ayan"])
`,
  java: `
import java.util.*;

class Cluster {
    Map<String, String> leader = new HashMap<>(Map.of("ayan", "Ayan"));
    List<Map<String, String>> replicas = new ArrayList<>(List.of(new HashMap<>(leader), new HashMap<>(leader))); «setup»
    Map<String, Integer> wroteAt = new HashMap<>(); // user -> time of their last write

    void write(String user, String name, int now) {
        leader.put(user, name); «write»
        wroteAt.put(user, now); // answer now, replicas copy it later «async»
    }

    void replicate() {
        for (Map<String, String> r : replicas) r.putAll(leader); «replicate»
    }

    String read(String user, String viewer, int now) {
        if (viewer.equals(user) && now - wroteAt.getOrDefault(user, -99) < 5)
            return leader.get(user) + " (leader)"; «ryow»
        return replicas.get(now % replicas.size()).get(user) + " (replica)"; «read»
    }

    void failover() {
        Map<String, String> next = replicas.remove(0); // the old leader is gone «fail»
        leader = next; // writes it never copied are lost «promote»
    }
}

class Main {
    public static void main(String[] args) {
        Cluster db = new Cluster();
        db.write("ayan", "Ayan Ahmad", 10);
        System.out.println("ayan sees:   " + db.read("ayan", "ayan", 11));
        System.out.println("friend sees: " + db.read("ayan", "riya", 11)); «lag»
        db.replicate();
        db.write("ayan", "Ayan K.", 20);
        db.failover();
        System.out.println("new leader has: " + db.leader.get("ayan"));
    }
}
`,
  go: `
package main

import (
	"fmt"
	"maps"
)

type Cluster struct {
	Leader   map[string]string
	Replicas []map[string]string
	WroteAt  map[string]int // user -> time of their last write
}

func (c *Cluster) Write(user, name string, now int) {
	c.Leader[user] = name «write»
	c.WroteAt[user] = now // answer now, replicas copy it later «async»
}

func (c *Cluster) Replicate() {
	for _, r := range c.Replicas {
		maps.Copy(r, c.Leader) «replicate»
	}
}

func (c *Cluster) Read(user, viewer string, now int) string {
	if t, ok := c.WroteAt[user]; ok && viewer == user && now-t < 5 {
		return c.Leader[user] + " (leader)" «ryow»
	}
	return c.Replicas[now%len(c.Replicas)][user] + " (replica)" «read»
}

func (c *Cluster) Failover() {
	next := c.Replicas[0]                       // the old leader is gone «fail»
	c.Leader, c.Replicas = next, c.Replicas[1:] // writes it never copied are lost «promote»
}

func main() {
	db := &Cluster{Leader: map[string]string{"ayan": "Ayan"}, Replicas: []map[string]string{{"ayan": "Ayan"}, {"ayan": "Ayan"}}, WroteAt: map[string]int{}} «setup»
	db.Write("ayan", "Ayan Ahmad", 10)
	fmt.Println("ayan sees:  ", db.Read("ayan", "ayan", 11))
	fmt.Println("friend sees:", db.Read("ayan", "riya", 11)) «lag»
	db.Replicate()
	db.Write("ayan", "Ayan K.", 20)
	db.Failover()
	fmt.Println("new leader has:", db.Leader["ayan"])
}
`,
  sql: `
-- On the LEADER: every write goes here «write»
UPDATE users SET name = 'Ayan Ahmad' WHERE id = 42;

-- On a REPLICA: reads are spread across the replicas «read»
SELECT name FROM users WHERE id = 42;

-- On the LEADER: which replicas are streaming, and how far behind? «replicate»
SELECT client_addr, state, replay_lag FROM pg_stat_replication;

-- On a REPLICA: how stale is my copy right now? «lag»
SELECT now() - pg_last_xact_replay_timestamp() AS lag;

-- On a REPLICA, when the leader is dead: become the new leader «promote»
SELECT pg_promote();
`,
};

const anti = {
  python: `
class Database:
    def __init__(self):
        self.cpu = 0
        self.alive = True

    def query(self, sql):
        if not self.alive:
            raise ConnectionError("database down: every page fails") «down»
        self.cpu += 25  # reads and writes share one CPU «all»
        if self.cpu >= 100:
            self.alive = False  # overloaded, and there is no spare «slow»
        return f"{sql} -> CPU {self.cpu}%"

db = Database()  # one machine for every read and write «one»
for sql in ["SELECT feed", "UPDATE name", "SELECT search", "SELECT profile", "SELECT feed"]:
    try:
        print(db.query(sql))
    except ConnectionError as e:
        print(e)
`,
  java: `
class Database {
    int cpu = 0;
    boolean alive = true;

    String query(String sql) {
        if (!alive) throw new IllegalStateException("database down: every page fails"); «down»
        cpu += 25; // reads and writes share one CPU «all»
        if (cpu >= 100) alive = false; // overloaded, and there is no spare «slow»
        return sql + " -> CPU " + cpu + "%";
    }
}

class Main {
    public static void main(String[] args) {
        Database db = new Database(); // one machine for every read and write «one»
        for (String sql : new String[] {"SELECT feed", "UPDATE name", "SELECT search", "SELECT profile", "SELECT feed"}) {
            try {
                System.out.println(db.query(sql));
            } catch (IllegalStateException e) {
                System.out.println(e.getMessage());
            }
        }
    }
}
`,
  go: `
package main

import (
	"errors"
	"fmt"
)

type Database struct {
	CPU   int
	Alive bool
}

func (db *Database) Query(sql string) (string, error) {
	if !db.Alive {
		return "", errors.New("database down: every page fails") «down»
	}
	db.CPU += 25 // reads and writes share one CPU «all»
	if db.CPU >= 100 {
		db.Alive = false // overloaded, and there is no spare «slow»
	}
	return fmt.Sprintf("%s -> CPU %d%%", sql, db.CPU), nil
}

func main() {
	db := &Database{Alive: true} // one machine for every read and write «one»
	for _, sql := range []string{"SELECT feed", "UPDATE name", "SELECT search", "SELECT profile", "SELECT feed"} {
		out, err := db.Query(sql)
		fmt.Println(out, err)
	}
}
`,
  sql: `
-- Every query in the app points at the same machine «one»
UPDATE users SET name = 'Ayan Ahmad' WHERE id = 42;
SELECT * FROM posts ORDER BY created_at DESC LIMIT 50; «all»
SELECT * FROM posts WHERE body ILIKE '%concert%';
-- Under load, the slow ones pile up behind each other «slow»
SELECT pid, state, now() - query_start AS running_for FROM pg_stat_activity;
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
