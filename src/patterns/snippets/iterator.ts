import type { PatternSnippets } from "../types";

const s = {
  java: `
class SongIterator {
    private final String[] songs;
    private final int[] order;
    private int pos = 0;

    SongIterator(String[] songs, int[] order) { this.songs = songs; this.order = order; }
    boolean hasNext() { return pos < order.length; } «has-next»
    String next() { return songs[order[pos++]]; } «next»
}

class Playlist {
    private final String[] songs = {"Morning Raga", "Road Trip", "Rainy Day", "Lullaby"}; «store»
    SongIterator inOrder() { return new SongIterator(songs, new int[]{0, 1, 2, 3}); } «normal»
    SongIterator shuffled() { return new SongIterator(songs, new int[]{2, 0, 3, 1}); } «shuffle»
}

class MusicPlayer {
    void play(SongIterator songs) {
        while (songs.hasNext()) System.out.print(songs.next() + " -> "); «play»
        System.out.println("end");
    }
}

class Main {
    public static void main(String[] args) {
        Playlist playlist = new Playlist();
        MusicPlayer player = new MusicPlayer();
        player.play(playlist.inOrder()); «ask-normal»
        player.play(playlist.shuffled()); «ask-shuffle»
    }
}
`,
  cpp: `
#include <iostream>
#include <string>
#include <vector>
using namespace std;

class SongIterator {
    vector<string> songs; vector<int> order; size_t pos = 0;
public:
    SongIterator(vector<string> s, vector<int> o) : songs(move(s)), order(move(o)) {}
    bool hasNext() const { return pos < order.size(); } «has-next»
    string next() { return songs[order[pos++]]; } «next»
};

class Playlist {
    vector<string> songs{"Morning Raga", "Road Trip", "Rainy Day", "Lullaby"}; «store»
public:
    SongIterator inOrder() const { return SongIterator(songs, {0, 1, 2, 3}); } «normal»
    SongIterator shuffled() const { return SongIterator(songs, {2, 0, 3, 1}); } «shuffle»
};

struct MusicPlayer {
    void play(SongIterator songs) {
        while (songs.hasNext()) cout << songs.next() << " -> "; «play»
        cout << "end\\n";
    }
};

int main() {
    Playlist playlist;
    MusicPlayer player;
    player.play(playlist.inOrder()); «ask-normal»
    player.play(playlist.shuffled()); «ask-shuffle»
}
`,
  go: `
package main

import "fmt"

type SongIterator struct {
	songs []string
	order []int
	pos   int
}

func (it *SongIterator) HasNext() bool { return it.pos < len(it.order) } «has-next»
func (it *SongIterator) Next() string  { it.pos++; return it.songs[it.order[it.pos-1]] } «next»

type Playlist struct{ songs []string } «store»

func (p Playlist) InOrder() *SongIterator  { return &SongIterator{p.songs, []int{0, 1, 2, 3}, 0} } «normal»
func (p Playlist) Shuffled() *SongIterator { return &SongIterator{p.songs, []int{2, 0, 3, 1}, 0} } «shuffle»

func play(songs *SongIterator) {
	for songs.HasNext() { «play»
		fmt.Print(songs.Next(), " -> ")
	}
	fmt.Println("end")
}

func main() {
	playlist := Playlist{[]string{"Morning Raga", "Road Trip", "Rainy Day", "Lullaby"}}
	play(playlist.InOrder()) «ask-normal»
	play(playlist.Shuffled()) «ask-shuffle»
}
`,
  python: `
class SongIterator:
    def __init__(self, songs, order):
        self._songs, self._order, self._pos = songs, order, 0

    def has_next(self):
        return self._pos < len(self._order) «has-next»

    def next(self):
        self._pos += 1
        return self._songs[self._order[self._pos - 1]] «next»


class Playlist:
    def __init__(self):
        self._songs = ["Morning Raga", "Road Trip", "Rainy Day", "Lullaby"] «store»

    def in_order(self):
        return SongIterator(self._songs, [0, 1, 2, 3]) «normal»

    def shuffled(self):
        return SongIterator(self._songs, [2, 0, 3, 1]) «shuffle»


def play(songs):
    while songs.has_next(): «play»
        print(songs.next(), end=" -> ")
    print("end")


playlist = Playlist()
play(playlist.in_order()) «ask-normal»
play(playlist.shuffled()) «ask-shuffle»
`,
  rust: `
struct SongIterator { songs: Vec<String>, order: Vec<usize>, pos: usize }

impl SongIterator {
    fn has_next(&self) -> bool { self.pos < self.order.len() } «has-next»
    fn next(&mut self) -> String {
        self.pos += 1;
        self.songs[self.order[self.pos - 1]].clone() «next»
    }
}

struct Playlist { songs: Vec<String> } «store»

impl Playlist {
    fn walk(&self, order: Vec<usize>) -> SongIterator {
        SongIterator { songs: self.songs.clone(), order, pos: 0 }
    }
    fn in_order(&self) -> SongIterator { self.walk(vec![0, 1, 2, 3]) } «normal»
    fn shuffled(&self) -> SongIterator { self.walk(vec![2, 0, 3, 1]) } «shuffle»
}

fn play(mut songs: SongIterator) {
    while songs.has_next() { print!("{} -> ", songs.next()); } «play»
    println!("end");
}

fn main() {
    let names = ["Morning Raga", "Road Trip", "Rainy Day", "Lullaby"];
    let playlist = Playlist { songs: names.iter().map(|s| s.to_string()).collect() };
    play(playlist.in_order()); «ask-normal»
    play(playlist.shuffled()); «ask-shuffle»
}
`,

  antiJava: `
class Playlist {
    String[] songs = {"Morning Raga", "Road Trip", "Rainy Day", "Lullaby"}; «public»
}

class MusicPlayer {
    void play(Playlist playlist, boolean shuffle) {
        int[] order = shuffle ? new int[]{2, 0, 3, 1} : new int[]{0, 1, 2, 3}; «order»
        for (int i : order) System.out.print(playlist.songs[i] + " -> "); «index»
        System.out.println("end");
    }
}

class Main {
    public static void main(String[] args) {
        Playlist playlist = new Playlist();
        MusicPlayer player = new MusicPlayer();
        player.play(playlist, false);
        player.play(playlist, true);
        // If Playlist loads songs from the cloud instead, every songs[i] above breaks. «broken»
    }
}
`,
  antiCpp: `
#include <iostream>
#include <string>
#include <vector>
using namespace std;

struct Playlist {
    vector<string> songs{"Morning Raga", "Road Trip", "Rainy Day", "Lullaby"}; «public»
};

struct MusicPlayer {
    void play(const Playlist& playlist, bool shuffle) {
        vector<int> order = shuffle ? vector<int>{2, 0, 3, 1} : vector<int>{0, 1, 2, 3}; «order»
        for (int i : order) cout << playlist.songs[i] << " -> "; «index»
        cout << "end\\n";
    }
};

int main() {
    Playlist playlist;
    MusicPlayer player;
    player.play(playlist, false);
    player.play(playlist, true);
    // If Playlist loads songs from the cloud instead, every songs[i] above breaks. «broken»
}
`,
  antiGo: `
package main

import "fmt"

type Playlist struct{ Songs []string } «public»

func play(playlist Playlist, shuffle bool) {
	order := []int{0, 1, 2, 3} «order»
	if shuffle {
		order = []int{2, 0, 3, 1}
	}
	for _, i := range order { «index»
		fmt.Print(playlist.Songs[i], " -> ")
	}
	fmt.Println("end")
}

func main() {
	playlist := Playlist{[]string{"Morning Raga", "Road Trip", "Rainy Day", "Lullaby"}}
	play(playlist, false)
	play(playlist, true)
	// If Playlist loads songs from the cloud instead, every Songs[i] above breaks. «broken»
}
`,
  antiPython: `
class Playlist:
    def __init__(self):
        self.songs = ["Morning Raga", "Road Trip", "Rainy Day", "Lullaby"] «public»


def play(playlist, shuffle):
    order = [2, 0, 3, 1] if shuffle else [0, 1, 2, 3] «order»
    for i in order:
        print(playlist.songs[i], end=" -> ") «index»
    print("end")


playlist = Playlist()
play(playlist, False)
play(playlist, True)
# If Playlist loads songs from the cloud instead, every songs[i] above breaks. «broken»
`,
  antiRust: `
struct Playlist { songs: Vec<String> } «public»

fn play(playlist: &Playlist, shuffle: bool) {
    let order = if shuffle { vec![2, 0, 3, 1] } else { vec![0, 1, 2, 3] }; «order»
    for i in order { print!("{} -> ", playlist.songs[i]); } «index»
    println!("end");
}

fn main() {
    let names = ["Morning Raga", "Road Trip", "Rainy Day", "Lullaby"];
    let playlist = Playlist { songs: names.iter().map(|s| s.to_string()).collect() };
    play(&playlist, false);
    play(&playlist, true);
    // If Playlist loads songs from the cloud instead, every songs[i] above breaks. «broken»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
