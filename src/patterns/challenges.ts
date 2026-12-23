import type { PatternId } from "./catalog";

/** A bad day for a system: something breaks, and you say what happens next. */
export interface Challenge {
  /** The box it happens to. */
  at: string;
  event: string;
  /** What happens in a good design. The first answer is right; they are shuffled on screen. */
  answers: readonly [string, string, string];
  why: string;
  /** Lines a drawing needs to get through this. */
  needs: ReadonlyArray<readonly [string, string]>;
  /** What the drawing does with those lines, and what happens without them. */
  safe: string;
  broken: string;
}

export const CHALLENGES: Partial<Record<PatternId, readonly Challenge[]>> = {
  urlShortener: [
    {
      at: "api",
      event: "A celebrity shares your link. 50,000 people click it every second.",
      answers: ["The cache answers almost all of them. The database hardly notices.", "The database looks up the same link 50,000 times a second.", "The counter runs out of ids."],
      why: "The cache keeps popular links in memory. It's like a shop that keeps its bestseller next to the till.",
      needs: [["api", "redis"]],
      safe: "Your service asks the cache first, so the database stays calm.",
      broken: "Your service has no cache to ask. Every click goes to the database, and it falls over.",
    },
    {
      at: "ids",
      event: "The counter that hands out ids crashes.",
      answers: ["Nobody notices for a while. Each server still has a block of ids to use.", "Old links stop opening.", "Two links get the same short code."],
      why: "A server takes 1,000 ids at once, like a roll of tickets. And opening an old link never needs a new id.",
      needs: [["api", "ids"]],
      safe: "Your service takes its ids from the counter, one block at a time.",
      broken: "Nothing in your drawing hands out ids to the service. Two servers could make the same short code.",
    },
    {
      at: "stats",
      event: "The click counter crashes for ten minutes.",
      answers: ["The clicks wait in the queue. They are counted when it's back.", "Links stop opening until it's back.", "Ten minutes of clicks are lost."],
      why: "A queue is like a letterbox. Letters wait inside until somebody reads them.",
      needs: [["api", "queue"], ["queue", "stats"]],
      safe: "Your service drops each click into the queue and moves on.",
      broken: "There is no queue between your service and the click counter, so these clicks are gone.",
    },
  ],
  newsFeed: [
    {
      at: "fanout",
      event: "A worker dies halfway. Only some followers have Asha's post.",
      answers: ["Another worker gets the same job and does it again. Adding a post twice changes nothing.", "The other followers never see the post.", "Asha has to post it again."],
      why: "The queue keeps a job until a worker says it's done. It's like a note on the fridge that stays until someone crosses it out.",
      needs: [["api", "queue"], ["queue", "fanout"]],
      safe: "The job is still in your queue, so another worker picks it up.",
      broken: "Without a queue between your service and the worker, the job dies with the worker.",
    },
    {
      at: "author",
      event: "Someone with 10 million followers posts a photo.",
      answers: ["Don't copy it. Followers get it from the posts database when they open the app.", "Copy it into 10 million lists right away, as for everyone else.", "Show it only to the first 1,000 followers."],
      why: "You don't post a letter to every home in the city. You put one poster in the square, and people see it when they walk by.",
      needs: [["api", "posts"]],
      safe: "Your service can read the posts database, so it can add famous people's posts at the last moment.",
      broken: "Your service can't read the posts database, so it can only show what was copied before.",
    },
    {
      at: "feeds",
      event: "All the ready-made feeds in Redis are wiped.",
      answers: ["The next visit is slow, while the feed is built again. After that, all is normal.", "All posts are gone.", "Everyone has to follow their friends again."],
      why: "The feeds are only copies. If you lose a photocopy, you still have the book.",
      needs: [["api", "posts"], ["fanout", "graph"]],
      safe: "Your posts and follows are saved in databases, so every feed can be built again.",
      broken: "To build a feed again, you need the saved posts and who follows whom. Your drawing can't get to both.",
    },
  ],
  chatSystem: [
    {
      at: "ben",
      event: "Ben rides into a tunnel just as Asha sends “Hi”.",
      answers: ["The message is saved. Ben gets a notification, and then the message.", "The message is lost, and Asha has to send it again.", "Asha's app freezes until Ben is out of the tunnel."],
      why: "It's like a parcel when you're not at home. It's kept safe, and you find a note at the door.",
      needs: [["ws1", "db"], ["ws1", "push"], ["push", "ben"]],
      safe: "Your chat server saves the message, and asks the push service to tell Ben.",
      broken: "Your design must save the message and also send Ben a notification. One of those lines is missing.",
    },
    {
      at: "ws2",
      event: "Ben's chat server crashes. 50,000 phones were connected to it.",
      answers: ["The phones connect to another server and ask: “What did I miss?”", "All messages on that server are gone.", "Chat stops for everyone in the world."],
      why: "Every message is saved before anyone tries to deliver it. A chat server is like a postman: if one is ill, another takes the round.",
      needs: [["ws1", "db"]],
      safe: "The messages are in your database, so any server can send what's missing.",
      broken: "Your chat server never saves messages. What was on its way is gone.",
    },
    {
      at: "asha",
      event: "The answer “saved” gets lost. Asha's phone sends the same message again.",
      answers: ["The server sees the same message id, and keeps only one.", "Ben sees the message twice.", "The server thinks Asha is a robot."],
      why: "The phone puts its own number on every message. If you hand in the same numbered ticket twice, it still counts once.",
      needs: [["asha", "ws1"], ["ws1", "db"]],
      safe: "Your server looks in the database and finds that number, so it doesn't save it twice.",
      broken: "Your server has no saved messages to look at, so it can't know this one is a repeat.",
    },
  ],
  rideSharing: [
    {
      at: "match",
      event: "Two riders ask at the same moment. Ravi is the nearest driver for both.",
      answers: ["The first one gets Ravi. The other one gets the next driver.", "Ravi gets both rides.", "Both riders get an error."],
      why: "“Take Ravi if he is free” is one single step. It's like one key for one room: only one person can hold it.",
      needs: [["match", "geo"]],
      safe: "Matching reserves drivers in the driver map, and the map gives Ravi to only one rider.",
      broken: "Matching has no line to the driver map, so there is no place to reserve Ravi.",
    },
    {
      at: "ravi",
      event: "Ravi drives into a car park, and the phone loses signal.",
      answers: ["After 30 seconds without news, Ravi leaves the map. Riders get another driver.", "Riders are still sent to Ravi's last place.", "The map stops for all drivers."],
      why: "A place on the map is like fresh milk. If nobody brings a new one, the old one is thrown away.",
      needs: [["ravi", "loc"], ["loc", "geo"], ["match", "meena"]],
      safe: "The driver map only keeps fresh places, and Matching can ask Meena.",
      broken: "Drivers must keep reporting to the map, and Matching needs a second driver to ask. Your drawing misses a line for that.",
    },
    {
      at: "geo",
      event: "The driver map restarts, and it's empty.",
      answers: ["Drivers report again within seconds, so the map fills up by itself.", "All of today's trips are lost.", "Every driver has to sign up again."],
      why: "The map only knows where cars are right now. Trips are about money, so they are kept in a real database.",
      needs: [["ravi", "loc"], ["loc", "geo"], ["match", "trips"]],
      safe: "Drivers keep sending their place, and the trips are safe in your database.",
      broken: "You need drivers that report to the map, and trips saved in a database. One of them is missing.",
    },
  ],
  paymentSystem: [
    {
      at: "app",
      event: "The page is slow, so the buyer taps Pay twice.",
      answers: ["The second tap has the same key, so the service finds the first payment. One charge.", "The card is charged twice.", "Both payments are cancelled."],
      why: "The key is like a coat check ticket. Show the same ticket twice, and it's still one coat.",
      needs: [["api", "db"]],
      safe: "Your service saves each payment with its key, so it sees the second tap is a repeat.",
      broken: "Your service saves payments nowhere, so it can't know about the first tap. The buyer pays twice.",
    },
    {
      at: "bank",
      event: "You ask the card provider for the money. No answer comes back.",
      answers: ["Keep the payment as “pending”, and ask the provider later what happened.", "Mark it as failed, and charge the card again.", "Say it worked, and send the shoes."],
      why: "No answer is not a no. If a friend doesn't reply, you ask again. You don't guess.",
      needs: [["api", "db"], ["api", "bank"]],
      safe: "The state is saved in your database, so a small job can ask the provider and finish it.",
      broken: "You need a saved state, and a line to the provider to ask. Without both, you can only guess.",
    },
    {
      at: "ledger",
      event: "The provider took the money, but your books say the payment failed.",
      answers: ["The check at night finds it, and the buyer gets the money back.", "Nobody will ever know.", "The provider corrects your books for you."],
      why: "It's like counting the till at closing time. You compare two lists, and look at every line that's different.",
      needs: [["recon", "ledger"], ["recon", "bank"]],
      safe: "Your nightly job reads both lists, so it sees the difference.",
      broken: "Nothing in your drawing compares your ledger with the provider's list. This mistake stays hidden.",
    },
  ],
  notificationSystem: [
    {
      at: "w-sms",
      event: "The SMS company goes down.",
      answers: ["Text messages wait in their own queue. Push and email go out as normal.", "All notifications stop.", "The waiting text messages are thrown away."],
      why: "Each channel has its own queue. If one till in a shop breaks, the other tills keep working.",
      needs: [["api", "q-sms"], ["q-sms", "w-sms"], ["api", "q-push"], ["q-push", "w-push"]],
      safe: "SMS and push have separate queues in your drawing, so only SMS is late.",
      broken: "SMS and push each need their own queue and sender. Your drawing doesn't have that, so one problem can stop both.",
    },
    {
      at: "api",
      event: "It's 23:40 for Maya, and her parcel has just moved.",
      answers: ["Look at her settings first. This message waits until the morning.", "Send it right away. News is news.", "Never send it."],
      why: "You'd call a friend at night for a fire, but not for a parcel. A login code would still go out at once.",
      needs: [["api", "prefs"]],
      safe: "Your service reads the user settings before it sends anything.",
      broken: "Your service can't see the user settings, so it wakes Maya up.",
    },
    {
      at: "q-push",
      event: "10 million messages arrive at once.",
      answers: ["The queue gets long. The senders work through it at their own speed.", "The senders get all of them at once, and crash.", "The service stops until each message is delivered."],
      why: "It's like a line at a ticket window. The line gets longer, but the person at the window is fine. Give ads their own line, so a login code never waits behind them.",
      needs: [["api", "q-push"], ["q-push", "w-push"]],
      safe: "Your queue holds the messages until a sender has time.",
      broken: "Without a queue in front of the push sender, all messages hit it at once.",
    },
  ],
  searchAutocomplete: [
    {
      at: "api",
      event: "It's 8 in the morning, and everyone types “w” for “weather”.",
      answers: ["The cache answers. Short beginnings like “w” are always in it.", "Every key press counts all searches again.", "People see no suggestions until it's quiet."],
      why: "Most people type the same few things. A café has the coffee ready at 8, because it knows what people will ask for.",
      needs: [["api", "cache"]],
      safe: "Your service looks in the cache first, so this is quick.",
      broken: "Your service has no cache. The same question goes to the big table again and again.",
    },
    {
      at: "job",
      event: "The job that counts searches crashes.",
      answers: ["Suggestions still work. They are just a little old.", "Nobody sees suggestions until it's fixed.", "The table is half new and half old."],
      why: "The job makes a whole new table, and swaps it in when it's done. If nobody prints a new menu, the old one is still on the table.",
      needs: [["api", "table"], ["job", "table"]],
      safe: "Your service reads a finished table, and doesn't need the job to answer.",
      broken: "There should be a table between the job and the service. Without it, there's nothing to read when the job is down.",
    },
    {
      at: "phone",
      event: "The answer for “ne” arrives after the answer for “net”.",
      answers: ["The phone sees that it's for the old text, and ignores it.", "The list jumps back to words for “ne”.", "The server sends both answers again."],
      why: "Messages can arrive in the wrong order, like postcards from a trip. So the phone checks which text an answer belongs to.",
      needs: [["phone", "api"]],
      safe: "The phone asks your service directly, so it knows which question each answer is for.",
      broken: "The phone has no line to the suggest service, so no answer arrives at all.",
    },
  ],
  fileStorage: [
    {
      at: "laptop",
      event: "The Wi-Fi drops in the middle of a big upload.",
      answers: ["The blocks that arrived are safe. Only the others are sent again.", "The upload starts again from zero.", "Half a file is saved as the new version."],
      why: "It's like moving house box by box. If the van stops, the boxes that are already there stay there.",
      needs: [["laptop", "blocks"], ["laptop", "api"]],
      safe: "The laptop asks your service which blocks are missing, and sends only those.",
      broken: "The laptop must ask the service what's missing, and send blocks to the storage. One of those lines isn't there.",
    },
    {
      at: "phone",
      event: "Maya changed the same file on her laptop and on her phone, both offline.",
      answers: ["Keep both files, and let Maya choose.", "The last one wins. The other change is gone.", "Mix the two files together."],
      why: "A computer can't know which slide she likes more. Two files are a little annoying. A lost evening of work is much worse.",
      needs: [["laptop", "api"], ["api", "db"]],
      safe: "Your file list knows which version each change started from, so it sees that there are two.",
      broken: "Without a list of versions behind the service, nobody sees that there were two changes. One is lost.",
    },
    {
      at: "notify",
      event: "The notifier crashes.",
      answers: ["Other devices hear about changes a little later. No file is lost.", "All files are lost.", "Nobody can upload a file."],
      why: "The notifier only says “something is new”. If your doorbell breaks, your house is still full.",
      needs: [["api", "db"], ["laptop", "blocks"]],
      safe: "Your files and versions are saved somewhere else, so a device can catch up later.",
      broken: "The files and their versions must both be saved. One of those lines is missing in your drawing.",
    },
  ],
};
