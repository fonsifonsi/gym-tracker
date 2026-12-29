// Run with: npm run ios:test
import Foundation

var failed = 0, passed = 0
func ok(_ c: Bool, _ what: String, line: Int = #line) { if c { passed += 1 } else { failed += 1; print("FAILED line \(line): \(what)") } }

let t0 = Date(timeIntervalSince1970: 1_798_480_000)
func set(_ id: String, _ w: Any, _ r: Int, kind: String? = nil) -> JSON { var s: JSON = ["id": id, "weight": w, "reps": r, "done": false]; s["kind"] = kind; return s }
func plan(_ name: String, _ ex: [(String, [JSON])]) -> JSON {
    ["id": "t-\(name)", "date": "x", "startedAt": 0, "updatedAt": 0, "name": name, "routineId": "r-\(name)", "cover": 3, "rest": NSNull(), "future": "kept",
     "exercises": ex.map { ["id": "e-\($0.0)", "exerciseId": $0.0, "sets": $0.1] as JSON }]
}
func state() -> JSON {
    ["draft": NSNull(), "trained": ["2026-12-21"], "rest": ["auto": true, "seconds": 90, "sound": true],
     "info": ["bench": ["name": "Bench"], "pull": ["name": "Pull-Up", "bw": true], "plank": ["name": "Plank", "bw": true, "timed": true]],
     "last": ["bench": [["weight": 60, "reps": 10], ["weight": 62.5, "reps": 8]] as [JSON]],
     "queue": [["day": NSNull(), "draft": plan("Push", [("bench", [set("a", 60, 10), set("b", 62.5, 8)]), ("pull", [set("c", NSNull(), 6)])])],
               ["day": NSNull(), "draft": plan("Pull", [("bench", [set("d", 60, 10), set("e", 60, 10), set("f", 60, 10)])])]] as [JSON]]
}
func core() -> Core { var c = Core(); _ = c.push(state(), base: 0); return c }

do { // a whole workout
    var c = core()
    ok(c.next(t0)?.name == "Push" && c.next(t0)?.exercises == 2, "next up")
    ok(c.card() == nil, "nothing runs")
    ok(c.start(t0), "starts"); ok(!c.start(t0), "never replaces a running workout")
    ok(c.draft?["future"] as? String == "kept", "unknown fields survive")
    ok(c.draft?["date"] as? String == dayString(t0), "belongs to the day it started")
    var k = c.card()!
    ok(k.exercise == "Bench" && k.setNumber == 1 && k.setCount == 2 && k.weight == "60 lb" && k.reps == "10 reps" && k.lastTime == "60 lb × 10", "first set \(k)")
    ok(c.step(k.setId!, reps: false, up: true, t0) && c.step(k.setId!, reps: true, up: false, t0), "steps")
    k = c.card()!
    ok(k.weight == "65 lb" && k.reps == "9 reps", "stepped \(k)")
    let first = k.setId!
    ok(!c.justChecked(t0), "nothing checked yet"); ok(c.check(first, t0), "checks"); ok(c.justChecked(t0.addingTimeInterval(1)) && !c.justChecked(t0.addingTimeInterval(2)), "knows a double tap"); ok(!c.check(first, t0), "a double tap checks once")
    k = c.card()!
    ok(k.done == 1 && k.setNumber == 2 && k.restEnd == t0.addingTimeInterval(90) && k.restStart == t0 && k.weight == "62.5 lb", "rests \(k)")
    ok(c.undo(t0), "undo"); k = c.card()!
    ok(k.done == 0 && k.setId == first && k.restEnd == nil && k.weight == "65 lb", "undone \(k)")
    _ = c.check(first, t0); ok(c.skipRest(t0), "skips"); ok(c.card()!.restEnd == nil && !c.skipRest(t0), "skipped")
    _ = c.check(c.card()!.setId!, t0.addingTimeInterval(100))
    k = c.card()!
    ok(k.exercise == "Pull-Up" && k.weight == nil && k.lastTime == nil && k.reps == "6 reps", "bodyweight \(k)")
    _ = c.check(k.setId!, t0.addingTimeInterval(200))
    k = c.card()!
    ok(k.setId == nil && k.done == 3 && k.restEnd == nil, "all done, no rest \(k)")
    ok(c.finish(t0.addingTimeInterval(300)), "finishes"); ok(!c.finish(t0), "once")
    ok(c.card() == nil && !c.running, "gone")
    let f = c.pull["finished"] as! [JSON]
    ok(f.count == 1 && (f[0]["endedAt"] as! Double) == ms(t0) + 300_000, "waits for the web app")
    let w = (((f[0]["draft"] as! JSON)["exercises"] as! [JSON])[1]["sets"] as! [JSON])[0]["weight"]
    ok(w is NSNull, "an empty weight stays null")
    ok(c.trained.contains(dayString(t0)), "today is trained")
    ok(c.next(t0)?.name == "Pull", "rotation moves on")
    let q = ((c.s["queue"] as! [JSON])[0]["draft"] as! JSON)["exercises"] as! [JSON]
    ok((q[0]["sets"] as! [JSON]).map { ($0["weight"] as! NSNumber).doubleValue } == [65, 62.5, 62.5], "next time starts from today's numbers")
    // two in a row without opening the app
    ok(c.start(t0.addingTimeInterval(400)), "next one"); _ = c.check(c.card()!.setId!, t0); _ = c.finish(t0.addingTimeInterval(500))
    ok((c.pull["finished"] as! [JSON]).count == 2 && c.next(t0)?.name == "Push", "both wait")
    // syncing back
    ok(!c.push(state(), base: 1), "an old state never overwrites")
    ok((c.pull["finished"] as! [JSON]).count == 2, "still there")
    ok(c.push(state(), base: c.rev) && !c.changed && (c.pull["finished"] as! [JSON]).isEmpty, "handed over")
    let data = try! JSONSerialization.data(withJSONObject: c.s)
    ok(((try! JSONSerialization.jsonObject(with: data)) as! JSON)["rev"] as? Int == c.rev, "can be stored")
}
do { // first time with an exercise
    var s = state()
    s["queue"] = [["day": NSNull(), "draft": plan("Push", [("bench", [set("a", NSNull(), 10), set("b", NSNull(), 10)])])]] as [JSON]
    var c = Core(); _ = c.push(s, base: 0); _ = c.start(t0)
    ok(c.card()!.weight == "– lb", "no weight yet")
    _ = c.step(c.card()!.setId!, reps: false, up: true, t0); _ = c.check(c.card()!.setId!, t0)
    ok(c.card()!.weight == "5 lb" && c.card()!.setNumber == 2 && c.card()!.restEnd != nil, "the weight comes along \(c.card()!)")
}
do { // drop sets, settings, editing, fixed days
    var s = state()
    s["queue"] = [["day": NSNull(), "draft": plan("Push", [("bench", [set("a", 60, 10), set("b", 40, 8, kind: "drop"), set("c", 60, 5)])])]] as [JSON]
    var c = Core(); _ = c.push(s, base: 0); _ = c.start(t0)
    _ = c.check(c.card()!.setId!, t0); ok(c.card()!.restEnd == nil && c.card()!.isDrop, "no rest before a drop set")
    _ = c.check(c.card()!.setId!, t0); ok(c.card()!.restEnd != nil, "rest after it")
    s["rest"] = ["auto": false, "seconds": 90]; c = Core(); _ = c.push(s, base: 0); _ = c.start(t0)
    _ = c.check(c.card()!.setId!, t0); ok(c.card()!.restEnd == nil, "rest turned off")
    var d = plan("Old", [("plank", [set("a", NSNull(), 30)])]); s["draft"] = d
    c = Core(); _ = c.push(s, base: 0)
    ok(c.card()!.reps == "30 sec", "timed"); _ = c.step("a", reps: true, up: true, t0); ok(c.card()!.reps == "35 sec", "timed step")
    ok(!c.finish(t0), "nothing checked, nothing finished")
    d["editing"] = ["endedAt": 1]; s["draft"] = d; c = Core(); _ = c.push(s, base: 0)
    ok(c.card() == nil && !c.start(t0) && !c.finish(t0), "corrections stay in the app")
    let p = plan("Legs", [("bench", [set("a", 1, 1)])]), y = dayString(t0.addingTimeInterval(-86400)), m = dayString(t0.addingTimeInterval(2 * 86400))
    s["draft"] = NSNull(); s["queue"] = [["day": y, "draft": p], ["day": m, "draft": p]] as [JSON]
    c = Core(); _ = c.push(s, base: 0); ok(c.next(t0)?.day == m, "past days are skipped")
    c = Core(); ok(c.next(t0) == nil && !c.start(t0), "empty before the first launch")
}
do { // quick taps: the card is a little behind
    var s = state(); s["queue"] = [["day": NSNull(), "draft": plan("Push", [("bench", [set("a", 60, 10), set("b", 60, 8)])])]] as [JSON]
    var c = Core(); _ = c.push(s, base: 0); _ = c.start(t0)
    let old = c.card()!.numbers, first = c.card()!.setId!
    for i in 0..<3 { ok(Tap.moreReps.run(&c, set: first, shown: old, t0.addingTimeInterval(Double(i) * 0.2)), "quick tap \(i)") }
    ok(c.card()!.reps == "13 reps", "all three count")
    var late = c; ok(!Tap.done.run(&late, set: first, shown: old, t0.addingTimeInterval(9)), "an old card does not log")
    var odd = c; ok(!Tap.done.run(&odd, set: first, shown: "1 lb × 1 reps", t0.addingTimeInterval(1)), "numbers that were never there do not log")
    ok(Tap.done.run(&c, set: first, shown: old, t0.addingTimeInterval(1)), "Done right after + logs")
    ok(c.card()!.setId != first && c.card()!.done == 1, "and goes on")
    ok(!Tap.done.run(&c, set: first, shown: old, t0.addingTimeInterval(3)), "not twice")
}
print("\(passed) passed, \(failed) failed")
exit(failed == 0 ? 0 : 1)
