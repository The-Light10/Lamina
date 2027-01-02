// Lo stesso file sta in modules/live-activity/ios e in targets/live: app ed estensione
// sono due programmi diversi, e iOS li collega con il nome e i campi di questo tipo.
import ActivityKit
import Foundation

struct LaminaAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var speed: Int // km/h
    var max: Int // km/h
    var distance: Double // km
    var drop: Int // m
    var runs: Int
    var lift: Bool
    var searching: Bool
  }

  var startedAt: Date
}
