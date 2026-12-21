import type { PatternSnippets } from "../types";

const code = {
  python: `
sessions = {}  # Redis: user -> the chat server that holds their connection
messages = []  # database: one chat, in order
saved_ids = {}  # message id made by the phone -> its number in the chat

class Phone:
    def __init__(self, name):
        self.name, self.last_seen = name, 0

    def connect(self, server):
        sessions[self.name] = server
        server.phones[self.name] = self «connect»
        for number, text in messages[self.last_seen:]:  # what did I miss?
            self.receive(number, text) «sync»

    def receive(self, number, text):
        self.last_seen = number
        print(f"  {self.name} got #{number}: {text}") «deliver»
        print("  sender sees ✓✓") «delivered»

class ChatServer:
    def __init__(self):
        self.phones = {}  # open WebSockets

    def send(self, msg_id, to, text):
        if msg_id in saved_ids:
            return f"✓ already saved as #{saved_ids[msg_id]}" «dedupe»
        messages.append((len(messages) + 1, text))  # save before anything else «save»
        number = saved_ids[msg_id] = len(messages)
        server = sessions.get(to) «lookup»
        if server:
            server.phones[to].receive(number, text) «forward»
        else:
            print(f"  push notification to {to}") «push»
        return f"✓ saved as #{number}" «ack»

chat1, chat2, ben = ChatServer(), ChatServer(), Phone("Ben")
ben.connect(chat2)
print(chat1.send("a1", "Ben", "Hi Ben")) «send»
print(chat1.send("a1", "Ben", "Hi Ben"))  # the reply was lost, so the phone resends
del sessions["Ben"]  # Ben enters a tunnel
print(chat1.send("a2", "Ben", "Lunch?"))
ben.connect(chat1)  # back online, on another server
`,
  java: `
import java.util.*;

class Main {
    static Map<String, ChatServer> sessions = new HashMap<>(); // Redis: who is connected where
    static List<String> messages = new ArrayList<>(); // database: one chat, in order
    static Map<String, Integer> savedIds = new HashMap<>(); // id made by the phone -> number in the chat

    static class Phone {
        int lastSeen = 0;

        void connect(ChatServer server) {
            sessions.put("Ben", server);
            server.phones.put("Ben", this); «connect»
            while (lastSeen < messages.size()) receive(lastSeen + 1); // what did I miss? «sync»
        }

        void receive(int number) {
            lastSeen = number;
            System.out.println("  Ben got #" + number + ": " + messages.get(number - 1)); «deliver»
            System.out.println("  sender sees ✓✓"); «delivered»
        }
    }

    record ChatServer(Map<String, Phone> phones) { // phones = open WebSockets
        String send(String msgId, String to, String text) {
            if (savedIds.containsKey(msgId)) return "✓ already saved as #" + savedIds.get(msgId); «dedupe»
            messages.add(text); // save before anything else «save»
            savedIds.put(msgId, messages.size());
            ChatServer server = sessions.get(to); «lookup»
            if (server != null) server.phones.get(to).receive(messages.size()); «forward»
            else System.out.println("  push notification to " + to); «push»
            return "✓ saved as #" + messages.size(); «ack»
        }
    }

    public static void main(String[] args) {
        ChatServer chat1 = new ChatServer(new HashMap<>()), chat2 = new ChatServer(new HashMap<>());
        Phone ben = new Phone();
        ben.connect(chat2);
        System.out.println(chat1.send("a1", "Ben", "Hi Ben")); «send»
        System.out.println(chat1.send("a1", "Ben", "Hi Ben")); // the reply was lost, so the phone resends
        sessions.remove("Ben"); // Ben enters a tunnel
        System.out.println(chat1.send("a2", "Ben", "Lunch?"));
        ben.connect(chat1); // back online, on another server
    }
}
`,
  go: `
package main

import "fmt"

type Server map[string]*int // open WebSockets: user -> newest message number they have

var sessions = map[string]Server{} // Redis: who is connected where
var messages []string              // database: one chat, in order
var savedIDs = map[string]int{}    // id made by the phone -> number in the chat

func connect(user string, server Server, lastSeen *int) {
	sessions[user], server[user] = server, lastSeen «connect»
	for *lastSeen < len(messages) { // what did I miss?
		receive(user, lastSeen) «sync»
	}
}

func receive(user string, lastSeen *int) {
	*lastSeen++
	fmt.Printf("  %s got #%d: %s\\n", user, *lastSeen, messages[*lastSeen-1]) «deliver»
	fmt.Println("  sender sees ✓✓") «delivered»
}

func send(msgID, to, text string) string {
	if n, ok := savedIDs[msgID]; ok {
		return fmt.Sprint("✓ already saved as #", n) «dedupe»
	}
	messages = append(messages, text) // save before anything else «save»
	savedIDs[msgID] = len(messages)
	if server, ok := sessions[to]; ok { «lookup»
		receive(to, server[to]) «forward»
	} else {
		fmt.Println("  push notification to", to) «push»
	}
	return fmt.Sprint("✓ saved as #", len(messages)) «ack»
}

func main() {
	chat1, chat2, ben := Server{}, Server{}, new(int)
	connect("Ben", chat2, ben)
	fmt.Println(send("a1", "Ben", "Hi Ben")) «send»
	fmt.Println(send("a1", "Ben", "Hi Ben")) // the reply was lost, so the phone resends
	delete(sessions, "Ben")                  // Ben enters a tunnel
	fmt.Println(send("a2", "Ben", "Lunch?"))
	connect("Ben", chat1, ben) // back online, on another server
}
`,
  sql: `
-- One row per message. The key keeps each chat together, in order.
CREATE TABLE messages (
  chat_id    text,
  number     bigint,          -- 1, 2, 3… inside this chat
  message_id text,            -- made by the sender's phone
  body       text,
  PRIMARY KEY (chat_id, number),
  UNIQUE (chat_id, message_id)
);

-- Save. A resend with the same message_id adds nothing. «save»
INSERT INTO messages VALUES ('asha-ben', 7, 'a1', 'Hi Ben')
ON CONFLICT (chat_id, message_id) DO NOTHING;

-- Ben is back: everything after the last message on this phone «sync»
SELECT number, body FROM messages
WHERE chat_id = 'asha-ben' AND number > 6
ORDER BY number;
`,
};

const anti = {
  python: `
inbox = []  # messages waiting in the database
requests = empty = 0

def anything_new():
    global requests, empty
    requests += 1  # one request and one query each time «poll»
    if not inbox:
        empty += 1  # all that work to say "no" «empty»
        return None
    return inbox.pop()

for second in range(0, 61, 5):  # Ben's phone asks every 5 seconds
    message = anything_new()
    if message:
        print(f"{message!r} was sent at 31 s, Ben sees it at {second} s") «late»
    if second == 30:
        inbox.append("Hi Ben")  # sent just after Ben's phone asked
print(f"{empty} of {requests} requests were for nothing")
print("1 million phones:", 1_000_000 // 5, "requests per second") «flood»
`,
  java: `
import java.util.*;

class Main {
    static Deque<String> inbox = new ArrayDeque<>(); // messages waiting in the database
    static int requests = 0, empty = 0;

    static String anythingNew() {
        requests++; // one request and one query each time «poll»
        if (inbox.isEmpty()) empty++; // all that work to say "no" «empty»
        return inbox.poll();
    }

    public static void main(String[] args) {
        for (int second = 0; second <= 60; second += 5) { // Ben's phone asks every 5 seconds
            String message = anythingNew();
            if (message != null) System.out.println(message + ": sent at 31 s, seen at " + second + " s"); «late»
            if (second == 30) inbox.add("Hi Ben"); // sent just after Ben's phone asked
        }
        System.out.println(empty + " of " + requests + " requests were for nothing");
        System.out.println("1 million phones: " + 1_000_000 / 5 + " requests per second"); «flood»
    }
}
`,
  go: `
package main

import "fmt"

var inbox string // message waiting in the database
var requests, empty int

func anythingNew() string {
	requests++ // one request and one query each time «poll»
	if inbox == "" {
		empty++ // all that work to say "no" «empty»
	}
	message := inbox
	inbox = ""
	return message
}

func main() {
	for second := 0; second <= 60; second += 5 { // Ben's phone asks every 5 seconds
		if message := anythingNew(); message != "" {
			fmt.Printf("%s: sent at 31 s, seen at %d s\\n", message, second) «late»
		}
		if second == 30 {
			inbox = "Hi Ben" // sent just after Ben's phone asked
		}
	}
	fmt.Println(empty, "of", requests, "requests were for nothing")
	fmt.Println("1 million phones:", 1_000_000/5, "requests per second") «flood»
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
