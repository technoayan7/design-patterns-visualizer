import type { PatternSnippets } from "../types";

const code = {
  python: `
from collections import deque

settings = {"maya": {"channels": ["push", "sms"], "phones": ["old", "new"], "quiet": (22, 8)}}
queues = {name: deque() for name in ("push", "email", "sms", "ads")}
seen_events, sent, dead = set(), set(), []
sms_company_1_up = False

def notify(event_id, user, text, hour, urgent=False): «event»
    if event_id in seen_events:
        return "seen before, skipped"
    seen_events.add(event_id)
    prefs = settings[user]  # which channels, and when? «prefs»
    start, end = prefs["quiet"]
    if not urgent and (hour >= start or hour < end): «quiet»
        return f"saved for {end}:00"  # a real system stores it and wakes up then
    for channel in prefs["channels"]:
        queues[channel].append((event_id, user, text))  # one queue per channel «queue»
    return "queued for " + ", ".join(prefs["channels"])

def call_company(channel, user, attempt):
    if channel == "push" and "old" in settings[user]["phones"]:
        settings[user]["phones"].remove("old")  # the app is gone from that phone «feedback»
    return channel != "sms" or sms_company_1_up or attempt >= 3  # company 2 takes over «failover»

def run_sender(channel):
    while queues[channel]:
        event_id, user, text = queues[channel].popleft()
        if (event_id, user, channel) in sent: continue  # a queue may deliver twice «send»
        for attempt in range(5):
            if call_company(channel, user, attempt): break
            print(f"  {channel} failed, wait {2 ** attempt} s")  # 1, 2, 4... «retry»
        else: dead.append((event_id, channel))
        sent.add((event_id, user, channel))

print("10M a day =", round(10_000_000 / 86_400), "per second") «size»
print(notify("e-501", "maya", "Parcel on its way", hour=14), "|", notify("e-501", "maya", "again", hour=14))
print(notify("e-502", "maya", "Rate us!", hour=23), "|", notify("e-503", "maya", "Code 4921", hour=23, urgent=True))
queues["ads"].extend((f"ad-{i}", "maya", "SALE") for i in range(1000))
for channel in ("push", "sms"): run_sender(channel)  # ads only when these are empty «priority»
print("sent:", sorted(sent), "| ads waiting:", len(queues["ads"]))
`,
  go: `
package main

import "fmt"

type Job struct{ Event, User, Text string }

var channels = map[string][]string{"maya": {"push", "sms"}}
var phones = map[string]bool{"old": true, "new": true}
var queues = map[string][]Job{}
var seen, sent = map[string]bool{}, map[string]bool{}

func notify(event, user, text string, hour int, urgent bool) string { «event»
	if seen[event] { return "seen before, skipped" }
	seen[event] = true
	if !urgent && (hour >= 22 || hour < 8) { return "saved for 08:00" } «quiet»
	for _, channel := range channels[user] { // only what the user wants «prefs»
		queues[channel] = append(queues[channel], Job{event, user, text}) // one queue per channel «queue»
	}
	return fmt.Sprint("queued for ", channels[user])
}

func callCompany(channel string, attempt int) bool {
	if channel == "push" { delete(phones, "old") } // the app is gone from that phone «feedback»
	return channel != "sms" || attempt >= 3 // company 1 is down, company 2 takes over «failover»
}

func runSender(channel string) {
	for _, job := range queues[channel] {
		key := job.Event + "/" + job.User + "/" + channel
		if sent[key] { continue } // a queue may deliver twice «send»
		for attempt := 0; attempt < 5 && !sent[key]; attempt++ {
			sent[key] = callCompany(channel, attempt)
			if !sent[key] { fmt.Println("  failed, wait", 1<<attempt, "s") } // 1, 2, 4... «retry»
		}
	}
	queues[channel] = nil
}

func main() {
	fmt.Printf("10M a day = %.0f per second\\n", 10_000_000/86_400.0) «size»
	fmt.Println(notify("e-501", "maya", "Parcel on its way", 14, false), "|", notify("e-501", "maya", "again", 14, false))
	fmt.Println(notify("e-502", "maya", "Rate us!", 23, false), "|", notify("e-503", "maya", "Code 4921", 23, true))
	for range 1000 { queues["ads"] = append(queues["ads"], Job{"ad", "maya", "SALE"}) }
	for _, channel := range []string{"push", "sms"} { runSender(channel) } // ads come last «priority»
	fmt.Println("sent:", len(sent), "| ads waiting:", len(queues["ads"]), "| phones:", len(phones))
}
`,
  sql: `
-- What each user wants «prefs»
CREATE TABLE settings (
  user_id BIGINT, message_type TEXT, channel TEXT, allowed BOOLEAN NOT NULL,
  PRIMARY KEY (user_id, message_type, channel)
);

-- One row per event, user and channel: a repeat can't get in «send»
CREATE TABLE deliveries (
  event_id TEXT, user_id BIGINT, channel TEXT,
  state TEXT NOT NULL DEFAULT 'queued', -- queued, sent, delivered, failed
  send_after TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id, channel)
);

INSERT INTO deliveries (event_id, user_id, channel) VALUES ('e-501', 7, 'sms')
ON CONFLICT DO NOTHING; -- 0 rows added means: already on its way

-- Quiet hours: send it at 08:00 in the user's own time zone «quiet»
UPDATE deliveries SET send_after = (DATE '2030-06-02' + TIME '08:00') AT TIME ZONE 'Asia/Kolkata'
WHERE event_id = 'e-501' AND user_id = 7;

-- Apple says the app is gone from this phone «feedback»
DELETE FROM device_tokens WHERE token = 'old-phone-token';
`,
};

const anti = {
  python: `
inbox = []
sms_company_up = False


def send(channel, text):
    if channel == "sms" and not sms_company_up:
        raise TimeoutError("SMS company: no answer for 30 s") «hang»
    inbox.append((channel, text))


def update_parcel(parcel):
    send("email", f"parcel {parcel} is on its way")  # one after the other, and wait «direct»
    send("sms", f"parcel {parcel} is on its way")
    send("push", f"parcel {parcel} is on its way")
    print("parcel", parcel, "updated")


try:
    update_parcel(91)
except TimeoutError as e:
    print("parcel update failed:", e)

sms_company_up = True
update_parcel(91)  # all over again, so the email goes out twice «again»
send("sms", "SALE!!! (it's 03:00)")  # another team, no settings, no clock «spam»
for message in inbox:
    print("Maya got", message)
`,
  go: `
package main

import (
	"errors"
	"fmt"
)

var inbox []string
var smsUp = false

func send(channel, text string) error {
	if channel == "sms" && !smsUp {
		return errors.New("SMS company: no answer for 30 s") «hang»
	}
	inbox = append(inbox, channel+": "+text)
	return nil
}

func updateParcel() error {
	for _, channel := range []string{"email", "sms", "push"} { // one after the other, and wait «direct»
		if err := send(channel, "parcel 91 is on its way"); err != nil { return err }
	}
	return nil
}

func main() {
	fmt.Println("parcel update:", updateParcel())
	smsUp = true
	updateParcel() // all over again, so the email goes out twice «again»
	send("sms", "SALE!!! (it's 03:00)") // another team, no settings, no clock «spam»
	for _, message := range inbox { fmt.Println("Maya got", message) }
}
`,
};

export default { code, anti } satisfies PatternSnippets;
