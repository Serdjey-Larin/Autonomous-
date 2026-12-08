import XCTest
@testable import StatusCore

final class ReceiptTests: XCTestCase {
    let time = Date(timeIntervalSince1970: 10000)
    let phone = "+70000000001"
    let body = "LARIN COLD\nHeater: ON\nLeft: 20 min\nBattery: 12.9 V\nTime: 60 min"

    func testRealisticReceiptAndReplay() throws {
        var state = DeviceState(phone: phone, pending: time)
        try state.receive(sender: "8 (000) 000-00-01", body: body, received: time, now: time)
        XCTAssertEqual(state.last?.voltage, 12.9)
        XCTAssertEqual(state.last?.end, time.addingTimeInterval(1200))
        XCTAssertNil(state.pending)
        XCTAssertThrowsError(try state.receive(sender: phone, body: body, received: time, now: time))
    }

    func testRejectWithoutMutation() {
        for (sender, message, receipt, now) in [
            ("+70000000002", body, time, time),
            (phone, body, time.addingTimeInterval(-1), time),
            (phone, body, time, time.addingTimeInterval(301)),
            (phone, body, time.addingTimeInterval(1), time),
            (phone, body + "\nBattery: 9 V", time, time),
            (phone, body.replacingOccurrences(of: "ON", with: "OFF"), time, time)
        ] {
            var state = DeviceState(phone: phone, pending: time)
            XCTAssertThrowsError(try state.receive(sender: sender, body: message, received: receipt, now: now))
            XCTAssertNil(state.last)
            XCTAssertEqual(state.pending, time)
        }
    }

    func testOff() throws {
        var state = DeviceState(phone: phone, pending: time)
        let off = body.replacingOccurrences(of: "ON", with: "OFF").replacingOccurrences(of: "20 min", with: "0 min")
        try state.receive(sender: phone, body: off, received: time, now: time)
        XCTAssertEqual(state.last?.on, false)
        XCTAssertEqual(state.last?.left, 0)
    }
}
