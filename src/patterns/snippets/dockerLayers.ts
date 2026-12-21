import type { PatternSnippets } from "../types";

const code = {
  python: `
import hashlib

cache, registry = set(), set()  # layers built on this machine / stored in the registry

def build(dockerfile, files):
    parent, layers = "", []
    for step, inputs in dockerfile:
        source = parent + step + "".join(files[f] for f in inputs)
        key = hashlib.sha256(source.encode()).hexdigest()[:8]  # same inputs, same key «cache»
        print(f"  {'CACHED' if key in cache else 'BUILT '} {step}")
        cache.add(key)
        layers.append(key)
        parent = key
    return layers

def push(layers):
    before = len(registry)
    registry.update(layers)  # the registry keeps each layer once «push»
    print(f"  pushed {len(registry) - before} of {len(layers)} layers")

dockerfile = [
    ("FROM python:3.12-slim", []), «from»
    ("COPY requirements.txt .", ["requirements.txt"]), «deps-copy»
    ("RUN pip install -r requirements.txt", []), «deps»
    ("COPY . .", ["app.py"]), «code»
]
files = {"requirements.txt": "flask==3.0", "app.py": "print('hi')"}

print("first build:")
push(build(dockerfile, files)) «build»
files["app.py"] = "print('hello')"  # change one line of code «edit»
print("rebuild:")
image = build(dockerfile, files)
push(image)
print(f"run: {len(image)} read-only layers + 1 writable layer") «run»
`,
  go: `
package main

import (
	"crypto/sha256"
	"fmt"
)

var cache, registry = map[string]bool{}, map[string]bool{}

// Each step is {instruction, input file}; "" means no input file.
func build(label string, dockerfile [][2]string, files map[string]string) []string {
	fmt.Println(label)
	parent, layers := "", []string{}
	for _, s := range dockerfile {
		source := parent + s[0] + files[s[1]]
		key := fmt.Sprintf("%x", sha256.Sum256([]byte(source)))[:8] // same inputs, same key «cache»
		fmt.Println("  cached:", cache[key], s[0])
		cache[key], parent = true, key
		layers = append(layers, key)
	}
	return layers
}

func push(layers []string) {
	before := len(registry)
	for _, k := range layers {
		registry[k] = true // the registry keeps each layer once «push»
	}
	fmt.Printf("  pushed %d of %d layers\\n", len(registry)-before, len(layers))
}

func main() {
	dockerfile := [][2]string{
		{"FROM python:3.12-slim", ""}, «from»
		{"COPY requirements.txt .", "requirements.txt"}, «deps-copy»
		{"RUN pip install -r requirements.txt", ""}, «deps»
		{"COPY . .", "app.py"}, «code»
	}
	files := map[string]string{"requirements.txt": "flask==3.0", "app.py": "print('hi')"}
	push(build("first build:", dockerfile, files)) «build»
	files["app.py"] = "print('hello')" // change one line of code «edit»
	push(build("rebuild:", dockerfile, files))
	fmt.Printf("run: %d read-only layers + 1 writable layer\\n", len(dockerfile)) «run»
}
`,
  dockerfile: `
# Slowest-changing first, your code last
FROM python:3.12-slim «from»
WORKDIR /app

COPY requirements.txt .             # changes rarely «deps-copy»
RUN pip install --no-cache-dir -r requirements.txt «deps»

COPY . .                            # changes on every commit «code»
CMD ["python", "app.py"]            # what the container runs «run»

# .dockerignore (next to the Dockerfile):
#   .git
#   venv/
#   __pycache__/
`,
  shell: `
$ docker build -t shop-api:1 . «build»
 => [1/4] FROM python:3.12-slim                     CACHED
 => [2/4] COPY requirements.txt .                   CACHED
 => [3/4] RUN pip install -r requirements.txt       CACHED
 => [4/4] COPY . .                                  0.3s «cache»

$ docker push shop-api:1 «push»
 a1f2c3d4: Layer already exists
 9b8e7f6a: Layer already exists
 5c4d3e2f: Pushed

$ docker run -d -p 8000:8000 shop-api:1 «run»
`,
};

const anti = {
  python: `
import hashlib

cache = set()

def build(dockerfile, files):
    parent = ""
    for step, inputs in dockerfile:
        source = parent + step + "".join(files[f] for f in inputs)
        key = hashlib.sha256(source.encode()).hexdigest()[:8]
        print(f"  {'CACHED' if key in cache else 'BUILT '} {step}") «install»
        cache.add(key)
        parent = key

dockerfile = [
    ("FROM python:3.12-slim", []),
    ("COPY . .", ["app.py", "requirements.txt"]),  # code first «copy-all»
    ("RUN pip install -r requirements.txt", []),  # sits above the code
]
files = {"requirements.txt": "flask==3.0", "app.py": "print('hi')"}

print("first build:")
build(dockerfile, files) «build»
files["app.py"] = "print('hello')"  # one line «edit»
print("rebuild:")
build(dockerfile, files)
print("push: the 38 MB install layer changed, so it uploads again") «push»
`,
  go: `
package main

import (
	"crypto/sha256"
	"fmt"
)

var cache = map[string]bool{}

func build(dockerfile [][2]string, files map[string]string) {
	parent := ""
	for _, s := range dockerfile {
		key := fmt.Sprintf("%x", sha256.Sum256([]byte(parent+s[0]+files[s[1]])))[:8]
		fmt.Println("  cached:", cache[key], s[0]) «install»
		cache[key], parent = true, key
	}
}

func main() {
	dockerfile := [][2]string{
		{"FROM python:3.12-slim", ""},
		{"COPY . .", "app.py"}, // code first «copy-all»
		{"RUN pip install -r requirements.txt", ""}, // sits above the code
	}
	files := map[string]string{"app.py": "print('hi')"}
	build(dockerfile, files) «build»
	files["app.py"] = "print('hello')" // one line «edit»
	build(dockerfile, files)
	fmt.Println("push: the 38 MB install layer changed, so it uploads again") «push»
}
`,
  dockerfile: `
FROM python:3.12-slim
WORKDIR /app

COPY . .                            # any code change busts the cache here… «copy-all»
RUN pip install -r requirements.txt # …so this reruns on every build «install»

CMD ["python", "app.py"]
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
