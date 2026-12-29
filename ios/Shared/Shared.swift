import ActivityKit
import AppIntents
import Foundation
import notify
import Security
import UserNotifications
import WidgetKit

struct Workout: ActivityAttributes {
    typealias ContentState = Card
    var id: String
}

/// The state lives in the Keychain, in a group that the app and its widgets share (Gym.entitlements).
/// A shared folder would be the usual place, but a free Apple account does not get one from the command line.
/// Both write: see `CardTap` and `CardTapHere`.
enum Store {
    private static func item(_ name: String) -> [CFString: Any] { [kSecClass: kSecClassGenericPassword, kSecAttrService: "gym", kSecAttrAccount: name] }

    /// The app keeps itself awake for the running workout (App/Awake.swift).
    static var awake: Bool {
        get { read("awake") == Data([1]) }
        set { _ = write("awake", Data([newValue ? 1 : 0])) }
    }
    static func load() -> Core {
        guard let data = read("state"), let s = try? JSONSerialization.jsonObject(with: data) as? JSON else { return Core() }
        return Core(s)
    }
    static func save(_ c: Core) -> Bool {
        guard let data = try? JSONSerialization.data(withJSONObject: c.s) else { return false }
        return write("state", data)
    }
    private static func read(_ name: String) -> Data? {
        var out: CFTypeRef?
        let status = SecItemCopyMatching(item(name).merging([kSecReturnData: true, kSecMatchLimit: kSecMatchLimitOne]) { $1 } as CFDictionary, &out)
        if status != errSecSuccess && status != errSecItemNotFound { NSLog("Keychain read failed: %d", status) }
        return out as? Data
    }
    private static func write(_ name: String, _ data: Data) -> Bool {
        // Readable while the phone is locked: that is when the Lock Screen card needs it. Never leaves this phone.
        let value: [CFString: Any] = [kSecValueData: data, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        var status = SecItemUpdate(item(name) as CFDictionary, value as CFDictionary)
        if status == errSecItemNotFound { status = SecItemAdd(item(name).merging(value) { $1 } as CFDictionary, nil) }
        if status != errSecSuccess { NSLog("Keychain write failed: %d", status) }
        return status == errSecSuccess
    }
}

/// Everything that follows a change: Lock Screen card, widgets, the alert at the end of a rest.
@MainActor enum Live {
    @discardableResult static func change(_ job: (inout Core) -> Bool) async -> Bool {
        var c = Store.load()
        let before = c.card()
        guard job(&c), Store.save(c) else {
            // The button was drawn for something older. Show what is true now.
            await show(Store.load(), before: before)
            return false
        }
        await show(c, before: before)
        return true
    }

    /// A tap that is handled inside the widget, without the app. Fast, but only the app can draw the Lock Screen card.
    static func changeHere(card onCard: Bool, _ job: (inout Core) -> Bool) async {
        Trace.mark("tap")
        var c = Store.load()
        let saved = job(&c) && Store.save(c)
        let answered = await Bell.ring()
        Trace.mark("tap \(saved ? "saved" : "ignored"), app \(answered ? "answered" : "SILENT")")
        // The awake app does the rest: card, widgets, alert. iOS redraws the widget that was tapped by itself.
        guard !answered else { return }
        // The app is not there after all. From now on the buttons wake it up.
        if saved { remind(c.card(), sound: c.restSound) }
        Store.awake = false
        if onCard { sleeping() }
        WidgetCenter.shared.reloadAllTimelines()
    }
    private static func sleeping() {
        let n = UNMutableNotificationContent()
        n.title = "Open Gym 2 once"
        n.body = "Your tap is saved, but the card on the Lock Screen cannot update until then."
        UNUserNotificationCenter.current().add(.init(identifier: "sleeping", content: n, trigger: nil))
    }

    /// Set by the app: stays awake while a workout runs and says whether that worked.
    static var stayAwake: ((Core) -> Bool)?
    /// Set by the app: only opening it once can keep it awake for the rest of the workout.
    static var asks = false
    /// Set by the app: shows the running workout.
    static var openWorkout: (() -> Void)?
    /// Set by the app while it is on screen
    static var open = false
    /// The last things that happened to the Lock Screen card, to find out later what a button did while no one was watching.
    static func note(_ text: String) {
        let line = "\(Date.now.formatted(date: .omitted, time: .standard)) \(open ? "open" : "in background"): \(text)"
        UserDefaults.standard.set(Array(((UserDefaults.standard.stringArray(forKey: "cardLog") ?? []) + [line]).suffix(120)), forKey: "cardLog")
        NSLog("Lock Screen card %@", line)
    }

    static func show(_ c: Core, before: Card?) async {
        let fast = stayAwake?(c) ?? false
        if !fast { follow(c, fast: false) }
        await draw(c, before: before, fast: fast)
        if fast { follow(c, fast: true) }
    }
    private static var widgets: Task<Void, Never>?
    /// What may come after the card. While the app is awake, the widgets wait for the last of several quick taps:
    /// iOS draws them in the same place as the card, one after the other, so they would hold it up.
    private static func follow(_ c: Core, fast: Bool) {
        if Store.awake != fast { Store.awake = fast }
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ["sleeping"])
        remind(c.card(), sound: c.restSound)
        widgets?.cancel()
        guard fast else { return WidgetCenter.shared.reloadAllTimelines() }
        widgets = Task {
            try? await Task.sleep(for: .seconds(Tune.widgetsWait))
            if !Task.isCancelled { WidgetCenter.shared.reloadAllTimelines() }
        }
    }
    private static func draw(_ c: Core, before: Card?, fast: Bool) async {
        // Written down after the card is sent: every hundredth of a second counts when the next tap is already coming.
        defer { note("awake \(fast), allowed \(ActivityAuthorizationInfo().areActivitiesEnabled), workout \(c.running), cards [\(Activity<Workout>.activities.map { "\($0.activityState)" }.joined(separator: ","))]") }
        let running = Activity<Workout>.activities.filter { $0.activityState == .active || $0.activityState == .stale }
        guard var card = c.card(), let id = c.draft?["id"] as? String else {
            for a in running {
                if var last = before, !((c.pull["finished"] as? [JSON]) ?? []).isEmpty, last.setId == nil {
                    last.finished = true; last.restEnd = nil
                    await a.end(.init(state: last, staleDate: nil), dismissalPolicy: .after(.now + 30))
                } else { await a.end(nil, dismissalPolicy: .immediate) }
            }
            return
        }
        card.fast = fast; card.asks = asks ? true : nil
        for a in running where a.attributes.id != id { await a.end(nil, dismissalPolicy: .immediate) }
        // At the end of the rest iOS draws the card again, and it shows the next set.
        let content = ActivityContent(state: card, staleDate: card.restEnd.flatMap { $0 > .now ? $0 : nil })
        if let a = running.first(where: { $0.attributes.id == id }) {
            Trace.mark("send \(card.numbers)")
            await a.update(content)
            Trace.mark("sent \(card.numbers)")
            // iOS needs a moment. A newer tap may have changed the card again by then.
            Task {
                try? await Task.sleep(for: .seconds(1))
                guard Store.load().card()?.numbers == card.numbers, Store.load().card()?.setId == card.setId else { return }
                note(a.content.state.numbers == card.numbers && a.content.state.setId == card.setId ? "updated" : "update REFUSED by iOS")
            }
        }
        else if let at = (c.draft?["updatedAt"] as? NSNumber)?.doubleValue, Date.now.timeIntervalSince(date(at)) < Tune.staleHours * 3600 {
            do { _ = try Activity.request(attributes: Workout(id: id), content: content); note("card created") } catch { note("no card: \(error)") }
        }
    }

    private static func remind(_ card: Card?, sound: Bool) {
        let center = UNUserNotificationCenter.current()
        center.removeDeliveredNotifications(withIdentifiers: ["rest"])
        guard let card, let end = card.restEnd, end > .now else { return center.removePendingNotificationRequests(withIdentifiers: ["rest"]) }
        let n = UNMutableNotificationContent()
        n.title = "Rest is over"
        n.body = "\(card.exercise), set \(card.setNumber) of \(card.setCount)"
        if sound { n.sound = .default }
        n.interruptionLevel = .timeSensitive
        center.add(.init(identifier: "rest", content: n, trigger: UNTimeIntervalNotificationTrigger(timeInterval: max(1, end.timeIntervalSinceNow), repeats: false)))
    }
}

/* ---------- buttons. iOS runs them inside the app, in the background ---------- */

struct StartWorkout: LiveActivityIntent {
    static let title: LocalizedStringResource = "Start next workout"
    /// The workout session that keeps the buttons fast can only begin while the app is on screen.
    static let openAppWhenRun = true
    func perform() async throws -> some IntentResult {
        await Live.change { $0.start(.now) }
        await Live.openWorkout?()
        return .result()
    }
}
/// What a button does. One text, because iOS packs every button of the card again for each redraw.
struct Job {
    var tap: Tap, set: String, shown: String, onCard: Bool
    var text: String { [tap.rawValue, set, onCard ? "card" : "widget", shown].joined(separator: "|") }
    init(_ tap: Tap, _ c: Card, onCard: Bool) {
        self.tap = tap; set = c.setId ?? ""; self.onCard = onCard
        // Only Done has to know the numbers. A button that stays the same keeps a tap that comes while iOS draws the card again.
        shown = tap == .done ? c.numbers : ""
    }
    init?(_ text: String) {
        let p = text.split(separator: "|", maxSplits: 3, omittingEmptySubsequences: false).map(String.init)
        guard p.count == 4, let t = Tap(rawValue: p[0]) else { return nil }
        tap = t; set = p[1]; onCard = p[2] == "card"; shown = p[3]
    }
    func run(_ c: inout Core) -> Bool { tap.run(&c, set: set, shown: shown, .now) }
}
/// A button that iOS runs inside the app. It works when the app sleeps, but iOS needs a second or more to get there.
struct CardTap: LiveActivityIntent {
    static let title: LocalizedStringResource = "Change the workout"
    static let isDiscoverable = false
    @Parameter(title: "Job") var job: String
    init() {}
    init(_ job: Job) { self.job = job.text }
    func perform() async throws -> some IntentResult {
        if let j = Job(job) { await Live.change { j.run(&$0) } }
        return .result()
    }
}
/// The same button while the app is awake. It runs inside the widget, at once.
struct CardTapHere: AppIntent {
    static let title: LocalizedStringResource = "Change the workout"
    static let isDiscoverable = false
    @Parameter(title: "Job") var job: String
    init() {}
    init(_ job: Job) { self.job = job.text }
    func perform() async throws -> some IntentResult {
        if let j = Job(job) { await Live.changeHere(card: j.onCard) { j.run(&$0) } }
        return .result()
    }
}

/// Lets a widget tell the awake app that something changed, and the app answer.
enum Bell {
    private static let changed = "com.fonsifonsi.gymtracker.changed", heard = "com.fonsifonsi.gymtracker.heard"

    @MainActor static func ring() async -> Bool {
        var token: Int32 = 0
        return await withCheckedContinuation { (done: CheckedContinuation<Bool, Never>) in
            var open = true
            let finish = { (ok: Bool) in if open { open = false; notify_cancel(token); done.resume(returning: ok) } }
            notify_register_dispatch(heard, &token, .main) { _ in finish(true) }
            notify_post(changed)
            DispatchQueue.main.asyncAfter(deadline: .now() + Tune.answer) { finish(false) }
        }
    }
    @MainActor static func listen(_ job: @escaping @MainActor () -> Void) {
        var token: Int32 = 0
        // Answers at once, also while the app is busy with the tap before.
        notify_register_dispatch(changed, &token, .global(qos: .userInteractive)) { _ in
            notify_post(heard)
            DispatchQueue.main.async { MainActor.assumeIsolated(job) }
        }
    }
}

/// Exact times of the last taps, to see on a real iPhone where a delay comes from. App and widgets each keep a small file,
/// and `sh ios/trace.sh` reads both.
enum Trace {
    static func mark(_ what: String) {
        let url = URL(fileURLWithPath: NSHomeDirectory() + "/Library/Caches/trace.txt")
        let line = Data((String(format: "%.3f ", Date.now.timeIntervalSince1970) + what + "\n").utf8)
        if !FileManager.default.fileExists(atPath: url.path) { try? line.write(to: url, options: .noFileProtection); if FileManager.default.fileExists(atPath: url.path) { return } }
        guard let f = try? FileHandle(forWritingTo: url) else {
            // iOS lets the part that draws write no files.
            let d = UserDefaults.standard
            return d.set(Array(((d.stringArray(forKey: "trace") ?? []) + [String(decoding: line, as: UTF8.self)]).suffix(100)), forKey: "trace")
        }
        defer { try? f.close() }
        if let end = try? f.seekToEnd(), end > 60_000 { try? f.truncate(atOffset: 0) }
        try? f.write(contentsOf: line)
    }
}
