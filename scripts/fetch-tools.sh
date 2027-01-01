#!/bin/zsh
# Downloads the yt-dlp and ffmpeg binaries that get bundled into the app (into Tools/).
# Sources:
#   yt-dlp : https://github.com/yt-dlp/yt-dlp/releases  (yt-dlp_macos, universal)
#   ffmpeg : https://ffmpeg.martin-riedl.de  (statik, arm64 + x86_64) -> universal lipo
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TOOLS="$ROOT/Tools"
mkdir -p "$TOOLS"
cd "$TOOLS"

if [[ ! -x yt-dlp-onedir/yt-dlp_macos ]]; then
  archive=$(mktemp)
  trap 'rm -f "$archive"' EXIT
  curl -fsSL --retry 3 -o "$archive" https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp_macos.zip
  echo "29148ce37b511c90c7df1972b0c42746b20eef22dfc307224a1364ca3b5e1991  $archive" | shasum -a 256 -c -
  unzip -qo "$archive" -d yt-dlp-onedir
  chmod +x yt-dlp-onedir/yt-dlp_macos
fi
lipo yt-dlp-onedir/yt-dlp_macos -verify_arch arm64 x86_64
./yt-dlp-onedir/yt-dlp_macos --version
if [[ "${1:-}" == --yt-dlp-only ]]; then exit 0; fi
FFMPEG_ARM64_URL="${FFMPEG_ARM64_URL:-https://ffmpeg.martin-riedl.de/redirect/latest/macos/arm64/release/ffmpeg.zip}"
FFMPEG_X86_URL="${FFMPEG_X86_URL:-https://ffmpeg.martin-riedl.de/redirect/latest/macos/amd64/release/ffmpeg.zip}"

if [[ ! -x ffmpeg ]]; then
  echo "→ downloading ffmpeg (arm64)…"
  curl -fL --retry 3 -o ffmpeg-arm64.zip "$FFMPEG_ARM64_URL"
  rm -rf _arm64 && mkdir _arm64 && unzip -q -o ffmpeg-arm64.zip -d _arm64
  echo "→ downloading ffmpeg (x86_64)…"
  if curl -fL --retry 3 -o ffmpeg-x86.zip "$FFMPEG_X86_URL"; then
    rm -rf _x86 && mkdir _x86 && unzip -q -o ffmpeg-x86.zip -d _x86
    lipo -create "$(find _arm64 -type f -name ffmpeg | head -1)" "$(find _x86 -type f -name ffmpeg | head -1)" -output ffmpeg
  else
    echo "   x86_64 ffmpeg unavailable, using arm64 only"
    cp "$(find _arm64 -type f -name ffmpeg | head -1)" ffmpeg
  fi
  chmod +x ffmpeg
  rm -rf _arm64 _x86 ffmpeg-arm64.zip ffmpeg-x86.zip
fi

xattr -cr ffmpeg 2>/dev/null || true
echo "✓ Tools ready:"
lipo -info ffmpeg
./ffmpeg -version | head -1
