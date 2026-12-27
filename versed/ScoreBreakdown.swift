//
//  ScoreBreakdown.swift
//  versed
//

import SwiftUI

// MARK: - Score Calculation

/// The overall score is the weighted average of the factors below, each scored 0-10.
/// Factors that could not be measured are left out and their weight is shared by the rest.
struct ScoreBreakdown {
    struct Factor: Identifiable {
        let name: String
        let measurement: String
        let target: String
        let weight: Double
        /// Nil when the video gave nothing to measure.
        let score: Double?

        var id: String { name }
    }

    let factors: [Factor]

    private var measuredWeight: Double {
        factors.filter { $0.score != nil }.reduce(0) { $0 + $1.weight }
    }

    var overallScore: Int {
        guard measuredWeight > 0 else { return 0 }
        let total = factors.reduce(0) { $0 + ($1.score ?? 0) * $1.weight }
        return Int((total / measuredWeight).rounded())
    }

    /// The factor's share of the overall score, 0-1.
    func share(of factor: Factor) -> Double {
        guard factor.score != nil, measuredWeight > 0 else { return 0 }
        return factor.weight / measuredWeight
    }

    init(presentation: Presentation, analysis: PresentationAnalysis) {
        let speech = presentation.speechMetrics
        let visual = presentation.visualMetrics

        let wpm = speech?.overallWPM ?? 0
        let wordCount = Double(presentation.transcript.split(whereSeparator: \.isWhitespace).count)
        let fillersPerMinute: Double? = speech.flatMap {
            wpm > 0 && wordCount > 0 ? Double($0.fillerWordCount) / (wordCount / wpm) : nil
        }

        // Analysis stores these exact values when no face or body was found in any frame.
        let eyeContact = visual.flatMap {
            $0.eyeContactPercentage == 0 && $0.avgHeadYaw == 0 ? nil : $0.eyeContactPercentage
        }
        let posture = visual.flatMap {
            $0.postureScore == 0 || $0.postureScore == 0.5 ? nil : $0.postureScore
        }

        factors = [
            Factor(
                name: "Pace",
                measurement: wpm > 0 ? "\(Int(wpm.rounded())) words/min" : "Not measured",
                target: "Best at 130–160 words per minute",
                weight: 0.2,
                score: wpm > 0 ? Self.paceScore(wpm) : nil
            ),
            Factor(
                name: "Filler words",
                measurement: fillersPerMinute.map { String(format: "%.1f per min", $0) } ?? "Not measured",
                target: "Best at 1 or fewer per minute",
                weight: 0.2,
                score: fillersPerMinute.map { Self.clamp(10 - max($0 - 1, 0)) }
            ),
            Factor(
                name: "Eye contact",
                measurement: eyeContact.map { "\(Int($0.rounded()))% of the time" } ?? "No face detected",
                target: "Best at 80% or more, facing the camera",
                weight: 0.2,
                score: eyeContact.map { Self.clamp($0 / 8) }
            ),
            Factor(
                name: "Posture",
                measurement: posture.map { "\(Int(($0 * 100).rounded()))%" } ?? "Not detected",
                target: "Level shoulders with your head centered",
                weight: 0.1,
                score: posture.map { Self.clamp($0 * 10) }
            ),
            Factor(
                name: "AI impression",
                measurement: "\(analysis.overallScore) out of 10",
                target: "The AI's own rating of the whole presentation",
                weight: 0.3,
                score: Self.clamp(Double(analysis.overallScore))
            ),
        ]
    }

    /// Full marks from 130 to 160 WPM, losing one point for every 6 WPM outside that range.
    static func paceScore(_ wpm: Double) -> Double {
        let distance = max(130 - wpm, wpm - 160, 0)
        return clamp(10 - distance / 6)
    }

    private static func clamp(_ value: Double) -> Double {
        min(max(value, 0), 10)
    }
}

// MARK: - Score Breakdown View

struct ScoreBreakdownView: View {
    let breakdown: ScoreBreakdown

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Score breakdown")
                .font(.display(22))
                .foregroundStyle(Theme.ink)

            ForEach(breakdown.factors) { factor in
                row(factor)
            }

            Text("The overall score is the weighted average of these, rounded to the nearest whole number. Anything that couldn't be measured is left out.")
                .font(.hg(13))
                .foregroundStyle(Theme.inkMuted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.canvas.opacity(0.6), in: RoundedRectangle(cornerRadius: 20))
    }

    private func row(_ factor: ScoreBreakdown.Factor) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(factor.name)
                    .font(.hg(14, weight: .semibold))
                    .foregroundStyle(Theme.ink)
                Spacer()
                Text(factor.score.map { String(format: "%.1f", $0) } ?? "–")
                    .font(.hg(14, weight: .semibold).monospacedDigit())
                    .foregroundStyle(Theme.strong)
            }

            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(factor.measurement)
                    .foregroundStyle(Theme.inkSecondary)
                Spacer()
                Text(factor.score == nil
                    ? "Not counted"
                    : "\(Int((breakdown.share(of: factor) * 100).rounded()))% of score")
                    .foregroundStyle(Theme.inkMuted)
            }
            .font(.hg(13))

            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(Theme.ink.opacity(0.1))
                    Capsule()
                        .fill(Theme.strong)
                        .frame(width: geo.size.width * (factor.score ?? 0) / 10)
                }
            }
            .frame(height: 4)

            Text(factor.target)
                .font(.hg(13))
                .foregroundStyle(Theme.inkMuted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
    }
}
