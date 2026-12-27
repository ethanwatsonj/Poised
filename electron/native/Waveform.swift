//
//  Waveform.swift
//  versed
//

import AVFoundation

enum Waveform {
    /// Loudness of the file's audio over time, as `count` values from 0 to 1. Empty if there is no audio.
    @concurrent
    nonisolated static func load(from url: URL, count: Int) async -> [Float] {
        let asset = AVURLAsset(url: url)
        guard let track = try? await asset.loadTracks(withMediaType: .audio).first,
              let duration = try? await asset.load(.duration).seconds, duration > 0,
              let reader = try? AVAssetReader(asset: asset) else { return [] }

        let sampleRate = 8000.0
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
            AVFormatIDKey: kAudioFormatLinearPCM,
            AVSampleRateKey: sampleRate,
            AVNumberOfChannelsKey: 1,
            AVLinearPCMBitDepthKey: 16,
            AVLinearPCMIsFloatKey: false,
            AVLinearPCMIsBigEndianKey: false,
            AVLinearPCMIsNonInterleaved: false,
        ])
        guard reader.canAdd(output) else { return [] }
        reader.add(output)
        guard reader.startReading() else { return [] }

        var sums = [Double](repeating: 0, count: count)
        var counts = [Int](repeating: 0, count: count)

        while let buffer = output.copyNextSampleBuffer() {
            if Task.isCancelled {
                reader.cancelReading()
                return []
            }
            guard let data = try? buffer.dataBuffer?.dataBytes() else { continue }
            let start = buffer.presentationTimeStamp.seconds
            data.withUnsafeBytes { raw in
                let samples = raw.bindMemory(to: Int16.self)
                for (offset, sample) in samples.enumerated() {
                    let time = start + Double(offset) / sampleRate
                    let index = min(max(Int(time / duration * Double(count)), 0), count - 1)
                    let value = Double(sample) / 32768
                    sums[index] += value * value
                    counts[index] += 1
                }
            }
        }

        let levels = zip(sums, counts).map { $1 > 0 ? ($0 / Double($1)).squareRoot() : 0 }
        guard let peak = levels.max(), peak > 0 else { return [] }
        return levels.map { Float($0 / peak) }
    }
}
