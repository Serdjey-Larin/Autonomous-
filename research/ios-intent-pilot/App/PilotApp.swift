import SwiftUI
import AppIntents
import MessageUI

@MainActor
final class LocalStore: ObservableObject {
    static let shared = LocalStore()
    @Published private(set) var state = DeviceState()
    private var file: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("pilot.json")
    }
    func reload() throws {
        do { state = try JSONDecoder().decode(DeviceState.self, from: Data(contentsOf: file)) }
        catch let e as CocoaError where e.code == .fileReadNoSuchFile { state = DeviceState() }
    }
    func change(_ update: (inout DeviceState) throws -> Void) throws {
        try reload()
        var next = state
        try update(&next)
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try JSONEncoder().encode(next).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        state = next
    }
}

struct ReceiveStatus: AppIntent {
    static var title: LocalizedStringResource = "Принять статус LARIN COLD"
    static var openAppWhenRun = false
    @Parameter(title: "Номер отправителя") var sender: String
    @Parameter(title: "Текст SMS") var body: String
    @Parameter(title: "Дата получения сообщения") var received: Date
    @MainActor func perform() async throws -> some IntentResult {
        try LocalStore.shared.change { try $0.receive(sender: sender, body: body, received: received, now: Date()) }
        return .result()
    }
}

struct Composer: UIViewControllerRepresentable {
    let phone: String
    let done: (MessageComposeResult) -> Void
    class Coordinator: NSObject, MFMessageComposeViewControllerDelegate {
        let done: (MessageComposeResult) -> Void
        init(_ done: @escaping (MessageComposeResult) -> Void) { self.done = done }
        func messageComposeViewController(_ controller: MFMessageComposeViewController, didFinishWith result: MessageComposeResult) { done(result) }
    }
    func makeCoordinator() -> Coordinator { Coordinator(done) }
    func makeUIViewController(context: Context) -> MFMessageComposeViewController {
        let c = MFMessageComposeViewController()
        c.recipients = [phone]; c.body = "STATUS"; c.messageComposeDelegate = context.coordinator
        return c
    }
    func updateUIViewController(_ controller: MFMessageComposeViewController, context: Context) {}
}

@main @MainActor struct PilotApp: App {
    var body: some Scene { WindowGroup { PilotView() } }
}

@MainActor struct PilotView: View {
    @ObservedObject private var store = LocalStore.shared
    @Environment(\.scenePhase) private var phase
    @State private var number = ""
    @State private var composing = false
    @State private var error = ""

    var body: some View {
        Form {
            Section("Тестовый модуль") {
                TextField("Номер SIM (+7…)", text: $number).keyboardType(.phonePad)
                Button("Отправить STATUS") {
                    do {
                        guard MFMessageComposeViewController.canSendText() else { error = "На этом устройстве отправка SMS недоступна."; return }
                        let phone = try DeviceState.canonical(number)
                        try store.change {
                            if $0.phone != phone { $0 = DeviceState() }
                            $0.phone = phone; $0.pending = Date()
                        }
                        error = ""; composing = true
                    } catch { self.error = error.localizedDescription }
                }
            }
            if let r = store.state.last {
                Section("Последний ответ") {
                    Text(r.on ? "Отопитель ON" : "Отопитель OFF")
                    Text("АКБ \(r.voltage, specifier: "%.1f") В")
                    Text(r.received.formatted(date: .abbreviated, time: .standard))
                    TimelineView(.periodic(from: .now, by: 1)) { t in
                        let seconds = r.on ? max(0, Int(ceil(r.end.timeIntervalSince(t.date)))) : 0
                        ZStack {
                            Circle().stroke(Color.secondary.opacity(0.2), lineWidth: 7)
                            Circle().trim(from: 0, to: CGFloat(min(1, Double(seconds) / Double(r.duration * 60)))).stroke(Color.blue, lineWidth: 7).rotationEffect(.degrees(-90))
                            Text(String(format: "%d:%02d", seconds / 60, seconds % 60)).monospacedDigit()
                        }.frame(width: 92, height: 92).padding(5)
                    }
                }
            }
            if !error.isEmpty { Text(error) }
        }
        .onAppear { reload() }
        .onChange(of: phase) { p in if p == .active { reload() } }
        .sheet(isPresented: $composing) {
            Composer(phone: store.state.phone) { result in
                composing = false
                if result != .sent {
                    do { try store.change { $0.pending = nil } } catch { self.error = error.localizedDescription }
                }
            }.interactiveDismissDisabled()
        }
    }
    private func reload() {
        do { try store.reload(); if number.isEmpty { number = store.state.phone } }
        catch { self.error = error.localizedDescription }
    }
}
