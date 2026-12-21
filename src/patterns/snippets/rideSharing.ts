import type { PatternSnippets } from "../types";

const code = {
  python: `
import math

spots = {}  # Redis: driver -> (x, y, time), newest position only
cells = {}  # Redis: map square -> drivers in it
locks = {}  # Redis: driver -> rider who is holding them
trips = []  # the database

def cell(x, y):
    return int(x), int(y)  # squares of 1 km x 1 km «cell»

def update(driver, x, y, now):  # called every 4 s by each phone
    if driver in spots:
        cells[cell(*spots[driver][:2])].discard(driver)
    spots[driver] = (x, y, now)  # overwrite: old positions are useless «update»
    cells.setdefault(cell(x, y), set()).add(driver)

def nearby(x, y, now):
    cx, cy = cell(x, y)
    around = [(cx + i, cy + j) for i in (-1, 0, 1) for j in (-1, 0, 1)]
    found = [d for c in around for d in cells.get(c, ())] «nearby»
    fresh = [d for d in found if now - spots[d][2] <= 30]  # no news for 30 s: skip «stale»
    return sorted(fresh, key=lambda d: math.dist((x, y), spots[d][:2]))

def request(rider, x, y, now, says_no=()):
    for driver in nearby(x, y, now):
        if locks.setdefault(driver, rider) != rider:  # take if free, in one step «lock»
            continue
        print(f"  offer {rider}'s ride to {driver}") «offer»
        if driver in says_no:
            del locks[driver]  # free again; try the next driver «next»
            continue
        trips.append((rider, driver)) «accept»
        return f"{rider} rides with {driver}" «track»
    return f"{rider}: no driver nearby"

update("Ravi", 5.3, 5.2, now=0)
update("Meena", 5.9, 5.8, now=0)
update("Far away", 90, 90, now=0)
print(request("Asha", 5.1, 5.0, now=1, says_no={"Ravi"})) «request»
print(request("Ben", 5.1, 5.0, now=2))
print(request("Chen", 5.1, 5.0, now=60))
`,
  java: `
import java.util.*;

class Main {
    record Spot(String driver, double x, double y, int time) {
        String cell() { return (int) x + "," + (int) y; } // squares of 1 km x 1 km «cell»
        double distance(double px, double py) { return Math.hypot(x - px, y - py); }
    }
    static Map<String, Map<String, Spot>> cells = new HashMap<>(); // Redis: square -> driver -> newest spot
    static Map<String, String> locks = new HashMap<>(); // Redis: driver -> rider holding them
    static List<String> trips = new ArrayList<>(); // the database

    static void update(Spot s) { // called every 4 s by each phone
        for (var drivers : cells.values()) drivers.remove(s.driver());
        cells.computeIfAbsent(s.cell(), c -> new HashMap<>()).put(s.driver(), s); // newest only «update»
    }

    static List<Spot> nearby(double x, double y, int now) {
        List<Spot> found = new ArrayList<>();
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) // this square and its 8 neighbours
            found.addAll(cells.getOrDefault(((int) x + i) + "," + ((int) y + j), Map.of()).values()); «nearby»
        found.removeIf(s -> now - s.time() > 30); // no news for 30 s: skip «stale»
        found.sort(Comparator.comparingDouble(s -> s.distance(x, y)));
        return found;
    }

    static String request(String rider, int now, String saysNo) {
        for (Spot s : nearby(5.1, 5.0, now)) {
            if (locks.putIfAbsent(s.driver(), rider) != null) continue; // take if free, in one step «lock»
            System.out.println("  offer " + rider + "'s ride to " + s.driver()); «offer»
            if (s.driver().equals(saysNo)) { locks.remove(s.driver()); continue; } // try the next one «next»
            trips.add(rider + " + " + s.driver()); «accept»
            return rider + " rides with " + s.driver(); «track»
        }
        return rider + ": no driver nearby";
    }

    public static void main(String[] args) {
        update(new Spot("Ravi", 5.3, 5.2, 0));
        update(new Spot("Meena", 5.9, 5.8, 0));
        System.out.println(request("Asha", 1, "Ravi")); «request»
        System.out.println(request("Ben", 2, "") + "\\n" + request("Chen", 60, ""));
    }
}
`,
  go: `
package main

import "fmt"

type Spot struct{ x, y, seen float64 }

var cells = map[[2]int]map[string]Spot{}           // Redis: map square -> driver -> newest spot
var locks, trips = map[string]string{}, []string{} // Redis: driver -> rider; the database

func nearest(x, y, now float64, skip string) (best string) {
	shortest := 99.0
	for i := 0; i < 9; i++ { // this square and its 8 neighbours
		for driver, s := range cells[[2]int{int(x) + i%3 - 1, int(y) + i/3 - 1}] { «nearby»
			free := locks[driver] == "" && driver != skip && now-s.seen <= 30 // quiet for 30 s: gone «stale»
			if d := (s.x-x)*(s.x-x) + (s.y-y)*(s.y-y); free && d < shortest {
				best, shortest = driver, d
			}
		}
	}
	return best
}

func request(rider string, now float64, saysNo, skip string) string {
	driver := nearest(5.1, 5.0, now, skip)
	if driver == "" {
		return rider + ": no driver nearby"
	}
	locks[driver] = rider // in Redis: SET NX, so only one rider wins «lock»
	fmt.Printf("  offer %s's ride to %s\\n", rider, driver) «offer»
	if driver == saysNo {
		delete(locks, driver)
		return request(rider, now, "", driver) // free again; try the next one «next»
	}
	trips = append(trips, rider+" + "+driver) «accept»
	return rider + " rides with " + driver «track»
}

func main() {
	square := [2]int{5, 5} // 1 km x 1 km: everyone at (5.x, 5.x) «cell»
	cells[square] = map[string]Spot{"Ravi": {5.3, 5.2, 0}, "Meena": {5.9, 5.8, 0}} «update»
	fmt.Println(request("Asha", 1, "Ravi", "")) «request»
	fmt.Println(request("Ben", 2, "", ""))
	fmt.Println(request("Chen", 60, "", ""))
}
`,
  redis: `
# A phone reports its position (longitude, latitude): newest one wins «update»
127.0.0.1:6379> GEOADD drivers 77.5946 12.9716 ravi 77.6010 12.9750 meena
(integer) 2

# The 10 closest drivers within 2 km; Redis searches by map cell inside «nearby»
127.0.0.1:6379> GEOSEARCH drivers FROMLONLAT 77.5920 12.9700 BYRADIUS 2 km ASC COUNT 10 WITHDIST
1) 1) "ravi"
   2) "0.3331"
2) 1) "meena"
   2) "1.1227"

# Reserve Ravi for 15 s. NX = only if nobody else has done it «lock»
127.0.0.1:6379> SET lock:ravi asha NX EX 15
OK
127.0.0.1:6379> SET lock:ravi ben NX EX 15
(nil)
`,
};

const anti = {
  python: `
import math

drivers = {f"driver{i}": [i * 0.5, i * 0.5, "free"] for i in range(1, 2001)}  # one SQL table
work = 0

def gps(driver, x, y):
    global work
    work += 1  # a disk write for a position that's old in 4 s «write»
    drivers[driver][:2] = [x, y]

def nearest_free():
    global work
    work += len(drivers)  # measure the distance to every driver «scan»
    free = [d for d, row in drivers.items() if row[2] == "free"]
    return min(free, key=lambda d: math.hypot(*drivers[d][:2]))

for d in drivers:
    gps(d, *drivers[d][:2])
asha = nearest_free()  # both look before either one books «race»
ben = nearest_free()
drivers[asha][2] = drivers[ben][2] = "busy"
print("Asha gets", asha, "| Ben gets", ben)
print("rows touched for 2 rides:", work) «overload»
`,
  java: `
class Main {
    static double[] distance = new double[2000]; // one SQL table: a row per driver
    static boolean[] busy = new boolean[2000];
    static int work = 0;

    static void gps(int driver, double km) {
        work++; // a disk write for a position that's old in 4 s «write»
        distance[driver] = km;
    }

    static int nearestFree() {
        int best = -1;
        for (int d = 0; d < distance.length; d++) { // measure the distance to every driver «scan»
            work++;
            if (!busy[d] && (best < 0 || distance[d] < distance[best])) best = d;
        }
        return best;
    }

    public static void main(String[] args) {
        for (int d = 0; d < 2000; d++) gps(d, 1 + d * 0.5);
        int asha = nearestFree(); // both look before either one books «race»
        int ben = nearestFree();
        busy[asha] = busy[ben] = true;
        System.out.println("Asha gets driver " + asha + " | Ben gets driver " + ben);
        System.out.println("rows touched for 2 rides: " + work); «overload»
    }
}
`,
  go: `
package main

import "fmt"

var distance [2000]float64 // one SQL table: a row per driver
var busy [2000]bool
var work int

func nearestFree() int {
	best := -1
	for d := range distance { // measure the distance to every driver «scan»
		work++
		if !busy[d] && (best < 0 || distance[d] < distance[best]) {
			best = d
		}
	}
	return best
}

func main() {
	for d := range distance {
		distance[d] = 1 + float64(d)*0.5
		work++ // a disk write for a position that's old in 4 s «write»
	}
	asha, ben := nearestFree(), nearestFree() // both look before either one books «race»
	busy[asha], busy[ben] = true, true
	fmt.Println("Asha gets driver", asha, "| Ben gets driver", ben)
	fmt.Println("rows touched for 2 rides:", work) «overload»
}
`,
};

const snippets: PatternSnippets = { code, anti };
export default snippets;
