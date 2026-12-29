import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

@main struct GymWidgets: WidgetBundle {
    var body: some Widget { NextUp(); WorkoutCard() }
}

private func rgb(_ hex: UInt32) -> UIColor { UIColor(red: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1) }
private func pair(_ light: UInt32, _ dark: UInt32) -> Color { Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? rgb(dark) : rgb(light) }) }
/// The colors of the app (src/styles/tokens.css).
private enum Ink {
    static let surface = pair(0xffffff, 0x19191c), fill = pair(0xe6e6e9, 0x34343a), text = pair(0x131316, 0xf3f3f5), soft = pair(0x66666e, 0xa0a0a9)
    static let accent = pair(0x2b59d9, 0x8fafff), onAccent = pair(0xffffff, 0x0b1330)
}
private struct Pill: ButtonStyle {
    var main = true, height: CGFloat = 40
    func makeBody(configuration c: Configuration) -> some View {
        c.label.font(.system(size: 16, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity).frame(height: height)
            .foregroundStyle(main ? Ink.onAccent : Ink.text)
            .background(main ? Ink.accent : Ink.fill, in: Capsule())
            .opacity(c.isPressed ? 0.6 : 1)
    }
}
/// The icons of the card, drawn by hand. A system symbol costs much more on every redraw: iOS looks up its spoken name each time.
private struct Glyph: View {
    enum Kind { case plus, minus, check, undo, skip }
    let kind: Kind
    init(_ kind: Kind) { self.kind = kind }
    var body: some View {
        Group {
            if kind == .skip { Lines(kind: kind).fill() }
            else { Lines(kind: kind).stroke(style: StrokeStyle(lineWidth: 2.2, lineCap: .round, lineJoin: .round)) }
        }.frame(width: 14, height: 14)
    }
    private struct Lines: Shape {
        let kind: Kind
        func path(in r: CGRect) -> Path {
            func at(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: r.minX + x * r.width, y: r.minY + y * r.height) }
            return Path { p in
                switch kind {
                case .plus: p.move(to: at(0.5, 0.04)); p.addLine(to: at(0.5, 0.96)); fallthrough
                case .minus: p.move(to: at(0.04, 0.5)); p.addLine(to: at(0.96, 0.5))
                case .check: p.move(to: at(0.06, 0.56)); p.addLine(to: at(0.36, 0.88)); p.addLine(to: at(0.94, 0.14))
                case .undo:
                    p.move(to: at(0.32, 0.04)); p.addLine(to: at(0.04, 0.32)); p.addLine(to: at(0.32, 0.6))
                    p.move(to: at(0.04, 0.32)); p.addLine(to: at(0.66, 0.32))
                    p.addArc(center: at(0.66, 0.62), radius: 0.3 * r.width, startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: false)
                    p.addLine(to: at(0.38, 0.92))
                case .skip:
                    p.move(to: at(0.06, 0.08)); p.addLine(to: at(0.74, 0.5)); p.addLine(to: at(0.06, 0.92)); p.closeSubpath()
                    p.addRoundedRect(in: CGRect(x: r.minX + 0.78 * r.width, y: r.minY + 0.08 * r.height, width: 0.16 * r.width, height: 0.84 * r.height), cornerSize: CGSize(width: 1, height: 1))
                }
            }
        }
    }
}
/// iOS draws the Dynamic Island on every redraw, also on an iPhone that has none. Those get an empty one.
private let hasIsland: Bool = {
    var info = utsname(); uname(&info)
    let machine = withUnsafeBytes(of: &info.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
    let name = ProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"] ?? machine
    // iPhone15,2 is the 14 Pro, the first one with it. iPhone17,5 is the 16e.
    guard name.hasPrefix("iPhone"), let major = Int(name.dropFirst(6).prefix { $0 != "," }) else { return true }
    return major >= 15 && name != "iPhone17,5"
}()
/// A button of the running workout. While the app is awake it runs inside the widget, which is much faster.
private struct TapButton<L: View>: View {
    let tap: Tap, c: Card, fast: Bool
    var onCard = false
    @ViewBuilder let label: () -> L
    var body: some View {
        let job = Job(tap, c, onCard: onCard)
        if fast { Button(intent: CardTapHere(job), label: label) } else { Button(intent: CardTap(job), label: label) }
    }
}
/// Weight or reps. The digits roll to the new number; the buttons next to them never move, so iOS keeps taking taps.
/// Every digit is a text of its own: in one text iOS rolls them one after another, and 75 to 80 would show 85 on the way.
private struct Roll: View {
    let text: String
    var body: some View {
        let digits = Array(text.prefix { $0 != " " }), value = Double(text.filter { $0.isNumber || $0 == "." }) ?? 0
        HStack(spacing: 0) {
            ForEach(Array(digits.enumerated()), id: \.offset) { d in
                Text(String(d.element)).monospacedDigit().contentTransition(.numericText(value: value))
            }
            Text(text.dropFirst(digits.count))
        }.lineLimit(1).fixedSize()
            // One digit more or less, as from 10 to 9: switched at once, or the old 1 would still be there and make it 19.
            .id(digits.count).transition(.identity)
            .transaction(value: text) { $0.disablesAnimations = false; $0.animation = .easeOut(duration: Tune.roll) }
            .accessibilityElement(children: .ignore).accessibilityLabel(text)
    }
}
/// Done on a widget. iOS flips a toggle at once, so the tap shows while the app saves the set.
private struct DoneToggle: View {
    let c: Card, fast: Bool
    var onCard = false
    var body: some View {
        let job = Job(.done, c, onCard: onCard)
        if fast { Toggle(isOn: false, intent: CardTapHere(job)) { Text("Done") }.toggleStyle(Look(height: onCard ? 40 : 44)) }
        else { Toggle(isOn: false, intent: CardTap(job)) { Text("Done") }.toggleStyle(Look(height: onCard ? 40 : 44)) }
    }
    private struct Look: ToggleStyle {
        let height: CGFloat
        func makeBody(configuration t: Configuration) -> some View {
            HStack(spacing: 7) { Glyph(.check); Text(t.isOn ? "Logged" : "Done") }.font(.system(size: 16, weight: .semibold)).lineLimit(1)
                .frame(maxWidth: .infinity).frame(height: height).foregroundStyle(t.isOn ? Ink.text : Ink.onAccent).background(t.isOn ? Ink.fill : Ink.accent, in: Capsule())
        }
    }
}
/// The same on the Lock Screen, where there is only room for a check mark.
private struct Tick: ToggleStyle {
    static func icon(_ name: String) -> some View { Image(systemName: name).font(.system(size: 34)).widgetAccentable().frame(width: 44).frame(maxHeight: .infinity).contentShape(Rectangle()) }
    func makeBody(configuration t: Configuration) -> some View { Self.icon(t.isOn ? "checkmark.circle.fill" : "checkmark.circle") }
}
private func plural(_ n: Int, _ w: String) -> String { "\(n) \(w)\(n == 1 ? "" : "s")" }

/* ---------- Home Screen: what is next, and this week ---------- */

private struct Entry: TimelineEntry { var date: Date; var core: Core; var fast = false }
private struct Source: TimelineProvider {
    func placeholder(in c: Context) -> Entry { Entry(date: .now, core: Core()) }
    func getSnapshot(in c: Context, completion: @escaping (Entry) -> Void) { completion(Entry(date: .now, core: Store.load(), fast: Store.awake)) }
    func getTimeline(in c: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let midnight = Calendar.current.startOfDay(for: .now.addingTimeInterval(86_400 + 7_200))
        let core = Store.load(), fast = Store.awake
        // At the end of a rest the clock goes away.
        let rest = core.card()?.restEnd.flatMap { $0 > .now && $0 < midnight ? $0 : nil }
        let dates = [Date.now, rest, midnight].compactMap { $0 }
        completion(Timeline(entries: dates.map { Entry(date: $0, core: core, fast: fast) }, policy: .after(midnight.addingTimeInterval(60))))
    }
}
struct NextUp: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "next", provider: Source()) { NextView(entry: $0).containerBackground(Ink.surface, for: .widget) }
            .configurationDisplayName("Next up").description("Your next workout and this week. During a workout, log your sets here.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
            .contentMarginsDisabled()
    }
}
private struct NextView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetContentMargins) private var margins
    let entry: Entry
    /// Sunday to Saturday, like the weekly recap.
    private var week: [(day: String, name: String)] {
        let cal = Calendar.current, today = cal.startOfDay(for: entry.date)
        let sunday = cal.date(byAdding: .day, value: 1 - cal.component(.weekday, from: today), to: today)!
        return (0..<7).map { (dayString(cal.date(byAdding: .day, value: $0, to: sunday)!), ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][$0]) }
    }
    private var trained: Int { week.filter { entry.core.trained.contains($0.day) }.count }
    private var trainedText: String { trained == 0 ? "No workouts yet this week" : "\(plural(trained, "day")) trained this week" }

    private var head: (over: String, name: String, under: String) {
        if let c = entry.core.card() { return ("In progress", c.name, "\(c.done) of \(plural(c.total, "set")) done") }
        guard let n = entry.core.next(entry.date) else { return ("Gym", "No workout planned", "Open the app") }
        var over = "Next up"
        if let day = n.day { over = day == dayString(entry.date) ? "Today" : week.first { $0.day == day }?.name ?? "Next week" }
        return (over, n.name, plural(n.exercises, "exercise"))
    }
    @ViewBuilder private var button: some View {
        if entry.core.draft != nil { Link(destination: URL(string: "gym2://workout")!) { Pill(main: true).fake("Continue") } }
        else if let n = entry.core.next(entry.date), n.exercises > 0 { Button(intent: StartWorkout()) { Label("Start", systemImage: "play.fill") }.buttonStyle(Pill()) }
    }

    private var resting: Bool { entry.core.card()?.restEnd.map { $0 > entry.date } ?? false }

    var body: some View {
        // The buttons of a running workout need the room of the usual margins.
        if family == .systemMedium, let c = entry.core.card() { CardView(c: c, over: !resting, home: true, awake: entry.fast).padding(12) }
        else { content.padding(margins) }
    }
    @ViewBuilder private var content: some View {
        let h = head
        switch family {
        case .accessoryRectangular: lockScreen(h)
        case .systemMedium:
            VStack(spacing: 0) {
                HStack(spacing: 12) {
                    title(h).frame(maxWidth: .infinity, alignment: .leading)
                    button.frame(width: 116)
                }
                Spacer(minLength: 8)
                HStack(spacing: 0) {
                    ForEach(week, id: \.day) { d in
                        let on = entry.core.trained.contains(d.day), now = d.day == dayString(entry.date)
                        VStack(spacing: 5) {
                            ZStack {
                                Circle().fill(on ? Ink.accent : Ink.fill)
                                if on { Image(systemName: "checkmark").font(.system(size: 12, weight: .bold)).foregroundStyle(Ink.onAccent) }
                                if now && !on { Circle().strokeBorder(Ink.accent, lineWidth: 2) }
                            }.frame(width: 28, height: 28)
                            Text(d.name).font(.system(size: 12, weight: now ? .semibold : .regular)).foregroundStyle(now ? Ink.text : Ink.soft)
                        }.frame(maxWidth: .infinity).accessibilityElement().accessibilityLabel("\(d.name), \(on ? "trained" : "not trained")")
                    }
                }
            }
        default:
            VStack(alignment: .leading, spacing: 0) {
                if let c = entry.core.card() { smallSet(c) } else { title(h); Spacer(minLength: 8); button }
            }.frame(maxWidth: .infinity, alignment: .leading)
        }
    }
    /// The small widget has room for the set and Done, not for changing the numbers.
    @ViewBuilder private func smallSet(_ c: Card) -> some View {
        Group {
            if resting, let end = c.restEnd { Text(timerInterval: Date.now...max(end, .now), countsDown: true).monospacedDigit().foregroundStyle(Ink.accent) }
            else { Text(c.setId == nil ? "All \(plural(c.total, "set")) done" : "Set \(c.setNumber) of \(c.setCount)").foregroundStyle(Ink.soft) }
        }.font(.system(size: 13, weight: .medium)).lineLimit(1)
        Text(c.setId == nil ? c.name : c.exercise).font(.system(size: 17, weight: .bold)).foregroundStyle(Ink.text).lineLimit(1).minimumScaleFactor(0.7)
        if c.setId != nil { Text(c.numbers).font(.system(size: 15, weight: .medium)).monospacedDigit().foregroundStyle(Ink.text).lineLimit(1).minimumScaleFactor(0.7) }
        Spacer(minLength: 6)
        if c.setId != nil { DoneToggle(c: c, fast: entry.fast) }
        else { TapButton(tap: .finish, c: c, fast: entry.fast) { Text("Finish") }.buttonStyle(Pill(height: 44)) }
    }
    /// iOS keeps widgets on the Lock Screen this small. A tap starts the workout, and then the big card shows up.
    @ViewBuilder private func lockScreen(_ h: (over: String, name: String, under: String)) -> some View {
        if let c = entry.core.card() {
            HStack(spacing: 6) {
                lines(c.setId == nil ? "All sets done" : "Set \(c.setNumber) of \(c.setCount)", c.setId == nil ? c.name : c.exercise, c.setId == nil ? "\(plural(c.total, "set"))" : c.numbers)
                Group {
                    if c.setId != nil { 
                        if entry.fast { Toggle(isOn: false, intent: CardTapHere(Job(.done, c, onCard: false))) { Text("Set done") }.toggleStyle(Tick()) }
                        else { Toggle(isOn: false, intent: CardTap(Job(.done, c, onCard: false))) { Text("Set done") }.toggleStyle(Tick()) }
                    }
                    else { TapButton(tap: .finish, c: c, fast: entry.fast) { Tick.icon("checkmark.circle.fill") }.accessibilityLabel("Finish workout") }
                }.buttonStyle(.plain)
            }
        } else if entry.core.draft == nil, let n = entry.core.next(entry.date), n.exercises > 0 {
            Button(intent: StartWorkout()) {
                HStack(spacing: 6) { lines(h.over, h.name, "Tap to start"); Image(systemName: "play.circle.fill").font(.system(size: 30)).widgetAccentable() }.contentShape(Rectangle())
            }.buttonStyle(.plain)
        } else { lines(h.over, h.name, trainedText) }
    }
    private func lines(_ over: String, _ name: String, _ under: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(over).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            Text(name).font(.headline).lineLimit(1).minimumScaleFactor(0.8).widgetAccentable()
            Text(under).font(.caption).lineLimit(1).minimumScaleFactor(0.8)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
    private func title(_ h: (over: String, name: String, under: String)) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(h.over).font(.system(size: 13)).foregroundStyle(Ink.soft)
            Text(h.name).font(.system(size: 24, weight: .bold)).foregroundStyle(Ink.text).lineLimit(1).minimumScaleFactor(0.6)
            Text(h.under).font(.system(size: 13)).foregroundStyle(Ink.soft).lineLimit(1)
        }
    }
}
private extension Pill {
    /// The same look for a link, which cannot take a button style.
    func fake(_ text: String) -> some View {
        Text(text).font(.system(size: 16, weight: .semibold)).frame(maxWidth: .infinity).frame(height: height).foregroundStyle(Ink.onAccent).background(Ink.accent, in: Capsule())
    }
}

/* ---------- Lock Screen: the running workout ---------- */

struct WorkoutCard: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: Workout.self) { c in
            let _ = Trace.mark("drawn \(c.state.numbers)")
            CardView(c: c.state, over: c.isStale).padding(.horizontal, 16).padding(.vertical, 12)
                .environment(\.colorScheme, .dark).activityBackgroundTint(Color(uiColor: rgb(0x19191c))).activitySystemActionForegroundColor(.white)
        } dynamicIsland: { c in
            DynamicIsland {
                let card = CardView(c: c.state, over: c.isStale, island: true), logging = hasIsland && c.state.setId != nil && !c.state.finished
                // Less room than on the Lock Screen: the name and the clock go beside the camera.
                DynamicIslandExpandedRegion(.leading) { if logging { card.heading.padding(.leading, 6).environment(\.colorScheme, .dark) } }
                DynamicIslandExpandedRegion(.trailing) { if logging { card.clock.padding(.trailing, 2).environment(\.colorScheme, .dark) } }
                DynamicIslandExpandedRegion(.bottom) { if hasIsland { card.environment(\.colorScheme, .dark).padding(.horizontal, 4) } }
            } compactLeading: {
                if hasIsland { Image(systemName: "dumbbell.fill").foregroundStyle(Color(uiColor: rgb(0x8fafff))) }
            } compactTrailing: {
                if hasIsland { Small(c: c.state, over: c.isStale).frame(maxWidth: 48) }
            } minimal: {
                if hasIsland { Small(c: c.state, over: c.isStale) }
            }
        }
    }
}
private struct Small: View {
    let c: Card, over: Bool
    var body: some View {
        Group {
            if let end = c.restEnd, end > .now, !over { Text(timerInterval: Date.now...end, countsDown: true, showsHours: false).monospacedDigit() }
            else { Text("\(c.done)/\(c.total)").monospacedDigit() }
        }.font(.system(size: 14, weight: .semibold)).foregroundStyle(Color(uiColor: rgb(0x8fafff))).multilineTextAlignment(.trailing).minimumScaleFactor(0.7)
    }
}
private struct CardView: View {
    let c: Card
    /// iOS says the rest is over
    let over: Bool
    var island = false
    /// On the Home Screen widget
    var home = false
    /// The widget: is the app awake? The card carries that itself.
    var awake = false
    private var fast: Bool { home ? awake : c.fast ?? false }
    private var tall: CGFloat { home ? 44 : 40 }

    var body: some View {
        Group {
            if c.finished { done }
            else if c.setId == nil { all }
            else { set }
        }
        // No fade from one card to the next: iOS ignores taps while it runs.
        .transition(.identity).transaction { $0.animation = nil; $0.disablesAnimations = true }
    }
    private var number: String { (c.isDrop ? "Drop set " : "Set ") + "\(c.setNumber) of \(c.setCount)" }

    /// One layout with and without a rest. iOS drops taps while it swaps layouts, so the buttons stay where they are.
    /// It may also leave the clock at 0:00 after a rest, and then the next set can still be logged.
    private var set: some View {
        VStack(spacing: home ? 6 : 8) {
            if !island { HStack(spacing: 8) { heading; Spacer(minLength: 0); clock }.frame(height: home ? 34 : 39) }
            steppers
            HStack(spacing: 8) {
                if c.done > 0 { undo }
                DoneToggle(c: c, fast: fast, onCard: !home)
            }
        }
    }
    var heading: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(c.exercise).font(.system(size: island ? 16 : 18, weight: .semibold)).foregroundStyle(Ink.text).lineLimit(1).minimumScaleFactor(0.6)
            Text(island ? number : "\(number) · \(c.asks == true ? "Open app for fast buttons" : before)").font(.system(size: 13)).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.8)
        }
    }
    @ViewBuilder var clock: some View {
        if let b = c.restEnd, b > .now, !over {
            HStack(spacing: 8) {
                // The clock stays outside the button: with live text in it, the button takes no taps.
                Text(timerInterval: Date.now...b, countsDown: true).font(.system(size: island ? 24 : home ? 28 : 34, weight: .bold)).monospacedDigit().foregroundStyle(Ink.accent).multilineTextAlignment(.trailing).frame(width: island ? 62 : 92, alignment: .trailing)
                TapButton(tap: .skip, c: c, fast: fast, onCard: !home) { Glyph(.skip).foregroundStyle(Ink.text).frame(width: 44, height: island || home ? 34 : 39).background(Ink.fill, in: Capsule()).contentShape(Rectangle()) }
                    .buttonStyle(.plain).accessibilityLabel("Skip rest")
            }
        }
    }
    private var before: String { c.lastTime.map { "Last time \($0)" } ?? "First time" }
    private var steppers: some View {
        HStack(spacing: 8) {
            if let w = c.weight { stepper(w, reps: false, "weight") }
            stepper(c.reps, reps: true, "reps")
        }
    }
    private func stepper(_ text: String, reps: Bool, _ what: String) -> some View {
        HStack(spacing: 0) {
            step(reps, up: false, "Less \(what)")
            Roll(text: text).font(.system(size: 16, weight: .semibold)).frame(maxWidth: .infinity)
            step(reps, up: true, "More \(what)")
        }.buttonStyle(.plain).font(.system(size: 15, weight: .semibold)).foregroundStyle(Ink.text).background(Ink.fill, in: Capsule())
    }
    @ViewBuilder private func step(_ reps: Bool, up: Bool, _ what: String) -> some View {
        let icon = Glyph(up ? .plus : .minus).frame(width: 44, height: tall).contentShape(Rectangle())
        TapButton(tap: reps ? (up ? .moreReps : .lessReps) : (up ? .moreWeight : .lessWeight), c: c, fast: fast, onCard: !home) { icon }.accessibilityLabel(what)
    }
    private var undo: some View {
        TapButton(tap: .undo, c: c, fast: fast, onCard: !home) { HStack(spacing: 7) { Glyph(.undo); Text("Undo") } }.buttonStyle(Pill(main: false, height: tall)).frame(width: 104).accessibilityLabel("Undo last set")
    }
    private var all: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 1) { Text(c.name).font(.system(size: 18, weight: .semibold)).foregroundStyle(Ink.text).lineLimit(1); Text("All \(plural(c.total, "set")) done").font(.system(size: 14)).foregroundStyle(Ink.soft) }
            HStack(spacing: 8) { undo; TapButton(tap: .finish, c: c, fast: fast, onCard: !home) { HStack(spacing: 7) { Glyph(.check); Text("Finish workout") } }.buttonStyle(Pill(height: tall)) }
        }
    }
    private var done: some View {
        HStack(spacing: 12) {
            Image(systemName: "checkmark").font(.system(size: 17, weight: .bold)).foregroundStyle(Ink.onAccent).frame(width: 44, height: 44).background(Ink.accent, in: Circle())
            VStack(alignment: .leading, spacing: 1) {
                Text("\(c.name) done").font(.system(size: 18, weight: .semibold)).foregroundStyle(Ink.text).lineLimit(1)
                Text(plural(c.done, "set")).font(.system(size: 14)).foregroundStyle(Ink.soft)
            }
            Spacer(minLength: 0)
        }
    }
}
