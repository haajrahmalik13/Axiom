import SwiftUI

@main
struct AxiomApp: App {
    @StateObject private var alerts = Alerts.shared

    var body: some Scene {
        #if os(macOS)
        Window("PETHS Bulletin", id: "main") {
            Home(alerts: alerts).frame(minWidth: 520, minHeight: 570)
        }
        .defaultSize(width: 1350, height: 870)
        #else
        WindowGroup { Home(alerts: alerts) }
        #endif
    }
}

private let ink = Color(red: 0.075, green: 0.066, blue: 0.11)
private let iris = Color(red: 0.69, green: 0.635, blue: 1)

struct Home: View {
    @StateObject private var space = Workspace()
    @ObservedObject var alerts: Alerts
    @Environment(\.scenePhase) private var phase

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 16) {
                Button { space.load() } label: { Image(systemName: "house").frame(width: 28, height: 32) }
                    .accessibilityLabel("Home")
                Button { space.load(space.web.url ?? Workspace.origin) } label: {
                    Image(systemName: "arrow.clockwise").frame(width: 28, height: 32)
                }.accessibilityLabel("Reload workspace").keyboardShortcut("r")
                Spacer()
                Button { alerts.showList = true } label: {
                    Label("Reminders", systemImage: "bell.badge").font(.headline).padding(.horizontal, 6).frame(height: 40)
                }.keyboardShortcut("n")
            }
            .buttonStyle(.plain).foregroundColor(iris).padding(.horizontal, 14).padding(.vertical, 3)
            Divider()
            ZStack {
                WebContent(browser: space.web)
                if space.loading || space.offline {
                    ink
                    VStack(spacing: 18) {
                        Image(systemName: "mountain.2.fill").font(.system(size: 52)).foregroundColor(iris)
                        Text("PETHS BULLETIN").font(.headline).tracking(6)
                        if space.offline {
                            Text("Workspace unavailable").font(.title2.bold())
                            Text("You can still set reminders on this device. Reconnect to update your calendar.")
                                .multilineTextAlignment(.center).foregroundColor(.secondary).frame(maxWidth: 320)
                            Button("New reminder") { alerts.showList = true }.buttonStyle(.borderedProminent)
                            Button("Retry connection") { space.load() }.buttonStyle(.bordered)
                        } else { ProgressView() }
                    }.padding(22)
                }
            }
        }
        .background(ink).preferredColorScheme(.dark).tint(iris)
        .onAppear { space.load(alerts.selected ?? Workspace.origin); alerts.selected = nil }
        .onChange(of: alerts.selected) { url in
            if let url { space.load(url); alerts.selected = nil }
        }
        .onChange(of: phase) { value in
            if value == .active { Task { await alerts.refresh() } }
        }
        .sheet(isPresented: $alerts.showList) { MyReminders(alerts: alerts) }
    }
}

struct MyReminders: View {
    @ObservedObject var alerts: Alerts
    @Environment(\.dismiss) private var dismiss
    @State private var title = ""
    @State private var date = Date().addingTimeInterval(3600)
    @State private var error = ""
    @State private var busy = false
    private var name: String { title.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        VStack(spacing: 16) {
            HStack {
                Text("Reminders").font(.title.bold())
                Spacer()
                Button("Done") { dismiss() }.keyboardShortcut(.cancelAction)
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Label("On this device", systemImage: "bell.fill").font(.headline).foregroundColor(iris)
                    TextField("What do you want to remember?", text: $title)
                        .textFieldStyle(.roundedBorder).controlSize(.large)
                    DatePicker("Remind me", selection: $date, in: Date()..., displayedComponents: [.date,.hourAndMinute])
                        .labelsHidden().accessibilityLabel("Reminder date and time")
                    Text("Personal reminders can show their text on your lock screen. They stay on this device, even after sign-out.")
                        .font(.callout).foregroundColor(.secondary)
                    Button("Add reminder") {
                        busy = true
                        Task {
                            do {
                                try await alerts.addPersonal(name, date)
                                title = ""
                                error = ""
                            } catch { self.error = error.localizedDescription }
                            busy = false
                        }
                    }.buttonStyle(.borderedProminent).controlSize(.large)
                        .disabled(name.isEmpty || busy || name.count > 180 || alerts.pending.filter(\.personal).count >= 12)
                    if !error.isEmpty { Text(error).foregroundColor(.pink) }
                    if name.count > 180 { Text("Use up to 180 characters.") }
                    if alerts.pending.filter(\.personal).count >= 12 { Text("Remove a personal reminder to add another.") }
                    Divider()
                    Text("Upcoming").font(.title3.bold())
                    Text("Set automatic alerts from the bell in Calendar. Reopen and sync to pick up schedule changes.")
                        .font(.callout).foregroundColor(.secondary)
                    if alerts.pending.isEmpty { Text("No reminders scheduled.").foregroundColor(iris) }
                    ForEach(alerts.pending) { alert in
                        HStack {
                            VStack(alignment: .leading, spacing: 5) {
                                Text(alert.title).font(.headline)
                                Text(alert.fire.formatted(date: .abbreviated, time: .shortened)).foregroundColor(iris)
                            }
                            Spacer()
                            if alert.personal {
                                Button { Task { await alerts.removePersonal(alert) } } label: { Image(systemName: "trash") }
                                    .accessibilityLabel("Remove reminder")
                            } else { Image(systemName: "calendar").foregroundColor(.secondary) }
                        }.padding(14).background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
                    }
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(22).background(ink).preferredColorScheme(.dark).tint(iris)
        .task { await alerts.refresh() }
        #if os(macOS)
        .frame(width: 460, height: 570)
        #endif
    }
}
