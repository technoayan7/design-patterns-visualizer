import type { PatternSnippets } from "../types";

const code = {
  python: `
import base64, hashlib, hmac, json, secrets

KEY = secrets.token_bytes(32)  # signs the tokens
salt = secrets.token_bytes(16)
slow_hash = lambda pw: hashlib.scrypt(pw.encode(), salt=salt, n=2**14, r=8, p=1)
users = {"maya": slow_hash("sunshine1")}  # only the hash is stored
refresh = {}  # refresh token -> user, or None once it's used

def sign(body): return hmac.new(KEY, body, hashlib.sha256).hexdigest()

def new_tokens(user, now): «issue»
    body = base64.urlsafe_b64encode(json.dumps({"sub": user, "exp": now + 900}).encode())
    token = secrets.token_urlsafe(32)
    refresh[token] = user
    return body.decode() + "." + sign(body), token

def login(user, password, now): «login»
    ok = hmac.compare_digest(slow_hash(password), users.get(user, b"")) «hash»
    return new_tokens(user, now) if ok else None

def get_album(token, owner, now): «call»
    body, _, mac = token.partition(".")
    if not hmac.compare_digest(mac, sign(body.encode())): return 401  # was it changed? «verify»
    claims = json.loads(base64.urlsafe_b64decode(body))
    if claims["exp"] <= now: return 401  # too old
    return 200 if claims["sub"] == owner else 403  # known, but is it allowed? «allow»

def swap(old, now): «refresh»
    user = refresh.get(old)
    if user is None:  # used before: somebody has a copy, so end every login «reuse»
        refresh.clear()
        return None
    refresh[old] = None
    return new_tokens(user, now)

access, r1 = login("maya", "sunshine1", 0)
print("own album:", get_album(access, "maya", 10), "| Ravi's:", get_album(access, "ravi", 10))
print("changed token:", get_album("x" + access, "maya", 10), "| too old:", get_album(access, "maya", 901))
access, r2 = swap(r1, 901)
print("thief uses refresh #1 again:", swap(r1, 902), "| logins left:", len(refresh)) «stolen»
refresh.pop(r2, None)  # log out «logout»
`,
  go: `
package main

import ("crypto/hmac"; "crypto/pbkdf2"; "crypto/rand"; "crypto/sha256"; "encoding/hex"; "fmt"; "strings")

var key, salt = []byte(rand.Text()), []byte(rand.Text())
var users = map[string][]byte{"maya": slowHash("sunshine1")} // only the hash is stored
var refresh = map[string]string{} // refresh token -> user, or "" once it's used

func slowHash(pw string) []byte { h, _ := pbkdf2.Key(sha256.New, pw, salt, 600_000, 32); return h }
func sign(body string) string {
	m := hmac.New(sha256.New, key); m.Write([]byte(body)); return hex.EncodeToString(m.Sum(nil))
}
func newTokens(user string, now int) (string, string) { «issue»
	body, token := fmt.Sprintf("%s|%d", user, now+900), rand.Text()
	refresh[token] = user; return body + "." + sign(body), token
}
func login(user, pw string, now int) (string, string) { «login»
	if !hmac.Equal(slowHash(pw), users[user]) { return "", "" } «hash»
	return newTokens(user, now)
}
func getAlbum(token, owner string, now int) int { «call»
	body, mac, _ := strings.Cut(token, ".")
	if !hmac.Equal([]byte(mac), []byte(sign(body))) { return 401 } // was it changed? «verify»
	user, exp := "", 0; fmt.Sscanf(strings.Replace(body, "|", " ", 1), "%s %d", &user, &exp)
	if exp <= now { return 401 } // too old
	if user != owner { return 403 } // known, but is it allowed? «allow»
	return 200
}
func swap(old string, now int) (string, string) { «refresh»
	user := refresh[old]
	if user == "" { clear(refresh); return "", "" } // used before: end every login «reuse»
	refresh[old] = ""
	return newTokens(user, now)
}

func main() {
	access, r1 := login("maya", "sunshine1", 0)
	fmt.Println("own album:", getAlbum(access, "maya", 10), "| Ravi's:", getAlbum(access, "ravi", 10))
	fmt.Println("changed token:", getAlbum("x"+access, "maya", 10), "| too old:", getAlbum(access, "maya", 901))
	_, r2 := swap(r1, 901)
	swap(r1, 902) // a thief uses refresh #1 again «stolen»
	fmt.Println("logins left:", len(refresh))
	delete(refresh, r2) // log out «logout»
}
`,
  redis: `
# The other way: a session in Redis. Log in, keep it for 14 days «issue»
SET session:s9f2c1 maya EX 1209600 NX

# The cookie holds only the random id:
# Set-Cookie: sid=s9f2c1; HttpOnly; Secure; SameSite=Lax

# Every request: who is this? «verify»
GET session:s9f2c1

# Still active, so push the end time out again «refresh»
EXPIRE session:s9f2c1 1209600

# Log out: it's over at once «logout»
DEL session:s9f2c1
`,
};

const anti = {
  python: `
users = {42: ("maya", "sunshine1"), 43: ("ravi", "cricket7")}  # plain passwords «plain»
albums = {42: "Maya's photos", 43: "Ravi's photos"}
log = []

def get_album(user_id, password):
    log.append(f"GET /album user={user_id} password={password}")  # now it's in the logs too «every»
    return albums[user_id] if users[user_id][1] == password else "401"

def get_album_fast(user_id):
    return albums[user_id]  # trusts a number that anyone can type «trust»

for _ in range(3):
    print(get_album(42, "sunshine1"))
print("in the log:", log[0])
print("user=43 ->", get_album_fast(43))
print("leaked backup:", list(users.values())) «leak»
`,
  go: `
package main

import "fmt"

type User struct{ Name, Password string }

var users = map[int]User{42: {"maya", "sunshine1"}, 43: {"ravi", "cricket7"}} // plain passwords «plain»
var albums = map[int]string{42: "Maya's photos", 43: "Ravi's photos"}

func getAlbum(id int, password string) string {
	fmt.Println("log: GET /album user", id, "password", password) // now it's in the logs too «every»
	if users[id].Password != password {
		return "401"
	}
	return albums[id]
}

func getAlbumFast(id int) string {
	return albums[id] // trusts a number that anyone can type «trust»
}

func main() {
	fmt.Println(getAlbum(42, "sunshine1"))
	fmt.Println("user=43 ->", getAlbumFast(43))
	fmt.Println("leaked backup:", users) «leak»
}
`,
};

export default { code, anti } satisfies PatternSnippets;
