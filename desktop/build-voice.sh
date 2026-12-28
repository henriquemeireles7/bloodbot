#!/bin/sh
# Builds the optional macOS voice helper (read-aloud + dictation) next to this script.
# Other systems skip it: the desktop shell runs without voice and reports "voice unavailable".
set -eu
cd "$(dirname "$0")"
if [ "$(uname -s)" != "Darwin" ]; then
    echo "build-voice: skipped (macOS only; voice stays disabled on $(uname -s))"
    exit 0
fi
swiftc -O ReadAloud.swift -o bloodbot-voice -framework AVFoundation -framework Speech \
    -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker VoiceInfo.plist
echo "build-voice: built $(pwd)/bloodbot-voice (set BLOODBOT_VOICE_HELPER to this path)"
