import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.ArrayList;
import java.util.List;

class Invitation {
    String guest;
    final String party;
    final List<String> stickers;

    Invitation(String guest, String party, List<String> stickers) {
        this.guest = guest;
        this.party = party;
        this.stickers = stickers;
    }

    // A NEW sticker list = deep copy. Reusing "stickers" would be a shallow copy.
    @Override
    public Invitation clone() { «clone»
        return new Invitation(guest, party, new ArrayList<>(stickers)); «deep»
    }

    @Override
    public String toString() { return "Dear " + guest + ", come to " + party + " " + stickers; }
}

class Main {
    public static void main(String[] args) {
        Invitation design = new Invitation("Guest", "Aisha's party, Sat 6 pm", new ArrayList<>(List.of("balloon"))); «design»
        Invitation riya = design.clone(); «clone-riya»
        riya.guest = "Riya"; «rename»
        Invitation arjun = design.clone(); «clone-arjun»
        arjun.guest = "Arjun";
        riya.stickers.add("star"); «sticker»
        System.out.println(riya); «print»
        System.out.println(arjun);
    }
}
`,
  cpp: `
#include <iostream>
#include <string>
#include <vector>

struct Invitation {
  std::string guest, party;
  std::vector<std::string> stickers;

  // std::vector copies its items, so this is a deep copy.
  Invitation clone() const { «clone»
    return Invitation{guest, party, stickers}; «deep»
  }

  void print() const {
    std::cout << "Dear " << guest << ", come to " << party << " [ ";
    for (const auto& sticker : stickers) std::cout << sticker << " ";
    std::cout << "]\\n";
  }
};

int main() {
  Invitation design{"Guest", "Aisha's party, Sat 6 pm", {"balloon"}}; «design»
  Invitation riya = design.clone(); «clone-riya»
  riya.guest = "Riya"; «rename»
  Invitation arjun = design.clone(); «clone-arjun»
  arjun.guest = "Arjun";
  riya.stickers.push_back("star"); «sticker»
  riya.print(); «print»
  arjun.print();
}
`,
  go: `
package main

import "fmt"

type Invitation struct {
	Guest, Party string
	Stickers     []string
}

// Clone copies the card and gives it its OWN sticker slice: a deep copy.
func (inv Invitation) Clone() Invitation { «clone»
	inv.Stickers = append([]string(nil), inv.Stickers...) «deep»
	return inv
}

func (inv Invitation) String() string {
	return fmt.Sprintf("Dear %s, come to %s %v", inv.Guest, inv.Party, inv.Stickers)
}

func main() {
	design := Invitation{"Guest", "Aisha's party, Sat 6 pm", []string{"balloon"}} «design»
	riya := design.Clone() «clone-riya»
	riya.Guest = "Riya" «rename»
	arjun := design.Clone() «clone-arjun»
	arjun.Guest = "Arjun"
	riya.Stickers = append(riya.Stickers, "star") «sticker»
	fmt.Println(riya) «print»
	fmt.Println(arjun)
}
`,
  python: `
import copy


class Invitation:
    def __init__(self, guest, party, stickers):
        self.guest = guest
        self.party = party
        self.stickers = stickers

    def clone(self): «clone»
        return copy.deepcopy(self)  # copy.copy() would share the sticker list «deep»

    def __str__(self):
        return f"Dear {self.guest}, come to {self.party} {self.stickers}"


design = Invitation("Guest", "Aisha's party, Sat 6 pm", ["balloon"]) «design»
riya = design.clone() «clone-riya»
riya.guest = "Riya" «rename»
arjun = design.clone() «clone-arjun»
arjun.guest = "Arjun"
riya.stickers.append("star") «sticker»
print(riya) «print»
print(arjun)
`,
  rust: `
struct Invitation {
    guest: String,
    party: String,
    stickers: Vec<String>,
}

impl Clone for Invitation {
    // Vec::clone copies every sticker, so this is a deep copy.
    fn clone(&self) -> Self { «clone»
        Invitation { guest: self.guest.clone(), party: self.party.clone(), stickers: self.stickers.clone() } «deep»
    }
}

fn show(card: &Invitation) {
    println!("Dear {}, come to {} {:?}", card.guest, card.party, card.stickers);
}

fn main() {
    let design = Invitation {
        guest: "Guest".to_string(),
        party: "Aisha's party, Sat 6 pm".to_string(),
        stickers: vec!["balloon".to_string()],
    }; «design»
    let mut riya = design.clone(); «clone-riya»
    riya.guest = "Riya".to_string(); «rename»
    let mut arjun = design.clone(); «clone-arjun»
    arjun.guest = "Arjun".to_string();
    riya.stickers.push("star".to_string()); «sticker»
    show(&riya); «print»
    show(&arjun);
}
`,
  antiJava: `
import java.util.ArrayList;
import java.util.List;

record Invitation(String guest, String party, List<String> stickers) {}

class Main {
    public static void main(String[] args) {
        // Every card is typed out from scratch, every field, every time.
        Invitation riya = new Invitation("Riya", "Aisha's party, Sat 7 pm", new ArrayList<>(List.of("balloon"))); «riya»
        Invitation arjun = new Invitation("Arjun", "Aisha's party, Sat 6 pm", new ArrayList<>(List.of("balloon"))); «arjun»
        // Party moved to 7 pm: Riya's card was fixed, Arjun's was missed. «breaks»
        System.out.println(riya); «print»
        System.out.println(arjun);
    }
}
`,
  antiCpp: `
#include <iostream>
#include <string>
#include <vector>

struct Invitation {
  std::string guest, party;
  std::vector<std::string> stickers;
};

int main() {
  // Every card is typed out from scratch, every field, every time.
  Invitation riya{"Riya", "Aisha's party, Sat 7 pm", {"balloon"}}; «riya»
  Invitation arjun{"Arjun", "Aisha's party, Sat 6 pm", {"balloon"}}; «arjun»
  // Party moved to 7 pm: Riya's card was fixed, Arjun's was missed. «breaks»
  for (const auto& card : {riya, arjun}) {
    std::cout << "Dear " << card.guest << ", come to " << card.party << "\\n"; «print»
  }
}
`,
  antiGo: `
package main

import "fmt"

type Invitation struct {
	Guest, Party string
	Stickers     []string
}

func main() {
	// Every card is typed out from scratch, every field, every time.
	riya := Invitation{"Riya", "Aisha's party, Sat 7 pm", []string{"balloon"}} «riya»
	arjun := Invitation{"Arjun", "Aisha's party, Sat 6 pm", []string{"balloon"}} «arjun»
	// Party moved to 7 pm: Riya's card was fixed, Arjun's was missed. «breaks»
	for _, card := range []Invitation{riya, arjun} {
		fmt.Printf("Dear %s, come to %s %v\\n", card.Guest, card.Party, card.Stickers) «print»
	}
}
`,
  antiPython: `
class Invitation:
    def __init__(self, guest, party, stickers):
        self.guest, self.party, self.stickers = guest, party, stickers


# Every card is typed out from scratch, every field, every time.
riya = Invitation("Riya", "Aisha's party, Sat 7 pm", ["balloon"]) «riya»
arjun = Invitation("Arjun", "Aisha's party, Sat 6 pm", ["balloon"]) «arjun»
# Party moved to 7 pm: Riya's card was fixed, Arjun's was missed. «breaks»
for card in [riya, arjun]:
    print(f"Dear {card.guest}, come to {card.party} {card.stickers}") «print»
`,
  antiRust: `
struct Invitation {
    guest: String,
    party: String,
    stickers: Vec<String>,
}

fn main() {
    // Every card is typed out from scratch, every field, every time.
    let riya = Invitation { guest: "Riya".to_string(), party: "Aisha's party, Sat 7 pm".to_string(), stickers: vec!["balloon".to_string()] }; «riya»
    let arjun = Invitation { guest: "Arjun".to_string(), party: "Aisha's party, Sat 6 pm".to_string(), stickers: vec!["balloon".to_string()] }; «arjun»
    // Party moved to 7 pm: Riya's card was fixed, Arjun's was missed. «breaks»
    for card in [riya, arjun] {
        println!("Dear {}, come to {} {:?}", card.guest, card.party, card.stickers); «print»
    }
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
