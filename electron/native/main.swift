//
//  versed-helper
//
//  Runs the app's Apple-only work (speech, Vision, on-device AI, audio) for the Electron app.
//  Prints one JSON object per line: {"type": ..., "value": ...}.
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

func fail(_ message: String) -> Never {
    emit("error", message)
    exit(1)
}

/// The same steps, order and messages as the Swift app's processPresentation.
func process(_ url: URL) async {
    let service = AnalysisService.shared
    let transcript: String
    let segments: [TranscriptSegment]
    let words: [TranscribedWord]
    do {
        (transcript, segments, words) = try await service.transcribe(videoURL: url)
    } catch {
        fail("Transcription failed: \(error.localizedDescription)")
    }
    guard !transcript.isEmpty else { fail("No speech detected in this video.") }
    emit("transcription", Transcription(transcript: transcript, segments: segments))

    if let title = try? await service.generateTitle(from: transcript) {
        emit("title", title)
    }
    emit("status", "analyzing")

    let speech = await service.computeSpeechMetrics(wordSegments: words, segments: segments)
    emit("speechMetrics", speech)

    // Visual analysis is optional: the feedback still works without it.
    let visual = try? await service.analyzeVideo(url: url, segments: segments)
    if let visual { emit("visualMetrics", visual) }

    do {
        emit("analysis", try await service.analyze(segments: segments, speechMetrics: speech, visualMetrics: visual))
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
