import type { PatternSnippets } from "../types";

const code = {
  python: `
class DataCentre:
    def __init__(self, name, owns_seat):
        self.name = name
        self.owns_seat = owns_seat  # seat 42's home side
        self.sale = None  # (time, buyer)
        self.peer = None

    def buy(self, buyer, t, mode, link_up):
        if self.sale:
            return f"{self.name}: sold out"
        if link_up:
            self.peer.sale = (t, buyer)  # copy to the other side first «sync»
            # PACELC: even with no partition, that wait costs latency «pacelc»
        elif mode == "CP" and not self.owns_seat:
            return f"{self.name}: error, can't reach the other side" «cp»
        self.sale = (t, buyer)  # AP: sell from our own copy «ap»
        return f"{self.name}: seat 42 sold to {buyer}"

def heal(a, b):  # the link comes back «heal»
    sales = [s for s in (a.sale, b.sale) if s]
    a.sale = b.sale = min(sales)  # first sale wins, the other buyer is refunded «merge»
    return f"seat 42 belongs to {a.sale[1]}"

for mode in ["CP", "AP"]:
    a, b = DataCentre("dc-A", True), DataCentre("dc-B", False) «setup»
    a.peer, b.peer = b, a
    link_up = False  # the cable between A and B is cut «partition»
    print(mode, a.buy("Riya", 1, mode, link_up)) «buy»
    print(mode, b.buy("Kabir", 2, mode, link_up))
    print(mode, "after the link heals:", heal(a, b))
`,
  java: `
import java.util.*;

class DataCentre {
    final String name;
    final boolean ownsSeat; // seat 42's home side
    int saleTime = -1;
    String buyer;
    DataCentre peer;
    DataCentre(String name, boolean ownsSeat) { this.name = name; this.ownsSeat = ownsSeat; }

    String buy(String who, int t, String mode, boolean linkUp) {
        if (buyer != null) return name + ": sold out";
        if (linkUp) {
            peer.saleTime = t; peer.buyer = who; // copy to the other side first «sync»
            // PACELC: even with no partition, that wait costs latency «pacelc»
        } else if (mode.equals("CP") && !ownsSeat) {
            return name + ": error, can't reach the other side"; «cp»
        }
        saleTime = t; buyer = who; // AP: sell from our own copy «ap»
        return name + ": seat 42 sold to " + who;
    }
}

class Main {
    static String heal(DataCentre a, DataCentre b) { // the link comes back «heal»
        DataCentre first = Arrays.asList(a, b).stream().filter(d -> d.buyer != null).min(Comparator.comparingInt(d -> d.saleTime)).get();
        a.buyer = b.buyer = first.buyer; // first sale wins, the other buyer is refunded «merge»
        return "seat 42 belongs to " + a.buyer;
    }

    public static void main(String[] args) {
        for (String mode : List.of("CP", "AP")) {
            DataCentre a = new DataCentre("dc-A", true), b = new DataCentre("dc-B", false); «setup»
            a.peer = b; b.peer = a;
            boolean linkUp = false; // the cable between A and B is cut «partition»
            System.out.println(mode + " " + a.buy("Riya", 1, mode, linkUp)); «buy»
            System.out.println(mode + " " + b.buy("Kabir", 2, mode, linkUp));
            System.out.println(mode + " after the link heals: " + heal(a, b));
        }
    }
}
`,
  go: `
package main

import "fmt"

type DataCentre struct {
	Name     string
	OwnsSeat bool // seat 42's home side
	SaleTime int
	Buyer    string // "" = still free
	Peer     *DataCentre
}

func (d *DataCentre) Buy(buyer string, t int, mode string, linkUp bool) string {
	if d.Buyer != "" {
		return d.Name + ": sold out"
	}
	if linkUp {
		d.Peer.SaleTime, d.Peer.Buyer = t, buyer // copy to the other side first «sync»
		// PACELC: even with no partition, that wait costs latency «pacelc»
	} else if mode == "CP" && !d.OwnsSeat {
		return d.Name + ": error, can't reach the other side" «cp»
	}
	d.SaleTime, d.Buyer = t, buyer // AP: sell from our own copy «ap»
	return d.Name + ": seat 42 sold to " + buyer
}

func heal(a, b *DataCentre) string { // the link comes back «heal»
	if a.Buyer == "" || (b.Buyer != "" && b.SaleTime < a.SaleTime) {
		a.SaleTime, a.Buyer = b.SaleTime, b.Buyer
	}
	b.SaleTime, b.Buyer = a.SaleTime, a.Buyer // first sale wins, the other buyer is refunded «merge»
	return "seat 42 belongs to " + a.Buyer
}

func main() {
	for _, mode := range []string{"CP", "AP"} {
		a, b := &DataCentre{Name: "dc-A", OwnsSeat: true}, &DataCentre{Name: "dc-B"} «setup»
		a.Peer, b.Peer = b, a
		linkUp := false // the cable between A and B is cut «partition»
		fmt.Println(mode, a.Buy("Riya", 1, mode, linkUp)) «buy»
		fmt.Println(mode, b.Buy("Kabir", 2, mode, linkUp))
		fmt.Println(mode, "after the link heals:", heal(a, b))
	}
}
`,
};

const anti = {
  python: `
class DataCentre:
    def __init__(self, name):
        self.name = name
        self.seat_42 = None  # each side has its own copy «assume»
        self.peer = None

    def send(self, buyer, link_up):
        if link_up:  # fire and forget: a lost message is silently dropped
            self.peer.seat_42 = buyer «copy»

    def buy(self, buyer, link_up):
        if self.seat_42 is not None:
            return f"{self.name}: sold out"
        self.seat_42 = buyer «sell»
        self.send(buyer, link_up)
        return f"{self.name}: seat 42 sold to {buyer}"

a, b = DataCentre("dc-A"), DataCentre("dc-B")
a.peer, b.peer = b, a
print(a.buy("Riya", link_up=False))
print(b.buy("Kabir", link_up=False))
print("concert night: seat 42 ->", a.seat_42, "and", b.seat_42) «double»
`,
  java: `
class DataCentre {
    final String name;
    String seat42; // each side has its own copy «assume»
    DataCentre peer;
    DataCentre(String name) { this.name = name; }

    void send(String buyer, boolean linkUp) {
        if (linkUp) peer.seat42 = buyer; // fire and forget: a lost message is silently dropped «copy»
    }

    String buy(String buyer, boolean linkUp) {
        if (seat42 != null) return name + ": sold out";
        seat42 = buyer; «sell»
        send(buyer, linkUp);
        return name + ": seat 42 sold to " + buyer;
    }
}

class Main {
    public static void main(String[] args) {
        DataCentre a = new DataCentre("dc-A"), b = new DataCentre("dc-B");
        a.peer = b; b.peer = a;
        System.out.println(a.buy("Riya", false));
        System.out.println(b.buy("Kabir", false));
        System.out.println("concert night: seat 42 -> " + a.seat42 + " and " + b.seat42); «double»
    }
}
`,
  go: `
package main

import "fmt"

type DataCentre struct {
	Name   string
	Seat42 string // each side has its own copy «assume»
	Peer   *DataCentre
}

func (d *DataCentre) send(buyer string, linkUp bool) {
	if linkUp { // fire and forget: a lost message is silently dropped
		d.Peer.Seat42 = buyer «copy»
	}
}

func (d *DataCentre) Buy(buyer string, linkUp bool) string {
	if d.Seat42 != "" {
		return d.Name + ": sold out"
	}
	d.Seat42 = buyer «sell»
	d.send(buyer, linkUp)
	return d.Name + ": seat 42 sold to " + buyer
}

func main() {
	a, b := &DataCentre{Name: "dc-A"}, &DataCentre{Name: "dc-B"}
	a.Peer, b.Peer = b, a
	fmt.Println(a.Buy("Riya", false))
	fmt.Println(b.Buy("Kabir", false))
	fmt.Println("concert night: seat 42 ->", a.Seat42, "and", b.Seat42) «double»
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
