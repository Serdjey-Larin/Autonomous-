// swift-tools-version: 5.9
import PackageDescription
let package = Package(name: "StatusCore", products: [.library(name: "StatusCore", targets: ["StatusCore"])], targets: [.target(name: "StatusCore", path: "Core"), .testTarget(name: "CoreTests", dependencies: ["StatusCore"], path: "Tests")])
