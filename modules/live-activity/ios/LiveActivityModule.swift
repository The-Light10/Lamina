import ActivityKit
import ExpoModulesCore

struct LiveStateRecord: Record {
  @Field var speed: Double = 0
  @Field var max: Double = 0
  @Field var distance: Double = 0
  @Field var drop: Double = 0
  @Field var runs: Double = 0
  @Field var lift: Bool = false
  @Field var searching: Bool = false

  var content: LaminaAttributes.ContentState {
    .init(
      speed: Int(speed.rounded()), max: Int(max.rounded()), distance: distance,
      drop: Int(drop.rounded()), runs: Int(runs), lift: lift, searching: searching)
  }
}

public class LiveActivityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LaminaLiveActivity")

    AsyncFunction("start") { (startedAt: Double, state: LiveStateRecord) async throws -> Bool in
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return false }
      await Self.endAll()
      _ = try Activity.request(
        attributes: LaminaAttributes(startedAt: Date(timeIntervalSince1970: startedAt / 1000)),
        content: ActivityContent(state: state.content, staleDate: nil),
        pushType: nil)
      return true
    }

    AsyncFunction("update") { (state: LiveStateRecord, staleAt: Double) async in
      let stale = staleAt > 0 ? Date(timeIntervalSince1970: staleAt / 1000) : nil
      let content = ActivityContent(state: state.content, staleDate: stale)
      for activity in Activity<LaminaAttributes>.activities {
        await activity.update(content)
      }
    }

    AsyncFunction("end") { () async in
      await Self.endAll()
    }

    AsyncFunction("status") { () -> String in
      let states = Activity<LaminaAttributes>.activities.map(\.activityState)
      if states.contains(where: { $0 == .active || $0 == .stale }) { return "active" }
      return states.contains(.ended) ? "ended" : "none"
    }
  }

  private static func endAll() async {
    for activity in Activity<LaminaAttributes>.activities {
      await activity.end(nil, dismissalPolicy: .immediate)
    }
  }
}
