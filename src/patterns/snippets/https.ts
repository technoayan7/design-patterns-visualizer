import type { PatternSnippets } from "../types";

const code = {
  go: `
package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"net"
	"time"
)

func issue(name string, days int, ca *tls.Certificate) *tls.Certificate {
	_, key, _ := ed25519.GenerateKey(rand.Reader) // the private key stays with its owner
	card := &x509.Certificate{DNSNames: []string{name}, IsCA: days > 365, BasicConstraintsValid: true,
		NotBefore: time.Now().AddDate(0, 0, -90), NotAfter: time.Now().AddDate(0, 0, days)}
	if ca == nil {
		ca = &tls.Certificate{Leaf: card, PrivateKey: key} // it signs itself
	}
	raw, _ := x509.CreateCertificate(rand.Reader, card, ca.Leaf, key.Public(), ca.PrivateKey) «issue»
	leaf, _ := x509.ParseCertificate(raw)
	return &tls.Certificate{Certificate: append([][]byte{raw}, ca.Certificate...), PrivateKey: key, Leaf: leaf}
}

func visit(what string, card, root *tls.Certificate) {
	a, b := net.Pipe()
	go tls.Server(b, &tls.Config{Certificates: []tls.Certificate{*card}}).Read(make([]byte, 64)) // signs with its key «proof»
	trusted := x509.NewCertPool()
	trusted.AddCert(root.Leaf) // comes with the laptop; the chain must end here «chain»
	browser := tls.Client(a, &tls.Config{ServerName: "www.shop.com", RootCAs: trusted}) // name and dates must fit «cert»
	err := browser.Handshake() // hello, two halves, card, signature: one trip «hello»
	n, _ := fmt.Fprint(browser, "password=sunshine1") // sent locked, or not at all «data»
	fmt.Printf("%-10s %s, letters sent: %2d, safe: %t\\n", what, tls.VersionName(browser.ConnectionState().Version), n, err == nil) «share»
}

func main() {
	root := issue("Root CA", 3650, nil)
	middle := issue("Intermediate CA", 1825, root)
	visit("ran out", issue("www.shop.com", -1, middle), root) «expired»
	visit("renewed", issue("www.shop.com", 90, middle), root) «renew»
	visit("wrong name", issue("evil.example", 90, middle), root)
	visit("home-made", issue("www.shop.com", 90, nil), root) «fake»
}
`,
  python: `
import hashlib  # real steps, toy numbers: real TLS uses far stronger ones

P, G, TODAY = 2**127 - 1, 3, 100


def number(data):
    return int.from_bytes(hashlib.sha256(str(data).encode()).digest()[:10], "big")


def key_pair(p, q):  # (public, private)
    return (p * q, 65537), (p * q, pow(65537, -1, (p - 1) * (q - 1)))


def sign(private, data):  # only the owner of the private key can do this
    return pow(number(data), private[1], private[0])


def fits(public, data, stamp):  # everybody can do this
    return pow(stamp, public[1], public[0]) == number(data)


def check(card, stamp, talk, signature):
    name, last_day, public = card
    if name != "www.shop.com": return "STOP, wrong name" «cert»
    if last_day < TODAY: return "STOP, it ran out" «expired»
    if not (fits(ROOT, MIDDLE, MIDDLE_STAMP) and fits(MIDDLE, card, stamp)): return "STOP, unknown signer" «chain»
    return "all good" if fits(public, talk, signature) else "STOP, no private key" «proof»


ROOT, root_key = key_pair(2**61 - 1, 2**89 - 1)  # ROOT comes with the laptop
MIDDLE, middle_key = key_pair(2**107 - 1, 2**31 - 1)
MIDDLE_STAMP = sign(root_key, MIDDLE)
shop, shop_key = key_pair(2**127 - 1, 2**19 - 1)
maya, server = 123456789, 987654321  # their secrets: never sent
half_1, half_2 = pow(G, maya, P), pow(G, server, P)  # the two halves: sent in the open «hello»
key, talk = pow(half_2, maya, P), (half_1, half_2)
print("same key on both sides:", key == pow(half_1, server, P)) «share»
for what, last_day, signer, owner in [
    ("real shop", 190, middle_key, shop_key), «issue»
    ("ran out", 99, middle_key, shop_key),
    ("renewed", 190, middle_key, shop_key), «renew»
    ("home-made", 190, shop_key, shop_key),  # signed by himself, not by a CA
    ("copied", 190, middle_key, root_key),  # he has the card, but not its private key «fake»
]:
    card = ("www.shop.com", last_day, shop)
    print(f"{what:10}", check(card, sign(signer, card), talk, sign(owner, talk)))
pad = hashlib.sha256(str(key).encode()).digest()
print("the listener sees:", bytes(a ^ b for a, b in zip(b"password=sunshine1", pad)).hex()) «data»
`,
  shell: `
# Who is there? Name, signer, dates
$ openssl s_client -connect www.shop.com:443 -servername www.shop.com </dev/null 2>/dev/null \\
    | openssl x509 -noout -subject -issuer -dates -ext subjectAltName «cert»
subject=CN=www.shop.com
issuer=C=US, O=Example Trust, CN=Example Intermediate CA
notBefore=Jan 10 08:00:00 2027 GMT
notAfter=Apr 10 07:59:59 2027 GMT
X509v3 Subject Alternative Name:
    DNS:www.shop.com, DNS:shop.com

# Is the whole chain fine? "OK" is what you want to see
$ openssl s_client -connect www.shop.com:443 -servername www.shop.com -brief </dev/null «chain»
Protocol version: TLSv1.3
Ciphersuite: TLS_AES_256_GCM_SHA384
Peer certificate: CN=www.shop.com
Verification: OK

# What a too old certificate looks like from outside
$ curl https://www.shop.com/ «expired»
curl: (60) SSL certificate problem: certificate has expired

# Get a free certificate, and renew it automatically (Let's Encrypt, nginx)
$ sudo certbot --nginx -d www.shop.com -d shop.com «issue»
$ sudo certbot renew --dry-run --deploy-hook "systemctl reload nginx" «renew»
`,
  nginx: `
server {
    listen 80;
    server_name shop.com www.shop.com;
    return 301 https://$host$request_uri;      # never answer in the open
}

server {
    listen 443 ssl;
    http2 on;
    server_name shop.com www.shop.com; «cert»

    # The full chain: your certificate AND the intermediate
    ssl_certificate     /etc/letsencrypt/live/shop.com/fullchain.pem; «chain»
    ssl_certificate_key /etc/letsencrypt/live/shop.com/privkey.pem; «proof»

    ssl_protocols TLSv1.2 TLSv1.3;              # nothing older «hello»

    # Browsers: for one year, always use https for this site
    add_header Strict-Transport-Security "max-age=31536000" always; «data»

    location / { proxy_pass http://127.0.0.1:8000; }
}
`,
};

const anti = {
  python: `
def wifi(message):  # everyone on the way sees and touches the text «read»
    if "password=" in message:
        print("  the listener notes:", message)
    return message.replace("account 1111", "account 9999") «change»


def shop(request):  # plain http: no lock, no ID card «plain»
    if request.startswith("POST /login"):
        return "200 welcome, Maya" if "sunshine1" in request else "401"
    return "200 please pay to account 1111"


print("Maya logs in")
print("  she sees:", wifi(shop(wifi("POST /login user=maya&password=sunshine1"))))
print("Maya opens the invoice")
print("  she sees:", wifi(shop(wifi("GET /invoice"))))
print("That evening the thief logs in")
print("  he sees:", shop("POST /login user=maya&password=sunshine1")) «pain»
`,
  go: `
package main

import (
	"fmt"
	"strings"
)

func wifi(message string) string { // everyone on the way sees and touches the text «read»
	if strings.Contains(message, "password=") {
		fmt.Println("  the listener notes:", message)
	}
	return strings.ReplaceAll(message, "account 1111", "account 9999") «change»
}

func shop(request string) string { // plain http: no lock, no ID card «plain»
	if strings.Contains(request, "password=sunshine1") {
		return "200 welcome, Maya"
	}
	return "200 please pay to account 1111"
}

func main() {
	fmt.Println("Maya logs in")
	fmt.Println("  she sees:", wifi(shop(wifi("POST /login user=maya&password=sunshine1"))))
	fmt.Println("Maya opens the invoice")
	fmt.Println("  she sees:", wifi(shop(wifi("GET /invoice"))))
	fmt.Println("That evening the thief logs in")
	fmt.Println("  he sees:", shop("POST /login user=maya&password=sunshine1")) «pain»
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
