import SwiftUI
import WebKit

#if compiler(>=6.0)
@MainActor
#endif
final class Workspace: NSObject, ObservableObject, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
    static let origin: URL = {
        let address = Bundle.main.object(forInfoDictionaryKey: "AxiomOrigin") as? String ?? ""
        guard let url = URL(string: address), let host = url.host, !host.isEmpty,
              url.user == nil, url.password == nil else { preconditionFailure("Set AxiomOrigin") }
        #if DEBUG
        if url.scheme == "http" && host == "localhost" { return url }
        #endif
        precondition(url.scheme == "https", "A hosted PETHS Bulletin workspace must use HTTPS")
        return url
    }()

    @Published var offline = false
    @Published var loading = true
    lazy var web: WKWebView = {
        let config = WKWebViewConfiguration()
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "axiomAlerts")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.allowsBackForwardNavigationGestures = true
        return view
    }()

    private func trusted(_ url: URL) -> Bool {
        url.scheme == Self.origin.scheme && url.host == Self.origin.host && url.port == Self.origin.port
    }

    func load(_ url: URL = Workspace.origin) {
        guard trusted(url) else { return }
        loading = true
        offline = false
        web.load(URLRequest(url: url))
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let url = message.frameInfo.request.url, trusted(url),
              let body = message.body as? [String: Any] else {
            replyHandler(nil, "Unrecognized origin")
            return
        }
        Task { @MainActor in Alerts.shared.handle(body, reply: replyHandler) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if trusted(url), action.targetFrame != nil, url.path != "/api/auth/google/login" {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)
        // Keep Google sign-in and outbound message links in the system browser.
        if ["https","http","mailto"].contains(url.scheme ?? ""),
           action.navigationType == .linkActivated || action.targetFrame == nil {
            #if os(macOS)
            NSWorkspace.shared.open(url)
            #else
            UIApplication.shared.open(url)
            #endif
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loading = false
        offline = false
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled {
            loading = false
            offline = true
        }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        self.webView(webView, didFailProvisionalNavigation: navigation, withError: error)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }
}

#if os(macOS)
struct WebContent: NSViewRepresentable {
    let browser: WKWebView
    func makeNSView(context: Context) -> WKWebView { browser }
    func updateNSView(_ view: WKWebView, context: Context) {}
}
#else
struct WebContent: UIViewRepresentable {
    let browser: WKWebView
    func makeUIView(context: Context) -> WKWebView { browser }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
#endif
