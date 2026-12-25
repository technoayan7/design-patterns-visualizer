import { sketch } from "../sketch";
import type { CourseContent } from "../types";

export const content: CourseContent = {
  "lexer-and-types": {
    points: [
      "To the computer, your file is one long text. First the **lexer** cuts it into small pieces, called **tokens**: names, numbers, signs like `:=`, words like `func`.",
      "Then the **parser** checks that the pieces are in an order Go allows, like the grammar of a sentence.",
      "Then the **type checker** checks that things fit together. A text can't be added to a number.",
      "All of this happens **before the program runs**, so you find these mistakes on your laptop, not your users.",
    ],
    diagram: sketch((s) => {
      s.box("lexer", "Lexer", "Cuts into tokens", "split", { reads: "total := 40 + 2", tokens: "none yet" });
      s.box("parser", "Parser", "Checks the order", "branch", { result: "none yet" });
      s.box("types", "Type checker", "Checks what fits", "badge", { result: "none yet" });
      s.line("lexer", "parser").line("parser", "types");
      s.prop("lexer", "tokens", "5", "success").prop("parser", "result", "a valid line", "success").prop("types", "result", "total is an int", "success");
      s.show("A correct line", "The lexer finds five tokens: `total`, `:=`, `40`, `+` and `2`. The parser accepts their order, and the type checker works out that `total` is an `int`.", { send: [["lexer", "parser", "5 tokens"], ["parser", "types", "name := sum", "success"]] });
      s.prop("lexer", "reads", "total := \"40\" + 2", "warning").prop("types", "result", "text + number", "danger");
      s.show("The same shape, but it doesn't fit", "Now `\"40\"` is a text. The pieces and their order are fine, so only the type checker notices. You get an error and no program.", { send: [["lexer", "parser", "5 tokens"], ["parser", "types", "name := sum", "danger"]] });
    }),
    mixup: "**\"Go has no semicolons.\"** It has, but the lexer adds them for you at the end of a line. That's why the `{` must be on the same line as `func` or `if`. On the next line, it would come after a hidden semicolon, and Go reports an error.",
    ask: { q: "In x := 5 you never wrote a type. Can x hold a text later?", a: "No. Go works out the type once, from the first value, and `x` stays an `int` for good. `x = \"five\"` doesn't compile. You save typing, but the type is as fixed as if you had written `var x int = 5`. This is called **static typing**." },
  },
  variables: {
    points: [
      "`var count int` makes a variable. Inside a function you can also write `count := 3`, and Go works out the type.",
      "A variable without a value gets the **zero value** of its type: `0`, `\"\"`, `false`, or `nil` for things like pointers and maps. There's never random data in it.",
      "The types you need most: `int`, `float64`, `string`, `bool`, and `byte` for raw data.",
      "Go doesn't change types by itself. To multiply an `int` by a `float64`, you convert one of them.",
      "An unused variable inside a function is an error, not a warning.",
    ],
    code: { lang: "go", text: `var count int // 0, the zero value
count = 3     // = changes a variable, := makes a new one

name, price := "Mug", 9.5       // string and float64
total := float64(count) * price // convert first
fmt.Println(name, total)        // Mug 28.5

fmt.Println(7/2, 7.0/2, int(price)) // 3 3.5 9: an int drops the rest` },
    mixup: "**`:=` inside `{ }` makes a new variable, even if the name exists outside.** You set `err := save()` inside an `if`, and the `err` outside stays `nil`. This is called **shadowing**. To change the outer one, use `=`.",
    ask: { q: "What does len(\"café\") give?", a: "5, not 4. A string is a row of **bytes**, and `é` needs two bytes in UTF-8. To count characters, use `utf8.RuneCountInString`. A `for … range` loop over a string also goes character by character. Go calls such a character a **rune**." },
  },
  fmt: {
    points: [
      "`Println` prints values with spaces between them and a new line at the end.",
      "`Printf` fills gaps in a text. The gaps are called **verbs** and start with `%`. You add the new line yourself: `\\n`.",
      "`Sprintf` does the same, but gives you the text instead of printing it.",
      "`Errorf` makes an error. With `%w`, the original error stays inside, so others can still find it.",
    ],
    compare: {
      heads: ["What it shows", "Example"],
      rows: [
        ["`%v`", "The value, for any type", "`{Mug 9}`"],
        ["`%+v`", "A struct with its field names", "`{Name:Mug Price:9}`"],
        ["`%T`", "The type", "`main.Product`"],
        ["`%d`", "A whole number", "`9`"],
        ["`%.2f`", "A number with 2 decimals", "`9.50`"],
        ["`%q`", "A text in quotes", "`\"Mug\"`"],
      ],
    },
    code: { lang: "go", text: `p := Product{Name: "Mug", Price: 9}
fmt.Printf("%v | %+v | %T\\n", p, p, p)
// {Mug 9} | {Name:Mug Price:9} | main.Product

label := fmt.Sprintf("%-6s|%4d", p.Name, p.Price) // widths, for tables
fmt.Println(label)                                // Mug   |   9` },
    mixup: "**A wrong verb doesn't stop the program.** `Printf(\"%d\", \"seven\")` prints `%!d(string=seven)`. If you see `%!` in your logs, a verb and its value don't match. `go vet` finds most of these before you run the program.",
  },
  "constants-iota": {
    points: [
      "A `const` can never change, and its value must be known when the program is built. So numbers, texts and booleans work, but a list or the result of a normal function doesn't.",
      "Go has no `enum` keyword. You make your own type and a group of constants for it.",
      "**`iota`** counts the lines in a `const` group: 0, 1, 2. The lines below repeat the first one, so you write it only once.",
    ],
    code: { lang: "go", text: `type Status int

const (
	Unknown Status = iota // 0
	Paid                  // 1
	Shipped               // 2
)

func (s Status) String() string {
	return [...]string{"unknown", "paid", "shipped"}[s]
}

fmt.Println(Shipped)        // shipped, thanks to String()
fmt.Printf("%d\\n", Shipped) // 2` },
    mixup: "**Don't add a new name in the middle.** All numbers below it move up by one. If you saved `2` in a database for \"shipped\", it now means something else. Add new names at the end, or save the text.",
    ask: { q: "time.Sleep(2 * time.Second) works. With n := 2, n * time.Second doesn't compile. Why?", a: "A plain `2` in the code has no fixed type yet, so it becomes whatever is needed, here a `time.Duration`. The variable `n` is already an `int`, and Go doesn't mix types. Write `time.Duration(n) * time.Second`." },
  },
  "comma-ok": {
    points: [
      "Some operations can give a second answer: did it work? By habit, people call it `ok`.",
      "**Map**: `v, ok := prices[\"mug\"]` tells you whether the key is there.",
      "**Type assertion**: `s, ok := x.(string)` asks whether the value inside an interface is a `string`.",
      "**Channel**: `v, ok := <-ch` gives `false` when the channel is closed and empty.",
    ],
    code: { lang: "go", text: `stock := map[string]int{"mug": 0}

n := stock["bowl"]     // 0, but is it sold out or unknown?
n, ok := stock["bowl"] // 0 false: we don't sell bowls
fmt.Println(n, ok)

if n, ok := stock["mug"]; ok {
	fmt.Println("known, in stock:", n) // known, in stock: 0
}

var x any = "hello"
s, isText := x.(string) // "hello" true
i, isInt := x.(int)     // 0 false
fmt.Println(s, isText, i, isInt)` },
    mixup: "**Leaving out `ok` is not always harmless.** A map just gives you the zero value. But `x.(int)` with the wrong type stops the program with a **panic**. When you aren't sure of the type, always ask for `ok`.",
  },
  pointers: {
    points: [
      "Every variable lives at an address in memory. A **pointer** is a value that holds such an address, like a note with a house number on it.",
      "`&x` gives the address of `x`. `*p` goes to the address and reads or changes what's there.",
      "Go passes **copies** to functions. If a function should change your variable, give it the address.",
      "A pointer that points nowhere is `nil`. Using `*p` on it stops the program with a panic.",
    ],
    diagram: sketch((s) => {
      s.box("main", "main()", "Owns the variable", "code", { stock: "5" });
      s.box("copy", "sellCopy(n int)", "Gets a copy", "doc", { n: "nothing yet" });
      s.box("ptr", "sell(p *int)", "Gets an address", "signpost", { p: "nothing yet" });
      s.line("main", "copy").line("main", "ptr");
      s.prop("copy", "n", "4", "warning");
      s.show("A copy: nothing changes for you", "`sellCopy(stock)` gets its own 5 and makes it 4. Then the function ends, and its copy is gone. `stock` is still 5.", { send: [["main", "copy", "5", "warning"]] });
      s.prop("ptr", "p", "where stock lives", "accent").prop("main", "stock", "4", "success");
      s.show("An address: the real one changes", "`sell(&stock)` gets the house number. With `*p = *p - 1` it goes to that place and changes `stock` itself.", { send: [["main", "ptr", "&stock"], ["ptr", "main", "*p = 4", "success"]] });
      s.prop("ptr", "p", "nil", "danger");
      s.show("No address: panic", "`sell(nil)` gets an empty note. There's no place to go to, so the program stops. Check `p != nil` when it can be empty.", { send: [["main", "ptr", "nil", "danger"]] });
    }),
    code: { lang: "go", text: `func sellCopy(n int) { n-- }  // changes only its copy
func sell(p *int)    { *p-- } // changes the caller's variable

stock := 5
sellCopy(stock)
fmt.Println(stock) // 5
sell(&stock)
fmt.Println(stock) // 4` },
    ask: { q: "Is it safe to return the address of a variable that was made inside the function?", a: "Yes, in Go it is. The compiler sees that the variable is still needed and keeps it in the part of memory called the **heap**. When nobody points to it any more, the garbage collector cleans it up. In C, the same code would be a serious bug." },
  },
  arrays: {
    points: [
      "An array holds a **fixed number** of values of one type: `[3]int` is always three numbers.",
      "The size is part of the type. `[3]int` and `[4]int` are two different types, and you can't assign one to the other.",
      "`b := a` copies **all** values. Changing `b` doesn't change `a`.",
      "In daily work you'll mostly use slices. Arrays are for things with a fixed size, such as a chess board or a checksum.",
    ],
    compare: {
      heads: ["Array `[3]int`", "Slice `[]int`"],
      rows: [
        ["Size", "Fixed, part of the type", "Can grow"],
        ["`b := a`", "Copies every value", "Both look at the same values"],
        ["Compare with `==`", "Yes", "No, use `slices.Equal`"],
        ["Zero value", "`[0 0 0]`", "`nil`, with length 0"],
      ],
    },
    code: { lang: "go", text: `a := [3]int{1, 2, 3}
b := a // a full copy
b[0] = 99
fmt.Println(a, b, a == b) // [1 2 3] [99 2 3] false

days := [...]string{"Mon", "Tue"} // Go counts for you: [2]string
fmt.Println(len(days))            // 2` },
    mixup: "**`[]int{1, 2, 3}` is not an array.** Without a number or `...` in the brackets, it's a slice. The two look almost the same, but they behave differently when you copy them or give them to a function.",
  },
  slices: {
    points: [
      "A slice is a small **window onto an array**. It holds three things: where it starts, how many items you see (`len`), and how many fit (`cap`).",
      "`append` adds an item. If there's room, it writes into the same array. If not, it makes a larger array and copies everything over.",
      "So always keep the result: `s = append(s, x)`.",
      "`a[1:3]` is a new window onto the **same** array: items 1 and 2, without 3.",
      "If you know the size, `make([]int, 0, 100)` gets the room once instead of moving many times.",
    ],
    diagram: sketch((s) => {
      s.box("a", "a", "Slice", "eye", { "len / cap": "3 / 4" }).box("b", "b := a[:2]", "Slice", "eye", { "len / cap": "2 / 4" });
      s.box("arr", "Array 1", "Room for 4", "memory", { values: "1 2 3 _" });
      s.box("arr2", "Array 2", "Not there yet", "memory", { values: "nothing" });
      s.line("a", "arr").line("b", "arr");
      s.show("Two windows, one array", "`b` is not a copy. It looks at the first two places of the array that `a` looks at.", { lit: ["a", "b", "arr"] });
      s.prop("arr", "values", "1 2 99 _", "danger").prop("b", "len / cap", "3 / 4");
      s.show("append(b, 99) writes into a", "`b` sees 2 items, but there's room for 4. So `append` uses the next place, and that's where `a` had its 3. Now `a` is `[1 2 99]`.", { send: [["b", "arr", "write 99", "danger"]] });
      s.unline("a", "arr").line("a", "arr2").prop("a", "len / cap", "5 / 8", "success").prop("arr2", "values", "1 2 99 4 5", "success").patchInfra("arr2", { caption: "Room for 8" });
      s.show("append(a, 4, 5) needs more room", "Five items don't fit into four places. Go makes a larger array, copies the values, and `a` now looks there.", { send: [["a", "arr2", "copy, then add 4 5", "success"]] });
      s.prop("arr2", "values", "7 2 99 4 5", "warning");
      s.show("From now on they are separate", "`a[0] = 7` changes only array 2, and `b` still sees 1. So whether two slices share depends on the free room.", { send: [["a", "arr2", "a[0] = 7"]], lit: ["a", "b", "arr", "arr2"] });
    }),
    code: { lang: "go", text: `a := make([]int, 3, 4) // length 3, room for 4
copy(a, []int{1, 2, 3})
b := a[:2]
b = append(b, 99)
fmt.Println(a, b) // [1 2 99] [1 2 99]: a changed too!

c := slices.Clone(a[:2]) // a real copy
c = append(c, 50)
fmt.Println(a, c) // [1 2 99] [1 2 50]` },
    mixup: "**\"A function can add to my slice.\"** It can change the items you see, because it looks at the same array. But your `len` doesn't change, so you don't see what it appended. Let the function return the new slice.",
    ask: { q: "Is there a difference between a nil slice and an empty one?", a: "In most code, no: both have length 0, and `append` and `range` work with both. The difference shows in JSON. With `encoding/json`, a `nil` slice becomes `null` and an empty one becomes `[]`. To check for \"no items\", use `len(s) == 0`, which covers both." },
  },
  maps: {
    points: [
      "A map finds a value by its key, like a coat check: you give the number and get the coat. This stays fast, even with a million entries.",
      "A key that isn't there gives the zero value, not an error. Use `v, ok := m[k]` to know the difference.",
      "The order of a `range` loop is **random on purpose**. Sort the keys if the order matters.",
      "A map isn't copied when you pass it to a function. Both sides see the same entries.",
    ],
    code: { lang: "go", text: `count := map[string]int{}
for _, word := range []string{"tea", "cup", "tea"} {
	count[word]++ // starts at 0 by itself
}
delete(count, "milk") // no error if it isn't there

for _, key := range slices.Sorted(maps.Keys(count)) {
	fmt.Println(key, count[key]) // cup 1, then tea 2
}

var empty map[string]int
fmt.Println(empty["tea"]) // 0: reading a nil map is fine
empty["tea"] = 1          // panic: assignment to entry in nil map` },
    mixup: "**\"Each goroutine uses a different key, so it's safe.\"** It isn't. When one goroutine writes while others read or write, Go can stop the whole program with `fatal error: concurrent map writes`, and `recover` can't catch that. Protect the map with a `sync.Mutex`.",
    ask: { q: "users[\"asha\"].Age = 32 doesn't compile when the map holds structs. Why?", a: "A map gives you a **copy** of the value, and a change to that copy would be lost, so Go refuses. Take the struct out, change it, and put it back. Or store pointers, `map[string]*User`, and then the line works. In that case, check first that the user exists, because a missing key gives `nil`." },
  },
  structs: {
    points: [
      "A struct puts values that belong together under one name, like the fields on a form.",
      "A field with a **capital letter** can be used from other packages. A small letter keeps it private to its own package.",
      "`b := a` copies the whole struct. To share one, use a pointer: `p := &a`. You can still write `p.Name`.",
      "**Embedding**: write a type without a field name, and its fields and methods can be used directly.",
      "**Tags** are notes behind a field, such as `json:\"name\"`. Other packages read them.",
    ],
    code: { lang: "go", text: `type Address struct{ City string }

type User struct {
	Name    string \`json:"name"\` // a tag, read by encoding/json
	age     int    // small letter: private to this package
	Address        // embedded
}

u := User{Name: "Asha", Address: Address{City: "Pune"}}
fmt.Println(u.City) // Pune: short for u.Address.City

v := u // a copy
v.Name = "Ben"
fmt.Println(u.Name, v.Name, u.age) // Asha Ben 0` },
    mixup: "**Embedding is not inheritance.** A `User` *has* an `Address`, it isn't one. You can't pass a `User` to a function that wants an `Address`. And if you copy a struct that contains a slice or a map, both copies still share its items.",
  },
  conditionals: {
    points: [
      "`if` needs no round brackets, but always the curly ones.",
      "The condition must be a `bool`. `if count` doesn't compile, so write `if count > 0`.",
      "You can make a variable right in the `if`. It exists only there and in its `else`.",
      "Go people avoid `else`: deal with the problem first, `return`, and keep the normal way on the left side.",
    ],
    code: { lang: "go", text: `if n, err := strconv.Atoi("42"); err != nil {
	fmt.Println("not a number")
} else {
	fmt.Println(n + 1) // 43
}

switch day := "Sun"; day {
case "Sat", "Sun": // several values in one case
	fmt.Println("closed")
default:
	fmt.Println("open")
}

age := 16
switch { // no value: the first true case wins
case age < 12:
	fmt.Println("child")
case age < 18:
	fmt.Println("teen") // teen
default:
	fmt.Println("adult")
}` },
    mixup: "**A `case` doesn't run on into the next one.** In Java or C you often need `break`. In Go, each case ends by itself. If you really want the next one too, write `fallthrough`. And a `break` in a `switch` leaves only the `switch`, not the loop around it.",
  },
  loops: {
    points: [
      "Go has one loop word: **`for`**. There is no `while`.",
      "`range` goes over slices, maps, strings, channels, and since Go 1.22 also over a plain number.",
      "`continue` goes to the next round, and `break` leaves the loop.",
      "To leave two loops at once, give the outer one a name and write `break` with that name.",
    ],
    code: { lang: "go", text: `for i := range 3 { // 0, 1, 2 (older code: for i := 0; i < 3; i++)
	fmt.Print(i, " ")
}

n := 100
for n > 10 { // like "while"
	n /= 2
}
fmt.Println(n) // 6

grid := [][]int{{1, 2}, {3, 4}}
search:
for _, row := range grid { // _ = I don't need the index
	for _, value := range row {
		if value == 3 {
			break search // leaves both loops
		}
	}
}` },
    mixup: "**`for _, p := range products` gives you a copy.** `p.Price = 5` changes the copy, and the list stays as it was. Write `products[i].Price = 5` instead.",
    ask: { q: "In older code you see x := x as the first line of a loop. What is it for?", a: "Before Go 1.22, all rounds shared **one** loop variable. A goroutine started in the loop often saw only the last value, and `x := x` made a fresh copy for each round. Now every round has its own variable, so you can delete that line. The `go` line in `go.mod` decides: it must say 1.22 or higher." },
  },
  functions: {
    points: [
      "A function can return several values. The usual pair is a result and an **error**.",
      "Go has no `try` and `catch`. An error is a normal value: check it right after the call, with `if err != nil`.",
      "When you pass an error on, say what you were doing: `fmt.Errorf(\"load user %d: %w\", id, err)`. The `%w` keeps the original error inside.",
      "Functions are values too. You can keep them in a variable or give them to another function.",
    ],
    code: { lang: "go", text: `var ErrNotFound = errors.New("not found")

func findPrice(name string) (int, error) {
	if name == "mug" {
		return 9, nil // nil = no error
	}
	return 0, fmt.Errorf("price of %q: %w", name, ErrNotFound)
}

price, err := findPrice("bowl")
if err != nil {
	fmt.Println(err)                         // price of "bowl": not found
	fmt.Println(err == ErrNotFound)          // false: it's wrapped
	fmt.Println(errors.Is(err, ErrNotFound)) // true
	return
}
fmt.Println(price)` },
    mixup: "**Don't use the result before you check the error.** If `err` isn't `nil`, the other value is usually empty, or a `nil` pointer that panics when you use it. `result, _ := load()` throws the error away, and the real problem shows up much later, somewhere else.",
    ask: { q: "When do you need errors.As instead of errors.Is?", a: "`errors.Is` asks: is it **this** error? `errors.As` asks: is there an error of this **type** inside? It then gives it to you, so you can read its fields, such as the file name in an `*fs.PathError`. Since Go 1.26 there's also `errors.AsType`, which does the same and is shorter to write." },
  },
  methods: {
    points: [
      "A method is a function that belongs to a type. The part before the name is the **receiver**: `func (c *Cart) Add()`.",
      "With a value receiver, `(c Cart)`, the method works on a **copy**. With a pointer receiver, `(c *Cart)`, it works on the original.",
      "You can call both with `cart.Add()`. Go adds the `&` or `*` for you.",
      "Use one kind for all methods of a type. If one of them needs a pointer, give it to all.",
    ],
    compare: {
      heads: ["`(c Cart)`", "`(c *Cart)`"],
      rows: [
        ["Works on", "A copy", "The original"],
        ["Changes stay", "No", "Yes"],
        ["Good for", "Small things that don't change, like a date", "Everything that changes, is large or has a lock"],
      ],
    },
    code: { lang: "go", text: `type Cart struct{ items int }

func (c Cart) AddCopy() { c.items++ } // changes a copy
func (c *Cart) Add()    { c.items++ } // changes the cart

cart := Cart{}
cart.AddCopy()
fmt.Println(cart.items) // 0
cart.Add()              // Go makes it (&cart).Add()
fmt.Println(cart.items) // 1` },
    ask: { q: "Add has a pointer receiver. Why can't you put a plain Cart into an interface that needs Add?", a: "An interface keeps its own copy of the value, and `Add` would change that hidden copy instead of your cart. So Go only accepts the pointer: use `&cart`. The error message says \"method Add has pointer receiver\". With value receivers, both `cart` and `&cart` are accepted." },
  },
  interfaces: {
    points: [
      "An interface is a **list of methods**. It says what something can do, not what it is.",
      "A type fits by itself as soon as it has these methods. You don't write `implements` anywhere.",
      "Keep interfaces small. Many have a single method, like `io.Reader` with `Read`.",
      "`any` is the interface with no methods, so every value fits. You then have to ask for the real type before you can do much with it.",
      "Inside, an interface value has two parts: a **type** and a **value**.",
    ],
    code: { lang: "go", text: `type Notifier interface {
	Send(text string) error
}

type Email struct{ to string }

func (e Email) Send(text string) error { // now Email is a Notifier
	fmt.Println("mail to", e.to+":", text)
	return nil
}

func orderShipped(n Notifier) error { // takes anything that can Send
	return n.Send("Your mug is on its way")
}

orderShipped(Email{to: "asha@example.com"})
// mail to asha@example.com: Your mug is on its way` },
    diagram: sketch((s) => {
      s.box("find", "find()", "Returns an error", "code", { returns: "nil" });
      s.box("err", "err", "Interface value", "box", { type: "none", value: "none" });
      s.box("caller", "Caller", "Checks the error", "user", { "err != nil": "false" });
      s.line("find", "err").line("err", "caller");
      s.prop("caller", "err != nil", "false", "success");
      s.show("A plain nil: both parts are empty", "`return nil` fills in no type and no value. Only then is `err == nil`.", { send: [["find", "err", "nil"], ["err", "caller", "no error", "success"]] });
      s.prop("find", "returns", "e (a nil *MyErr)", "warning").prop("err", "type", "*MyErr", "danger").prop("err", "value", "nil").prop("caller", "err != nil", "true", "danger");
      s.show("A nil pointer: the type is filled in", "`var e *MyErr; return e` returns a pointer that is nil. But the box now has a type in it, so it isn't empty, and the caller sees an error.", { send: [["find", "err", "nil *MyErr", "warning"], ["err", "caller", "an error!", "danger"]] });
      s.prop("find", "returns", "nil", "success").prop("err", "type", "none").prop("err", "value", "none").prop("caller", "err != nil", "false", "success");
      s.show("The fix: return nil itself", "Let your variable have the type `error`, not `*MyErr`, or write `return nil` when all went well.", { send: [["find", "err", "nil", "success"], ["err", "caller", "no error", "success"]] });
    }),
    mixup: "**An interface that holds a nil pointer is not nil.** It's like a labelled box with nothing in it: the box is there. This is why `err != nil` can be true although nothing went wrong.",
    ask: { q: "Where should an interface be written: next to the type, or next to the code that uses it?", a: "Usually next to the code that **uses** it. That code knows which one or two methods it needs. The real type doesn't have to know about the interface, and in a test you can pass in a small fake with the same methods. A common advice is: take interfaces as input, return real types." },
  },
  "defer-panic-recover": {
    points: [
      "`defer` means: do this when the function ends, however it ends. Use it to close files and unlock locks, right after you open or lock them.",
      "Several defers run in reverse, **last one first**, like taking plates off a pile.",
      "A **panic** stops the normal flow. The defers still run, then the panic goes up to the caller, and at the top the program ends.",
      "**`recover`** catches a panic, but only inside a deferred function.",
      "The values you give a deferred call are taken **now**, not at the end.",
    ],
    diagram: sketch((s) => {
      s.box("caller", "Caller", "Calls save()", "user", { gets: "waiting" });
      s.box("save", "save()", "Your function", "code", { state: "running" });
      s.box("pile", "Deferred calls", "Last in, first out", "layers", { "2nd, on top": "empty", "1st, below": "empty" });
      s.line("caller", "save").line("save", "pile");
      s.prop("pile", "1st, below", "close the file", "accent").prop("pile", "2nd, on top", "recover", "accent");
      s.show("defer only puts things on the pile", "`save` puts \"close the file\" on the pile, then \"recover\" on top. Nothing of this runs yet.", { send: [["caller", "save", "save()"], ["save", "pile", "close, recover"]] });
      s.prop("save", "state", "panic: disk full", "danger").prop("pile", "2nd, on top", "ran: caught it", "success");
      s.show("A panic: the top one runs first", "`save` stops in the middle. The function on top of the pile runs, and its `recover` catches the panic and turns it into an error.", { send: [["save", "pile", "disk full", "danger"]] });
      s.prop("pile", "1st, below", "ran: file closed", "success").prop("save", "state", "ended").prop("caller", "gets", "an error", "success");
      s.show("Then the next one, then back", "The file is closed too. The caller gets a normal error, and the program goes on. The rest of `save` never runs.", { send: [["pile", "save", "all done"], ["save", "caller", "error: disk full", "warning"]] });
    }),
    code: { lang: "go", text: `func save(name string) (err error) {
	defer fmt.Println("close the file") // runs second
	defer func() {                      // runs first
		if r := recover(); r != nil {
			err = fmt.Errorf("saving %s: %v", name, r)
		}
	}()
	fmt.Println("writing")
	panic("disk full")
}

fmt.Println("result:", save("mugs.txt"))
// writing
// close the file
// result: saving mugs.txt: disk full` },
    mixup: "**panic is not Go's exception.** For things that can happen, such as a missing file or bad input, return an `error`. A panic is for bugs in the program itself. Also, `recover` only works in the goroutine that panicked, so it can't save you from a panic in another one.",
    ask: { q: "Do deferred calls always run?", a: "No. `os.Exit` ends the program at once, and `log.Fatal` calls it, so both skip all defers. Use them only in `main`. A second surprise: defers wait for the end of the **function**, not of the loop. If you open 10,000 files in one loop with `defer f.Close()`, all of them stay open until the end. Put the loop's body into its own function." },
  },
  "files-io": {
    points: [
      "Small file: `os.ReadFile` reads all of it into memory, and `os.WriteFile` writes it.",
      "Large file: open it and go line by line with `bufio.Scanner`, so only a small part is in memory.",
      "After `os.Open` and the error check, write `defer f.Close()`.",
      "**`io.Reader`** is anything you can read from: a file, a web answer, a text. **`io.Writer`** is anything you can write to. Many functions only ask for one of these two.",
    ],
    code: { lang: "go", text: `// Works for a file, a web answer or a text in a test.
func countErrors(r io.Reader) (int, error) {
	count := 0
	lines := bufio.NewScanner(r)
	for lines.Scan() {
		if strings.Contains(lines.Text(), "ERROR") {
			count++
		}
	}
	return count, lines.Err() // did we stop because of a problem?
}

f, err := os.Open("app.log")
if err != nil {
	return err
}
defer f.Close()
n, err := countErrors(f)
fmt.Println(n, err) // 2 <nil>` },
    mixup: "**`Scan()` gives `false` at the end of the file, but also when something went wrong.** For example, a line longer than 64 KB stops it. Without a look at `lines.Err()`, you'd think you had read everything. For long lines, call `lines.Buffer(…)` first or use a `bufio.Reader`.",
    ask: { q: "Why should your function take an io.Reader and not a file name?", a: "Then it works with everything that can be read, and you don't have to change it later. In a test you pass `strings.NewReader(\"ERROR one\")` and need no file at all. Whoever calls the function also decides when to open and close things." },
  },
  "web-requests": {
    points: [
      "A URL has parts: `https` (how), `shop.example.com` (who), `/search` (what), and `?q=mug&page=2` (details, the **query**).",
      "Build the query with `url.Values`. It takes care of spaces, `&` and other special characters.",
      "Make **one** `http.Client` with a timeout and use it everywhere. It keeps connections open and uses them again.",
      "Check three things: the error, the status code, and that you close the body.",
    ],
    code: { lang: "go", text: `var client = &http.Client{Timeout: 2 * time.Second} // one for the whole program

func search(base, text string) ([]byte, error) {
	query := url.Values{"q": {text}, "page": {"2"}}
	resp, err := client.Get(base + "/search?" + query.Encode())
	if err != nil {
		return nil, fmt.Errorf("search: %w", err) // no answer at all
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK { // 404 and 500 land here
		return nil, fmt.Errorf("search: got %s", resp.Status)
	}
	return io.ReadAll(resp.Body)
}

// search(base, "blue mug") asks for /search?page=2&q=blue+mug` },
    diagram: sketch((s) => {
      s.box("user", "Users", "Browsers", "users", { see: "the page" });
      s.box("app", "Your Go app", "Asks with a client", "server", { waiting: "0 requests", timeout: "none" });
      s.box("api", "Price service", "Another server", "cloud", { state: "fast" });
      s.line("user", "app").line("app", "api");
      s.show("A normal day", "Your app asks the price service, and the answer comes after 50 ms.", { send: [["user", "app", "GET /mugs/7"], ["app", "api", "price of 7?"], ["api", "app", "9", "success"], ["app", "user", "the page", "success"]] });
      s.prop("api", "state", "hangs", "danger").prop("app", "waiting", "5,000 requests", "danger").prop("user", "see", "nothing", "danger");
      s.show("The other server hangs", "`http.Get` has no time limit. Each request waits and holds memory and a connection. Soon your app is in trouble too.", { send: [["user", "app", "GET /mugs/7"], ["app", "api", "price of 7?", "danger"]] });
      s.prop("app", "timeout", "2 seconds", "success").prop("app", "waiting", "a few", "success").prop("user", "see", "page without a price", "warning");
      s.show("With a timeout, you decide", "After 2 seconds the client gives up and returns an error. Your app shows the page without the price and stays healthy.", { send: [["app", "api", "price of 7?", "warning"], ["app", "user", "page, no price", "success"]] });
    }),
    mixup: "**A 404 or 500 is not an `err`.** `err` only tells you that no proper answer came: no connection, a timeout, a wrong address. An answer that says \"server error\" is still an answer. So always look at `resp.StatusCode` too.",
  },
  "get-post": {
    points: [
      "**GET** asks for something and changes nothing. Its details are in the URL.",
      "**POST** sends something, usually to create it. The data is in the **body**, and the `Content-Type` header says what kind of data it is.",
      "For a GET, `client.Get` is enough. For headers or a time limit per request, build a request and use `client.Do`.",
    ],
    compare: {
      heads: ["GET", "POST"],
      rows: [
        ["Used to", "Read", "Create or start something"],
        ["Data goes in", "The URL", "The body"],
        ["Can be cached", "Yes", "Normally not"],
        ["Safe to send twice", "Yes", "No, it may create two"],
      ],
    },
    code: { lang: "go", text: `func createMug(ctx context.Context, base string, mug Mug) error {
	body, err := json.Marshal(mug)
	if err != nil {
		return err
	}
	target := base + "/mugs"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, target, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := client.Do(req) // the shared client with a timeout
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusCreated {
		return fmt.Errorf("create mug: got %s", resp.Status)
	}
	return nil
}` },
    mixup: "**HTTPS doesn't make it fine to put a password in the URL.** HTTPS hides it on the way. But URLs also end up in server logs and in the browser history. Secrets belong in a header or in the body.",
    ask: { q: "Your POST got a timeout. Can you just send it again?", a: "Not without care. The server may have done the work, and only the answer got lost. A second POST could create a second order. Send a unique key with each order, an **idempotency key**. The server remembers it and answers a repeat with the first result instead of doing it again." },
  },
  modules: {
    points: [
      "A **package** is one folder of Go files. A **module** is a project: all packages under one `go.mod` file.",
      "**`go.mod`** holds the module's name, its Go version, and which other modules it needs.",
      "**`go.sum`** holds checksums, a kind of fingerprint. They prove that everybody downloads exactly the same code.",
      "An import path is the module's name plus the folder: `example.com/shop/cart`.",
      "Packages under a folder called `internal` can't be imported by other projects.",
    ],
    code: { lang: "shell", text: `go mod init example.com/shop           # makes go.mod
go get github.com/google/uuid@v1.6.0   # adds a module, or changes its version
go mod tidy                            # adds what's missing, removes what's unused
go list -m all                         # shows everything you depend on
go test ./...                          # ./... means: all packages here` },
    mixup: "**`go get` or `go install`?** `go get` changes the `go.mod` of your project. `go install example.com/tool@latest` installs a program on your computer and leaves your project alone. Until Go 1.17, `go get` did both, so you still see it in old guides.",
    ask: { q: "Should you put go.mod and go.sum into Git?", a: "Yes, both. `go.mod` says which versions you want, and `go.sum` lets Go check that nobody changed them. Don't edit `go.sum` by hand. After a merge conflict in it, keep the lines of both sides and run `go mod tidy`." },
  },
  routing: {
    points: [
      "REST in short: the **path** names a thing, and the **method** says what to do with it.",
      "Go's own router is `http.ServeMux`. Since Go 1.22 it understands methods and path values: `\"GET /mugs/{id}\"`.",
      "`r.PathValue(\"id\")` gives you that part of the path. It's always a text, so convert and check it.",
      "Answer with a fitting status: 200 fine, 201 created, 400 bad input, 404 not found, 500 our mistake.",
    ],
    compare: {
      heads: ["What it does", "Usual answer"],
      rows: [
        ["`GET /mugs`", "List all mugs", "200 and a list"],
        ["`GET /mugs/7`", "Show one mug", "200 or 404"],
        ["`POST /mugs`", "Create a mug", "201 and the new mug"],
        ["`PUT /mugs/7`", "Replace mug 7", "200 or 204"],
        ["`DELETE /mugs/7`", "Delete mug 7", "204, no body"],
      ],
    },
    diagram: sketch((s) => {
      s.box("client", "Client", "Browser or app", "phone", { got: "nothing yet" });
      s.box("mux", "ServeMux", "The router", "signpost", { knows: "GET and POST" });
      s.box("get", "getMug", "GET /mugs/{id}", "code").box("create", "createMug", "POST /mugs", "code");
      s.line("client", "mux").line("mux", "get").line("mux", "create");
      s.prop("client", "got", "200", "success");
      s.show("Method and path choose the function", "The router compares the request with its patterns. `GET /mugs/7` fits the first, and `{id}` becomes `7`.", { send: [["client", "mux", "GET /mugs/7"], ["mux", "get", "id = 7"], ["get", "mux", "200", "success"], ["mux", "client", "200, Blue mug", "success"]] });
      s.prop("client", "got", "405", "danger");
      s.show("Known path, wrong method", "Nobody registered `DELETE` for this path. The router answers by itself, and none of your code runs.", { send: [["client", "mux", "DELETE /mugs/7", "warning"], ["mux", "client", "405 not allowed", "danger"]] });
      s.prop("client", "got", "404", "danger");
      s.show("Unknown path", "No pattern fits `/cups/7` at all, so the router says 404.", { send: [["client", "mux", "GET /cups/7", "warning"], ["mux", "client", "404 not found", "danger"]] });
    }),
    code: { lang: "go", text: `mux := http.NewServeMux()
mux.HandleFunc("GET /mugs/{id}", getMug)
mux.HandleFunc("POST /mugs", createMug)

server := &http.Server{
	Addr:              ":8080",
	Handler:           mux,
	ReadHeaderTimeout: 5 * time.Second, // don't wait forever for slow clients
}
log.Fatal(server.ListenAndServe()) // runs until something breaks` },
    mixup: "**A `/` at the end changes the meaning.** `/mugs` matches only `/mugs`. `/mugs/` matches everything below it, such as `/mugs/7/photos`. And `/` matches **every** path that nothing else took. For the home page only, write `/{$}`.",
    ask: { q: "Do you need a framework such as Gin or chi?", a: "For many services, no. Before Go 1.22 the built-in router knew no methods and no path values, so almost every project added one, and you'll meet them in older code. Today they are still nice for groups of routes, ready-made helpers and input checks. The idea stays the same: a pattern leads to a function." },
  },
  json: {
    points: [
      "`json.Marshal` turns a Go value into JSON. `json.Unmarshal` reads JSON into a Go value and needs a **pointer** to it.",
      "Tags choose the names: `json:\"name\"`. With `omitempty`, an empty value is left out.",
      "Only fields with a **capital letter** take part.",
      "Fields you don't know are ignored without an error. A `json.Decoder` with `DisallowUnknownFields` refuses them.",
    ],
    code: { lang: "go", text: `type Mug struct {
	Name  string \`json:"name"\`
	Price *int   \`json:"price"\`          // nil = not given
	Note  string \`json:"note,omitempty"\` // left out when empty
	cost  int    // small letter: JSON never sees it
}

out, err := json.Marshal(Mug{Name: "Blue", cost: 4})
fmt.Println(string(out), err) // {"name":"Blue","price":null} <nil>

var in Mug
err = json.Unmarshal([]byte(\`{"name": "Red", "size": "XL"}\`), &in)
fmt.Println(in.Name, in.Price == nil, err) // Red true <nil>` },
    mixup: "**\"My field is empty, and there's no error.\"** Most likely it starts with a small letter, or the name in the tag has a typing mistake. The JSON package skips both without a word. `go vet` warns you when a private field has a `json` tag.",
    ask: { q: "There are encoding/json and encoding/json/v2. Which one do you use?", a: "Most code you'll read uses the first one, and it stays supported. Version 2 is part of Go since 1.27 and is recommended for new code. It's stricter: names must match exactly, including capital letters, and double names are an error. A `nil` slice becomes `[]` instead of `null`. So don't swap them in a running API without tests." },
  },
  "database-crud": {
    points: [
      "**CRUD** means create, read, update, delete: the four things almost every API does with its data.",
      "`database/sql` is part of Go. For your database you add a **driver**, for example for MySQL or PostgreSQL.",
      "`*sql.DB` is not one connection but a **pool** of them. Open it once at the start and share it.",
      "Never build SQL by gluing texts together. Use placeholders: `?` in MySQL, `$1` in PostgreSQL.",
    ],
    compare: {
      heads: ["SQL", "In Go"],
      rows: [
        ["Create", "`INSERT`", "`ExecContext`"],
        ["Read one", "`SELECT … WHERE id = ?`", "`QueryRowContext`, then `Scan`"],
        ["Read many", "`SELECT`", "`QueryContext`, then loop over the rows"],
        ["Update", "`UPDATE`", "`ExecContext`, then look at `RowsAffected`"],
        ["Delete", "`DELETE`", "`ExecContext`"],
      ],
    },
    code: { lang: "go", text: `func cheapMugs(ctx context.Context, db *sql.DB, limit int) ([]Mug, error) {
	rows, err := db.QueryContext(ctx,
		"SELECT id, name FROM mugs WHERE price < ?", limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close() // gives the connection back to the pool

	var mugs []Mug
	for rows.Next() {
		var m Mug
		if err := rows.Scan(&m.ID, &m.Name); err != nil { // same order as in SELECT
			return nil, err
		}
		mugs = append(mugs, m)
	}
	return mugs, rows.Err() // did the loop end because of a problem?
}` },
    mixup: "**`sql.Open` may not connect at all.** With a wrong password it can still return no error, and the first real query fails. Call `db.PingContext(ctx)` at the start to find out early. The pool also has no upper limit by default, so set one with `SetMaxOpenConns`.",
    ask: { q: "You look for mug 99, and it doesn't exist. What happens in the code?", a: "`QueryRowContext(…).Scan(…)` returns the error `sql.ErrNoRows`. That's not a broken database, so don't answer 500. Check it with `errors.Is(err, sql.ErrNoRows)` and answer 404. An `UPDATE` for a missing row is different: it gives no error, and `RowsAffected` is simply 0." },
  },
  handlers: {
    points: [
      "A **handler** is a function that gets the request `r` and writes the answer to `w`. Other languages say **controller**.",
      "Keep it thin: read the input, call the next layer, write the answer.",
      "The **service** holds the rules of your business, and the **repository** talks to the database. Neither knows about HTTP.",
      "Pass `r.Context()` down as the first argument. When the client leaves, it's cancelled, and a slow query can stop.",
    ],
    diagram: sketch((s) => {
      s.box("h", "Handler", "Knows HTTP", "door", { asked: "GET /mugs/7", answers: "nothing yet" });
      s.box("svc", "Service", "Knows the rules", "scale", { rule: "max. 10 per order" });
      s.box("repo", "Repository", "Knows SQL", "database", { "mug 7": "3 left" });
      s.line("h", "svc").line("svc", "repo");
      s.show("Down through the layers", "The handler reads the request. The service checks the rules. The repository reads the data.", { send: [["h", "svc", "Find(ctx, 7)"], ["svc", "repo", "SELECT mug 7"]] });
      s.prop("h", "answers", "200 + JSON", "success");
      s.show("And back up again", "The answer goes the same way back. Only the handler turns it into JSON.", { send: [["repo", "svc", "a Mug"], ["svc", "h", "a Mug"]] });
      s.prop("h", "asked", "GET /mugs/99").prop("h", "answers", "404", "warning");
      s.show("Each layer speaks its own language", "Mug 99 doesn't exist. The repository says `ErrNotFound`, and only the handler makes a 404 out of it.", { send: [["repo", "svc", "ErrNotFound", "warning"], ["svc", "h", "ErrNotFound", "warning"]] });
    }),
    code: { lang: "go", text: `type MugHandler struct{ mugs *MugService }

func (h *MugHandler) Get(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		http.Error(w, "id must be a number", http.StatusBadRequest)
		return
	}
	mug, err := h.mugs.Find(r.Context(), id)
	if errors.Is(err, ErrNotFound) {
		http.Error(w, "no such mug", http.StatusNotFound)
		return
	}
	if err != nil {
		log.Printf("find mug %d: %v", id, err) // details for us
		http.Error(w, "something went wrong", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(mug)
}` },
    mixup: "**`http.Error` doesn't end your function.** It only writes the answer. Without a `return` after it, the code runs on and may write a second answer behind the first one.",
    ask: { q: "Why is mugs a field of the handler and not a global variable?", a: "You can see what the handler needs, and `main` puts the parts together: database, repository, service, handler. In a test you give it a fake instead of a real database. One handler value also serves many requests **at the same time**, so its fields must be safe to share. Data of one request belongs in local variables." },
  },
  "env-dependencies": {
    points: [
      "Settings that differ between your laptop and the server come from **environment variables**, not from the code: port, database address, passwords.",
      "Read them once, at the start, into one struct. If something important is missing, stop with a clear message.",
      "Go doesn't read `.env` files by itself. Your shell, Docker or a small library does that. Keep the file out of Git.",
      "`go get` adds a dependency, and `go mod tidy` cleans up. The Go team's tool `govulncheck` tells you when one has a known security problem.",
    ],
    code: { lang: "go", text: `type Config struct {
	Port  string
	DBURL string
}

func loadConfig() (Config, error) {
	cfg := Config{Port: os.Getenv("PORT"), DBURL: os.Getenv("DATABASE_URL")}
	if cfg.Port == "" {
		cfg.Port = "8080" // a harmless default
	}
	if cfg.DBURL == "" {
		return cfg, errors.New("DATABASE_URL is not set") // no safe default
	}
	return cfg, nil
}

cfg, err := loadConfig()
if err != nil {
	log.Fatal(err) // stops at once: DATABASE_URL is not set
}
fmt.Println("listening on port", cfg.Port)` },
    mixup: "**`os.Getenv` doesn't tell you that a variable is missing.** You get `\"\"`, the same as for an empty one. Use `os.LookupEnv` when you need to know the difference. Its second answer is `ok`, as with a map.",
    ask: { q: "Should you add a library for this small thing?", a: "Look at Go's own library first, because it covers a lot: HTTP, JSON, logging, tests. Every dependency brings updates, possible security problems and its own dependencies. If ten lines of your own do the job, write them. For hard things such as a database driver or encryption, take a well-known library." },
  },
  goroutines: {
    points: [
      "`go f()` starts `f` and doesn't wait for it. The running function is a **goroutine**, a very light thread.",
      "A goroutine starts with only a few KB of memory, so 100,000 of them are normal. Go shares them out over a few real threads.",
      "When `main` ends, the program ends, even if goroutines are still working.",
      "A **`sync.WaitGroup`** waits for them. Since Go 1.25, `wg.Go(f)` starts and counts in one step.",
    ],
    diagram: sketch((s) => {
      s.box("main", "main()", "The first goroutine", "code", { state: "running", "wg counts": "no WaitGroup" });
      s.box("g1", "Goroutine 1", "Loads the mugs", "zap", { state: "not started" }).box("g2", "Goroutine 2", "Loads the reviews", "zap", { state: "not started" });
      s.line("main", "g1").line("main", "g2");
      s.prop("main", "state", "ended", "danger").prop("g1", "state", "cut off", "danger").prop("g2", "state", "cut off", "danger");
      s.show("main doesn't wait", "It starts both and reaches its last line. The program ends, and the two never finish.", { send: [["main", "g1", "go", "warning"], ["main", "g2", "go", "warning"]] });
      s.prop("main", "state", "waits at wg.Wait()", "accent").prop("main", "wg counts", "2", "accent").prop("g1", "state", "running", "success").prop("g2", "state", "running", "success");
      s.show("Now with a WaitGroup", "`wg.Go` adds 1 and starts the function. `wg.Wait()` stops `main` until the count is 0.", { send: [["main", "g1", "wg.Go"], ["main", "g2", "wg.Go"]] });
      s.prop("g1", "state", "done").prop("g2", "state", "done").prop("main", "wg counts", "0", "success").prop("main", "state", "goes on", "success");
      s.show("Both are done, main goes on", "They worked at the same time. So it took as long as the slower one, not as long as both together.", { send: [["g1", "main", "done", "success"], ["g2", "main", "done", "success"]] });
    }),
    code: { lang: "go", text: `pages := []string{"mugs", "reviews", "prices"}
results := make([]string, len(pages))

var wg sync.WaitGroup
for i, page := range pages {
	wg.Go(func() { // before Go 1.25: wg.Add(1), go func(), defer wg.Done()
		time.Sleep(100 * time.Millisecond) // pretend to load it
		results[i] = page + " loaded"      // each one has its own place
	})
}
wg.Wait()

fmt.Println(results) // [mugs loaded reviews loaded prices loaded], after about 0.1 s` },
    mixup: "**A panic in one goroutine ends the whole program**, not only that goroutine. A `recover` in `main` doesn't help. And don't count on the order: goroutines run and finish in any order, even if you started them one after another.",
    ask: { q: "They are so light. Why not start one for each of a million jobs?", a: "The goroutines are cheap, but what they use isn't. A million open connections or database queries will break the other side. Set a limit, for example 20 workers that take jobs from a channel. Also make sure that each goroutine can end. One that waits forever is a **leak**, and its memory never comes back." },
  },
  synchronization: {
    points: [
      "When two goroutines use the same variable and at least one writes, you have a **data race**. The result can be wrong, and differently each time.",
      "`count++` looks like one step but is three: read, add, write.",
      "A **`sync.Mutex`** is like the key to a single bathroom: one goroutine has it, and the others wait.",
      "Hold the lock only briefly. Don't call other servers while you have it.",
      "`go test -race` and `go run -race` find data races while your code runs.",
    ],
    diagram: sketch((s) => {
      s.box("a", "Goroutine A", "Runs count++", "zap", { has: "nothing yet" }).box("b", "Goroutine B", "Runs count++", "zap", { has: "nothing yet" });
      s.box("c", "count", "Shared variable", "memory", { value: "100", lock: "none" });
      s.line("a", "c").line("b", "c");
      s.prop("a", "has", "100").prop("b", "has", "100", "warning");
      s.show("Both read the same number", "A reads 100. Before A writes anything, B reads 100 too.", { send: [["c", "a", "100"], ["c", "b", "100", "warning"]] });
      s.prop("a", "has", "101").prop("b", "has", "101", "danger").prop("c", "value", "101", "danger");
      s.show("Both write 101", "Two visits came in, but the count went up by one. No error, just a wrong number.", { send: [["a", "c", "101"], ["b", "c", "101", "danger"]] });
      s.prop("c", "value", "101", "success").prop("c", "lock", "A has it", "accent").prop("a", "has", "the lock", "success").prop("b", "has", "to wait at Lock()", "warning");
      s.show("With a mutex: one at a time", "We start at 100 again. A locks, then reads and writes. B also calls `Lock()` and has to wait there.", { send: [["a", "c", "101", "success"]], lit: ["a", "b", "c"] });
      s.prop("c", "value", "102", "success").prop("c", "lock", "B has it", "accent").prop("a", "has", "finished").prop("b", "has", "the lock", "success");
      s.show("Then it's B's turn", "A unlocks. B reads the new 101 and writes 102. Nothing is lost.", { send: [["b", "c", "102", "success"]], lit: ["a", "b", "c"] });
    }),
    code: { lang: "go", text: `type Visits struct {
	mu    sync.Mutex
	count map[string]int
}

func (v *Visits) Add(page string) {
	v.mu.Lock()
	defer v.mu.Unlock() // also runs after a panic
	v.count[page]++
}

func (v *Visits) Get(page string) int {
	v.mu.Lock() // reading needs the lock too
	defer v.mu.Unlock()
	return v.count[page]
}` },
    compare: {
      heads: ["Good for", "Watch out for"],
      rows: [
        ["`sync.Mutex`", "Protecting several values that belong together", "Forgetting to unlock"],
        ["`sync.RWMutex`", "Many readers, few writers", "Not faster when the lock is held only briefly"],
        ["`sync/atomic`", "One number or flag", "Two atomic steps are not one"],
        ["Channel", "Handing work or a result to someone else", "Someone must be there to receive"],
      ],
    },
    mixup: "**\"I only read, so I need no lock.\"** You do, as long as someone else may write at that moment. And never copy a struct that has a mutex in it: the copy has its own lock, which protects nothing. Use pointer receivers. `go vet` warns about such copies.",
    ask: { q: "The race detector found nothing. Is the program free of races?", a: "Not for sure. It only sees what really happened during this run. Code that wasn't called, or two goroutines that didn't meet, stay unseen. So run it with tests that use many goroutines. When it does report something, believe it, because it doesn't give false alarms. It makes programs much slower, so use it in tests, not on every server." },
  },
  channels: {
    points: [
      "A channel is a pipe between goroutines: `ch <- v` puts a value in, and `v := <-ch` takes one out.",
      "Without a buffer, it's a handover from hand to hand. The sender **waits** until someone takes the value.",
      "`make(chan T, 10)` has room for 10. The sender only waits when it's full.",
      "`close(ch)` says: nothing more will come. A `range` loop over the channel then ends.",
      "`select` waits for several channels and takes the first one that's ready.",
    ],
    diagram: sketch((s) => {
      s.box("cook", "Cook", "Goroutine that sends", "flame", { state: "ready" });
      s.box("ch", "Channel", "No buffer", "cable", { holds: "nothing" });
      s.box("waiter", "Waiter", "Goroutine that receives", "user", { state: "ready" });
      s.line("cook", "ch").line("ch", "waiter");
      s.prop("cook", "state", "waited, now free", "warning").prop("waiter", "state", "has the soup", "success");
      s.show("No buffer: from hand to hand", "The cook holds the soup until the waiter takes it. Both must be there at the same moment.", { send: [["cook", "ch", "soup"], ["ch", "waiter", "soup", "success"]] });
      s.patchInfra("ch", { caption: "Buffer of 2" }).prop("ch", "holds", "tea, cake", "accent").prop("cook", "state", "goes on cooking", "success").prop("waiter", "state", "busy");
      s.show("With a buffer: a small shelf", "The shelf has room for two. The cook puts both down and goes on, even though the waiter is busy.", { send: [["cook", "ch", "tea"], ["cook", "ch", "cake"]] });
      s.prop("ch", "holds", "tea, cake (full)", "warning").prop("cook", "state", "waits", "danger");
      s.show("The shelf is full", "The third plate doesn't fit, so the cook waits. If the waiter never comes back, the cook waits forever: a goroutine leak.", { send: [["cook", "ch", "rice", "danger"]] });
      s.prop("ch", "holds", "nothing, closed", "accent").prop("cook", "state", "closed it, went home").prop("waiter", "state", "loop has ended", "success");
      s.show("Close: the kitchen is done", "The waiter came back and took all three plates. The cook calls `close`, and the waiter's `range` loop ends.", { send: [["ch", "waiter", "tea, cake, rice", "success"], ["cook", "ch", "close"]] });
    }),
    code: { lang: "go", text: `orders := make(chan string)
go func() {
	defer close(orders) // the sender closes
	for _, dish := range []string{"soup", "tea"} {
		orders <- dish // waits until someone takes it
	}
}()
for dish := range orders { // ends when it's closed
	fmt.Println("serving", dish) // serving soup, then serving tea
}

answer := make(chan string)
select {
case text := <-answer:
	fmt.Println(text)
case <-time.After(100 * time.Millisecond):
	fmt.Println("nobody answered") // nobody answered
}` },
    compare: {
      heads: ["Open", "Closed", "`nil`"],
      rows: [
        ["Send", "Waits for a receiver or for room", "Panic", "Waits forever"],
        ["Receive", "Waits for a value", "What's left, then zero values at once", "Waits forever"],
        ["Close", "Fine", "Panic", "Panic"],
      ],
    },
    mixup: "**You don't have to close a channel.** It isn't a file, and Go cleans it up by itself. Close it only to tell the receivers that nothing more comes. The **sender** does this, never the receiver, because sending to a closed channel panics.",
    ask: { q: "fatal error: all goroutines are asleep - deadlock! What happened?", a: "Every goroutine is waiting for another one, so nothing can ever move again. The usual cause is a send on a channel without a buffer in `main`, with nobody there to receive. Another one is a `range` over a channel that nobody closes. Go only notices when **all** are stuck. In a web server, a few stuck ones stay hidden and pile up." },
  },
};
