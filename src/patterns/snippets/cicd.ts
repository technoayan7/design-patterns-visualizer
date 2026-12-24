import type { PatternSnippets } from "../types";

const code = {
  python: `
live = {"staging": "9d4e0f", "production": "9d4e0f"}  # what runs where
shelf = ["9d4e0f"]  # the registry keeps old images


def tests(commit):
    if commit["discount bug"]:
        print("  213 ok, 1 failed: the line stops") «red»
        return False
    print("  214 of 214 tests ok") «test»
    return True


def pipeline(commit, approved=True):
    sha = commit["sha"]
    print(f"push {sha}") «push»
    if not tests(commit):
        return
    image = f"shop-api:{sha}"  # built one time, used everywhere «build»
    shelf.append(sha)  # pushed with a pass for one hour, no saved key «oidc»
    live["staging"] = sha «staging»
    if not all(["page opens", "login works", "test card works"]): «smoke»
        return
    if not approved:
        return print(f"  {image} waits for a yes") «approve»
    before, live["production"] = live["production"], sha  # the same image «prod»
    print(f"  {image} is live, errors {commit['errors']}%") «watch»
    if commit["errors"] > 1:
        live["production"] = before  # still on the shelf, so this is quick «rollback»
        print(f"  rolled back to {before}")


good = {"discount bug": False, "errors": 0.1}
pipeline({**good, "sha": "a1b2c3", "discount bug": True})
pipeline({**good, "sha": "b7c8d9"})
pipeline({**good, "sha": "c5d6e7"}, approved=False)
pipeline({**good, "sha": "e4f5a6", "errors": 8})
print("live:", live)
`,
  go: `
package main

import "fmt"

type Commit struct {
	SHA      string
	Bug      bool
	Errors   float64
	Approved bool
}

var staging, production = "9d4e0f", "9d4e0f" // what runs where

func pipeline(c Commit) {
	fmt.Println("push", c.SHA) «push»
	if c.Bug {
		fmt.Println("  213 ok, 1 failed: the line stops") «red»
		return
	}
	fmt.Println("  214 of 214 tests ok") «test»
	image := "shop-api:" + c.SHA // built one time, used everywhere «build»
	fmt.Println("  pushed", image, "with a pass for one hour") «oidc»
	staging = c.SHA «staging»
	fmt.Println("  smoke test on staging: page, login, test card ok") «smoke»
	if !c.Approved {
		fmt.Println("  waits for a yes") «approve»
		return
	}
	before := production
	production = c.SHA // the same image «prod»
	fmt.Printf("  live, errors %.1f%%\\n", c.Errors) «watch»
	if c.Errors > 1 {
		production = before // still on the shelf, so this is quick «rollback»
		fmt.Println("  rolled back to", before)
	}
}

func main() {
	pipeline(Commit{"a1b2c3", true, 0, true})
	pipeline(Commit{"b7c8d9", false, 0.1, true})
	pipeline(Commit{"c5d6e7", false, 0.1, false})
	pipeline(Commit{"e4f5a6", false, 8, true})
	fmt.Println("staging:", staging, "production:", production)
}
`,
  yaml: `
name: ship
on: { push: { branches: [main] } } «push»
permissions: { contents: read, id-token: write } # id-token: log in without saved keys «oidc»
env: { REGISTRY: 123456789012.dkr.ecr.eu-west-1.amazonaws.com }
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with: { python-version: "3.14", cache: pip }
      - run: pip install -r requirements.txt && pytest «test»
  build:
    needs: test # a red test stops the line here «red»
    runs-on: ubuntu-latest
    steps:
      - uses: aws-actions/configure-aws-credentials@v6
        with: { role-to-assume: "arn:aws:iam::123456789012:role/ci-push", aws-region: eu-west-1 }
      - uses: aws-actions/amazon-ecr-login@v2
      - uses: docker/setup-buildx-action@v4
      - uses: docker/build-push-action@v7 # fetches this commit by itself «build»
        with:
          push: true
          tags: \${{ env.REGISTRY }}/shop-api:\${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
  staging:
    needs: build
    runs-on: ubuntu-latest
    environment: staging «staging»
    steps: &deliver # the same steps for both, with each environment's own settings
      - uses: actions/checkout@v7
      - uses: aws-actions/configure-aws-credentials@v6
        with: { role-to-assume: "\${{ vars.DEPLOY_ROLE }}", aws-region: eu-west-1 }
      - run: ./deliver.sh "\${{ vars.CLUSTER }}" "$REGISTRY/shop-api:\${{ github.sha }}" "\${{ vars.URL }}"
  production:
    needs: staging
    runs-on: ubuntu-latest
    environment: production # add "required reviewers" here and it waits for a yes «approve»
    steps: *deliver «prod»
`,
  shell: `
#!/usr/bin/env bash
# deliver.sh <cluster> <image> <url>
set -euo pipefail
cluster=$1 image=$2 url=$3

aws eks update-kubeconfig --name "$cluster"

undo() { «rollback»
  echo "release failed, going back"
  kubectl rollout undo deployment/shop-api
  kubectl rollout status deployment/shop-api --timeout=120s
  exit 1
}

# the same image for staging and production, only the cluster differs
kubectl set image deployment/shop-api shop-api="$image" «prod»
kubectl rollout status deployment/shop-api --timeout=120s || undo

# smoke test: three simple questions
for path in /health /login /checkout/test; do «smoke»
  curl --fail --silent --show-error --max-time 5 "$url$path" >/dev/null || undo
done

echo "$image is live on $cluster" «watch»
`,
};

const anti = {
  python: `
git = {"checkout": "with Ravi's fix", "discount": "new"}  # everybody's work
laptop = {"checkout": "without the fix", "discount": "new"}  # you forgot git pull «laptop»
production = {"checkout": "with Ravi's fix", "discount": "old"}

run_tests = False  # ten minutes? not on a Friday «skip»
if run_tests:
    assert laptop == git, "your copy is old"

for file, content in laptop.items():  # step 9 of 12 on the wiki page
    production[file] = content  # overwrites what was there «copy»

print("runs now:", production)
print("a commit in Git?", production == git)
if production["checkout"] == "without the fix":
    print("18:00: payments fail for everyone") «break»
print("go back to:", production.get("last version", "nobody wrote it down")) «back»
`,
  go: `
package main

import "fmt"

type Files struct{ Checkout, Discount string }

func main() {
	git := Files{"with Ravi's fix", "new"}    // everybody's work
	laptop := Files{"without the fix", "new"} // you forgot git pull «laptop»

	runTests := false // ten minutes? not on a Friday «skip»
	if runTests && laptop != git {
		panic("your copy is old")
	}
	production := laptop // copied by hand, the old files are overwritten «copy»

	fmt.Printf("runs now: %+v\\n", production)
	fmt.Println("a commit in Git?", production == git)
	if production.Checkout != git.Checkout {
		fmt.Println("18:00: payments fail for everyone") «break»
	}
	lastVersion := "" // nobody wrote it down
	fmt.Printf("go back to: %q\\n", lastVersion) «back»
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
