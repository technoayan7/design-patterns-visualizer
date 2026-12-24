import type { PatternSnippets } from "../types";

const code = {
  python: `
import hashlib, hmac

SECRET, now = b"only-your-server-knows", 0  # now: minutes, so the run is always the same
bucket = {}  # key -> versions, newest last. No folders, just long names «bucket»

def sign(method, key, minutes):  # a bit of maths on your server, no call to S3 «sign»
    ends = now + minutes
    return ends, hmac.new(SECRET, f"{method} {key} {ends}".encode(), hashlib.sha256).hexdigest()

def s3(method, key, link=(0, ""), body=None):
    ends, signature = link
    good = hmac.new(SECRET, f"{method} {key} {ends}".encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(good, signature):
        return "403 AccessDenied" «private»
    if now > ends:
        return "403 Request has expired" «expired»
    if method == "PUT":
        bucket.setdefault(key, []).append(body)  # in 3 buildings, and only then OK «copies»
        if key.startswith("photos/"):
            print("  event: make a thumbnail of", key) «event»
        return "200 OK"
    versions = bucket.get(key, [None])
    return versions[-1] or "404 Not Found"  # always the newest version «read»

key = "photos/42/cat.jpg"
print("no link:", s3("GET", key))
print("upload:", s3("PUT", key, sign("PUT", key, 5), "6 MB of cat")) «upload»
link = sign("GET", key, 10) «share»
print("friend:", s3("GET", key, link))
bucket[key].append(None)  # DELETE only adds a marker on top «marker»
print("after delete:", s3("GET", key, link))
bucket[key].pop()  # remove the marker, not the photo «undo»
print("marker removed:", s3("GET", key, link))
parts = {n: f"part {n}" for n in range(1, 51) if n != 7}  # part 7 got lost
parts[7] = "part 7"  # send only that one again «parts»
print("complete:", len(parts), "parts of 100 MB joined") «join»
now = 11
print("11 minutes later:", s3("GET", key, link))
now = 31 * 24 * 60
print("after 30 days: STANDARD_IA" if now > 30 * 24 * 60 else "STANDARD") «lifecycle»
`,
  go: `
package main

import (
	"fmt"
	"hash/fnv"
)

var now = 0                        // minutes, so the run is always the same
var bucket = map[string][]string{} // key -> versions, newest last. No folders «bucket»

func sign(what string, ends int) string { // real S3 uses HMAC-SHA256 with a secret key «sign»
	h := fnv.New32a()
	fmt.Fprint(h, "secret ", what, ends)
	return fmt.Sprintf("%x", h.Sum32())
}

func get(key string, ends int, signature string) string {
	if signature != sign("GET "+key, ends) {
		return "403 AccessDenied" «private»
	} else if now > ends {
		return "403 Request has expired" «expired»
	}
	v := bucket[key]
	return v[len(v)-1] // always the newest version «read»
}

func main() {
	key := "photos/42/cat.jpg"
	fmt.Println("no link:", get(key, 0, ""))
	fmt.Println("upload with a link:", sign("PUT "+key, 5)) «upload»
	bucket[key] = append(bucket[key], "the photo") // in 3 buildings, and only then OK «copies»
	fmt.Println("event: make a thumbnail of", key) «event»
	link := sign("GET "+key, 10) «share»
	fmt.Println("friend:", get(key, 10, link))
	bucket[key] = append(bucket[key], "404 (delete marker)") «marker»
	fmt.Println("after delete:", get(key, 10, link))
	bucket[key] = bucket[key][:1] // remove the marker, not the photo «undo»
	fmt.Println("marker removed:", get(key, 10, link))
	fmt.Println("part 7 of 50 failed, send only part 7 again") «parts»
	fmt.Println("complete: 50 parts of 100 MB joined") «join»
	now = 11
	fmt.Println("11 minutes later:", get(key, 10, link))
	fmt.Println("after 30 days: moved to STANDARD_IA") «lifecycle»
}
`,
  shell: `
$ aws s3 mb s3://shop-photos --region eu-west-1 «bucket»
$ aws s3api put-bucket-versioning --bucket shop-photos \\
    --versioning-configuration Status=Enabled

$ curl -s -o /dev/null -w "%{http_code}\\n" \\
    https://shop-photos.s3.eu-west-1.amazonaws.com/photos/42/cat.jpg «private»
403

$ aws s3 cp cat.jpg s3://shop-photos/photos/42/cat.jpg «upload»
$ aws s3 ls s3://shop-photos/photos/42/ «read»

# a link that works for 10 minutes (reading only; an SDK can also sign a PUT)
$ aws s3 presign s3://shop-photos/photos/42/cat.jpg --expires-in 600 «share»

# deleted by mistake: find the marker and remove the marker
$ aws s3 rm s3://shop-photos/photos/42/cat.jpg «marker»
$ aws s3api list-object-versions --bucket shop-photos --prefix photos/42/cat.jpg \\
    --query 'DeleteMarkers[?IsLatest].VersionId' --output text
$ aws s3api delete-object --bucket shop-photos --key photos/42/cat.jpg \\
    --version-id "$MARKER_ID" «undo»

# big files: the CLI cuts them into parts and retries each part by itself
$ aws configure set default.s3.multipart_chunksize 100MB
$ aws s3 cp trip.mp4 s3://shop-photos/videos/42/trip.mp4 «parts»
`,
  hcl: `
resource "aws_s3_bucket" "photos" { # private from the start «bucket»
  bucket = "shop-photos"
}

resource "aws_s3_bucket_versioning" "photos" { «marker»
  bucket = aws_s3_bucket.photos.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "photos" {
  bucket     = aws_s3_bucket.photos.id
  depends_on = [aws_s3_bucket_versioning.photos]

  rule {
    id     = "old-photos-to-cheaper-shelf"
    status = "Enabled"
    filter {
      prefix = "photos/"
    }
    transition { «lifecycle»
      days          = 30
      storage_class = "STANDARD_IA"
    }
  }
  rule {
    id     = "clean-up"
    status = "Enabled"
    filter {}
    noncurrent_version_expiration { # old versions
      noncurrent_days = 30
    }
    abort_incomplete_multipart_upload { # uploads that never finished «parts»
      days_after_initiation = 7
    }
  }
}
`,
};

const anti = {
  python: `
DISK_GB = 20


class Server:
    def __init__(self, name):
        self.name, self.disk, self.used = name, {}, 0.0

    def save(self, file, gb):
        if self.used + gb > DISK_GB:
            return f"500 disk full on {self.name}" «full»
        self.disk[file] = gb  # on this one machine only «save»
        self.used += gb
        return "200 OK"

    def read(self, file):
        return "200 OK" if file in self.disk else f"404 on {self.name}"


one, two = Server("server-1"), Server("server-2")
print("upload:", one.save("cat.jpg", 0.006))
print("next request:", two.read("cat.jpg"))  # every other request lands here «second»
for i in range(5):
    print(f"video {i}:", one.save(f"trip{i}.mp4", 5))
one = Server("server-1-new")  # a bigger machine, with an empty disk «replaced»
print("after the move:", one.read("cat.jpg"))
`,
  go: `
package main

import "fmt"

const diskGB = 20

type Server struct {
	Files map[string]int
	Used  int
}

func (s *Server) save(file string, gb int) string {
	if s.Used+gb > diskGB {
		return "500 disk full" «full»
	}
	s.Files[file] = gb // on this one machine only «save»
	s.Used += gb
	return "200 OK"
}

func main() {
	one, two := &Server{Files: map[string]int{}}, &Server{Files: map[string]int{}}
	fmt.Println("upload:", one.save("trip0.mp4", 5))
	fmt.Println("server 2 has it?", two.Files["trip0.mp4"] > 0) «second»
	for i := 1; i < 5; i++ {
		fmt.Printf("video %d: %s\\n", i, one.save(fmt.Sprintf("trip%d.mp4", i), 5))
	}
	one = &Server{Files: map[string]int{}} // a bigger machine, with an empty disk «replaced»
	fmt.Println("files after the move:", len(one.Files))
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
