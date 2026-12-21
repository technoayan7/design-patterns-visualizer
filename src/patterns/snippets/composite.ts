import type { PatternSnippets } from "../types";

const s = {
  java: `
import java.util.ArrayList;
import java.util.List;

interface Item { int size(); } «item»

record File(String name, int mb) implements Item {
    public int size() { return mb; } «file-size»
}

class Folder implements Item {
    private final List<Item> items = new ArrayList<>();
    void add(Item item) { items.add(item); } «folder-add»
    public int size() {
        int total = 0; «folder-size»
        for (Item item : items) total += item.size(); «recurse»
        return total;
    }
}

class Main {
    public static void main(String[] args) {
        Folder trip = new Folder(); «build»
        trip.add(new File("beach.jpg", 3));
        trip.add(new File("video.mp4", 10));
        Folder photos = new Folder();
        photos.add(new File("cat.jpg", 2));
        System.out.println("Photos without Trip: " + photos.size() + " MB");
        photos.add(trip); «nest»
        System.out.println("Photos with Trip: " + photos.size() + " MB"); «ask»
    }
}
`,
  cpp: `
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Item { «item»
  virtual ~Item() = default;
  virtual int size() const = 0;
};

struct File : Item {
  std::string name;
  int mb;
  File(std::string n, int m) : name(n), mb(m) {}
  int size() const override { return mb; } «file-size»
};

struct Folder : Item {
  std::vector<std::shared_ptr<Item>> items;
  void add(std::shared_ptr<Item> item) { items.push_back(item); } «folder-add»
  int size() const override {
    int total = 0; «folder-size»
    for (const auto& item : items) total += item->size(); «recurse»
    return total;
  }
};

int main() {
  auto trip = std::make_shared<Folder>(); «build»
  trip->add(std::make_shared<File>("beach.jpg", 3));
  trip->add(std::make_shared<File>("video.mp4", 10));
  auto photos = std::make_shared<Folder>();
  photos->add(std::make_shared<File>("cat.jpg", 2));
  std::cout << "Photos without Trip: " << photos->size() << " MB\\n";
  photos->add(trip); «nest»
  std::cout << "Photos with Trip: " << photos->size() << " MB\\n"; «ask»
}
`,
  go: `
package main

import "fmt"

type Item interface{ Size() int } «item»

type File struct {
	Name string
	MB   int
}

func (f File) Size() int { return f.MB } «file-size»

type Folder struct{ items []Item }

func (f *Folder) Add(item Item) { f.items = append(f.items, item) } «folder-add»

func (f *Folder) Size() int {
	total := 0 «folder-size»
	for _, item := range f.items {
		total += item.Size() «recurse»
	}
	return total
}

func main() {
	trip := &Folder{} «build»
	trip.Add(File{"beach.jpg", 3})
	trip.Add(File{"video.mp4", 10})
	photos := &Folder{}
	photos.Add(File{"cat.jpg", 2})
	fmt.Println("Photos without Trip:", photos.Size(), "MB")
	photos.Add(trip) «nest»
	fmt.Println("Photos with Trip:", photos.Size(), "MB") «ask»
}
`,
  python: `
class Item:  «item»
    def size(self) -> int: ...


class File(Item):
    def __init__(self, name, mb):
        self.name, self.mb = name, mb

    def size(self):
        return self.mb  «file-size»


class Folder(Item):
    def __init__(self):
        self.items = []

    def add(self, item):
        self.items.append(item)  «folder-add»

    def size(self):
        total = 0  «folder-size»
        for item in self.items:
            total += item.size()  «recurse»
        return total


trip = Folder()  «build»
trip.add(File("beach.jpg", 3))
trip.add(File("video.mp4", 10))
photos = Folder()
photos.add(File("cat.jpg", 2))
print("Photos without Trip:", photos.size(), "MB")
photos.add(trip)  «nest»
print("Photos with Trip:", photos.size(), "MB")  «ask»
`,
  rust: `
trait Item { «item»
    fn size(&self) -> u32;
}

struct File {
    name: String,
    mb: u32,
}

impl Item for File {
    fn size(&self) -> u32 { self.mb } «file-size»
}

struct Folder {
    items: Vec<Box<dyn Item>>,
}

impl Folder {
    fn add(&mut self, item: Box<dyn Item>) { self.items.push(item); } «folder-add»
}

impl Item for Folder {
    fn size(&self) -> u32 {
        let mut total = 0; «folder-size»
        for item in &self.items { total += item.size(); } «recurse»
        total
    }
}

fn main() {
    let mut trip = Folder { items: vec![] }; «build»
    trip.add(Box::new(File { name: "beach.jpg".into(), mb: 3 }));
    trip.add(Box::new(File { name: "video.mp4".into(), mb: 10 }));
    let mut photos = Folder { items: vec![] };
    photos.add(Box::new(File { name: "cat.jpg".into(), mb: 2 }));
    println!("Photos without Trip: {} MB", photos.size());
    photos.add(Box::new(trip)); «nest»
    println!("Photos with Trip: {} MB", photos.size()); «ask»
}
`,
  antiJava: `
import java.util.ArrayList;
import java.util.List;

record File(String name, int mb) {}

// A folder can hold files only, never another folder.
class Folder {
    List<File> files = new ArrayList<>(); «files-only»
    int size() {
        int total = 0;
        for (File f : files) total += f.mb(); «count-files»
        return total;
    }
}

class Main {
    public static void main(String[] args) {
        Folder photos = new Folder(), trip = new Folder();
        photos.files.add(new File("cat.jpg", 2));
        trip.files.add(new File("beach.jpg", 3));
        trip.files.add(new File("video.mp4", 10));
        // You must remember every folder and add them up by hand.
        int total = photos.size() + trip.size(); «by-hand»
        System.out.println("By hand: " + total + " MB");
        System.out.println("Photos alone: " + photos.size() + " MB (Trip got left out)"); «broken»
    }
}
`,
  antiCpp: `
#include <iostream>
#include <string>
#include <vector>

struct File {
  std::string name;
  int mb;
};

// A folder can hold files only, never another folder.
struct Folder {
  std::vector<File> files; «files-only»
  int size() const {
    int total = 0;
    for (const auto& f : files) total += f.mb; «count-files»
    return total;
  }
};

int main() {
  Folder photos, trip;
  photos.files = {{"cat.jpg", 2}};
  trip.files = {{"beach.jpg", 3}, {"video.mp4", 10}};
  // You must remember every folder and add them up by hand.
  int total = photos.size() + trip.size(); «by-hand»
  std::cout << "By hand: " << total << " MB\\n";
  std::cout << "Photos alone: " << photos.size() << " MB (Trip got left out)\\n"; «broken»
}
`,
  antiGo: `
package main

import "fmt"

type File struct {
	Name string
	MB   int
}

// A folder can hold files only, never another folder.
type Folder struct {
	Files []File «files-only»
}

func (f Folder) Size() int {
	total := 0
	for _, file := range f.Files {
		total += file.MB «count-files»
	}
	return total
}

func main() {
	photos := Folder{Files: []File{{"cat.jpg", 2}}}
	trip := Folder{Files: []File{{"beach.jpg", 3}, {"video.mp4", 10}}}
	// You must remember every folder and add them up by hand.
	total := photos.Size() + trip.Size() «by-hand»
	fmt.Println("By hand:", total, "MB")
	fmt.Println("Photos alone:", photos.Size(), "MB (Trip got left out)") «broken»
}
`,
  antiPython: `
class File:
    def __init__(self, name, mb):
        self.name, self.mb = name, mb


# A folder can hold files only, never another folder.
class Folder:
    def __init__(self):
        self.files = []  «files-only»

    def size(self):
        return sum(f.mb for f in self.files)  «count-files»


photos, trip = Folder(), Folder()
photos.files.append(File("cat.jpg", 2))
trip.files += [File("beach.jpg", 3), File("video.mp4", 10)]
# You must remember every folder and add them up by hand.
total = photos.size() + trip.size()  «by-hand»
print("By hand:", total, "MB")
print("Photos alone:", photos.size(), "MB (Trip got left out)")  «broken»
`,
  antiRust: `
struct File {
    name: String,
    mb: u32,
}

// A folder can hold files only, never another folder.
struct Folder {
    files: Vec<File>, «files-only»
}

impl Folder {
    fn size(&self) -> u32 {
        self.files.iter().map(|f| f.mb).sum() «count-files»
    }
}

fn file(name: &str, mb: u32) -> File {
    File { name: name.to_string(), mb }
}

fn main() {
    let photos = Folder { files: vec![file("cat.jpg", 2)] };
    let trip = Folder { files: vec![file("beach.jpg", 3), file("video.mp4", 10)] };
    // You must remember every folder and add them up by hand.
    let total = photos.size() + trip.size(); «by-hand»
    println!("By hand: {} MB", total);
    println!("Photos alone: {} MB (Trip got left out)", photos.size()); «broken»
}
`,
};

export default {
  code: { java: s.java, cpp: s.cpp, go: s.go, python: s.python, rust: s.rust },
  anti: { java: s.antiJava, cpp: s.antiCpp, go: s.antiGo, python: s.antiPython, rust: s.antiRust },
} satisfies PatternSnippets;
