import type { PatternSnippets } from "../types";

const code = {
  python: `
MAX_ROUNDS = 8
NEEDS_OK = {"send_mail"}  # a person must say yes to these

def calendar(day):
    return "busy until 15:00"

def search_trains(day, after):
    if not day.startswith("2027-"):
        raise ValueError("day must look like 2027-01-08")
    return "16:10, seats free"

def send_mail(to, text):
    return f"sent to {to}"

TOOLS = {"calendar": calendar, "search_trains": search_trains, "send_mail": send_mail}

def fake_model(history):  # scripted, no real AI: it answers with a tool to call, or with text
    last = history[-1]
    if last == "busy until 15:00": return "search_trains", {"day": "Friday", "after": "15:00"}
    if last.startswith("error: day"): return "search_trains", {"day": "2027-01-08", "after": "15:00"}
    if last.startswith("16:10"): return "send_mail", {"to": "Ravi", "text": "I take the 16:10 train"}
    if last.startswith("sent"): return "Done: 16:10 train, and Ravi knows."
    return "calendar", {"day": "Friday"}

def agent(goal, approve):
    history, tokens = [goal], 0 «goal»
    for round_no in range(1, MAX_ROUNDS + 1):  # never loop forever «limit»
        tokens += 400 + 100 * len(history)  # it reads everything again each time «cost»
        reply = fake_model(history)  # the model only says what it wants «think»
        if isinstance(reply, str):
            return f"{reply} ({round_no} rounds, {tokens} tokens)"  # no tool asked for: finished «done»
        name, args = reply
        try:
            if name in NEEDS_OK and not approve(name, args): raise PermissionError("the user said no") «permit»
            result = TOOLS[name](**args)  # our code runs the tool, not the model «run»
        except Exception as e:
            result = f"error: {e}"  # tell the model, so it can try another way «error»
        print(f"{round_no}. {name}({', '.join(args.values())}) -> {result}")
        history += [reply, result]  # the result goes back into the conversation «observe»
    return "Stopped at the limit. A person should look at this."

print(agent("Plan my trip to Pune on Friday and mail it to Ravi", approve=lambda name, args: args["to"] == "Ravi"))
`,
  go: `
package main

import "fmt"

type Call struct{ Tool, A, B string } // Tool "" means: no tool, A is the final answer

var tools = map[string]func(a, b string) string{
	"calendar": func(day, _ string) string { return "busy until 15:00" },
	"search_trains": func(day, after string) string {
		if day == "Friday" {
			return "error: day must look like 2027-01-08" // tell the model, so it can fix it «error»
		}
		return "16:10, seats free"
	},
	"send_mail": func(to, text string) string { return "sent to " + to },
}
var script = map[string]Call{ // what our fake model says after each result; no real AI here
	"":                                     {"calendar", "Friday", ""},
	"busy until 15:00":                     {"search_trains", "Friday", "15:00"},
	"error: day must look like 2027-01-08": {"search_trains", "2027-01-08", "15:00"},
	"16:10, seats free":                    {"send_mail", "Ravi", "I take the 16:10 train"},
	"sent to Ravi":                         {"", "Done: 16:10 train, and Ravi knows.", ""},
}

func main() {
	fmt.Println("goal: plan my trip to Pune on Friday and mail it to Ravi") «goal»
	last, tokens := "", 0
	for round := 1; round <= 8; round++ { // never loop forever «limit»
		tokens += 300 + 200*round // it reads everything again each time «cost»
		call := script[last]      // the model only says what it wants «think»
		if call.Tool == "" {
			fmt.Printf("%s (%d rounds, %d tokens)\\n", call.A, round, tokens) // no tool: finished «done»
			return
		}
		if call.Tool == "send_mail" && call.A != "Ravi" { // here a person would be asked «permit»
			last = "error: the user said no"
			continue
		}
		last = tools[call.Tool](call.A, call.B) // our code runs the tool; the result goes back «run»
		fmt.Printf("%d. %s(%s) -> %s\\n", round, call.Tool, call.A, last) «observe»
	}
}
`,
  prompt: `
SYSTEM
You help Meera plan trips. Work in small steps. «think»
Use a tool whenever you need a fact. Never invent times or prices.
If a tool returns an error, read it, fix the input and try again. «error»
If the same tool fails twice, stop and tell Meera what is missing. «limit»
When the job is done, answer in two sentences without calling a tool. «done»

TOOL calendar(day)
Meera's appointments on one day. day: YYYY-MM-DD.

TOOL search_trains(day, after)
Trains to a city, with free seats. after: HH:MM. Reads only, books nothing.

TOOL send_mail(to, text)  [the app asks Meera first] «permit»
Sends a mail in Meera's name. It can't be taken back.

USER
Plan my trip to Pune on Friday 8 January and mail it to Ravi. «goal»

ASSISTANT
-> calls calendar(day="2027-01-08")

TOOL calendar  (the app ran it and added the result) «observe»
busy until 15:00

ASSISTANT
-> calls search_trains(day="2027-01-08", after="15:00")
`,
};

const anti = {
  python: `
trains_on_friday = ["16:10"]  # the real timetable, which nobody asks

def fake_model(question):  # scripted: one answer, straight from memory
    train = "15:10"  # there was such a train in its training data «guess»
    return f"Take the {train} train. I have also mailed Ravi.", train «claim»

question = "Plan my trip to Pune on Friday and mail it to Ravi"
answer, train = fake_model(question)  # one question, one answer, no tools «ask»
mails_sent = []  # nothing in this program can send a mail
print("model:", answer)
print("mails really sent:", len(mails_sent)) «check»
print("15:10 runs on Friday:", train in trains_on_friday) «station»
`,
  go: `
package main

import (
	"fmt"
	"slices"
)

// scripted: one answer, straight from memory
func fakeModel(question string) (answer, train string) {
	train = "15:10" // there was such a train in its training data «guess»
	return "Take the " + train + " train. I have also mailed Ravi.", train «claim»
}

func main() {
	trainsOnFriday := []string{"16:10"} // the real timetable, which nobody asks
	mailsSent := []string{}             // nothing in this program can send a mail
	answer, train := fakeModel("Plan my trip to Pune on Friday and mail it to Ravi") «ask»
	fmt.Println("model:", answer)
	fmt.Println("mails really sent:", len(mailsSent)) «check»
	fmt.Println("15:10 runs on Friday:", slices.Contains(trainsOnFriday, train)) «station»
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
