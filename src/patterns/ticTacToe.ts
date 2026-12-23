import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

type Mark = "X" | "O";
type Cell = readonly [row: number, column: number];
const X_MOVES: Cell[] = [[1, 1], [1, 2], [1, 3]];
const at = (cell: Cell) => `row ${cell[0]}, column ${cell[1]}`;

function screen(s: Scene) {
  s.uml("app", 0, 0, { title: "Main", stereotype: "client", icon: "phone", note: "Shows the board" });
}

function build(config: PatternConfig): SimStep[] {
  const computer = readString(config, "rival", ["friend", "computer"], "friend") === "computer";
  const taken = readBool(config, "taken");
  const undo = readBool(config, "undo");
  const oMoves: Cell[] = computer ? [[3, 3], [3, 2]] : [[2, 2], [3, 3]];
  const rival = computer ? { id: "bot", name: "the computer", start: "The computer" } : { id: "human", name: "your friend", start: "Your friend" };
  const marks = new Map<string, Mark>();
  const s = new Scene();
  const showBoard = (last?: number) => {
    for (const row of [1, 2, 3]) {
      const value = [1, 2, 3].map((column) => marks.get(`${row},${column}`) ?? "·").join("  ");
      s.prop("board", `row ${row}`, value, row === last ? "accent" : undefined);
    }
  };
  const put = (cell: Cell, mark: Mark) => {
    marks.set(cell.join(","), mark);
    showBoard(cell[0]);
    s.prop("history", "moves", marks.size);
  };

  screen(s);
  s.uml("game", 0, 0, {
    title: "Game",
    stereotype: "class",
    icon: "workflow",
    props: [{ key: "whose turn", value: "X" }],
    methods: ["turn()", "undo()"],
  });
  s.edge("app-game", "app", "game");
  s.step({
    title: "Ask before you draw",
    narrative: "Everybody knows the rules, so ask about the rest. Always 3 × 3? Can the **computer** play? Can I take a move back?",
    insight: "The game is easy on purpose. They want to see how you split the code, not whether you can play.",
    code: "game",
    active: ["app", "game"],
  });

  s.uml("board", 0, 0, { title: "Board", stereotype: "class", icon: "grid", props: [{ key: "size", value: "3 × 3" }], methods: ["put(cell, mark)"] });
  showBoard();
  s.edge("game-board", "game", "board", { variant: "compose" });
  s.step({
    title: "The board only keeps the marks",
    narrative: "`Board` knows what is in each cell. It doesn't know whose turn it is, or what winning means.",
    insight: "The size is a number you pass in. Nothing in the code says 3.",
    code: "board",
    active: ["game", "board"],
  });

  s.uml("player", 0, 0, { title: "Player", stereotype: "interface", icon: "network", methods: ["next(board)"] });
  s.uml("human", 0, 0, { title: "Human", stereotype: "class", icon: "users", props: [{ key: "plays", value: computer ? "X" : "X and O" }], methods: ["next(board)"] });
  s.uml("bot", 0, 0, { title: "Computer", stereotype: "class", icon: "settings", props: [{ key: "plays", value: computer ? "O" : "not today" }], methods: ["next(board)"] });
  s.edge("game-player", "game", "player", { variant: "compose", label: "asks 2 of them" });
  s.edge("human-player", "human", "player", { variant: "inherit" });
  s.edge("bot-player", "bot", "player", { variant: "inherit" });
  s.step({
    title: "A player is anyone who can pick a cell",
    narrative: "The game asks a `Player`: *where do you want to go?* A **person** taps the screen. The **computer** thinks. The game can't tell them apart.",
    insight: "In a test, a third kind of player reads its moves from a list. No taps needed.",
    code: "player",
    active: ["game", "player", "human", "bot"],
  });

  s.uml("history", 0, 0, { title: "History", stereotype: "class", icon: "partition", props: [{ key: "moves", value: "0" }] });
  s.edge("game-history", "game", "history", { variant: "compose" });
  put(X_MOVES[0], "X");
  s.prop("game", "whose turn", "O", "accent");
  s.mem("move 1", `X at ${at(X_MOVES[0])}`, "new");
  s.step({
    title: "X takes the corner",
    narrative: "One turn is always the same: **ask** the player, **put** the mark, **save** the move, then it's the other one's turn.",
    insight: "The number of saved moves says whose turn it is: even is X, odd is O. You don't need another variable.",
    code: "turn",
    active: ["game", "board", "history"],
    packet: { edge: "game-board", label: "X", tone: "success" },
    traffic: [{ edge: "game-history", label: "save", delay: 0.4 }],
    calls: { game: "turn()", board: "put(cell, mark)" },
  });

  if (taken) {
    s.mem("O tries", `${at(X_MOVES[0])}: taken`, "error");
    s.step({
      title: `${rival.start} picks a taken cell`,
      narrative: "`put()` looks first, and answers **no**. Nothing is saved, so it's still O's turn. The game asks again.",
      insight: "The board guards its own cells. Then no player, not even a badly written one, can cheat.",
      code: "taken",
      active: ["game", "board", rival.id],
      packet: { edge: "game-board", label: "taken", tone: "danger", reverse: true },
      calls: { board: "put(cell, mark)" },
    });
    s.free("O tries");
  }

  put(oMoves[0], "O");
  s.prop("game", "whose turn", "X", "accent");
  s.mem("move 2", `O at ${at(oMoves[0])}`, "new");
  s.step({
    title: `Now ${rival.name} plays O`,
    narrative: computer ? "`Computer` looks at the board and takes the last free cell. It's not clever, but it's a fair start." : "The same `turn()` runs again, with the other player.",
    insight: computer ? "Want a stronger one? Write a new class. The game stays the same." : "Switch to **Computer** above: only the object behind `Player` changes.",
    code: "swap",
    active: ["game", "player", rival.id],
    packet: { edge: "game-player", label: "your move?" },
    traffic: [{ edge: `${rival.id}-player`, label: `${oMoves[0].join(", ")}`, tone: "success", delay: 0.5 }],
    calls: { game: "turn()", player: "next(board)", [rival.id]: "next(board)" },
  });

  put(X_MOVES[1], "X");
  s.uml("lines", 0, 0, { title: "Lines", stereotype: "class", icon: "chart", props: [{ key: "row 1", value: "+2", tone: "accent" }], methods: ["add(cell, by)"] });
  s.edge("game-lines", "game", "lines", { variant: "compose" });
  s.prop("game", "whose turn", "O", "accent");
  s.mem("row 1", "+2", "ref");
  s.step({
    title: "Count, don't search",
    narrative: "Each row, column and diagonal has a **counter**. X adds 1, and O takes 1 away. X now has two marks in row 1, so its counter says **+2**.",
    insight: "Most people check the whole board after each move. With counters, you look at 4 numbers at most, on a board of any size.",
    code: "count",
    active: ["game", "lines", "board"],
    packet: { edge: "game-lines", label: "+1", tone: "success" },
    calls: { lines: "add(cell, by)" },
  });

  if (undo) {
    marks.delete(X_MOVES[1].join(","));
    showBoard(1);
    s.prop("history", "moves", marks.size, "warning").prop("lines", "row 1", "+1", "warning").prop("game", "whose turn", "X", "accent");
    s.mem("row 1", "+1", "ref");
    s.step({
      title: "Take a move back",
      narrative: "`undo()` takes the last move from the `History`, clears that cell, and changes the counter back to **+1**.",
      insight: "It costs almost nothing, because every move was saved. That's the **Command** idea.",
      code: "undo",
      active: ["game", "history", "board", "lines"],
      packet: { edge: "game-history", label: "last move", tone: "warning", reverse: true },
      calls: { game: "undo()" },
    });
    put(X_MOVES[1], "X");
  }

  put(oMoves[1], "O");
  put(X_MOVES[2], "X");
  s.prop("lines", "row 1", "+3", "success").prop("game", "whose turn", "nobody, X won", "success");
  s.mem("row 1", "+3 → X wins", "new");
  s.step({
    title: "Three in a row",
    narrative: `O plays ${at(oMoves[1])}. Then X fills row 1, and its counter reaches **+3**. That's the size of the board, so **X wins**.`,
    insight: "+3 means X, and -3 means O. If all 9 cells are full and nobody has 3, it's a draw.",
    code: "win",
    active: ["game", "lines", "board"],
    packet: { edge: "game-lines", label: "+3", tone: "success", reverse: true },
    calls: { game: "turn()", lines: "add(cell, by)" },
  });

  s.mem("next question", "now make it chess", "ref");
  s.step({
    title: "\"Good. Now make it chess.\"",
    narrative: "`Game`, `Player` and `History` stay. The board gets **pieces**, and each piece knows how it may move. `Lines` is swapped for a check for *checkmate*.",
    insight: "That's why we split it. If the classes are cut well, the next game is mostly new code and little edited code.",
    code: "play",
    active: ["game", "player", "history", "board"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  screen(s);
  s.uml("game", 0, 0, {
    title: "Game",
    stereotype: "god",
    icon: "workflow",
    tone: "danger",
    props: [{ key: "does", value: "input, rules, printing", tone: "danger" }],
    methods: ["play()", "wins(mark)"],
  });
  s.uml("keyboard", 0, 0, { title: "Keyboard", stereotype: "external", icon: "phone" });
  s.uml("print", 0, 0, { title: "Screen", stereotype: "external", icon: "dashboard" });
  s.edge("app-game-x", "app", "game", { variant: "chaos" });
  s.edge("game-keyboard-x", "game", "keyboard", { variant: "chaos", label: "reads" });
  s.edge("game-print-x", "game", "print", { variant: "chaos", label: "prints" });
  s.step({
    title: "One class plays everything",
    narrative: "`Game` reads the keyboard, keeps the cells, checks the winner and prints. It works in ten minutes.",
    insight: "Then the interviewer asks for one small change.",
    code: "one",
    active: ["game", "keyboard", "print"],
  });
  s.prop("game", "win check", "8 if lines", "danger");
  s.step({
    title: "Eight ifs to find a winner",
    narrative: "Three rows, three columns, two diagonals: each has its own `if`, with the cells typed by hand.",
    insight: "A typo in one of them is hard to see. The game just doesn't end sometimes.",
    code: "eight",
    active: ["game"],
    calls: { game: "wins(mark)" },
  });
  s.prop("game", "4 × 4 board", "10 other lines", "danger");
  s.mem("change", "the whole class", "error");
  s.step({
    title: "\"Can the board be 4 × 4?\"",
    narrative: "The number 9 and the eight lines are written into the code. A bigger board means writing **all of it** again.",
    insight: "When a number is part of the question, make it a value you pass in.",
    code: "size",
    active: ["game"],
  });
  s.prop("game", "computer", "no place for it", "danger");
  s.mem("test", "waits for a key", "error");
  s.step({
    title: "\"Can the computer play?\"",
    narrative: "Moves can only come from the **keyboard**. There's no place to plug in a computer. A test can't play either: it would wait for a key.",
    insight: "Code that reads input directly is hard to reuse and hard to test.",
    code: "keys",
    active: ["game", "keyboard"],
    packet: { edge: "game-keyboard-x", label: "waiting", tone: "danger" },
    calls: { game: "play()" },
  });
  return s.steps;
}

export const ticTacToe: PatternDefinition = {
  ...lessonInfo("ticTacToe"),
  intent: "A small game with a big purpose: it shows how you split code. A board, players you can swap, a fast way to see who won, and moves you can take back.",
  controls: [
    {
      type: "select",
      key: "rival",
      label: "Play against",
      options: [
        { value: "friend", label: "A friend", icon: "users" },
        { value: "computer", label: "Computer", icon: "settings" },
      ],
    },
    { type: "toggle", key: "taken", label: "O picks a taken cell", icon: "lock" },
    { type: "toggle", key: "undo", label: "Take a move back", icon: "reset" },
  ],
  defaultConfig: { rival: "friend", taken: false, undo: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/ticTacToe"),
  anti: { title: "One class plays everything", build: buildAnti },
  guide: {
    useWhen: [
      "Any game with turns: tic-tac-toe, chess, Connect Four, cards.",
      "The same rules must work with a person, a computer or a test.",
      "People want to undo, replay or save what happened.",
    ],
    avoidWhen: [
      "It's a fast game with things moving all the time. That needs a loop with a clock, not turns.",
      "You only want to show a finished game. A list of moves is enough.",
      "You'd build a clever computer player first. Get two people playing, then improve it.",
    ],
    related: [
      { id: "strategy", note: "Each `Player` is a Strategy for choosing a cell." },
      { id: "command", note: "Saved moves are what makes undo and replay easy." },
      { id: "memento", note: "Another way to undo: save the whole board instead of the last move." },
      { id: "state", note: "Bigger games have phases, such as *waiting*, *playing* and *over*." },
    ],
  },
  interview: {
    pitch:
      "I split it into four parts. `Board` keeps the marks and refuses a taken cell. `Player` is an interface with one method, so a person, a computer or a test can play. `Lines` has a counter for each row, column and diagonal: X adds 1 and O takes 1 away, and whoever reaches the board size wins. `Game` runs the turns and saves each move, so undo is easy.",
    followUps: [
      {
        level: "beginner",
        q: "Why is `Player` an interface?",
        a: "Because the game shouldn't care **who** plays. It only needs the next cell. A person, a computer and a test each give one in their own way.",
      },
      {
        level: "beginner",
        q: "How do you know it's a draw?",
        a: "The number of saved moves is the same as the number of cells, and nobody has won. I check for a winner first, because the last move can also be the winning one.",
      },
      {
        level: "experienced",
        q: "How do the counters work?",
        a: "One number for each line. X adds 1, O takes 1 away. In a line with both marks the number can never reach the size. After a move I change the row, the column and maybe the diagonals. So the work is the same for a 3 × 3 and a 1000 × 1000 board.",
      },
      {
        level: "experienced",
        q: "How would you make the computer play well?",
        a: "It tries each free cell, imagines the best answer of the other side, and goes on until the game ends. This is called **minimax**. Tic-tac-toe is small enough to try everything. In chess you stop after a few moves and guess how good the board is.",
      },
      {
        level: "experienced",
        q: "Undo: save the moves or save the board?",
        a: "Moves are tiny, and undoing one here is easy. A full copy of the board is simpler when a move is hard to reverse, but uses more memory. For chess I'd save the move together with the piece that was taken.",
      },
      {
        level: "senior",
        q: "Now design chess. What stays, and what is new?",
        a: "`Game`, `Player` and `History` stay. New: a `Piece` with `movesFrom(cell, board)`, one class for each kind. Some rules need more than one piece, such as *you may not leave your king in check*. I'd put those in a separate rules class, and not in the pieces.",
      },
      {
        level: "senior",
        q: "Two people play over the internet. What changes?",
        a: "The **server** owns the game and checks every move, because a phone can be changed by its user. Each move carries its number, so a copy that arrives twice is ignored. An open connection, such as a WebSocket, sends each move to the other player at once.",
      },
      {
        level: "senior",
        q: "A million games run at the same time. Where do they live?",
        a: "A game is small, so one server can keep many thousands in memory. All moves of one game go to the **same** server, chosen by the game's id. Each move is also saved in a list in a database, so another server can replay it after a crash.",
      },
    ],
    tradeoffs: [
      "Counters are fast, but they must be changed back on undo. Checking the lines again is slower and can't get out of step.",
      "Four small classes are easy to change, but too much for a game that will never grow. Say why you do it.",
      "A board of numbers is quick. A `Piece` class for each kind is easier to extend, as in chess.",
    ],
  },
  refactor: [
    {
      title: "Move the cells into a Board",
      narrative: "The nine cells leave `Game`. `Board` gets a size, and refuses a cell that is taken.",
      insight: "A 4 × 4 board is now one number.",
      code: "board",
      add: ["board"],
      wire: ["game-board"],
    },
    {
      title: "Ask a Player, not the keyboard",
      narrative: "`Game` no longer reads keys. It asks a `Player`, and a person is only one kind.",
      insight: "The computer and the tests can play now.",
      code: "player",
      cut: ["keyboard"],
      add: ["player", "human", "bot"],
      wire: ["game-player", "human-player", "bot-player"],
    },
    {
      title: "Count the lines",
      narrative: "The eight `if`s become counters in `Lines`.",
      insight: "Less code, faster, and it works for every size.",
      code: "count",
      add: ["lines"],
      wire: ["game-lines"],
    },
    {
      title: "Save the moves, and stop printing",
      narrative: "Each move goes into a `History`. `Main` shows the board, so `Game` holds only the rules.",
      insight: "Now the same game can run on a phone, on a website or in a test.",
      code: "turn",
      cut: ["print", "app-game-x"],
      add: ["game", "history", "app"],
      wire: ["game-history", "app-game"],
    },
  ],
};
