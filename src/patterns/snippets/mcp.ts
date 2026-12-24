import type { PatternSnippets } from "../types";

const code = {
  python: `
import json

MCP = "io.modelcontextprotocol/"
SPEC = "2026-07-28"  # MCP versions are dates, and every message says which one it speaks

class Server:  # a small program in front of one system
    def __init__(self, tools, files):
        self.tools, self.files = tools, files

    def handle(self, line):  # JSON-RPC 2.0: one message in, one out (real replies have a few more fields)
        msg = json.loads(line)
        method, p = msg["method"], msg["params"]
        if method == "server/discover": result = {"supportedVersions": [SPEC], "capabilities": {"tools": {}, "resources": {}}} «discover»
        if method == "tools/list": result = {"tools": [{"name": n, "description": f.__doc__, "inputSchema": {"type": "object"}} for n, f in self.tools.items()]} «list»
        if method == "tools/call":
            ok, text = self.tools[p["name"]](**p["arguments"])
            result = {"content": [{"type": "text", "text": text}], "isError": not ok}  # words for the model «result»
        if method == "resources/read": result = {"contents": [{"uri": p["uri"], "text": self.files[p["uri"]]}]} «resource»
        return json.dumps({"jsonrpc": "2.0", "id": msg["id"], "result": {"resultType": "complete", **result}})

class Client:  # lives inside the AI app, one for each server
    def __init__(self, server):
        self.server, self.id = server, 0

    def ask(self, method, **params):
        self.id += 1  # every message stands alone, so any copy of the server can answer it «again»
        params["_meta"] = {MCP + "protocolVersion": SPEC, MCP + "clientCapabilities": {}}
        return json.loads(self.server.handle(json.dumps({"jsonrpc": "2.0", "id": self.id, "method": method, "params": params})))["result"]

def create_event(title, time):
    """Add an event to the calendar"""
    return (True, f"{title} booked at {time}") if ":" in time else (False, "time must look like 15:00") «error»

clients = {"calendar": Client(Server({"create_event": create_event}, {})), "files": Client(Server({}, {"file:///notes.md": "Agenda: login bug"}))} «connect»
print("calendar speaks", clients["calendar"].ask("server/discover")["supportedVersions"])
menu = [t for name in clients if name in {"calendar", "files"} for t in clients[name].ask("tools/list")["tools"]]  # only servers you trust «trust»
for time in ("3 pm", "15:00"):  # a real model picks the tool and fills in the values; here it's scripted
    call = {"name": menu[0]["name"], "arguments": {"title": "Review", "time": time}} «choose»
    print("ask the user: allow", call, "?")  # before anything really happens «approve»
    print("->", clients["calendar"].ask("tools/call", **call)["content"][0]["text"]) «call»
print("notes:", clients["files"].ask("resources/read", uri="file:///notes.md")["contents"][0]["text"])
print("10 apps, 20 tools:", 10 * 20, "connectors without MCP,", 10 + 20, "parts with it") «count»
`,
  go: `
package main

import (
	"encoding/json"
	"fmt"
)

type M = map[string]any // a JSON object

const spec = "2026-07-28" // MCP versions are dates, and every message says which one it speaks

const hint = "time must look like 15:00" // the model reads this and tries again «error»

func calendar(line []byte) []byte { // a server: one JSON-RPC 2.0 message in, one out
	msg := M{}
	json.Unmarshal(line, &msg)
	args, _ := msg["params"].(M)["arguments"].(M)
	time, _ := args["time"].(string)
	bad := len(time) != len("15:00")
	text := map[bool]string{false: "booked at " + time, true: hint}[bad]
	result := map[any]M{
		"server/discover": {"supportedVersions": []string{spec}, "capabilities": M{"tools": M{}, "resources": M{}}}, «discover»
		"tools/list":      {"tools": []M{{"name": "create_event", "description": "Add an event", "inputSchema": M{"type": "object"}}}}, «list»
		"tools/call":      {"content": []M{{"type": "text", "text": text}}, "isError": bad}, «result»
		"resources/read":  {"contents": []M{{"uri": "calendar://hours", "text": "Opening hours: 9 to 18"}}}, «resource»
	}[msg["method"]]
	result["resultType"] = "complete"
	out, _ := json.Marshal(M{"jsonrpc": "2.0", "id": msg["id"], "result": result})
	return out
}
func ask(id int, method string, params M) { // every message stands alone, so any copy can answer it «again»
	params["_meta"] = M{"io.modelcontextprotocol/protocolVersion": spec, "io.modelcontextprotocol/clientCapabilities": M{}}
	line, _ := json.Marshal(M{"jsonrpc": "2.0", "id": id, "method": method, "params": params})
	fmt.Println(string(calendar(line))) // the app has one client per server; this is the calendar's «connect»
}
func main() {
	ask(1, "server/discover", M{})
	ask(2, "tools/list", M{})                        // read the list only from servers you trust «trust»
	for i, time := range []string{"3 pm", "15:00"} { // a real model picks tool and values; here it's scripted «choose»
		fmt.Println("ask the user: allow create_event at", time, "?") // before anything really happens «approve»
		ask(3+i, "tools/call", M{"name": "create_event", "arguments": M{"title": "Review", "time": time}}) «call»
	}
	ask(5, "resources/read", M{"uri": "calendar://hours"})
	fmt.Println("10 apps, 20 tools:", 10*20, "connectors without MCP,", 10+20, "parts with it") «count»
}
`,
  shell: `
# A remote server: every message is its own POST, and nothing has to be set up before it «connect»
$ URL=https://calendar.example.com/mcp
$ H=(-H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json"
     -H "Accept: application/json, text/event-stream"
     -H "MCP-Protocol-Version: 2026-07-28")
$ META='"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28",
  "io.modelcontextprotocol/clientInfo":{"name":"my-chat-app","version":"1.0.0"},
  "io.modelcontextprotocol/clientCapabilities":{}}'

# Which tools do you have? «list»
$ curl $URL "\${H[@]}" -H "Mcp-Method: tools/list" -d '{
  "jsonrpc":"2.0", "id":1, "method":"tools/list", "params":{'"$META"'}}'
{"jsonrpc":"2.0", "id":1, "result":{
  "resultType":"complete",
  "tools":[{
    "name":"create_event",
    "description":"Add an event to the calendar",
    "inputSchema":{"type":"object",
      "properties":{"title":{"type":"string"}, "time":{"type":"string"}},
      "required":["title","time"]}}],
  "ttlMs":300000, "cacheScope":"private"}}

# Run one, after the user said yes «call»
$ curl $URL "\${H[@]}" -H "Mcp-Method: tools/call" -H "Mcp-Name: create_event" -d '{
  "jsonrpc":"2.0", "id":2, "method":"tools/call", "params":{
    "name":"create_event", "arguments":{"title":"Review","time":"15:00"}, '"$META"'}}'
{"jsonrpc":"2.0", "id":2, "result":{ «result»
  "resultType":"complete",
  "content":[{"type":"text", "text":"Review booked at 15:00"}],
  "isError":false}}

# A local server: the app starts it as a program and writes one message per line to it «resource»
$ echo '{"jsonrpc":"2.0","id":3,"method":"resources/read","params":{"uri":"file:///notes.md",'$(echo $META)'}}' \\
    | ./files-server
{"jsonrpc":"2.0","id":3,"result":{"resultType":"complete","contents":[{"uri":"file:///notes.md","mimeType":"text/markdown","text":"Agenda: login bug"}],"ttlMs":0,"cacheScope":"private"}}
`,
};

const anti = {
  python: `
calendar = {"version": 1}

def chat_app_calendar(title, time):  # written by hand, for one app and one tool «first»
    if calendar["version"] == 1:
        return f"POST /events title={title} at={time}"
    raise RuntimeError("400 unknown field: at")

def chat_app_bugs(text):  # other names, other login, other errors «shapes»
    return f"<issue><summary>{text}</summary></issue>"

def editor_calendar(title, time):  # the editor needs the same thing, so it is written again «again»
    return chat_app_calendar(title, time)

connectors = [chat_app_calendar, editor_calendar]
print(chat_app_calendar("Review", "15:00"))
print(chat_app_bugs("login is slow"))
calendar["version"] = 2  # the calendar renames a field: at -> start «breaks»
broken = 0
for connector in connectors:
    try:
        connector("Review", "15:00")
    except RuntimeError as e:
        broken += 1
        print(connector.__name__, "->", e)
print(broken, "connectors to repair, by two teams")
for apps, tools in ((2, 3), (10, 20)):
    print(apps, "apps x", tools, "tools =", apps * tools, "connectors") «multiply»
`,
  go: `
package main

import "fmt"

var calendarVersion = 1

func chatAppCalendar(title, time string) string { // written by hand, for one app and one tool «first»
	if calendarVersion == 1 {
		return "POST /events title=" + title + " at=" + time
	}
	return "400 unknown field: at"
}

func chatAppBugs(text string) string { return "<issue><summary>" + text + "</summary></issue>" } // another shape «shapes»

func editorCalendar(title, time string) string { return chatAppCalendar(title, time) } // the editor needs it too «again»

func main() {
	fmt.Println(chatAppCalendar("Review", "15:00"))
	fmt.Println(chatAppBugs("login is slow"))
	calendarVersion = 2 // the calendar renames a field: at -> start «breaks»
	fmt.Println("chat app:", chatAppCalendar("Review", "15:00"))
	fmt.Println("editor:  ", editorCalendar("Review", "15:00"))
	for _, n := range [][2]int{{2, 3}, {10, 20}} {
		fmt.Println(n[0], "apps x", n[1], "tools =", n[0]*n[1], "connectors") «multiply»
	}
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
