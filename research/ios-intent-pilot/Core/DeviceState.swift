import Foundation

struct Reading: Codable, Equatable {
    let on: Bool
    let left: Int
    let duration: Int
    let voltage: Double
    let received: Date
    var end: Date { received.addingTimeInterval(Double(left) * 60) }
}

enum PilotError: LocalizedError {
    case phone, wrongSender, stale, format
    var errorDescription: String? {
        switch self {
        case .phone: return "Проверьте номер SIM (+7 и 10 цифр)."
        case .wrongSender: return "Отправитель не совпал с SIM модуля."
        case .stale: return "Нет подходящего свежего запроса STATUS."
        case .format: return "Формат STATUS не распознан."
        }
    }
}

struct DeviceState: Codable {
    var phone = ""
    var pending: Date?
    var last: Reading?

    static func canonical(_ value: String) throws -> String {
        var s = value.filter { !" ()-".contains($0) }
        if s.hasPrefix("+") { s.removeFirst() }
        guard s.utf8.count == 11, s.utf8.allSatisfy({ (48...57).contains($0) }),
              s.first == "7" || s.first == "8" else { throw PilotError.phone }
        return "+7" + String(s.dropFirst())
    }

    mutating func receive(sender: String, body: String, received: Date, now: Date) throws {
        guard try Self.canonical(sender) == phone else { throw PilotError.wrongSender }
        guard let request = pending, request <= received, received <= now,
              now.timeIntervalSince(request) <= 300,
              last.map({ $0.received < received }) ?? true else { throw PilotError.stale }
        guard body.utf8.count <= 1500 else { throw PilotError.format }
        var fields: [String: String] = [:]
        for line in body.components(separatedBy: .newlines) {
            let pair = line.split(separator: ":", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
            guard pair.count == 2, ["Heater","Left","Time","Battery"].contains(pair[0]) else { continue }
            guard fields.updateValue(pair[1], forKey: pair[0]) == nil else { throw PilotError.format }
        }
        func number(_ key: String, unit: String) -> String? {
            guard let field = fields[key], field.hasSuffix(unit) else { return nil }
            return String(field.dropLast(unit.count)).trimmingCharacters(in: .whitespaces)
        }
        guard let heater = fields["Heater"], ["ON","OFF"].contains(heater),
              let left = Int(number("Left", unit: "min") ?? ""), let duration = Int(number("Time", unit: "min") ?? ""),
              (1...240).contains(duration), (0...duration).contains(left), heater == "ON" || left == 0,
              let v = Double((number("Battery", unit: "V") ?? "").replacingOccurrences(of: ",", with: ".")),
              (5...18).contains(v) else { throw PilotError.format }
        last = Reading(on: heater == "ON", left: left, duration: duration, voltage: v, received: received)
        pending = nil
    }
}
