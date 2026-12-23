import type { PatternSnippets } from "../types";

const code = {
  python: `
import hashlib

BLOCK = 4  # 4 letters here, 4 MB in real life

def cut(data):  # each block is named by its content «cut»
    parts = [data[i:i + BLOCK] for i in range(0, len(data), BLOCK)]
    return [(hashlib.sha256(p).hexdigest()[:6], p) for p in parts]

class FileService:  # the facts: names, versions, block lists
    def __init__(self, storage): self.storage, self.files, self.listeners = storage, {}, []

    def missing(self, names):  # "which of these do you need?" «ask»
        return {n for n in names if n not in self.storage}  # none, if a teammate sent them «same»

    def save(self, file, names, based_on): «save»
        assert not self.missing(names)  # bytes first, facts last
        versions = self.files.setdefault(file, [])
        if based_on != len(versions):  # someone was faster: keep both «conflict»
            return self.save(f"copy of {file}", names, 0)
        versions.append(names)
        for tell in self.listeners: tell(file)  # a hint, no data «notify»
        return f"{file} v{len(versions)}"

class Device:
    def __init__(self, service, storage): self.service, self.storage, self.blocks = service, storage, {}

    def upload(self, file, data, based_on):
        blocks = dict(cut(data))
        need = self.service.missing(blocks)
        for name in need: self.storage[name] = blocks[name]  # straight to storage «upload»
        names = [name for name, _ in cut(data)]
        return f"sent {len(need)} of {len(names)} blocks, " + self.service.save(file, names, based_on)

    def fetch(self, file):
        names = self.service.files[file][-1]
        new = [n for n in dict.fromkeys(names) if n not in self.blocks]
        self.blocks.update({n: self.storage[n] for n in new})
        print("  phone fetched", len(new), "blocks:", b"".join(self.blocks[n] for n in names).decode())

storage = {}
service = FileService(storage)
laptop, phone = Device(service, storage), Device(service, storage)
service.listeners.append(phone.fetch)
print(laptop.upload("talk", b"helloMyDearFriends!!", 0))
print(laptop.upload("talk", b"helloMyPOORFriends!!", 1))  # only the changed blocks «change»
print(phone.upload("talk", b"phoneMyDearFriends!!", 1))
`,
  go: `
package main

import ("crypto/sha256"; "fmt")

const block = 4 // 4 letters here, 4 MB in real life
var storage = map[string]string{} // the bytes: what S3 does

func cut(data string) (names []string, parts map[string]string) { // named by their content «cut»
	parts = map[string]string{}
	for i := 0; i < len(data); i += block {
		p := data[i:min(i+block, len(data))]; name := fmt.Sprintf("%x", sha256.Sum256([]byte(p)))[:6]
		names, parts[name] = append(names, name), p
	}
	return }
type FileService struct { files map[string][][]string; tell func(file string) } // the facts
func (s *FileService) Missing(parts map[string]string) (need []string) { // "which do you need?" «ask»
	for name := range parts {
		if _, ok := storage[name]; !ok { need = append(need, name) } // none, if a teammate sent them «same»
	}
	return }
func (s *FileService) Save(file string, names []string, basedOn int) string { // bytes first, facts last «save»
	if basedOn != len(s.files[file]) { return s.Save("copy of "+file, names, 0) } // both changed: keep both «conflict»
	s.files[file] = append(s.files[file], names)
	s.tell(file) // a hint, no data «notify»
	return fmt.Sprintf("%s v%d", file, len(s.files[file]))
}
func upload(s *FileService, file, data string, basedOn int) {
	names, parts := cut(data)
	need := s.Missing(parts)
	for _, name := range need { storage[name] = parts[name] } // straight to storage «upload»
	fmt.Println("sent", len(need), "of", len(names), "blocks,", s.Save(file, names, basedOn))
}
func main() {
	phone, s := map[string]string{}, &FileService{files: map[string][][]string{}}
	s.tell = func(file string) { // the phone fetches only what it doesn't have
		fetched, versions := 0, s.files[file]
		for _, n := range versions[len(versions)-1] { if phone[n] == "" { phone[n] = storage[n]; fetched++ } }
		fmt.Println("  phone fetched", fetched, "blocks of", file)
	}
	upload(s, "talk", "helloMyDearFriends!!", 0)
	upload(s, "talk", "helloMyPOORFriends!!", 1) // only the changed blocks «change»
	upload(s, "talk", "phoneMyDearFriends!!", 1)
}
`,
  sql: `
-- The facts are small. The bytes are somewhere else «save»
CREATE TABLE versions (
  file_id  bigint,
  version  int,
  blocks   text[] NOT NULL,   -- names in order: {a1,b2,c3,d4,e5}
  saved_at timestamptz DEFAULT now(),
  PRIMARY KEY (file_id, version)
);

-- Which of these blocks does the team have already? «ask»
SELECT hash FROM blocks
WHERE team_id = 7 AND hash = ANY ('{a1,b2,X9,d4,e5}');

-- Two devices both try to save version 3. The key lets only one in,
-- and the other one keeps a copy «conflict»
INSERT INTO versions (file_id, version, blocks)
VALUES (91, 3, '{a1,b2,X9,d4,e5}');

-- What changed since I last asked? «notify»
SELECT id, file_id, version FROM changes
WHERE user_id = 42 AND id > 812 ORDER BY id LIMIT 100;
`,
  shell: `
# See what cutting a file does «cut»
split -b 4m talk.pptx part-
shasum -a 256 part-*

# The service gave us a signed link for one block. Send it straight to storage «upload»
curl --upload-file part-ac "$UPLOAD_LINK"

# A download link that works for one block and ten minutes «change»
aws s3 presign s3://blocks/team-7/X9 --expires-in 600
`,
};

const anti = {
  python: `
disk = {}  # the disk of one server
sent = 0


def upload(name, data):  # the whole file in one go «whole»
    global sent
    sent += len(data)
    disk[name] = data  # whatever was there is replaced


talk = "slide " * 1000
upload("talk", talk)
upload("talk", talk + "!")  # one letter more, all of it again «again»
print("sent", sent, "bytes for one new letter")

upload("talk", talk + "laptop's idea")
upload("talk", talk + "phone's idea")  # the last one wins «lost»
print("laptop's idea still there:", "laptop" in disk["talk"])

disk.clear()  # the disk breaks «disk»
print("files left:", len(disk))
`,
  go: `
package main

import ("fmt"; "strings")

var disk = map[string]string{} // the disk of one server
var sent = 0

func upload(name, data string) { // the whole file in one go «whole»
	sent += len(data)
	disk[name] = data // whatever was there is replaced
}

func main() {
	talk := strings.Repeat("slide ", 1000)
	upload("talk", talk)
	upload("talk", talk+"!") // one letter more, all of it again «again»
	fmt.Println("sent", sent, "bytes for one new letter")

	upload("talk", talk+"laptop's idea")
	upload("talk", talk+"phone's idea") // the last one wins «lost»
	fmt.Println("laptop's idea still there:", strings.Contains(disk["talk"], "laptop"))

	clear(disk) // the disk breaks «disk»
	fmt.Println("files left:", len(disk))
}
`,
};

export default { code, anti } satisfies PatternSnippets;
