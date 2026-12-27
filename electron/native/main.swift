//
//  versed-helper
//
//  Runs the app's Apple-only work (speech, Vision, on-device AI, audio) for the Electron app.
//  Prints one JSON object per line: {"type": ..., "value": ...}.
//  "preview" lines hold unfinished results, to show while the rest is worked out.
//
//  Usage: versed-helper process <video>
//         versed-helper waveform <video> <bar count>
//         versed-helper convert <video> <output.mp4>
//

import AVFoundation
import Foundation

struct Event<Value: Encodable>: Encodable {
    let type: String
    let value: Value
}

struct Transcription: Encodable {
    let transcript: String
    let segments: [TranscriptSegment]
}

func emit<Value: Encodable>(_ type: String, _ value: Value) {
    guard var line = try? JSONEncoder().encode(Event(type: type, value: value)) else { return }
    line.append(0x0A)
    FileHandle.standardOutput.write(line)
}

struct Preview: Encodable {
    var transcript: String?
    var segments: [TranscriptSegment]?
    var speechMetrics: SpeechMetrics?
    var visualMetrics: VisualMetrics?
    var analysis: PresentationAnalysis?
}

var lastPreview = ContinuousClock.now - .seconds(1)

/// Limited to 10 a second. Skipping some is fine, since each one replaces the last.
func emitPreview(_ preview: Preview) {
    guard .now - lastPreview >= .milliseconds(100) else { return }
    lastPreview = .now
    emit("preview", preview)
}

func fail(_ message: String) -> Never {
    emit("error", message)
    exit(1)
}

/// Transcribes and analyzes one video, reporting each step as it goes.
func process(_ url: URL) async {
    let service = AnalysisService.shared
    let transcript: String
    let segments: [TranscriptSegment]
    let words: [TranscribedWord]
    do {
        (transcript, segments, words) = try await service.transcribe(videoURL: url) {
            emitPreview(Preview(transcript: $0, segments: $1, speechMetrics: $2))
        }
    } catch {
        fail("Transcription failed: \(error.localizedDescription)")
    }
    guard !transcript.isEmpty else { fail("No speech detected in this video.") }
    emit("transcription", Transcription(transcript: transcript, segments: segments))
    let speech = await service.computeSpeechMetrics(wordSegments: words, segments: segments)
    emit("speechMetrics", speech)

    if let title = try? await service.generateTitle(from: transcript) {
        emit("title", title)
    }
    emit("status", "analyzing")

    // Visual analysis is optional: the feedback still works without it.
    let visual = try? await service.analyzeVideo(url: url, segments: segments) {
        emitPreview(Preview(visualMetrics: $0))
    }
    if let visual { emit("visualMetrics", visual) }

    do {
        let analysis = try await service.analyze(segments: segments, speechMetrics: speech, visualMetrics: visual) {
            emitPreview(Preview(analysis: $0))
        }
        emit("analysis", analysis)
    } catch {
        fail("Analysis failed: \(error.localizedDescription)")
    }
}

func convert(_ url: URL, to output: URL) async {
    guard let export = AVAssetExportSession(
        asset: AVURLAsset(url: url),
        presetName: AVAssetExportPreset1920x1080
    ) else { fail("This video can't be converted for playback.") }
    do {
        try await export.export(to: output, as: .mp4)
        emit("converted", output.path)
    } catch {
        fail(error.localizedDescription)
    }
}

// Stop when the app that started this ends, even if it crashed or was force-quit.
if ProcessInfo.processInfo.environment["VERSED_STOP_WITH_PARENT"] != nil {
    Thread.detachNewThread {
        while !FileHandle.standardInput.availableData.isEmpty {}
        exit(0)
    }
}

let arguments = CommandLine.arguments
guard arguments.count >= 3 else { fail("Usage: versed-helper process|waveform|convert <video> [...]") }
let video = URL(fileURLWithPath: arguments[2])

switch arguments[1] {
case "process":
    await process(video)
case "waveform" where arguments.count == 4:
    emit("waveform", await Waveform.load(from: video, count: max(Int(arguments[3]) ?? 110, 1)))
case "convert" where arguments.count == 4:
    await convert(video, to: URL(fileURLWithPath: arguments[3]))
default:
    fail("Unknown command.")
}
