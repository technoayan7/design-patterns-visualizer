import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.ArrayList;
import java.util.List;

interface Subscriber {
    void onVideo(String title);
}

class Channel {
    private final List<Subscriber> subscribers = new ArrayList<>();

    void subscribe(Subscriber s) { subscribers.add(s); }
    void unsubscribe(Subscriber s) { subscribers.remove(s); }

    void upload(String title) {
        System.out.println("Uploaded: " + title); «upload»
        for (Subscriber s : subscribers) s.onVideo(title); «loop»
    }
}

class PhoneApp implements Subscriber {
    public void onVideo(String title) { System.out.println("  Phone pop-up: " + title); } «phone-update»
}

class EmailBox implements Subscriber {
    public void onVideo(String title) { System.out.println("  Email: new video " + title); } «email-update»
}

class SmartTv implements Subscriber {
    public void onVideo(String title) { System.out.println("  TV Up Next: " + title); } «tv-update»
}

class Main {
    public static void main(String[] args) {
        Channel channel = new Channel(); «new»
        Subscriber phone = new PhoneApp();
        channel.subscribe(phone); «sub-phone»
        channel.subscribe(new EmailBox()); «sub-email»
        channel.subscribe(new SmartTv()); «sub-tv»
        channel.upload("Cat plays piano");
        channel.unsubscribe(phone); «unsubscribe»
        channel.upload("Dog learns to surf");
    }
}
`,

  cpp: `
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

struct Subscriber {
    virtual ~Subscriber() = default;
    virtual void onVideo(const std::string& title) = 0;
};

class Channel {
    std::vector<Subscriber*> subscribers;
public:
    void subscribe(Subscriber* s) { subscribers.push_back(s); }
    void unsubscribe(Subscriber* s) {
        subscribers.erase(std::remove(subscribers.begin(), subscribers.end(), s), subscribers.end());
    }
    void upload(const std::string& title) {
        std::cout << "Uploaded: " << title << "\\n"; «upload»
        for (Subscriber* s : subscribers) s->onVideo(title); «loop»
    }
};

struct PhoneApp : Subscriber {
    void onVideo(const std::string& t) override { std::cout << "  Phone pop-up: " << t << "\\n"; } «phone-update»
};
struct EmailBox : Subscriber {
    void onVideo(const std::string& t) override { std::cout << "  Email: new video " << t << "\\n"; } «email-update»
};
struct SmartTv : Subscriber {
    void onVideo(const std::string& t) override { std::cout << "  TV Up Next: " << t << "\\n"; } «tv-update»
};

int main() {
    Channel channel; «new»
    PhoneApp phone; EmailBox email; SmartTv tv;
    channel.subscribe(&phone); «sub-phone»
    channel.subscribe(&email); «sub-email»
    channel.subscribe(&tv); «sub-tv»
    channel.upload("Cat plays piano");
    channel.unsubscribe(&phone); «unsubscribe»
    channel.upload("Dog learns to surf");
}
`,

  go: `
package main

import "fmt"

type Subscriber interface {
	OnVideo(title string)
}

type Channel struct {
	subscribers []Subscriber
}

func (c *Channel) Subscribe(s Subscriber) { c.subscribers = append(c.subscribers, s) }

func (c *Channel) Unsubscribe(s Subscriber) {
	for i, x := range c.subscribers {
		if x == s {
			c.subscribers = append(c.subscribers[:i], c.subscribers[i+1:]...)
			return
		}
	}
}

func (c *Channel) Upload(title string) {
	fmt.Println("Uploaded:", title) «upload»
	for _, s := range c.subscribers { «loop»
		s.OnVideo(title)
	}
}

type PhoneApp struct{}
type EmailBox struct{}
type SmartTv struct{}

func (PhoneApp) OnVideo(t string) { fmt.Println("  Phone pop-up:", t) } «phone-update»
func (EmailBox) OnVideo(t string) { fmt.Println("  Email: new video", t) } «email-update»
func (SmartTv) OnVideo(t string)  { fmt.Println("  TV Up Next:", t) } «tv-update»

func main() {
	channel := &Channel{} «new»
	phone := PhoneApp{}
	channel.Subscribe(phone) «sub-phone»
	channel.Subscribe(EmailBox{}) «sub-email»
	channel.Subscribe(SmartTv{}) «sub-tv»
	channel.Upload("Cat plays piano")
	channel.Unsubscribe(phone) «unsubscribe»
	channel.Upload("Dog learns to surf")
}
`,

  python: `
class Channel:
    def __init__(self):
        self.subscribers = []

    def subscribe(self, s):
        self.subscribers.append(s)

    def unsubscribe(self, s):
        self.subscribers.remove(s)

    def upload(self, title):
        print("Uploaded:", title)  «upload»
        for s in self.subscribers:  «loop»
            s.on_video(title)


class PhoneApp:
    def on_video(self, title):
        print("  Phone pop-up:", title)  «phone-update»


class EmailBox:
    def on_video(self, title):
        print("  Email: new video", title)  «email-update»


class SmartTv:
    def on_video(self, title):
        print("  TV Up Next:", title)  «tv-update»


channel = Channel()  «new»
phone = PhoneApp()
channel.subscribe(phone)  «sub-phone»
channel.subscribe(EmailBox())  «sub-email»
channel.subscribe(SmartTv())  «sub-tv»
channel.upload("Cat plays piano")
channel.unsubscribe(phone)  «unsubscribe»
channel.upload("Dog learns to surf")
`,

  rust: `
trait Subscriber {
    fn on_video(&self, title: &str);
}

struct Channel {
    subscribers: Vec<(String, Box<dyn Subscriber>)>,
}

impl Channel {
    fn subscribe(&mut self, name: &str, s: Box<dyn Subscriber>) {
        self.subscribers.push((name.to_string(), s));
    }
    fn unsubscribe(&mut self, name: &str) {
        self.subscribers.retain(|(n, _)| n != name);
    }
    fn upload(&self, title: &str) {
        println!("Uploaded: {}", title); «upload»
        for (_, s) in &self.subscribers { s.on_video(title); } «loop»
    }
}

struct PhoneApp;
struct EmailBox;
struct SmartTv;

impl Subscriber for PhoneApp { fn on_video(&self, t: &str) { println!("  Phone pop-up: {}", t); } } «phone-update»
impl Subscriber for EmailBox { fn on_video(&self, t: &str) { println!("  Email: new video {}", t); } } «email-update»
impl Subscriber for SmartTv { fn on_video(&self, t: &str) { println!("  TV Up Next: {}", t); } } «tv-update»

fn main() {
    let mut channel = Channel { subscribers: Vec::new() }; «new»
    channel.subscribe("phone", Box::new(PhoneApp)); «sub-phone»
    channel.subscribe("email", Box::new(EmailBox)); «sub-email»
    channel.subscribe("tv", Box::new(SmartTv)); «sub-tv»
    channel.upload("Cat plays piano");
    channel.unsubscribe("phone"); «unsubscribe»
    channel.upload("Dog learns to surf");
}
`,

  antiJava: `
class PhoneApp { void showPopup(String t) { System.out.println("  Phone pop-up: " + t); } }
class EmailBox { void sendEmail(String t) { System.out.println("  Email: new video " + t); } }
class SmartTv { void addToUpNext(String t) { System.out.println("  TV Up Next: " + t); } }

class Channel {
    PhoneApp phone = new PhoneApp(); «fields»
    EmailBox email = new EmailBox();
    SmartTv tv = new SmartTv();

    void upload(String title) {
        System.out.println("Uploaded: " + title); «upload»
        phone.showPopup(title); «phone»
        email.sendEmail(title); «email»
        tv.addToUpNext(title); «tv»
        // A Tablet viewer? Edit this class again. «edit»
    }
}

class Main {
    public static void main(String[] args) {
        new Channel().upload("Cat plays piano");
    }
}
`,

  antiCpp: `
#include <iostream>
#include <string>

struct PhoneApp { void showPopup(const std::string& t) { std::cout << "  Phone pop-up: " << t << "\\n"; } };
struct EmailBox { void sendEmail(const std::string& t) { std::cout << "  Email: new video " << t << "\\n"; } };
struct SmartTv { void addToUpNext(const std::string& t) { std::cout << "  TV Up Next: " << t << "\\n"; } };

class Channel {
    PhoneApp phone; «fields»
    EmailBox email;
    SmartTv tv;
public:
    void upload(const std::string& title) {
        std::cout << "Uploaded: " << title << "\\n"; «upload»
        phone.showPopup(title); «phone»
        email.sendEmail(title); «email»
        tv.addToUpNext(title); «tv»
        // A Tablet viewer? Edit this class again. «edit»
    }
};

int main() {
    Channel().upload("Cat plays piano");
}
`,

  antiGo: `
package main

import "fmt"

type PhoneApp struct{}
type EmailBox struct{}
type SmartTv struct{}

func (PhoneApp) ShowPopup(t string)   { fmt.Println("  Phone pop-up:", t) }
func (EmailBox) SendEmail(t string)   { fmt.Println("  Email: new video", t) }
func (SmartTv) AddToUpNext(t string) { fmt.Println("  TV Up Next:", t) }

type Channel struct {
	phone PhoneApp «fields»
	email EmailBox
	tv    SmartTv
}

func (c Channel) Upload(title string) {
	fmt.Println("Uploaded:", title) «upload»
	c.phone.ShowPopup(title) «phone»
	c.email.SendEmail(title) «email»
	c.tv.AddToUpNext(title) «tv»
	// A Tablet viewer? Edit this struct again. «edit»
}

func main() {
	Channel{}.Upload("Cat plays piano")
}
`,

  antiPython: `
class PhoneApp:
    def show_popup(self, t): print("  Phone pop-up:", t)

class EmailBox:
    def send_email(self, t): print("  Email: new video", t)

class SmartTv:
    def add_to_up_next(self, t): print("  TV Up Next:", t)


class Channel:
    def __init__(self):
        self.phone, self.email, self.tv = PhoneApp(), EmailBox(), SmartTv()  «fields»

    def upload(self, title):
        print("Uploaded:", title)  «upload»
        self.phone.show_popup(title)  «phone»
        self.email.send_email(title)  «email»
        self.tv.add_to_up_next(title)  «tv»
        # A Tablet viewer? Edit this class again.  «edit»


Channel().upload("Cat plays piano")
`,

  antiRust: `
struct PhoneApp;
struct EmailBox;
struct SmartTv;

impl PhoneApp { fn show_popup(&self, t: &str) { println!("  Phone pop-up: {}", t); } }
impl EmailBox { fn send_email(&self, t: &str) { println!("  Email: new video {}", t); } }
impl SmartTv { fn add_to_up_next(&self, t: &str) { println!("  TV Up Next: {}", t); } }

struct Channel {
    phone: PhoneApp, «fields»
    email: EmailBox,
    tv: SmartTv,
}

impl Channel {
    fn upload(&self, title: &str) {
        println!("Uploaded: {}", title); «upload»
        self.phone.show_popup(title); «phone»
        self.email.send_email(title); «email»
        self.tv.add_to_up_next(title); «tv»
        // A Tablet viewer? Edit this struct again. «edit»
    }
}

fn main() {
    Channel { phone: PhoneApp, email: EmailBox, tv: SmartTv }.upload("Cat plays piano");
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
