import type { PatternSnippets } from "../types";

const s = {
  java: `
interface Device { «device-iface»
    void turnOn(); «turn-on»
    void setVolume(int level);
}

class Tv implements Device {
    public void turnOn() { System.out.println("TV: on"); }
    public void setVolume(int level) { System.out.println("TV: volume " + level); }
}

class Radio implements Device {
    public void turnOn() { System.out.println("Radio: on"); }
    public void setVolume(int level) { System.out.println("Radio: volume " + level); }
}

class Remote {
    protected final Device device; «bridge»
    Remote(Device device) { this.device = device; }
    void power() { device.turnOn(); } «forward»
}

class AdvancedRemote extends Remote {
    AdvancedRemote(Device device) { super(device); }
    void mute() { device.setVolume(0); } «mute»
}

class Main {
    public static void main(String[] args) {
        AdvancedRemote remote = new AdvancedRemote(new Tv()); «connect»
        remote.power(); «power»
        remote.mute();
        new Remote(new Radio()).power(); «basic»
    }
}
`,
  cpp: `
#include <iostream>

struct Device { «device-iface»
    virtual ~Device() = default;
    virtual void turnOn() = 0; «turn-on»
    virtual void setVolume(int level) = 0;
};

struct Tv : Device {
    void turnOn() override { std::cout << "TV: on\\n"; }
    void setVolume(int level) override { std::cout << "TV: volume " << level << "\\n"; }
};

struct Radio : Device {
    void turnOn() override { std::cout << "Radio: on\\n"; }
    void setVolume(int level) override { std::cout << "Radio: volume " << level << "\\n"; }
};

struct Remote {
    Device& device; «bridge»
    explicit Remote(Device& d) : device(d) {}
    void power() { device.turnOn(); } «forward»
};

struct AdvancedRemote : Remote {
    using Remote::Remote;
    void mute() { device.setVolume(0); } «mute»
};

int main() {
    Tv tv;
    Radio radio;
    AdvancedRemote remote(tv); «connect»
    remote.power(); «power»
    remote.mute();
    Remote(radio).power(); «basic»
}
`,
  go: `
package main

import "fmt"

type Device interface { «device-iface»
	TurnOn() «turn-on»
	SetVolume(level int)
}

type Tv struct{}

func (Tv) TurnOn()             { fmt.Println("TV: on") }
func (Tv) SetVolume(level int) { fmt.Println("TV: volume", level) }

type Radio struct{}

func (Radio) TurnOn()             { fmt.Println("Radio: on") }
func (Radio) SetVolume(level int) { fmt.Println("Radio: volume", level) }

type Remote struct{ Device Device } «bridge»

func (r Remote) Power() { r.Device.TurnOn() } «forward»

type AdvancedRemote struct{ Remote }

func (a AdvancedRemote) Mute() { a.Device.SetVolume(0) } «mute»

func main() {
	remote := AdvancedRemote{Remote{Device: Tv{}}} «connect»
	remote.Power() «power»
	remote.Mute()
	Remote{Device: Radio{}}.Power() «basic»
}
`,
  python: `
class Tv:  «device-iface»
    def turn_on(self): «turn-on»
        print("TV: on")

    def set_volume(self, level):
        print("TV: volume", level)


class Radio:
    def turn_on(self):
        print("Radio: on")

    def set_volume(self, level):
        print("Radio: volume", level)


class Remote:
    def __init__(self, device):
        self.device = device «bridge»

    def power(self):
        self.device.turn_on() «forward»


class AdvancedRemote(Remote):
    def mute(self):
        self.device.set_volume(0) «mute»


remote = AdvancedRemote(Tv()) «connect»
remote.power() «power»
remote.mute()
Remote(Radio()).power() «basic»
`,
  rust: `
trait Device { «device-iface»
    fn turn_on(&self); «turn-on»
    fn set_volume(&self, level: u32);
}

struct Tv;
impl Device for Tv {
    fn turn_on(&self) { println!("TV: on"); }
    fn set_volume(&self, level: u32) { println!("TV: volume {}", level); }
}

struct Radio;
impl Device for Radio {
    fn turn_on(&self) { println!("Radio: on"); }
    fn set_volume(&self, level: u32) { println!("Radio: volume {}", level); }
}

struct Remote {
    device: Box<dyn Device>, «bridge»
}
impl Remote {
    fn power(&self) { self.device.turn_on(); } «forward»
}

struct AdvancedRemote(Remote);
impl AdvancedRemote {
    fn power(&self) { self.0.power(); }
    fn mute(&self) { self.0.device.set_volume(0); } «mute»
}

fn main() {
    let remote = AdvancedRemote(Remote { device: Box::new(Tv) }); «connect»
    remote.power(); «power»
    remote.mute();
    Remote { device: Box::new(Radio) }.power(); «basic»
}
`,
  antiJava: `
class TvBasicRemote { «explode»
    void power() { System.out.println("TV: on"); }
}
class TvAdvancedRemote extends TvBasicRemote {
    void mute() { System.out.println("TV: volume 0"); }
}
class RadioBasicRemote {
    void power() { System.out.println("Radio: on"); }
}
class RadioAdvancedRemote extends RadioBasicRemote {
    void mute() { System.out.println("Radio: volume 0"); } «copy»
}
// Speaker? Write SpeakerBasicRemote + SpeakerAdvancedRemote... «new-device»

class Main {
    public static void main(String[] args) {
        TvAdvancedRemote remote = new TvAdvancedRemote(); «pick»
        remote.power();
        remote.mute();
        new RadioBasicRemote().power();
    }
}
`,
  antiCpp: `
#include <iostream>

struct TvBasicRemote { «explode»
    void power() { std::cout << "TV: on\\n"; }
};
struct TvAdvancedRemote : TvBasicRemote {
    void mute() { std::cout << "TV: volume 0\\n"; }
};
struct RadioBasicRemote {
    void power() { std::cout << "Radio: on\\n"; }
};
struct RadioAdvancedRemote : RadioBasicRemote {
    void mute() { std::cout << "Radio: volume 0\\n"; } «copy»
};
// Speaker? Write SpeakerBasicRemote + SpeakerAdvancedRemote... «new-device»

int main() {
    TvAdvancedRemote remote; «pick»
    remote.power();
    remote.mute();
    RadioBasicRemote().power();
}
`,
  antiGo: `
package main

import "fmt"

type TvBasicRemote struct{} «explode»
type TvAdvancedRemote struct{ TvBasicRemote }
type RadioBasicRemote struct{}
type RadioAdvancedRemote struct{ RadioBasicRemote }

func (TvBasicRemote) Power()       { fmt.Println("TV: on") }
func (TvAdvancedRemote) Mute()     { fmt.Println("TV: volume 0") }
func (RadioBasicRemote) Power()    { fmt.Println("Radio: on") }
func (RadioAdvancedRemote) Mute()  { fmt.Println("Radio: volume 0") } «copy»

// Speaker? Write SpeakerBasicRemote + SpeakerAdvancedRemote... «new-device»

func main() {
	remote := TvAdvancedRemote{} «pick»
	remote.Power()
	remote.Mute()
	RadioBasicRemote{}.Power()
}
`,
  antiPython: `
class TvBasicRemote:  «explode»
    def power(self): print("TV: on")
class TvAdvancedRemote(TvBasicRemote):
    def mute(self): print("TV: volume 0")
class RadioBasicRemote:
    def power(self): print("Radio: on")
class RadioAdvancedRemote(RadioBasicRemote):
    def mute(self): print("Radio: volume 0") «copy»
# Speaker? Write SpeakerBasicRemote + SpeakerAdvancedRemote... «new-device»


remote = TvAdvancedRemote() «pick»
remote.power()
remote.mute()
RadioBasicRemote().power()
`,
  antiRust: `
struct TvBasicRemote; «explode»
struct TvAdvancedRemote;
struct RadioBasicRemote;

impl TvBasicRemote { fn power(&self) { println!("TV: on"); } }
impl TvAdvancedRemote {
    fn power(&self) { println!("TV: on"); }
    fn mute(&self) { println!("TV: volume 0"); } «copy»
}
impl RadioBasicRemote { fn power(&self) { println!("Radio: on"); } }
// RadioAdvancedRemote, SpeakerBasicRemote... more copies «new-device»

fn main() {
    let remote = TvAdvancedRemote; «pick»
    remote.power();
    remote.mute();
    RadioBasicRemote.power();
    TvBasicRemote.power();
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
