import Foundation

/// The workout logic the widgets need while the web app is not running. It edits the same draft JSON the web app
/// uses (see src/types.ts) and leaves every field it does not know alone. Mirrors `check` in Workout.tsx.
typealias JSON = [String: Any]

enum Tune {
    static let weightStep = 5.0
    static let timedStep = 5
    /// A second tap on Done this soon is a double tap, not the next set.
    static let doubleTap = 1.5
    /// An older unfinished workout does not come back to the Lock Screen by itself.
    static let staleHours = 6.0
    /// The app stays awake this long after the last tap of a workout.
    static let awakeMinutes = 60.0
    /// How long a button waits for the app to answer, in seconds.
    static let answer = 0.6
    /// Seconds after the last quick tap until the Home Screen widgets follow the card
    static let widgetsWait = 0.8
    /// Without a workout session iOS gives the app about 30 seconds after a tap. The slow buttons come back this long before the end.
    static let lentMargin = 7.0
    /// Done counts this many seconds after quick taps on + or −, even if the card still shows a number from before them.
    static let stepsCount = 3.0
    /// Seconds the digits of weight and reps roll to the new number.
    static let roll = 0.15
}

func ms(_ d: Date) -> Double { (d.timeIntervalSince1970 * 1000).rounded() }
func date(_ ms: Double) -> Date { Date(timeIntervalSince1970: ms / 1000) }
func dayString(_ d: Date) -> String {
    let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
    return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
}
func num(_ n: Double) -> String { n == n.rounded() ? String(Int(n)) : String(format: "%g", (n * 100).rounded() / 100) }

private func list(_ x: Any?) -> [JSON] { x as? [JSON] ?? [] }
private func double(_ x: Any?) -> Double? { (x as? NSNumber)?.doubleValue }
private func isDone(_ s: JSON) -> Bool { s["done"] as? Bool ?? false }

/// Where the workout stands: everything a widget or the Lock Screen card shows.
struct Card: Codable, Hashable {
    var name = ""
    var startedAt = Date()
    var done = 0
    var total = 0
    // The set that is up. No set = all done.
    var setId: String?
    var exercise = ""
    var setNumber = 0
    var setCount = 0
    var lastTime: String?
    var isDrop = false
    /// nil hides the weight buttons (bodyweight moves without added weight)
    var weight: String?
    var reps = ""
    var restStart: Date?
    var restEnd: Date?
    var finished = false
    /// The app is awake and draws this card again right after a tap
    var fast: Bool?
    /// The app could not begin its workout session. Opening it once fixes that.
    var asks: Bool?
    var numbers: String { [weight, reps].compactMap { $0 }.joined(separator: " × ") }
}

struct Core {
    /// What the web app sent, plus what was changed here since.
    /// rev, changed, draft, finished [{draft, endedAt}], info {id: {name, bw, timed}}, last {id: [{weight, reps}]},
    /// queue [{day, draft}], trained [day], rest {auto, seconds, sound}
    var s: JSON

    init(_ s: JSON = [:]) { self.s = s }

    var rev: Int { (s["rev"] as? NSNumber)?.intValue ?? 0 }
    var changed: Bool { s["changed"] as? Bool ?? false }
    var draft: JSON? { s["draft"] as? JSON }
    /// A finished workout that is open for corrections stays inside the app.
    var editing: Bool { draft?["editing"] is JSON }
    var running: Bool { draft != nil && !editing }
    var restSound: Bool { (s["rest"] as? JSON)?["sound"] as? Bool ?? true }

    private mutating func touch(_ d: JSON?, _ now: Date) {
        var d = d
        d?["updatedAt"] = ms(now)
        s["draft"] = d.map { $0 as Any } ?? NSNull()
        s["rev"] = rev + 1
        s["changed"] = true
    }

    /* ---------- talking to the web app ---------- */

    /// The web app sends its state. Refused when something changed here that it has not read yet.
    mutating func push(_ state: JSON, base: Int) -> Bool {
        if changed && base != rev { return false }
        var next = state
        next["rev"] = rev + 1
        next["changed"] = false
        next["finished"] = [JSON]()
        s = next
        return true
    }
    var pull: JSON { ["rev": rev, "changed": changed, "draft": s["draft"] ?? NSNull(), "finished": list(s["finished"])] }

    /* ---------- the next workout ---------- */

    private func nextIndex(_ now: Date) -> Int? {
        let today = dayString(now)
        return list(s["queue"]).firstIndex { ($0["day"] as? String).map { $0 >= today } ?? true }
    }
    struct Next { var name: String; var exercises: Int; var day: String?; var first: String }
    func next(_ now: Date) -> Next? {
        guard let i = nextIndex(now), let d = list(s["queue"])[i]["draft"] as? JSON else { return nil }
        let ex = list(d["exercises"])
        return Next(name: d["name"] as? String ?? "", exercises: ex.count, day: list(s["queue"])[i]["day"] as? String,
                    first: (ex.first?["exerciseId"] as? String).map { title($0) } ?? "")
    }
    var trained: Set<String> { Set(s["trained"] as? [String] ?? []) }

    mutating func start(_ now: Date) -> Bool {
        guard draft == nil, let i = nextIndex(now), var d = list(s["queue"])[i]["draft"] as? JSON, !list(d["exercises"]).isEmpty else { return false }
        d = Self.freshIds(d)
        d["startedAt"] = ms(now)
        d["date"] = dayString(now)
        d["rest"] = NSNull()
        touch(d, now)
        return true
    }
    private static func freshIds(_ draft: JSON) -> JSON {
        var d = draft
        let id = { UUID().uuidString.lowercased() }
        d["id"] = id()
        d["exercises"] = list(d["exercises"]).map { e -> JSON in
            var e = e
            e["id"] = id()
            e["sets"] = list(e["sets"]).map { var x = $0; x["id"] = id(); return x }
            return e
        }
        return d
    }

    /* ---------- the running workout ---------- */

    private func info(_ id: String) -> JSON { (s["info"] as? JSON)?[id] as? JSON ?? [:] }
    private func title(_ id: String) -> String { info(id)["name"] as? String ?? "Exercise" }

    /// The set that is up: the next open one of the exercise you just did, else the first open one.
    private func current() -> (e: Int, s: Int)? {
        guard running else { return nil }
        let ex = list(draft?["exercises"])
        var last = (e: -1, at: -1.0)
        for (i, e) in ex.enumerated() { for x in list(e["sets"]) where isDone(x) { let at = double(x["doneAt"]) ?? 0; if at >= last.at { last = (i, at) } } }
        if last.e >= 0, let j = list(ex[last.e]["sets"]).firstIndex(where: { !isDone($0) }) { return (last.e, j) }
        for (i, e) in ex.enumerated() { if let j = list(e["sets"]).firstIndex(where: { !isDone($0) }) { return (i, j) } }
        return nil
    }
    private mutating func edit(_ e: Int, _ i: Int, _ now: Date, rest: JSON?? = .none, _ change: (inout JSON) -> Void) {
        guard var d = draft else { return }
        var ex = list(d["exercises"]), sets = list(ex[e]["sets"])
        change(&sets[i])
        ex[e]["sets"] = sets
        d["exercises"] = ex
        if case .some(let r) = rest { d["rest"] = r.map { $0 as Any } ?? NSNull() }
        touch(d, now)
    }
    /// Every tap names the set it was drawn for, so a late or double tap never lands on another one.
    private func at(_ setId: String) -> (e: Int, s: Int)? {
        guard let c = current(), list(list(draft?["exercises"])[c.e]["sets"])[c.s]["id"] as? String == setId else { return nil }
        return c
    }

    mutating func step(_ setId: String, reps: Bool, up: Bool, _ now: Date) -> Bool {
        guard let c = at(setId) else { return false }
        let timed = info(list(draft?["exercises"])[c.e]["exerciseId"] as? String ?? "")["timed"] as? Bool ?? false
        edit(c.e, c.s, now) { x in
            if reps {
                let by = timed ? Tune.timedStep : 1
                x["reps"] = max(1, Int(double(x["reps"]) ?? 0) + (up ? by : -by))
            } else {
                x["weight"] = max(0, (double(x["weight"]) ?? 0) + (up ? Tune.weightStep : -Tune.weightStep))
            }
        }
        return true
    }
    /// Remembers what the card showed before quick taps on + and −.
    mutating func stepped(from numbers: String, set: String, _ now: Date) {
        let old = s["steps"] as? JSON
        let goesOn = old?["set"] as? String == set && ms(now) - (double(old?["at"]) ?? 0) < Tune.stepsCount * 1000
        s["steps"] = ["set": set, "at": ms(now), "seen": Array((((goesOn ? old?["seen"] as? [String] : nil) ?? []) + [numbers]).suffix(20))] as JSON
    }
    /// Was Done tapped on numbers that are true, or that the taps just before it changed?
    func knows(_ shown: String, set: String, _ now: Date) -> Bool {
        if card()?.numbers == shown { return true }
        guard let old = s["steps"] as? JSON, old["set"] as? String == set, ms(now) - (double(old["at"]) ?? 0) < Tune.stepsCount * 1000 else { return false }
        return (old["seen"] as? [String] ?? []).contains(shown)
    }
    func justChecked(_ now: Date) -> Bool {
        let last = list(draft?["exercises"]).flatMap { list($0["sets"]) }.compactMap { double($0["doneAt"]) }.max()
        return last.map { abs(ms(now) - $0) < Tune.doubleTap * 1000 } ?? false
    }
    mutating func check(_ setId: String, _ now: Date) -> Bool {
        guard let c = at(setId) else { return false }
        let ex = list(draft?["exercises"]), sets = list(ex[c.e]["sets"])
        let left = ex.flatMap { list($0["sets"]) }.filter { !isDone($0) }.count - 1
        let dropNext = c.s + 1 < sets.count && sets[c.s + 1]["kind"] as? String == "drop" && !isDone(sets[c.s + 1])
        let r = s["rest"] as? JSON, seconds = double(r?["seconds"]) ?? 90
        let rest: JSON? = left > 0 && !dropNext && (r?["auto"] as? Bool ?? true) ? ["endAt": ms(now) + seconds * 1000, "total": seconds] : nil
        edit(c.e, c.s, now, rest: .some(rest)) { $0["done"] = true; $0["doneAt"] = ms(now) }
        // First time with this exercise: the next set starts from the weight you just used, not from nothing.
        if let w = double(sets[c.s]["weight"]), c.s + 1 < sets.count, !isDone(sets[c.s + 1]), double(sets[c.s + 1]["weight"]) == nil {
            edit(c.e, c.s + 1, now) { $0["weight"] = w }
        }
        return true
    }
    mutating func skipRest(_ now: Date) -> Bool {
        guard running, var d = draft, d["rest"] is JSON else { return false }
        d["rest"] = NSNull()
        touch(d, now)
        return true
    }
    /// Takes back the last checked set.
    mutating func undo(_ now: Date) -> Bool {
        guard running else { return false }
        var best: (e: Int, s: Int, at: Double)?
        for (i, e) in list(draft?["exercises"]).enumerated() { for (j, x) in list(e["sets"]).enumerated() where isDone(x) {
            let at = double(x["doneAt"]) ?? 0
            if at >= best?.at ?? -1 { best = (i, j, at) }
        } }
        guard let b = best else { return false }
        edit(b.e, b.s, now, rest: .some(nil)) { $0["done"] = false; $0["doneAt"] = nil }
        return true
    }
    /// Hands the workout to the web app, which saves it the next time it opens. Until then it waits in `finished`.
    mutating func finish(_ now: Date) -> Bool {
        guard running, let d = draft, list(d["exercises"]).contains(where: { list($0["sets"]).contains(where: isDone) }) else { return false }
        s["finished"] = list(s["finished"]) + [["draft": d, "endedAt": ms(now)]]
        if let day = d["date"] as? String { s["trained"] = Array(trained.union([day])) }
        // Next time starts from today's numbers, as in the web app.
        var last = s["last"] as? JSON ?? [:]
        for e in list(d["exercises"]) {
            let did = list(e["sets"]).filter(isDone)
            if let id = e["exerciseId"] as? String, !did.isEmpty { last[id] = did.map { ["weight": $0["weight"] ?? NSNull(), "reps": $0["reps"] ?? NSNull()] as JSON } }
        }
        s["last"] = last
        var queue = list(s["queue"])
        if let i = queue.firstIndex(where: { ($0["draft"] as? JSON)?["routineId"] as? String == d["routineId"] as? String }) {
            let rotates = !(queue[i]["day"] is String)
            let past = Array(queue[...i])
            queue.removeSubrange(...i)
            if rotates { queue += past }
        }
        s["queue"] = queue.map { q -> JSON in
            guard var t = q["draft"] as? JSON else { return q }
            t["exercises"] = list(t["exercises"]).map { e -> JSON in
                guard let id = e["exerciseId"] as? String, let l = last[id] as? [JSON], !l.isEmpty else { return e }
                var e = e
                e["sets"] = list(e["sets"]).enumerated().map { i, x -> JSON in
                    var x = x
                    let from = l[min(i, l.count - 1)]
                    x["weight"] = from["weight"]
                    if !(from["reps"] is NSNull) { x["reps"] = from["reps"] }
                    return x
                }
                return e
            }
            var q = q
            q["draft"] = t
            return q
        }
        touch(nil, now)
        return true
    }

    /* ---------- what to show ---------- */

    func card() -> Card? {
        guard running, let d = draft else { return nil }
        let ex = list(d["exercises"]), sets = ex.flatMap { list($0["sets"]) }
        var c = Card()
        c.name = d["name"] as? String ?? ""
        c.startedAt = date(double(d["startedAt"]) ?? 0)
        c.done = sets.filter(isDone).count
        c.total = sets.count
        guard let at = current() else { return c }
        let e = ex[at.e], id = e["exerciseId"] as? String ?? "", mine = list(e["sets"]), x = mine[at.s], about = info(id)
        let bw = about["bw"] as? Bool ?? false, timed = about["timed"] as? Bool ?? false
        c.setId = x["id"] as? String
        c.exercise = title(id)
        c.setNumber = at.s + 1
        c.setCount = mine.count
        c.isDrop = x["kind"] as? String == "drop"
        let w = double(x["weight"]), r = double(x["reps"])
        c.weight = bw && w == nil ? nil : (bw ? "+" : "") + (w.map(num) ?? "–") + " lb"
        c.reps = (r.map(num) ?? "–") + (timed ? " sec" : r == 1 ? " rep" : " reps")
        if let l = (s["last"] as? JSON)?[id] as? [JSON], at.s < l.count, let lr = double(l[at.s]["reps"]) {
            let what = num(lr) + (timed ? " sec" : "")
            if let lw = double(l[at.s]["weight"]), lw > 0 { c.lastTime = "\(bw ? "+" : "")\(num(lw)) lb × \(what)" }
            else { c.lastTime = timed ? what : what + " reps" }
        }
        if let rest = d["rest"] as? JSON, let end = double(rest["endAt"]) {
            c.restEnd = date(end)
            c.restStart = date(end - (double(rest["total"]) ?? 90) * 1000)
        }
        return c
    }
}

/// Everything a button on a widget or on the Lock Screen card can do. `set` and `shown` say what the button was drawn
/// for, so a late or double tap never logs another set or numbers that were not on the screen.
enum Tap: String {
    case lessWeight, moreWeight, lessReps, moreReps, done, skip, undo, finish

    func run(_ c: inout Core, set: String, shown: String, _ now: Date) -> Bool {
        let before = c.card()
        let ok = act(&c, set: set, shown: shown, now)
        switch self {
        case .lessWeight, .moreWeight, .lessReps, .moreReps: if ok, let before, before.setId == set { c.stepped(from: before.numbers, set: set, now) }
        default: break
        }
        return ok
    }
    private func act(_ c: inout Core, set: String, shown: String, _ now: Date) -> Bool {
        switch self {
        case .lessWeight: c.step(set, reps: false, up: false, now)
        case .moreWeight: c.step(set, reps: false, up: true, now)
        case .lessReps: c.step(set, reps: true, up: false, now)
        case .moreReps: c.step(set, reps: true, up: true, now)
        case .done: !c.justChecked(now) && c.knows(shown, set: set, now) && c.check(set, now)
        case .skip: c.skipRest(now)
        case .undo: c.undo(now)
        case .finish: !c.justChecked(now) && c.finish(now)
        }
    }
}
