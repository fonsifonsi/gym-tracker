import HealthKit
import UIKit

/// Keeps the app awake while a workout runs, with a workout session like the one of the Fitness app. Without it, iOS needs
/// seconds to wake the app after every tap on the Lock Screen card. Nothing is saved in Health.
/// Do not use silent audio for this: on a real iPhone, iOS refuses to update the card of an app that plays audio.
@MainActor final class Awake: NSObject, HKWorkoutSessionDelegate {
    static let shared = Awake()
    private let health = HKHealthStore()
    private var session: HKWorkoutSession?
    private var retry = Date.distantPast
    private var last: Card?
    private var busy = false, again = false, leaving = false, recovering = false
    private var nap: DispatchWorkItem?

    func begin() {
        Live.stayAwake = { [weak self] in self?.keep($0) ?? false }
        Bell.listen { [weak self] in self?.redraw() }
        NotificationCenter.default.addObserver(forName: UIApplication.willTerminateNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated {
                // From now on the buttons have to wake the app again.
                Awake.shared.leaving = true
                Awake.shared.redraw()
                RunLoop.main.run(until: .now + 0.7)
            }
        }
        NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { if Awake.shared.session?.state != .running { Awake.shared.lentFor = nil; Awake.shared.redraw() } }
        }
        if #available(iOS 26.0, *) {
            // A session from before a crash or an update still says it runs, but it does not keep the app awake any more.
            recovering = true
            health.recoverActiveWorkoutSession { s, _ in Task { @MainActor in
                if let s {
                    Live.note("old session ended")
                    s.end()
                }
                self.recovering = false
                self.redraw()
            } }
        }
    }

    /// Asks once, when the app is on screen.
    func ask() {
        guard #available(iOS 26.0, *), HKHealthStore.isHealthDataAvailable() else { return }
        retry = .distantPast
        guard health.authorizationStatus(for: .workoutType()) == .notDetermined else { return redraw() }
        health.requestAuthorization(toShare: [.workoutType()], read: []) { ok, error in
            Task { @MainActor in Live.note("Health asked: \(ok) \(error.map { "\($0)" } ?? "")"); self.redraw() }
        }
    }

    /// One at a time, and always with the newest state.
    func redraw() {
        guard !busy else { again = true; return }
        busy = true
        Task {
            repeat {
                again = false
                let c = Store.load()
                await Live.show(c, before: last)
                last = c.card()
            } while again
            busy = false
        }
    }

    private func keep(_ c: Core) -> Bool {
        nap?.cancel()
        let idle = (c.draft?["updatedAt"] as? NSNumber).map { Date.now.timeIntervalSince(date($0.doubleValue)) } ?? .infinity
        let left = Tune.awakeMinutes * 60 - idle
        guard !leaving, c.running, left > 0 else { session?.end(); session = nil; Live.asks = false; giveBack(); return false }
        let nap = DispatchWorkItem { [weak self] in self?.redraw() }
        self.nap = nap
        DispatchQueue.main.asyncAfter(deadline: .now() + left + 1, execute: nap)
        if session == nil { start() }
        if session?.state == .running { Live.asks = false; giveBack(); return true }
        return borrow(c.draft?["updatedAt"] as? Double ?? 0)
    }

    /// No session, for example because the phone was locked right after Start. iOS still lets the app run for some seconds
    /// after a tap or after it leaves the screen, and in that time the buttons are fast too.
    /// Once per tap and once per leaving the screen: a loan never extends itself, or the app would stay awake for an hour.
    private func borrow(_ tap: Double) -> Bool {
        let app = UIApplication.shared
        guard app.applicationState == .background else { return false }
        Live.asks = canAsk
        if lent == .invalid { lent = app.beginBackgroundTask { MainActor.assumeIsolated { Awake.shared.giveBack() } } }
        if lentFor != tap { lentFor = tap; lentUntil = .now + 30 - Tune.lentMargin }
        let left = min(app.backgroundTimeRemaining - Tune.lentMargin, lentUntil.timeIntervalSinceNow)
        due?.cancel()
        // The slow buttons have to be on the card before iOS puts the app to sleep.
        let next = DispatchWorkItem { [weak self] in if left > 1 { self?.redraw() } else { self?.giveBack() } }
        due = next
        DispatchQueue.main.asyncAfter(deadline: .now() + (left > 1 ? left : 2), execute: next)
        Live.note("borrowed \(Int(max(0, left))) s")
        return lent != .invalid && left > 1
    }
    private func giveBack() {
        due?.cancel(); due = nil
        guard lent != .invalid else { return }
        UIApplication.shared.endBackgroundTask(lent)
        lent = .invalid
    }
    private var lent = UIBackgroundTaskIdentifier.invalid, due: DispatchWorkItem?
    private var lentFor: Double?, lentUntil = Date.distantPast
    private var canAsk: Bool { if #available(iOS 26.0, *) { HKHealthStore.isHealthDataAvailable() && health.authorizationStatus(for: .workoutType()) != .sharingDenied } else { false } }

    /// iOS only allows this while the app is on screen, so Start on the widget opens it.
    private func start() {
        #if DEBUG
        // Only for tests: `simctl launch … -noSession YES` shows the card as it is without a session.
        if UserDefaults.standard.bool(forKey: "noSession") { return }
        #endif
        guard #available(iOS 26.0, *), !recovering, UIApplication.shared.applicationState != .background, Date.now > retry, health.authorizationStatus(for: .workoutType()) == .sharingAuthorized else { return }
        retry = .now + 30
        let what = HKWorkoutConfiguration()
        what.activityType = .traditionalStrengthTraining
        what.locationType = .indoor
        do {
            let s = try HKWorkoutSession(healthStore: health, configuration: what)
            s.delegate = self
            session = s
            s.startActivity(with: .now)
        } catch { Live.note("no session: \(error)") }
    }

    nonisolated func workoutSession(_ s: HKWorkoutSession, didChangeTo to: HKWorkoutSessionState, from: HKWorkoutSessionState, date: Date) {
        Task { @MainActor in
            Live.note("session \(from.rawValue) to \(to.rawValue)")
            if to == .ended || to == .stopped, s === self.session { self.session = nil }
            self.redraw()
        }
    }
    nonisolated func workoutSession(_ s: HKWorkoutSession, didFailWithError error: Error) {
        Task { @MainActor in
            Live.note("session failed: \(error)")
            if s === self.session { self.session = nil }
            self.redraw()
        }
    }
}
