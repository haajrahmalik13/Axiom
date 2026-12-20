import Foundation
import UserNotifications

struct WebAlert: Decodable {
    let id: String
    let at: Double
    let message: String
    let item: String?
    let day: String
}

struct PendingAlert: Identifiable {
    let id: String
    let title: String
    let fire: Date
    var personal: Bool { id.hasPrefix("personal.") }
}

@MainActor
final class Alerts: NSObject, ObservableObject, UNUserNotificationCenterDelegate {
    static let shared = Alerts()
    @Published var pending: [PendingAlert] = []
    @Published var selected: URL?
    @Published var showList = false
    private let center = UNUserNotificationCenter.current()
    private var queue: Task<Void, Never>?
    private override init() {
        super.init()
        center.delegate = self
    }

    func permission(request: Bool) async throws -> String {
        if request {
            _ = try await center.requestAuthorization(options: [.alert, .sound])
        }
        let settings = await center.notificationSettings()
        switch settings.authorizationStatus {
        case .authorized, .provisional: return "granted"
        case .notDetermined: return "default"
        default: return "denied"
        }
    }

    func refresh() async {
        let requests = await center.pendingNotificationRequests()
        pending = requests.compactMap { request in
            guard let date = (request.trigger as? UNCalendarNotificationTrigger)?.nextTriggerDate() else { return nil }
            return PendingAlert(id: request.identifier, title: request.content.body, fire: date)
        }.sorted { $0.fire < $1.fire }
    }

    func removePersonal(_ alert: PendingAlert) async {
        guard alert.personal else { return }
        center.removePendingNotificationRequests(withIdentifiers: [alert.id])
        await refresh()
    }

    private func post(id: String, title: String, at date: Date, info: [String: String] = [:]) async throws {
        guard date > Date() else { return }
        let content = UNMutableNotificationContent()
        content.title = "PETHS Bulletin"
        content.body = String(title.prefix(180))
        content.sound = .default
        content.userInfo = info
        // A fixed time zone preserves the instant across daylight saving changes.
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        let components = calendar.dateComponents([.year,.month,.day,.hour,.minute,.second,.timeZone], from: date)
        let trigger = UNCalendarNotificationTrigger(dateMatching: components, repeats: false)
        try await center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
    }

    func addPersonal(_ title: String, _ date: Date) async throws {
        guard try await permission(request: true) == "granted" else { throw AlertError.denied }
        guard date.timeIntervalSinceNow >= 1 else { throw AlertError.past }
        try await post(id: "personal." + UUID().uuidString, title: title, at: date)
        await refresh()
    }

    // Serialize replacements. A sign-out must win even when a previous sync is still adding requests.
    func handle(_ body: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        let previous = queue
        queue = Task {
            await previous?.value
            do {
                let action = body["action"] as? String
                let status = try await permission(request: action == "request")
                switch action {
                case "request", "status": break
                case "test":
                    guard status == "granted" else { throw AlertError.denied }
                    try await post(id: "test", title: "Reminders are working on this device.", at: Date().addingTimeInterval(3))
                case "clear":
                    try await replace([])
                    let delivered = await center.deliveredNotifications()
                    center.removeDeliveredNotifications(withIdentifiers: delivered.map(\.request.identifier).filter { $0.hasPrefix("calendar.") })
                case "schedule":
                    guard status == "granted" else { throw AlertError.denied }
                    let data = try JSONSerialization.data(withJSONObject: body["reminders"] as? [Any] ?? [])
                    try await replace(JSONDecoder().decode([WebAlert].self, from: data))
                default: throw AlertError.unsupported
                }
                reply(status, nil)
            } catch { reply(nil, error.localizedDescription) }
        }
    }

    private func replace(_ alerts: [WebAlert]) async throws {
        let requests = await center.pendingNotificationRequests()
        let old = requests.map(\.identifier).filter { $0.hasPrefix("calendar.") }
        let next = alerts.prefix(48).filter { $0.at / 1000 > Date().timeIntervalSince1970 }
        let wanted = Set(next.map { "calendar." + $0.id })
        center.removePendingNotificationRequests(withIdentifiers: old.filter { !wanted.contains($0) })
        for alert in next {
            var info = ["day": alert.day]
            info["item"] = alert.item
            try await post(id: "calendar." + alert.id, title: alert.message,
                           at: Date(timeIntervalSince1970: alert.at / 1000), info: info)
        }
        await refresh()
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter,
        willPresent notification: UNNotification, withCompletionHandler completion: @escaping (UNNotificationPresentationOptions) -> Void) {
        completion([.banner, .sound, .list])
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse, withCompletionHandler completion: @escaping () -> Void) {
        let info = response.notification.request.content.userInfo
        let item = info["item"] as? String
        let day = info["day"] as? String
        Task { @MainActor in
            if let day, var link = URLComponents(url: Workspace.origin, resolvingAgainstBaseURL: false) {
                self.showList = false
                link.path = "/calendar"
                link.queryItems = [URLQueryItem(name: "day", value: day)]
                if let item { link.queryItems?.append(URLQueryItem(name: "item", value: item)) }
                self.selected = link.url
            } else {
                self.showList = true
            }
            completion()
        }
    }
}

enum AlertError: LocalizedError {
    case denied, past, unsupported
    var errorDescription: String? {
        switch self {
        case .denied: return "Allow notifications for PETHS Bulletin in System Settings."
        case .past: return "Choose a time in the future."
        case .unsupported: return "Unknown reminder action."
        }
    }
}
