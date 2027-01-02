import ActivityKit
import SwiftUI
import WidgetKit

@main
struct LaminaLiveBundle: WidgetBundle {
  var body: some Widget {
    LaminaLiveActivity()
  }
}

// I colori della velocità sono gli stessi di src/speed.ts.
private let bands: [(from: Int, color: Color)] = [
  (0, Color(red: 1, green: 0.69, blue: 0)),
  (20, Color(red: 1, green: 0.48, blue: 0.1)),
  (40, Color(red: 1, green: 0.18, blue: 0.53)),
  (60, Color(red: 0.87, green: 0.25, blue: 0.9)),
  (80, Color(red: 0.6, green: 0.35, blue: 1)),
]
private let night = Color(red: 0.027, green: 0.059, blue: 0.098)
private let ice = Color(red: 0.56, green: 0.78, blue: 1)

private func speedColor(_ kmh: Int) -> Color {
  bands.last { kmh >= $0.from }?.color ?? bands[0].color
}

private typealias Context = ActivityViewContext<LaminaAttributes>

extension ActivityViewContext where Attributes == LaminaAttributes {
  /// Senza posizioni recenti la velocità non si sa: meglio dirlo che mostrarne una vecchia.
  fileprivate var unknown: Bool { isStale || state.searching }
  fileprivate var speedText: String { unknown ? "--" : "\(state.speed)" }
  fileprivate var tint: Color { unknown ? .gray : state.lift ? ice : speedColor(state.speed) }
  fileprivate var icon: String { state.lift ? "cablecar.fill" : "figure.skiing.downhill" }
  fileprivate var status: String {
    if state.searching { return "GPS debole" }
    if isStale { return "In attesa del GPS" }
    if state.speed < 4 { return "Fermo" }
    return state.lift ? "In risalita" : "In discesa"
  }
}

struct LaminaLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: LaminaAttributes.self) { context in
      LockScreen(context: context)
        .activityBackgroundTint(night.opacity(0.88))
        .activitySystemActionForegroundColor(.white)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Speed(context: context, size: 46).padding(.leading, 6)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Clock(context: context).padding(.trailing, 6)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(spacing: 10) {
            SpeedBar(context: context)
            Numbers(state: context.state)
          }
          .padding(.horizontal, 6)
          .padding(.top, 2)
        }
      } compactLeading: {
        Image(systemName: context.icon)
          .font(.system(size: 15, weight: .bold))
          .foregroundStyle(context.tint)
          .padding(.leading, 2)
      } compactTrailing: {
        HStack(alignment: .firstTextBaseline, spacing: 2) {
          Text(context.speedText)
            .font(.system(size: 16, weight: .heavy, design: .rounded))
            .monospacedDigit()
            .contentTransition(.numericText())
          Text("km/h")
            .font(.system(size: 10, weight: .semibold, design: .rounded))
            .opacity(0.7)
        }
        .foregroundStyle(context.tint)
      } minimal: {
        Ring(context: context)
      }
      .keylineTint(context.tint)
    }
  }
}

private struct LockScreen: View {
  let context: Context

  var body: some View {
    VStack(spacing: 12) {
      HStack(alignment: .center) {
        Speed(context: context, size: 58)
        Spacer()
        Clock(context: context)
      }
      SpeedBar(context: context)
      Numbers(state: context.state)
    }
    .padding(18)
    .foregroundStyle(.white)
  }
}

private struct Speed: View {
  let context: Context
  let size: CGFloat

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 4) {
      Text(context.speedText)
        .font(.system(size: size, weight: .heavy, design: .rounded))
        .monospacedDigit()
        .contentTransition(.numericText())
        .foregroundStyle(context.tint)
      Text("km/h")
        .font(.system(size: 15, weight: .semibold, design: .rounded))
        .foregroundStyle(.white.opacity(0.65))
    }
    .lineLimit(1)
    .minimumScaleFactor(0.7)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(context.unknown ? "Velocità sconosciuta" : "\(context.state.speed) chilometri orari")
  }
}

private struct Clock: View {
  let context: Context

  var body: some View {
    VStack(alignment: .trailing, spacing: 2) {
      // Il cronometro lo fa avanzare iOS, senza svegliare l'app.
      Text(context.attributes.startedAt, style: .timer)
        .font(.system(size: 20, weight: .bold, design: .rounded))
        .monospacedDigit()
        .multilineTextAlignment(.trailing)
        .frame(maxWidth: 100, alignment: .trailing)
      Label(context.status, systemImage: context.icon)
        .font(.system(size: 13, weight: .semibold, design: .rounded))
        .foregroundStyle(context.tint)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }
  }
}

/// La velocità su una barra, con una tacca sulla massima.
private struct SpeedBar: View {
  let context: Context

  var body: some View {
    let top = Double(max(100, context.state.max))
    let now = context.unknown ? 0 : min(1, Double(context.state.speed) / top)
    GeometryReader { box in
      ZStack(alignment: .leading) {
        Capsule().fill(.white.opacity(0.14))
        LinearGradient(colors: bands.map(\.color), startPoint: .leading, endPoint: .trailing)
          .mask(alignment: .leading) {
            Capsule().frame(width: now > 0 ? max(8, box.size.width * now) : 0)
          }
        if context.state.max > 0 {
          Capsule()
            .fill(.white)
            .frame(width: 3, height: 14)
            .offset(x: min(box.size.width - 3, box.size.width * Double(context.state.max) / top))
        }
      }
    }
    .frame(height: 8)
    .accessibilityHidden(true)
  }
}

private struct Numbers: View {
  let state: LaminaAttributes.ContentState

  var body: some View {
    HStack {
      number("\(state.max)", "km/h", "Massima")
      number(state.distance.formatted(.number.precision(.fractionLength(1)).locale(Locale(identifier: "it_IT"))), "km", "Distanza")
      number("\(state.drop)", "m", "Dislivello")
      number("\(state.runs)", "", "Discese")
    }
  }

  private func number(_ value: String, _ unit: String, _ label: String) -> some View {
    VStack(spacing: 1) {
      HStack(alignment: .firstTextBaseline, spacing: 2) {
        Text(value).font(.system(size: 16, weight: .bold, design: .rounded)).monospacedDigit()
        if !unit.isEmpty {
          Text(unit).font(.system(size: 10, weight: .semibold, design: .rounded)).opacity(0.65)
        }
      }
      Text(label).font(.system(size: 11, weight: .medium, design: .rounded)).opacity(0.65)
    }
    .lineLimit(1)
    .minimumScaleFactor(0.7)
    .foregroundStyle(.white)
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .combine)
  }
}

/// Quando l'isola è divisa con un'altra app resta solo un cerchietto.
private struct Ring: View {
  let context: Context

  var body: some View {
    let part = context.unknown ? 0 : min(1, Double(context.state.speed) / Double(max(100, context.state.max)))
    ZStack {
      Circle().stroke(.white.opacity(0.18), lineWidth: 2.5)
      Circle()
        .trim(from: 0, to: part)
        .stroke(context.tint, style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
        .rotationEffect(.degrees(-90))
      Text(context.speedText)
        .font(.system(size: 11, weight: .heavy, design: .rounded))
        .monospacedDigit()
        .minimumScaleFactor(0.6)
        .foregroundStyle(context.tint)
    }
    .padding(1)
  }
}
