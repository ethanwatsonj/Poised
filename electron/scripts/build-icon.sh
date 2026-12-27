#!/bin/sh
# Makes the app icon from the Swift app's icon images.
set -e
cd "$(dirname "$0")/.."
set_dir=native/build/icon.iconset
mkdir -p "$set_dir"
cp ../versed/Assets.xcassets/AppIcon.appiconset/icon_*.png "$set_dir/"
iconutil -c icns "$set_dir" -o native/build/icon.icns
