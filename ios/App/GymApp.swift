import SwiftUI

@main struct GymApp: App {
    init() {
        Awake.shared.begin()
        Live.openWorkout = { Web.shared.run("window.gymSync?.(); location.hash = '#/workout'") }
        NSLog("Card log: %@", (UserDefaults.standard.stringArray(forKey: "cardLog") ?? []).joined(separator: " | ") as NSString)
    }
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            WebView().ignoresSafeArea()
                .background(Color(uiColor: Web.ground).ignoresSafeArea())
                .onOpenURL { _ in Web.shared.run("location.hash = '#/workout'") }
                .onChange(of: phase, initial: true) { Live.open = phase == .active; if phase == .active { Awake.shared.ask(); Web.shared.run("window.gymSync?.()") } }
        }
    }
}
private struct WebView: UIViewRepresentable {
    func makeUIView(context: Context) -> UIView { Web.shared.view }
    func updateUIView(_ view: UIView, context: Context) {}
}
