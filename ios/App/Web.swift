import UIKit
import UserNotifications
import WebKit

/// Shows the web app that is packed into this app, and answers its messages (src/native.ts).
@MainActor final class Web: NSObject {
    static let shared = Web()
    static let ground = UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 12/255, green: 12/255, blue: 14/255, alpha: 1) : UIColor(red: 242/255, green: 242/255, blue: 243/255, alpha: 1) }
    let view: WKWebView

    override init() {
        let c = WKWebViewConfiguration()
        // A fixed address of its own: the data on the phone belongs to it, so it must never change.
        c.setURLSchemeHandler(Files(), forURLScheme: "gymapp")
        c.mediaTypesRequiringUserActionForPlayback = []
        view = WKWebView(frame: .zero, configuration: c)
        super.init()
        c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "gym")
        view.navigationDelegate = self
        view.isOpaque = false
        view.backgroundColor = Self.ground
        view.scrollView.backgroundColor = Self.ground
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.isScrollEnabled = false
        #if DEBUG
        view.isInspectable = true
        c.userContentController.addUserScript(WKUserScript(source: """
        const say = (t) => webkit.messageHandlers.gym.postMessage({ type: 'log', text: t }).catch(() => {})
        addEventListener('error', (e) => say('error: ' + (e.message || e.target?.src || e.target?.href)), true)
        addEventListener('unhandledrejection', (e) => say('rejected: ' + e.reason))
        const old = console.error; console.error = (...a) => { say(a.map(String).join(' ')); old(...a) }
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        UNUserNotificationCenter.current().delegate = self
        view.load(URLRequest(url: URL(string: "gymapp://app/index.html")!))
    }
    func run(_ js: String) { view.evaluateJavaScript(js, completionHandler: nil) }
}

extension Web: WKScriptMessageHandlerWithReply {
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard message.frameInfo.isMainFrame, let m = message.body as? JSON else { return (nil, "bad message") }
        switch m["type"] as? String {
        case "pull": return (Store.load().pull, nil)
        case "push":
            guard let state = m["state"] as? JSON, let base = (m["base"] as? NSNumber)?.intValue else { return (nil, "bad state") }
            let ok = await Live.change { $0.push(state, base: base) }
            return (["ok": ok, "rev": Store.load().rev] as JSON, nil)
        case "askAlerts":
            _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
            return (true, nil)
        case "awake":
            UIApplication.shared.isIdleTimerDisabled = m["on"] as? Bool ?? false
            return (true, nil)
        case "theme":
            view.window?.overrideUserInterfaceStyle = ["light": .light, "dark": .dark][m["theme"] as? String ?? ""] ?? .unspecified
            return (true, nil)
        case "share":
            guard let name = m["name"] as? String, let text = m["text"] as? String else { return (nil, "bad file") }
            return (await share(name, text), nil)
        #if DEBUG
        case "log": NSLog("WEB %@", m["text"] as? String ?? ""); return (true, nil)
        #endif
        default: return (nil, "unknown message")
        }
    }
    private func share(_ name: String, _ text: String) async -> Bool {
        let file = FileManager.default.temporaryDirectory.appending(path: (name as NSString).lastPathComponent)
        guard (try? text.write(to: file, atomically: true, encoding: .utf8)) != nil, let root = view.window?.rootViewController else { return false }
        return await withCheckedContinuation { done in
            let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            sheet.completionWithItemsHandler = { _, ok, _, _ in try? FileManager.default.removeItem(at: file); done.resume(returning: ok) }
            root.present(sheet, animated: true)
        }
    }
}

extension Web: WKNavigationDelegate {
    func webView(_ v: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url, !["gymapp", "blob", "about"].contains(url.scheme) else { return .allow }
        if ["http", "https"].contains(url.scheme) { await UIApplication.shared.open(url) }
        return .cancel
    }
    /// iOS may close the page to free memory. Everything is saved, so just open it again.
    func webViewWebContentProcessDidTerminate(_ v: WKWebView) { v.reload() }
}

extension Web: UNUserNotificationCenterDelegate {
    /// While the app is on screen it beeps by itself.
    nonisolated func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification) async -> UNNotificationPresentationOptions { [] }
}

/// Serves the files of the web app out of the app itself. Nothing is loaded from a server.
private final class Files: NSObject, WKURLSchemeHandler {
    private let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "svg": "image/svg+xml", "png": "image/png", "json": "application/json", "webmanifest": "application/manifest+json", "woff2": "font/woff2"]
    func webView(_ v: WKWebView, start task: WKURLSchemeTask) {
        let root = Bundle.main.resourceURL!.appending(path: "web").standardizedFileURL
        let url = task.request.url!, file = root.appending(path: url.path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else { return task.didFailWithError(URLError(.fileDoesNotExist)) }
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": types[file.pathExtension] ?? "application/octet-stream", "Content-Length": String(data.count), "Cache-Control": "no-cache", "Access-Control-Allow-Origin": "gymapp://app"])!)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ v: WKWebView, stop task: WKURLSchemeTask) {}
}
