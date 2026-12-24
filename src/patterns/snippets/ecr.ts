import type { PatternSnippets } from "../types";

const code = {
  python: `
import hashlib

shelf, tags = {}, {}  # layers by fingerprint / tag -> image digest
immutable, may_pull = False, {"node-1", "node-2"}

def digest(text):
    return "sha256:" + hashlib.sha256(text.encode()).hexdigest()[:8]

def build(code, base="debian"):
    return [(base, 45), ("libraries", 38), (code, 1)]  # name and size in MB «build»

def push(tag, image, token="token, 12 hours"): «login»
    if immutable and tag in tags:
        return print(f"  push {tag}: ImageTagAlreadyExistsException") «immutable»
    missing = [(name, mb) for name, mb in image if name not in shelf]  # ask first «skip»
    shelf.update({name: digest(name) for name, _ in missing}) «push»
    tags[tag] = digest(str(image))  # the fingerprint of the whole image «digest»
    print(f"  push {tag}: {sum(mb for _, mb in missing)} MB, {tags[tag]}")
    print("  scan:", "1 critical" if "debian-old" in str(image) else "0 critical") «scan»

def pull(server, tag):
    if server not in may_pull:
        return print(f"  {server}: 403, ImagePullBackOff") «denied»
    print(f"  {server} runs {tag} = {tags[tag]}") «pull»

push("1.4.0", build("code v1")) «tag»
pull("node-1", "1.4.0")
push("1.4.1", build("code v2"))
push("latest", build("code v2"))
pull("node-1", "latest")
push("latest", build("test build"))  # somebody moves the sticker «moved»
pull("node-2", "latest")
immutable = True
push("1.4.1", build("code v3"))
pull("node-3", "1.4.1")
may_pull.add("node-3")  # the right to read, nothing more «grant»
pull("node-3", "1.4.1")
keep = list(tags)[-2:]  # a lifecycle policy: only the newest stay «clean»
print("  kept:", keep)
`,
  go: `
package main

import (
	"crypto/sha256"
	"fmt"
)

var shelf, mayPull = map[string]bool{}, map[string]bool{"node-1": true, "node-2": true}
var tags = map[string]string{} // tag -> fingerprint

func push(tag, code string) { // the login token for this lasts 12 hours «login»
	if tags[tag] != "" && tag != "latest" { // every tag is fixed, except latest
		fmt.Printf("push %s: ImageTagAlreadyExistsException\\n", tag) «immutable»
		return
	}
	sent := 0
	for layer, mb := range map[string]int{"base": 45, "libraries": 38, code: 1} { «build»
		if !shelf[layer] { // send only what's missing «skip»
			shelf[layer], sent = true, sent+mb «push»
		}
	}
	tags[tag] = fmt.Sprintf("sha256:%x", sha256.Sum256([]byte(code)))[:15] // the fingerprint «digest»
	fmt.Printf("push %s: %d MB, %s, scan: 0 critical\\n", tag, sent, tags[tag]) «scan»
}

func pull(server, tag string) {
	if !mayPull[server] {
		fmt.Println(server, "gets 403, ImagePullBackOff") «denied»
		return
	}
	fmt.Println(server, "runs", tag, "=", tags[tag]) «pull»
}

func main() {
	push("1.4.0", "code v1") «tag»
	push("latest", "code v2")
	pull("node-1", "latest")
	push("latest", "test build") // somebody moves the sticker «moved»
	pull("node-2", "latest")
	push("1.4.0", "code v3")
	pull("node-3", "1.4.0")
	mayPull["node-3"] = true // the right to read, nothing more «grant»
	pull("node-3", "1.4.0")
	fmt.Println("lifecycle policy: 214 images, keep the newest", min(214, 30)) «clean»
}
`,
  shell: `
$ REGISTRY=123456789012.dkr.ecr.eu-west-1.amazonaws.com
$ docker build -t shop-api:1.4.1 . «build»
$ docker tag shop-api:1.4.1 $REGISTRY/shop-api:1.4.1 «tag»

$ aws ecr get-login-password --region eu-west-1 \\
    | docker login --username AWS --password-stdin $REGISTRY «login»
Login Succeeded

$ docker push $REGISTRY/shop-api:1.4.1 «push»
5c4d3e2f1a0b: Pushed
9b8e7f6a5d4c: Layer already exists «skip»
a1f2c3d4e5f6: Layer already exists
1.4.1: digest: sha256:4b7e... size: 948 «digest»

$ aws ecr describe-image-scan-findings --repository-name shop-api \\
    --image-id imageTag=1.4.1 \\
    --query imageScanFindings.findingSeverityCounts «scan»
{ "MEDIUM": 2 }

# from now on, a tag can be used only once
$ aws ecr put-image-tag-mutability --repository-name shop-api \\
    --image-tag-mutability IMMUTABLE «immutable»

# a pod doesn't start: read the events at the end
$ kubectl describe pod shop-api-7d9f «denied»
Warning  Failed   Failed to pull image "...": 403 Forbidden
Warning  BackOff  Back-off pulling image "..."
`,
  hcl: `
resource "aws_ecr_repository" "api" {
  name                 = "shop-api"
  image_tag_mutability = "IMMUTABLE" # one tag, one build «immutable»

  image_scanning_configuration {
    scan_on_push = true «scan»
  }
}

resource "aws_ecr_lifecycle_policy" "api" {
  repository = aws_ecr_repository.api.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "keep the newest 30 images" «clean»
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 30
      }
      action = { type = "expire" }
    }]
  })
}

# servers may read from the shelf, never write to it
resource "aws_iam_role_policy_attachment" "nodes_pull" { «grant»
  role       = aws_iam_role.nodes.name # the role of your cluster's servers
  policy_arn = "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryPullOnly"
}
`,
};

const anti = {
  python: `
library_today = "2.31"


def docker_build():  # downloads whatever is newest today
    return {"name": "shop-api:1.4.0", "library": library_today}


laptop = docker_build()
node1 = dict(laptop)  # docker save, scp 84 MB, docker load «copy»
print("node-1:", node1)

library_today = "2.32"  # a new release came out over lunch
node2 = docker_build()  # built again, on the server itself «there»
print("node-2:", node2)
print("same name:", node1["name"] == node2["name"], "| same content:", node1 == node2) «differ»

laptop = None  # 3 am: the laptop is closed, and node-3 starts
print("node-3:", laptop or "no image to run") «night»
`,
  go: `
package main

import "fmt"

type Image struct{ Name, Library string }

// downloads whatever is newest today
func dockerBuild(newest string) Image { return Image{"shop-api:1.4.0", newest} }

func main() {
	laptop := dockerBuild("2.31")
	node1 := laptop // docker save, scp 84 MB, docker load «copy»
	fmt.Println("node-1:", node1)

	node2 := dockerBuild("2.32") // built again, on the server itself «there»
	fmt.Println("node-2:", node2)
	fmt.Println("same name:", node1.Name == node2.Name, "| same content:", node1 == node2) «differ»

	laptop = Image{} // 3 am: the laptop is closed, and node-3 starts
	fmt.Println("node-3 can run something?", laptop.Name != "") «night»
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
