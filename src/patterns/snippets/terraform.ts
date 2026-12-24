import type { PatternSnippets } from "../types";

const code = {
  python: `
wish = {"bucket": {"name": "shop-photos"}, "registry": {"name": "shop-api", "tags": "MUTABLE"}} «wish»
cloud, state, lock = {}, {}, None  # the real AWS / Terraform's notebook / who builds now «init»

def plan():
    state.update({r: dict(real) for r, real in cloud.items()})  # look at the real thing first «refresh»
    steps = {r: "+" for r in wish if r not in state}
    for r in wish:
        if r in state and state[r] != wish[r]:
            steps[r] = "~" if state[r]["name"] == wish[r]["name"] else "-/+"  # can't rename «replace»
    signs = " ".join(steps.values())
    print(f"  plan: +{signs.count('+')} ~{signs.count('~')} -{signs.count('-')}", steps or "no changes") «plan»
    return steps

def apply(who):
    global lock
    if lock:
        return print(f"  {who}: error, state is locked by {lock}") «locked»
    lock = who
    for r, sign in plan().items():
        if sign == "-/+":
            print(f"  error: {r} has prevent_destroy") «protect»
            continue
        cloud[r] = dict(wish[r])  # create or update the real thing «apply»
        state[r] = dict(wish[r])  # and write it down «state»
    lock = None

plan()
apply("you")  # after you read the plan and said yes «approve»
plan() «noop»
wish["registry"]["tags"] = "IMMUTABLE" «change»
apply("you")
print("Ravi clicks in the console")
cloud["registry"]["tags"] = "MUTABLE" «drift»
apply("you")
lock = "you"
apply("Mira")
lock = None
wish["bucket"]["name"] = "shop-pictures"
apply("you")
`,
  go: `
package main

import "fmt"

type Item struct{ Name, Tags string }

var wish = map[string]Item{"bucket": {"shop-photos", ""}, "registry": {"shop-api", "MUTABLE"}} «wish»
var cloud, state, lock = map[string]Item{}, map[string]Item{}, "" // real AWS / notebook / who builds «init»

func apply(who string) {
	if lock != "" {
		fmt.Printf("%s: error, state is locked by %s\\n", who, lock) «locked»
		return
	}
	lock = who
	for _, r := range []string{"bucket", "registry"} {
		state[r] = cloud[r] // look at the real thing first «refresh»
		want, have := wish[r], state[r]
		if want == have {
			fmt.Println("  no changes:", r) «noop»
			continue
		} else if have.Name != "" && have.Name != want.Name { // a name can't be changed in place «replace»
			fmt.Println("  -/+ replace", r, "-> error: prevent_destroy") «protect»
			continue
		}
		fmt.Printf("  %s: %v -> %v\\n", r, have, want) «plan»
		cloud[r] = want «apply»
		state[r] = want // and write it down «state»
	}
	lock = ""
}

func main() {
	apply("you") // after you read the plan and said yes «approve»
	wish["registry"] = Item{"shop-api", "IMMUTABLE"} «change»
	apply("you")
	cloud["registry"] = Item{"shop-api", "MUTABLE"} // Ravi clicks in the console «drift»
	apply("you")
	lock = "you"
	apply("Mira")
	lock, wish["bucket"] = "", Item{"shop-pictures", ""}
	apply("you")
}
`,
  shell: `
$ terraform init «init»
Successfully configured the backend "s3"!
- Installing hashicorp/aws ...
Terraform has been successfully initialized!

$ terraform plan -out=tfplan «plan»
  # aws_ecr_repository.api will be created
  + resource "aws_ecr_repository" "api" { ... }
  # aws_s3_bucket.photos will be created
  + resource "aws_s3_bucket" "photos" { ... }
Plan: 2 to add, 0 to change, 0 to destroy.

$ terraform apply tfplan          # builds exactly the plan you read «apply»
aws_s3_bucket.photos: Creation complete after 2s [id=shop-photos]
aws_ecr_repository.api: Creation complete after 1s [id=shop-api]
Apply complete! Resources: 2 added, 0 changed, 0 destroyed.

$ terraform state list «state»
aws_ecr_repository.api
aws_s3_bucket.photos

$ terraform plan «noop»
No changes. Your infrastructure matches the configuration.

$ terraform apply                 # while someone else is applying «locked»
Error: Error acquiring the state lock

$ terraform plan                  # after the bucket got a new name «replace»
-/+ resource "aws_s3_bucket" "photos" {
      ~ bucket = "shop-photos" -> "shop-pictures" # forces replacement
Plan: 1 to add, 0 to change, 1 to destroy.
`,
  hcl: `
terraform {
  required_version = ">= 1.11"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
  backend "s3" { # the notebook lives in its own bucket «init»
    bucket       = "shop-tfstate"
    key          = "prod/terraform.tfstate" «state»
    region       = "eu-west-1"
    use_lockfile = true # one apply at a time «locked»
  }
}

provider "aws" {
  region = "eu-west-1"
}

resource "aws_s3_bucket" "photos" { «wish»
  bucket = "shop-photos" # a new name means a new bucket «replace»
  lifecycle {
    prevent_destroy = true «protect»
  }
}

resource "aws_ecr_repository" "api" {
  name                 = "shop-api"
  image_tag_mutability = "IMMUTABLE" # was "MUTABLE" «change»
  image_scanning_configuration {
    scan_on_push = true
  }
}

output "registry_url" { # the pipeline needs this address
  value = aws_ecr_repository.api.repository_url
}
`,
};

const anti = {
  python: `
def click_together(name, forget=()):  # one person, one browser, 34 clicks
    settings = {"public": "no", "tags may move": "no"}
    for switch in forget:
        settings[switch] = "yes"  # the default nobody looked at
    print(f"{name}: {settings}")
    return settings


staging = click_together("staging") «click»
production = click_together("production", forget=["tags may move"]) «again»
production["public"] = "yes"  # Ravi, at night, "only until tomorrow" «who»

different = [k for k in staging if staging[k] != production[k]] «differ»
print("staging and production differ in:", different)

written_down = {}  # the list of what exists, and why
print("rebuild in another region from:", written_down or "memory") «rebuild»
`,
  go: `
package main

import "fmt"

type Settings struct{ Public, TagsMayMove bool }

func main() {
	staging := Settings{false, false}   // clicked together in an hour «click»
	production := Settings{false, true} // three weeks later, one switch forgotten «again»
	production.Public = true            // Ravi, at night, "only until tomorrow" «who»

	fmt.Printf("staging:    %+v\\n", staging)
	fmt.Printf("production: %+v\\n", production)
	fmt.Println("same setup?", staging == production) «differ»

	writtenDown := []string{} // the list of what exists, and why
	fmt.Println("rebuild in another region from:", len(writtenDown), "notes") «rebuild»
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
