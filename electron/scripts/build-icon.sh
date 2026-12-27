#!/bin/sh
# Makes the app icon from the images in native/icon.
set -e
cd "$(dirname "$0")/.."
set_dir=native/build/icon.iconset
mkdir -p "$set_dir"
cp native/icon/icon_*.png "$set_dir/"
iconutil -c icns "$set_dir" -o native/build/icon.icns
