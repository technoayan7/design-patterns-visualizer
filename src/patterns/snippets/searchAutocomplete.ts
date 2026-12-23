import type { PatternSnippets } from "../types";

const code = {
  python: `
from collections import Counter, defaultdict

TOP = 3

def build(counts, blocked=()):  # the hourly job: every beginning gets its best words «count»
    table = defaultdict(list)
    for word, _ in counts.most_common():  # best first
        if word in blocked: continue
        for end in range(1, len(word) + 1):
            if len(table[word[:end]]) < TOP: table[word[:end]].append(word)
    return dict(table)

class SuggestService:
    def __init__(self, table): self.table, self.cache = table, {}

    def suggest(self, prefix): «suggest»
        if prefix not in self.cache:  # hot beginnings stay in memory «cache»
            self.cache[prefix] = self.table.get(prefix, [])  # one lookup, no sorting «lookup»
        return self.cache[prefix]

    def swap(self, table):  # a complete new table, all at once «swap»
        self.table, self.cache = table, {}

    def rising(self, word):  # seen very often in the last 10 minutes «trend»
        for end in range(1, len(word) + 1):
            self.cache[word[:end]] = [word, *self.suggest(word[:end])][:TOP]

class Phone:
    def __init__(self): self.typed, self.list = "", []
    def pause(self, now, last_key): return now - last_key >= 0.1  # ask only after 100 ms «wait»
    def show(self, prefix, words):
        if prefix != self.typed: return  # an answer for old text: ignore it «late»
        self.list = words «show»

log = ["netflix"] * 9 + ["news"] * 7 + ["new york"] * 4 + ["netball"] * 2  # what people picked «log»
service, phone = SuggestService(build(Counter(log))), Phone()
phone.typed = "net"
phone.show("net", service.suggest("net"))
phone.show("ne", service.suggest("ne"))  # comes late, changes nothing
print("typed", phone.typed, "->", phone.list, "| ask after 50 ms?", phone.pause(0.05, 0))
service.rising("new comet")
print("ne ->", service.suggest("ne"))
service.swap(build(Counter(log + ["news"] * 5), blocked={"netball"}))
print("next hour: ne ->", service.suggest("ne"), "| net ->", service.suggest("net"))
`,
  go: `
package main

import ("fmt"; "sort"; "time")

const top = 3

func build(counts map[string]int) map[string][]string { // the hourly job: best words for each beginning «count»
	words := []string{}; for w := range counts { words = append(words, w) }
	sort.Slice(words, func(a, b int) bool { return counts[words[a]] > counts[words[b]] })
	table := map[string][]string{}
	for _, w := range words {
		for end := 1; end <= len(w); end++ {
			if len(table[w[:end]]) < top { table[w[:end]] = append(table[w[:end]], w) }
		}
	}
	return table
}
type Service struct{ table, cache map[string][]string }
func (s *Service) Suggest(prefix string) []string { «suggest»
	if hit, ok := s.cache[prefix]; ok { return hit } // hot beginnings stay in memory «cache»
	s.cache[prefix] = s.table[prefix] // one lookup, no sorting «lookup»
	return s.cache[prefix]
}
func (s *Service) Swap(table map[string][]string) { s.table, s.cache = table, map[string][]string{} } // all at once «swap»
func (s *Service) Rising(w string) { // seen very often in the last 10 minutes «trend»
	for end := 1; end <= len(w); end++ {
		words := append([]string{w}, s.Suggest(w[:end])...); s.cache[w[:end]] = words[:min(top, len(words))]
	}
}
type Phone struct { typed string; list []string }
func (p *Phone) Pause(sinceKey time.Duration) bool { return sinceKey >= 100*time.Millisecond } // then ask «wait»
func (p *Phone) Show(prefix string, words []string) {
	if prefix != p.typed { return } // an answer for old text: ignore it «late»
	p.list = words «show»
}
func main() {
	log := map[string]int{"netflix": 9, "news": 7, "new york": 4, "netball": 2} // what people picked «log»
	s, p := &Service{build(log), map[string][]string{}}, &Phone{typed: "net"}
	p.Show("net", s.Suggest("net")); p.Show("ne", s.Suggest("ne")) // the second one comes late
	fmt.Println("typed", p.typed, "->", p.list, "| ask after 50 ms?", p.Pause(50*time.Millisecond))
	s.Rising("new comet"); fmt.Println("ne ->", s.Suggest("ne"))
	log["news"] += 5; s.Swap(build(log)); fmt.Println("next hour: ne ->", s.Suggest("ne"))
}
`,
  redis: `
# Hot beginnings, kept for an hour «cache»
GET suggest:ne
SET suggest:ne '["netflix","news","new york"]' EX 3600

# What rises right now: one sorted set for every 10 minutes «trend»
ZINCRBY rising:14:10 1 "new comet"
EXPIRE rising:14:10 1800
ZREVRANGE rising:14:10 0 9 WITHSCORES

# The new table is complete: point to it «swap»
SET suggest:version 2030-06-01T14
`,
  sql: `
-- One row for each beginning, answers ready to use «lookup»
CREATE TABLE suggestions (
  version text, prefix varchar(20), words text[],
  PRIMARY KEY (version, prefix)
);

SELECT words FROM suggestions
WHERE version = '2030-06-01T14' AND prefix = 'ne';

-- The hourly job: count people, not searches «count»
SELECT word, count(DISTINCT user_id) AS people
FROM searches
WHERE picked_at > now() - interval '7 days'
GROUP BY word
HAVING count(DISTINCT user_id) >= 50;
`,
};

const anti = {
  python: `
from collections import Counter

searches = ["netflix"] * 900 + ["news"] * 700 + ["new york"] * 400 + ["pizza"] * 3000
rows_read = 0


def suggest(prefix):  # LIKE 'ne%', then count and sort «like»
    global rows_read
    rows_read += len(searches)
    return [w for w, _ in Counter(s for s in searches if s.startswith(prefix)).most_common(3)]


answers = {}
for end in range(1, 8):  # a request for every key «each»
    prefix = "netflix"[:end]
    answers[prefix] = suggest(prefix)
print("rows read for one word:", rows_read)
print("orders and logins use the same database, and wait") «shared»

screen = answers["netflix"]
screen = answers["ne"]  # the slow answer comes last «jump»
print("typed netflix, but the list says", screen)
`,
  go: `
package main

import ("fmt"; "sort"; "strings")

var searches = map[string]int{"netflix": 900, "news": 700, "new york": 400, "pizza": 3000}
var rowsRead = 0

func suggest(prefix string) (words []string) { // LIKE 'ne%', then count and sort «like»
	for word, times := range searches {
		rowsRead += times
		if strings.HasPrefix(word, prefix) { words = append(words, word) }
	}
	sort.Slice(words, func(a, b int) bool { return searches[words[a]] > searches[words[b]] })
	return words
}

func main() {
	answers := map[string][]string{}
	for end := 1; end <= 7; end++ { // a request for every key «each»
		answers["netflix"[:end]] = suggest("netflix"[:end])
	}
	fmt.Println("rows read for one word:", rowsRead)
	fmt.Println("orders and logins use the same database, and wait") «shared»

	screen := answers["netflix"]
	screen = answers["ne"] // the slow answer comes last «jump»
	fmt.Println("typed netflix, but the list says", screen)
}
`,
};

export default { code, anti } satisfies PatternSnippets;
