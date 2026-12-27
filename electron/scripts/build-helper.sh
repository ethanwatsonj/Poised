#!/bin/sh
# Builds the Swift helper from the same analysis code the Swift app uses.
set -e
cd "$(dirname "$0")/.."
app=../versed
mkdir -p native/build
swiftc -O -swift-version 5 -default-isolation MainActor \
  -enable-upcoming-feature NonisolatedNonsendingByDefault \
  -enable-upcoming-feature MemberImportVisibility \
  -target arm64-apple-macos26.4 -suppress-warnings \
  native/main.swift "$app/AnalysisService.swift" "$app/Presentation.swift" \
  "$app/PrimaryColor.swift" "$app/Waveform.swift" \
  -o native/build/versed-helper
