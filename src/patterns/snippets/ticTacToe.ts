import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.*;

record Cell(int row, int col) {}
interface Player { Cell next(Board board); } // a person, a computer or a test «player»
record Human(Iterator<Cell> taps) implements Player { public Cell next(Board b) { return taps.next(); } }
class Computer implements Player { // takes the last free cell
    public Cell next(Board b) { for (int i = b.n * b.n - 1; ; i--) if (b.marks[i / b.n][i % b.n] == 0) return new Cell(i / b.n, i % b.n); } }
class Board { // keeps the marks, knows no rules «board»
    final int n; final int[][] marks; // 1 is X, -1 is O, 0 is free
    Board(int n) { this.n = n; marks = new int[n][n]; }
    boolean put(Cell c, int mark) {
        if (mark != 0 && marks[c.row()][c.col()] != 0) return false; // refuse a taken cell «taken»
        marks[c.row()][c.col()] = mark; return true;
    }
}
class Lines { // a counter for each row, column and diagonal «count»
    final int n; final int[] rows, cols, slant = new int[2];
    Lines(int n) { this.n = n; rows = new int[n]; cols = new int[n]; }
    boolean add(Cell c, int by) { // X adds 1, O takes 1 away
        int a = rows[c.row()] += by, b = cols[c.col()] += by;
        if (c.row() == c.col()) slant[0] += by; if (c.row() + c.col() == n - 1) slant[1] += by;
        return List.of(a, b, slant[0], slant[1]).stream().anyMatch(x -> Math.abs(x) == n); // a full line «win»
    }
}
record Game(Board board, Lines lines, Deque<Cell> moves, Player... players) { «game»
    boolean turn() {
        int mark = moves.size() % 2 == 0 ? 1 : -1; // even: X, odd: O «swap»
        Cell cell = players[moves.size() % 2].next(board); // ask, put, save «turn»
        if (!board.put(cell, mark)) return false;
        moves.push(cell);
        return lines.add(cell, mark);
    }
    void undo() { Cell c = moves.pop(); lines.add(c, -board.marks[c.row()][c.col()]); board.put(c, 0); } «undo»
}
class Main { public static void main(String[] args) {
        var taps = List.of(new Cell(0, 0), new Cell(0, 1), new Cell(0, 1), new Cell(0, 2)).iterator();
        Game game = new Game(new Board(3), new Lines(3), new ArrayDeque<>(), new Human(taps), new Computer());
        for (int i = 0; i < 3; i++) game.turn();
        game.undo(); // X takes the third move back, then plays it again
        while (!game.turn()) { } «play»
        System.out.println(Arrays.toString(game.board().marks[0]) + " wins after " + game.moves().size() + " moves"); } }
`,
  antiJava: `
import java.util.*;

class Game { // input, rules and printing in one class «one»
    char[] c = "123456789".toCharArray(); // 9 is part of the code «size»
    Scanner keys = new Scanner("1 5 2 9 3"); // moves can only come from here «keys»

    boolean wins(char m) { // one line for every line «eight»
        if (c[0] == m && c[1] == m && c[2] == m) return true;
        if (c[3] == m && c[4] == m && c[5] == m) return true;
        if (c[6] == m && c[7] == m && c[8] == m) return true;
        if (c[0] == m && c[3] == m && c[6] == m) return true;
        if (c[1] == m && c[4] == m && c[7] == m) return true;
        if (c[2] == m && c[5] == m && c[8] == m) return true;
        if (c[0] == m && c[4] == m && c[8] == m) return true;
        return c[2] == m && c[4] == m && c[6] == m;
    }
    void play() {
        char mark = 'O';
        while (!wins(mark)) {
            mark = mark == 'X' ? 'O' : 'X';
            c[keys.nextInt() - 1] = mark; // a taken cell is overwritten
            System.out.println(new String(c));
        }
        System.out.println(mark + " wins");
    }
}
class Main { public static void main(String[] args) { new Game().play(); } }
`,
  cpp: `
#include <iostream>
#include <vector>
using namespace std;

struct Cell { int row, col; };
struct Board { // keeps the marks, knows no rules «board»
    int n; vector<vector<int>> marks; // 1 is X, -1 is O, 0 is free
    Board(int n) : n(n), marks(n, vector<int>(n)) {}
    bool put(Cell c, int mark) {
        if (mark && marks[c.row][c.col]) return false; // refuse a taken cell «taken»
        marks[c.row][c.col] = mark; return true; }
};
struct Player { virtual Cell next(Board& b) = 0; }; // a person, a computer or a test «player»
struct Human : Player { vector<Cell> taps; size_t at = 0; Cell next(Board&) override { return taps[at++]; } };
struct Computer : Player { // takes the last free cell
    Cell next(Board& b) override { int i = b.n * b.n - 1; while (b.marks[i / b.n][i % b.n]) i--; return {i / b.n, i % b.n}; }
};
struct Lines { // a counter for each row, column and diagonal «count»
    int n; vector<int> rows = vector<int>(n), cols = rows; int down = 0, up = 0;
    bool add(Cell c, int by) { // X adds 1, O takes 1 away
        int a = rows[c.row] += by, b = cols[c.col] += by;
        if (c.row == c.col) down += by; if (c.row + c.col == n - 1) up += by;
        return abs(a) == n || abs(b) == n || abs(down) == n || abs(up) == n; } // a full line «win»
};
struct Game { Board board; Lines lines; vector<Player*> players; vector<Cell> moves; «game»
    bool turn() {
        int mark = moves.size() % 2 == 0 ? 1 : -1; // even: X, odd: O «swap»
        Cell cell = players[moves.size() % 2]->next(board); // ask, put, save «turn»
        if (!board.put(cell, mark)) return false;
        moves.push_back(cell);
        return lines.add(cell, mark);
    }
    void undo() { Cell c = moves.back(); moves.pop_back(); lines.add(c, -board.marks[c.row][c.col]); board.put(c, 0); } «undo»
};
int main() {
    Human x; x.taps = {{0, 0}, {0, 1}, {0, 1}, {0, 2}}; Computer o;
    Game game{Board(3), Lines{3}, {&x, &o}, {}};
    for (int i = 0; i < 3; i++) game.turn();
    game.undo(); // X takes the third move back, then plays it again
    while (!game.turn()) { } «play»
    cout << "X wins after " << game.moves.size() << " moves\\n"; }
`,
  antiCpp: `
#include <iostream>
#include <sstream>
#include <string>
using namespace std;

struct Game { // input, rules and printing in one class «one»
    string c = "123456789"; // 9 is part of the code «size»
    istringstream keys{"1 5 2 9 3"}; // moves can only come from here «keys»

    bool wins(char m) { // one line for every line «eight»
        if (c[0] == m && c[1] == m && c[2] == m) return true;
        if (c[3] == m && c[4] == m && c[5] == m) return true;
        if (c[6] == m && c[7] == m && c[8] == m) return true;
        if (c[0] == m && c[3] == m && c[6] == m) return true;
        if (c[1] == m && c[4] == m && c[7] == m) return true;
        if (c[2] == m && c[5] == m && c[8] == m) return true;
        if (c[0] == m && c[4] == m && c[8] == m) return true;
        return c[2] == m && c[4] == m && c[6] == m;
    }
    void play() {
        char mark = 'O';
        for (int cell; !wins(mark) && keys >> cell;) {
            mark = mark == 'X' ? 'O' : 'X';
            c[cell - 1] = mark; // a taken cell is overwritten
            cout << c << "\\n";
        }
        cout << mark << " wins\\n";
    }
};
int main() { Game().play(); }
`,
  go: `
package main

import "fmt"

type Cell struct{ row, col int }
type Player interface{ Next(b *Board) Cell } // a person, a computer or a test «player»
type Human struct{ taps []Cell }
type Computer struct{}
func (h *Human) Next(*Board) Cell { c := h.taps[0]; h.taps = h.taps[1:]; return c }
func (Computer) Next(b *Board) Cell { // takes the last free cell
	i := b.n*b.n - 1; for b.marks[Cell{i / b.n, i % b.n}] != 0 { i-- }
	return Cell{i / b.n, i % b.n}
}
type Board struct { n int; marks map[Cell]int } // the marks: 1 is X, -1 is O, 0 is free «board»
func (b *Board) Put(c Cell, mark int) bool {
	if mark != 0 && b.marks[c] != 0 { return false } // refuse a taken cell «taken»
	b.marks[c] = mark; return true
}
type Lines struct { n int; count map[string]int } // a counter for each row, column and diagonal «count»
func (l *Lines) Add(c Cell, by int) (won bool) { // X adds 1, O takes 1 away
	names := []string{fmt.Sprint("row", c.row), fmt.Sprint("col", c.col)}
	if c.row == c.col { names = append(names, "down") }; if c.row+c.col == l.n-1 { names = append(names, "up") }
	for _, name := range names { l.count[name] += by; won = won || max(l.count[name], -l.count[name]) == l.n } // full? «win»
	return won
}
type Game struct { board *Board; lines *Lines; players [2]Player; moves []Cell } «game»
func (g *Game) Turn() bool {
	mark := 1 - 2*(len(g.moves)%2) // even: X, odd: O «swap»
	cell := g.players[len(g.moves)%2].Next(g.board) // ask, put, save «turn»
	if !g.board.Put(cell, mark) { return false }
	g.moves = append(g.moves, cell)
	return g.lines.Add(cell, mark)
}
func (g *Game) Undo() { «undo»
	c := g.moves[len(g.moves)-1]; g.moves = g.moves[:len(g.moves)-1]
	g.lines.Add(c, -g.board.marks[c]); g.board.Put(c, 0) }
func main() {
	x := &Human{[]Cell{{0, 0}, {0, 1}, {0, 1}, {0, 2}}}
	game := &Game{board: &Board{3, map[Cell]int{}}, lines: &Lines{3, map[string]int{}}, players: [2]Player{x, Computer{}}}
	game.Turn(); game.Turn(); game.Turn(); game.Undo() // X takes the third move back, then plays it again
	for !game.Turn() { } «play»
	fmt.Println("X wins after", len(game.moves), "moves") }
`,
  antiGo: `
package main

import ("fmt"; "strings")

type Game struct { // input, rules and printing in one type «one»
	c    [9]byte // 9 is part of the code «size»
	keys *strings.Reader // moves can only come from here «keys»
}

func (g *Game) wins(m byte) bool { // one line for every line «eight»
	c := g.c
	if c[0] == m && c[1] == m && c[2] == m { return true }
	if c[3] == m && c[4] == m && c[5] == m { return true }
	if c[6] == m && c[7] == m && c[8] == m { return true }
	if c[0] == m && c[3] == m && c[6] == m { return true }
	if c[1] == m && c[4] == m && c[7] == m { return true }
	if c[2] == m && c[5] == m && c[8] == m { return true }
	if c[0] == m && c[4] == m && c[8] == m { return true }
	return c[2] == m && c[4] == m && c[6] == m
}
func main() {
	g := Game{[9]byte([]byte("123456789")), strings.NewReader("1 5 2 9 3")}
	mark := byte('O')
	for cell := 0; !g.wins(mark); {
		fmt.Fscan(g.keys, &cell)
		mark = 'X' + 'O' - mark
		g.c[cell-1] = mark // a taken cell is overwritten
		fmt.Println(string(g.c[:]))
	}
	fmt.Println(string(mark), "wins")
}
`,
  python: `
from collections import Counter

class Human:  # a player has next(): a person, a computer or a test «player»
    def __init__(self, taps): self.taps = iter(taps)
    def next(self, board): return next(self.taps)
class Computer:  # takes the last free cell
    def next(self, board): return max(board.free())

class Board:  # keeps the marks, knows no rules «board»
    def __init__(self, n): self.n, self.marks = n, {}  # 1 is X, -1 is O
    def free(self): return [(r, c) for r in range(self.n) for c in range(self.n) if (r, c) not in self.marks]
    def put(self, cell, mark):
        if cell in self.marks: return False  # refuse a taken cell «taken»
        self.marks[cell] = mark
        return True

class Lines:  # a counter for each row, column and diagonal «count»
    def __init__(self, n): self.n, self.count = n, Counter()
    def add(self, cell, by):  # X adds 1, O takes 1 away
        row, col = cell
        lines = [("row", row), ("col", col)] + ["down"] * (row == col) + ["up"] * (row + col == self.n - 1)
        for line in lines: self.count[line] += by
        return any(abs(self.count[line]) == self.n for line in lines)  # a full line «win»

class Game: «game»
    def __init__(self, n, *players): self.board, self.lines, self.players, self.moves = Board(n), Lines(n), players, []

    def turn(self):
        side = len(self.moves) % 2  # even: X, odd: O «swap»
        cell = self.players[side].next(self.board)  # ask, put, save «turn»
        if not self.board.put(cell, 1 - 2 * side): return False
        self.moves.append(cell)
        return self.lines.add(cell, 1 - 2 * side)

    def undo(self): «undo»
        cell = self.moves.pop()
        self.lines.add(cell, -self.board.marks.pop(cell))

game = Game(3, Human([(0, 0), (0, 1), (0, 1), (0, 2)]), Computer())
for _ in range(3): game.turn()
game.undo()  # X takes the third move back, then plays it again
while not game.turn(): pass «play»
print("X wins after", len(game.moves), "moves:", game.moves)
`,
  antiPython: `
class Game:  # input, rules and printing in one class «one»
    def __init__(self, keys):
        self.c = list("123456789")  # 9 is part of the code «size»
        self.keys = keys  # moves can only come from here «keys»

    def wins(self, m):  # one line for every line «eight»
        c = self.c
        if c[0] == m and c[1] == m and c[2] == m: return True
        if c[3] == m and c[4] == m and c[5] == m: return True
        if c[6] == m and c[7] == m and c[8] == m: return True
        if c[0] == m and c[3] == m and c[6] == m: return True
        if c[1] == m and c[4] == m and c[7] == m: return True
        if c[2] == m and c[5] == m and c[8] == m: return True
        if c[0] == m and c[4] == m and c[8] == m: return True
        return c[2] == m and c[4] == m and c[6] == m

    def play(self):
        mark = "O"
        while not self.wins(mark):
            mark = "O" if mark == "X" else "X"
            self.c[int(next(self.keys)) - 1] = mark  # a taken cell is overwritten
            print("".join(self.c))
        print(mark, "wins")


Game(iter("15293")).play()
`,
  rust: `
type Cell = (usize, usize);

struct Board { n: usize, marks: Vec<Vec<i32>> } // the marks: 1 is X, -1 is O, 0 is free «board»
impl Board {
    fn put(&mut self, (row, col): Cell, mark: i32) -> bool {
        if mark != 0 && self.marks[row][col] != 0 { return false; } // refuse a taken cell «taken»
        self.marks[row][col] = mark; true }
}
trait Player { fn next(&mut self, board: &Board) -> Cell; } // a person, a computer or a test «player»
struct Human(std::vec::IntoIter<Cell>);
impl Player for Human { fn next(&mut self, _: &Board) -> Cell { self.0.next().unwrap() } }
struct Computer; // takes the last free cell
impl Player for Computer {
    fn next(&mut self, b: &Board) -> Cell { (0..b.n * b.n).rev().map(|i| (i / b.n, i % b.n)).find(|&(r, c)| b.marks[r][c] == 0).unwrap() } }
struct Lines { rows: Vec<i32>, cols: Vec<i32>, slant: [i32; 2] } // a counter for each line «count»
impl Lines {
    fn add(&mut self, (row, col): Cell, by: i32) -> bool { // X adds 1, O takes 1 away
        let n = self.rows.len();
        self.rows[row] += by; self.cols[col] += by;
        if row == col { self.slant[0] += by; } if row + col == n - 1 { self.slant[1] += by; }
        [self.rows[row], self.cols[col], self.slant[0], self.slant[1]].iter().any(|x| x.abs() == n as i32) } // full? «win»
}
struct Game { board: Board, lines: Lines, players: [Box<dyn Player>; 2], moves: Vec<Cell> } «game»
impl Game {
    fn turn(&mut self) -> bool {
        let side = self.moves.len() % 2; // even: X, odd: O «swap»
        let (cell, mark) = (self.players[side].next(&self.board), if side == 0 { 1 } else { -1 }); // ask, put, save «turn»
        if !self.board.put(cell, mark) { return false; }
        self.moves.push(cell);
        self.lines.add(cell, mark) }
    fn undo(&mut self) { «undo»
        let cell = self.moves.pop().unwrap();
        self.lines.add(cell, -self.board.marks[cell.0][cell.1]); self.board.put(cell, 0); } }
fn main() {
    let x = Human(vec![(0, 0), (0, 1), (0, 1), (0, 2)].into_iter());
    let lines = Lines { rows: vec![0; 3], cols: vec![0; 3], slant: [0; 2] };
    let mut game = Game { board: Board { n: 3, marks: vec![vec![0; 3]; 3] }, lines, players: [Box::new(x), Box::new(Computer)], moves: vec![] };
    for _ in 0..3 { game.turn(); }
    game.undo(); // X takes the third move back, then plays it again
    while !game.turn() {} «play»
    println!("X wins after {} moves", game.moves.len()); }
`,
  antiRust: `
struct Game { // input, rules and printing in one type «one»
    c: [char; 9], // 9 is part of the code «size»
    keys: std::vec::IntoIter<usize>, // moves can only come from here «keys»
}

impl Game {
    fn wins(&self, m: char) -> bool { // one line for every line «eight»
        let c = self.c;
        if c[0] == m && c[1] == m && c[2] == m { return true; }
        if c[3] == m && c[4] == m && c[5] == m { return true; }
        if c[6] == m && c[7] == m && c[8] == m { return true; }
        if c[0] == m && c[3] == m && c[6] == m { return true; }
        if c[1] == m && c[4] == m && c[7] == m { return true; }
        if c[2] == m && c[5] == m && c[8] == m { return true; }
        if c[0] == m && c[4] == m && c[8] == m { return true; }
        c[2] == m && c[4] == m && c[6] == m
    }
}
fn main() {
    let mut game = Game { c: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], keys: vec![1, 5, 2, 9, 3].into_iter() };
    let mut mark = 'O';
    while !game.wins(mark) {
        mark = if mark == 'X' { 'O' } else { 'X' };
        game.c[game.keys.next().unwrap() - 1] = mark; // a taken cell is overwritten
        println!("{}", game.c.iter().collect::<String>());
    }
    println!("{mark} wins");
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
