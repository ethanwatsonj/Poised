#!/bin/sh
# Builds the Swift helper that transcribes and analyzes videos.
set -e
cd "$(dirname "$0")/.."
mkdir -p native/build
swiftc -O -swift-version 5 -default-isolation MainActor \
  -enable-upcoming-feature NonisolatedNonsendingByDefault \
  -enable-upcoming-feature MemberImportVisibility \
  -target arm64-apple-macos26.4 -suppress-warnings \
  native/main.swift native/AnalysisService.swift native/Presentation.swift \
  native/PrimaryColor.swift native/Waveform.swift \
  -o native/build/versed-helper
