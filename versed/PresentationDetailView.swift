//
//  PresentationDetailView.swift
//  versed
//
//  Created by Ethan Watson on 4/24/26.
//

import SwiftUI
import AVKit

// MARK: - Main Detail View

struct PresentationDetailView: View {
    let presentation: Presentation
    @State private var player: AVPlayer?
    @State private var currentTime: TimeInterval = 0
    @State private var duration: TimeInterval = 1
    @State private var isPlaying = false
    @State private var timeObserver: Any?
    @State private var videoEnded = false
    @State private var contentWidth: CGFloat = 0
    @State private var waveform: [Float] = []

    var body: some View {
        ZStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    if presentation.status == .ready, let analysis = presentation.analysis {
                        overallFeedbackSection(analysis)
                    }

                    videoAndBreakdown
                }
                .frame(maxWidth: 1200)
                .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { contentWidth = $0 }
                .padding(.horizontal, 40)
                .padding(.vertical, 36)
                .frame(maxWidth: .infinity)
            }

            if presentation.status != .ready {
                statusOverlay
            }
        }
        .focusable()
        .focusEffectDisabled()
        .onKeyPress(.space) {
            handleSpacebar()
            return .handled
        }
        .task(id: presentation.videoFileName) {
            player?.pause()
            removeTimeObserver()
            player = nil
            currentTime = 0
            duration = 1
            isPlaying = false
            videoEnded = false
            loadPlayer()

            waveform = []
            if let url = presentation.videoURL {
                waveform = await Waveform.load(from: url, count: TimelineTrack.barCount)
            }
        }
        .onDisappear {
            player?.pause()
            removeTimeObserver()
        }
    }

    // MARK: - Video

    /// The breakdown sits to the right of the video, or below it when the window is narrow.
    private var videoAndBreakdown: some View {
        let layout = contentWidth >= 760
            ? AnyLayout(HStackLayout(alignment: .top, spacing: 20))
            : AnyLayout(VStackLayout(alignment: .leading, spacing: 20))

        return layout {
            VStack(alignment: .leading, spacing: 20) {
                videoPlayerSection

                if presentation.status == .ready, let analysis = presentation.analysis {
                    feedbackContent(analysis)
                }
            }

            if presentation.status == .ready, let analysis = presentation.analysis {
                ScoreBreakdownView(breakdown: ScoreBreakdown(presentation: presentation, analysis: analysis))
                    .frame(width: contentWidth >= 760 ? 280 : nil)
            }
        }
    }

    private var videoPlayerSection: some View {
        Color.clear
            .aspectRatio(16 / 9, contentMode: .fit)
            .frame(maxWidth: .infinity)
            .background {
                RoundedRectangle(cornerRadius: 16)
                    .fill(Theme.ink.opacity(0.06))
            }
            .overlay {
                if let player {
                    GeometryReader { geo in
                        PlayerView(player: player)
                            .frame(width: geo.size.width, height: geo.size.height)
                            .onTapGesture { handleSpacebar() }
                            .overlay {
                                if videoEnded {
                                    VStack(spacing: 8) {
                                        Image(systemName: "arrow.counterclockwise.circle.fill")
                                            .font(.system(size: 56))
                                            .foregroundStyle(.white.opacity(0.7))
                                        Text("Press Space to replay")
                                            .font(.hg(14))
                                            .foregroundStyle(.white.opacity(0.4))
                                    }
                                    .allowsHitTesting(false)
                                } else if !isPlaying, presentation.status == .ready {
                                    Image(systemName: "play.circle.fill")
                                        .font(.system(size: 56))
                                        .foregroundStyle(.white.opacity(0.7))
                                        .allowsHitTesting(false)
                                }
                            }
                    }
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private func overallFeedbackSection(_ analysis: PresentationAnalysis) -> some View {
        let breakdown = ScoreBreakdown(presentation: presentation, analysis: analysis)

        return VStack(alignment: .leading, spacing: 8) {
            Text(presentation.title)
                .font(.display(30))
                .foregroundStyle(Theme.ink)

            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text("\(breakdown.overallScore)")
                    .font(.display(52))
                    .foregroundStyle(Theme.ink)
                Text("/10")
                    .font(.display(24))
                    .foregroundStyle(Theme.inkMuted)
            }

            Text(analysis.summary)
                .hgBodyStyle()
                .foregroundStyle(Theme.inkSecondary)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: - Feedback & Controls

    private func feedbackContent(_ analysis: PresentationAnalysis) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            playControls(analysis)

            if let note = noteForCurrentTime(analysis) {
                tipRow(note)
                    .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
        .animation(.easeInOut(duration: 0.2), value: noteForCurrentTime(analysis)?.id)
    }

    private func playControls(_ analysis: PresentationAnalysis) -> some View {
        HStack(alignment: .center, spacing: 12) {
            Button(action: togglePlayback) {
                Image(systemName: isPlaying ? "pause.fill" : "play.fill")
                    .font(.callout)
                    .foregroundStyle(Theme.ink)
                    .frame(width: 36, height: 36)
                    .background(Theme.accent, in: Circle())
                    .contentShape(Circle())
            }
            .buttonStyle(.plain)
            .pointerStyle(.link)
            .accessibilityLabel(isPlaying ? "Pause" : "Play")

            Text(formatTime(currentTime))
                .font(.hg(14).monospacedDigit())
                .foregroundStyle(Theme.ink)
                .frame(width: 36, alignment: .trailing)

            TimelineTrack(
                currentTime: currentTime,
                duration: duration,
                notes: analysis.feedbackNotes,
                segments: presentation.segments,
                waveform: waveform,
                onSeek: { seekTo($0) }
            )

            Text(formatTime(duration))
                .font(.hg(14).monospacedDigit())
                .foregroundStyle(Theme.ink)
                .frame(width: 36, alignment: .leading)
        }
    }

    private func tipRow(_ note: FeedbackNote) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(note.title)
                    .hgLabelStyle()
                    .foregroundStyle(Theme.ink)

                Text(note.theme.label)
                    .hgLabelStyle()
                    .foregroundStyle(Theme.strong)
            }

            Text(note.detail)
                .hgBodyStyle()
                .foregroundStyle(Theme.inkSecondary)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 4)
        .padding(.bottom, 8)
        .id(note.id)
    }

    private func noteForCurrentTime(_ analysis: PresentationAnalysis) -> FeedbackNote? {
        guard let activeSegment = presentation.segments.first(where: {
            currentTime >= $0.startTime && currentTime < $0.endTime
        }) else { return nil }

        return analysis.feedbackNotes.first { $0.segmentIndex == activeSegment.index }
    }

    // MARK: - Player Management

    private func loadPlayer() {
        guard let url = presentation.videoURL else { return }
        let avPlayer = AVPlayer(url: url)
        player = avPlayer
        setupTimeObserver(for: avPlayer)

        NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime,
            object: avPlayer.currentItem,
            queue: .main
        ) { _ in
            videoEnded = true
            isPlaying = false
        }

        Task {
            guard let item = avPlayer.currentItem else { return }
            let dur = try? await item.asset.load(.duration)
            if let dur, dur.isValid && !dur.isIndefinite {
                await MainActor.run { duration = dur.seconds }
            }
        }
    }

    private func setupTimeObserver(for avPlayer: AVPlayer) {
        let interval = CMTime(seconds: 0.1, preferredTimescale: 600)
        timeObserver = avPlayer.addPeriodicTimeObserver(forInterval: interval, queue: .main) { time in
            currentTime = time.seconds
            isPlaying = avPlayer.timeControlStatus == .playing
        }
    }

    private func removeTimeObserver() {
        if let observer = timeObserver, let player {
            player.removeTimeObserver(observer)
            timeObserver = nil
        }
    }

    private func handleSpacebar() {
        guard let player else { return }
        if videoEnded {
            seekTo(0)
            videoEnded = false
            player.play()
            isPlaying = true
        } else {
            togglePlayback()
        }
    }

    private func togglePlayback() {
        guard let player else { return }
        if player.timeControlStatus == .playing { player.pause() } else { player.play() }
        isPlaying = player.timeControlStatus == .playing
    }

    private func seekTo(_ time: TimeInterval) {
        player?.seek(to: CMTime(seconds: time, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
        currentTime = time
    }

    private func formatTime(_ time: TimeInterval) -> String {
        guard time.isFinite else { return "0:00" }
        let minutes = Int(time) / 60
        let seconds = Int(time) % 60
        return String(format: "%d:%02d", minutes, seconds)
    }

    // MARK: - Status Overlay

    private var statusOverlay: some View {
        VStack(spacing: 16) {
            switch presentation.status {
            case .importing:
                ProgressView("Importing...").foregroundStyle(Theme.ink)
            case .transcribing:
                ProgressView("Transcribing speech...").foregroundStyle(Theme.ink)
                Text("This may take a moment depending on the video length.")
                    .font(.hg(14)).foregroundStyle(Theme.inkMuted)
            case .analyzing:
                ProgressView("AI is analyzing your presentation...").foregroundStyle(Theme.ink)
                Text("Generating feedback and suggestions.")
                    .font(.hg(14)).foregroundStyle(Theme.inkMuted)
            case .failed:
                Image(systemName: "exclamationmark.triangle.fill")
                    .font(.system(size: 32)).foregroundStyle(.red)
                Text("Analysis Failed").font(.hg(18, weight: .medium)).foregroundStyle(Theme.ink)
                Text(presentation.errorMessage ?? "There was an error processing this video.")
                    .font(.hg(14)).foregroundStyle(Theme.inkSecondary)
                    .multilineTextAlignment(.center).textSelection(.enabled).padding(.horizontal)
            case .ready:
                EmptyView()
            }
        }
        .frame(maxWidth: 800)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .padding(24)
        .background(Theme.panel.opacity(0.92))
    }
}

// MARK: - AVPlayer NSView Wrapper

struct PlayerView: NSViewRepresentable {
    let player: AVPlayer

    func makeNSView(context: Context) -> AVPlayerView {
        let view = AVPlayerView()
        view.controlsStyle = .none
        view.showsFullScreenToggleButton = false
        view.showsSharingServiceButton = false
        view.updatesNowPlayingInfoCenter = false
        view.player = player
        view.setContentHuggingPriority(.defaultLow, for: .horizontal)
        view.setContentHuggingPriority(.defaultLow, for: .vertical)
        view.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        view.setContentCompressionResistancePriority(.defaultLow, for: .vertical)
        return view
    }

    func updateNSView(_ nsView: AVPlayerView, context: Context) {
        nsView.player = player
    }
}

// MARK: - Timeline Track

struct TimelineTrack: View {
    let currentTime: TimeInterval
    let duration: TimeInterval
    let notes: [FeedbackNote]
    let segments: [TranscriptSegment]
    /// Loudness from 0 to 1 for each bar; empty until loaded.
    let waveform: [Float]
    let onSeek: (TimeInterval) -> Void

    private let segmentGap: CGFloat = 4
    private let trackHeight: CGFloat = 44
    static let barCount = 110

    private var progress: CGFloat {
        guard duration > 0 else { return 0 }
        return min(max(CGFloat(currentTime / duration), 0), 1)
    }

    var body: some View {
        GeometryReader { geo in
            let width = geo.size.width
            let layouts = chunkLayouts(in: width)

            ZStack(alignment: .leading) {
                trackRow(layouts: layouts, width: width)
                playhead(width: width)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { value in
                        let fraction = max(0, min(value.location.x / width, 1))
                        onSeek(Double(fraction) * duration)
                    }
            )
            .pointerStyle(.link)
        }
        .frame(height: trackHeight)
    }

    private func trackRow(layouts: [ChunkLayout], width: CGFloat) -> some View {
        ZStack(alignment: .leading) {
            ForEach(layouts) { layout in
                RoundedRectangle(cornerRadius: 10)
                    .fill(Theme.accent.opacity(isActive(layout.chunk) ? 1 : 0.6))
                    .frame(width: layout.width, height: trackHeight)
                    .help(layout.chunk.note.theme.label)
                    .offset(x: layout.startX)
                    .onTapGesture { onSeek(layout.chunk.startTime) }
            }

            waveformBars
        }
        .frame(width: width, height: trackHeight)
    }

    private var waveformBars: some View {
        HStack(spacing: 2) {
            ForEach(0..<Self.barCount, id: \.self) { index in
                let level = index < waveform.count ? CGFloat(waveform[index]) : 0
                let played = CGFloat(index) / CGFloat(Self.barCount) < progress

                Capsule()
                    .fill(played ? Theme.strong : Theme.ink.opacity(0.3))
                    .frame(maxWidth: .infinity)
                    .frame(height: max(4, level * (trackHeight - 10)))
            }
        }
        .allowsHitTesting(false)
    }

    private func playhead(width: CGFloat) -> some View {
        Rectangle()
            .fill(Theme.ink)
            .frame(width: 2, height: trackHeight)
            .offset(x: width * progress - 1)
            .allowsHitTesting(false)
    }

    private func chunkLayouts(in width: CGFloat) -> [ChunkLayout] {
        feedbackChunks
            .sorted { $0.startTime < $1.startTime }
            .map { chunk in
                let startX = timeToX(chunk.startTime, in: width)
                let endX = timeToX(chunk.endTime, in: width)
                let rawWidth = max(endX - startX, 0)
                let inset = rawWidth > segmentGap ? segmentGap : 0
                let layoutWidth = max(rawWidth - inset, 6)
                let layoutStart = startX + inset / 2

                return ChunkLayout(
                    chunk: chunk,
                    startX: layoutStart,
                    width: layoutWidth
                )
            }
    }

    private func isActive(_ chunk: FeedbackChunk) -> Bool {
        currentTime >= chunk.startTime && currentTime < chunk.endTime
    }

    private func timeToX(_ time: TimeInterval, in width: CGFloat) -> CGFloat {
        guard duration > 0 else { return 0 }
        return CGFloat(time / duration) * width
    }

    private var feedbackChunks: [FeedbackChunk] {
        let noteBySegment = Dictionary(
            notes.map { ($0.segmentIndex, $0) },
            uniquingKeysWith: { first, _ in first }
        )
        return noteBySegment.compactMap { segmentIndex, note in
            guard let segment = segments.first(where: { $0.index == segmentIndex }) else { return nil }
            return FeedbackChunk(
                segmentIndex: segmentIndex,
                startTime: segment.startTime,
                endTime: segment.endTime,
                note: note
            )
        }
    }
}

private struct ChunkLayout: Identifiable {
    let chunk: FeedbackChunk
    let startX: CGFloat
    let width: CGFloat

    var id: Int { chunk.segmentIndex }
}

private struct FeedbackChunk {
    let segmentIndex: Int
    let startTime: TimeInterval
    let endTime: TimeInterval
    let note: FeedbackNote
}
