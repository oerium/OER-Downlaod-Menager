#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
APP_NAME="OER Download Manager"
BUNDLE_ID="com.okanerdagi.oer-download-manager"
# Tek sürüm kaynağı: windows/package.json (project.yml ve CI aynı değeri doğrular)
VERSION="${VERSION:-$(python3 -c "import json;print(json.load(open('$ROOT/windows/package.json'))['version'])")}"
# Monotonic CFBundleVersion epoch (+100000) so reset to 1.0.0 (200000) never decrements below prior 1.5.3 (105003)
BUILD_NUM="${BUILD_NUM:-$(echo "$VERSION" | awk -F. '{printf "%d", (($1 * 100000) + ($2 * 1000) + $3 + 100000)}')}"
BUILD_DIR="$ROOT/build"
APP_BUNDLE="$BUILD_DIR/$APP_NAME.app"
ZIP_PATH="$BUILD_DIR/$APP_NAME $VERSION.zip"
DMG_PATH="$BUILD_DIR/$APP_NAME $VERSION.dmg"

echo "▶ $APP_NAME v$VERSION derleniyor..."
rm -rf "$APP_BUNDLE"
mkdir -p "$APP_BUNDLE/Contents/MacOS" \
         "$APP_BUNDLE/Contents/Resources" \
         "$APP_BUNDLE/Contents/Helpers"

# 1. İkon üretimi (saf Swift .icns + eklenti PNG ikonları — iconutil hatası olmadan)
echo "▶ Uygulama ikonları hazırlanıyor..."
mkdir -p "$BUILD_DIR"
if [ -f "$ROOT/scripts/make_oer_icns.swift" ]; then
  swift "$ROOT/scripts/make_oer_icns.swift" \
    "$APP_BUNDLE/Contents/Resources/AppIcon.icns" \
    "$ROOT/Extension/icons"
fi

# 2. Info.plist
cat > "$APP_BUNDLE/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>tr</string>
  <key>CFBundleLocalizations</key>
  <array>
    <string>tr</string>
    <string>en</string>
  </array>
  <key>CFBundleExecutable</key>
  <string>$APP_NAME</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>$BUNDLE_ID</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>$APP_NAME</string>
  <key>CFBundleDisplayName</key>
  <string>$APP_NAME</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>$VERSION</string>
  <key>CFBundleVersion</key>
  <string>$BUILD_NUM</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>LSUIElement</key>
  <true/>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsArbitraryLoads</key>
    <true/>
  </dict>
  <key>CFBundleURLTypes</key>
  <array>
    <dict>
      <key>CFBundleURLName</key>
      <string>BitTorrent magnet link</string>
      <key>CFBundleURLSchemes</key>
      <array>
        <string>magnet</string>
      </array>
      <key>CFBundleTypeRole</key>
      <string>Viewer</string>
    </dict>
  </array>
  <key>UTImportedTypeDeclarations</key>
  <array>
    <dict>
      <key>UTTypeIdentifier</key>
      <string>org.bittorrent.torrent</string>
      <key>UTTypeDescription</key>
      <string>BitTorrent Document</string>
      <key>UTTypeConformsTo</key>
      <array><string>public.data</string></array>
      <key>UTTypeTagSpecification</key>
      <dict>
        <key>public.filename-extension</key>
        <array><string>torrent</string></array>
        <key>public.mime-type</key>
        <array><string>application/x-bittorrent</string></array>
      </dict>
    </dict>
  </array>
  <key>CFBundleDocumentTypes</key>
  <array>
    <dict>
      <key>CFBundleTypeName</key>
      <string>BitTorrent Document</string>
      <key>CFBundleTypeRole</key>
      <string>Viewer</string>
      <key>LSHandlerRank</key>
      <string>Alternate</string>
      <key>LSItemContentTypes</key>
      <array><string>org.bittorrent.torrent</string></array>
    </dict>
  </array>
  <key>LSApplicationCategoryType</key>
  <string>public.app-category.utilities</string>
  <key>NSHumanReadableCopyright</key>
  <string>MIT License — Okan Erdağı</string>
</dict>
</plist>
EOF

# 3. Swift kaynak kodlarını Universal Binary (Apple Silicon + Intel) olarak derle
echo "▶ Swift çekirdek uygulaması (Universal arm64 + x86_64) derleniyor..."
SWIFT_FILES=()
while IFS= read -r -d '' f; do
  SWIFT_FILES+=("$f")
done < <(find "$ROOT/App/Sources/DownloadManager" -name "*.swift" -print0)

TMP_BIN="$BUILD_DIR/_bin_tmp"
rm -rf "$TMP_BIN"
mkdir -p "$TMP_BIN"

FRAMEWORKS=(
  -framework AppKit
  -framework SwiftUI
  -framework Network
  -framework WebKit
  -framework Combine
  -framework UniformTypeIdentifiers
  -framework UserNotifications
  -framework ServiceManagement
  -framework SafariServices
  -framework Foundation
)

swiftc -swift-version 5 -O -target arm64-apple-macos13.0 "${FRAMEWORKS[@]}" "${SWIFT_FILES[@]}" -o "$TMP_BIN/app-arm64" &
arm_pid=$!
swiftc -swift-version 5 -O -target x86_64-apple-macos13.0 "${FRAMEWORKS[@]}" "${SWIFT_FILES[@]}" -o "$TMP_BIN/app-x86_64"
wait "$arm_pid"
lipo -create -output "$APP_BUNDLE/Contents/MacOS/$APP_NAME" "$TMP_BIN/app-arm64" "$TMP_BIN/app-x86_64"

# 4. NativeHost derle (Universal)
if [ -f "$ROOT/NativeHost/main.swift" ]; then
  echo "▶ NativeHost (Universal) derleniyor..."
  swiftc -swift-version 5 -O -target arm64-apple-macos13.0 "$ROOT/NativeHost/main.swift" -o "$TMP_BIN/host-arm64"
  swiftc -swift-version 5 -O -target x86_64-apple-macos13.0 "$ROOT/NativeHost/main.swift" -o "$TMP_BIN/host-x86_64"
  lipo -create -output "$APP_BUNDLE/Contents/Helpers/oer-native-host" "$TMP_BIN/host-arm64" "$TMP_BIN/host-x86_64"
fi
rm -rf "$TMP_BIN"

# 5. Tarayıcı eklentisini paketle
echo "▶ Tarayıcı eklentisi (Instagram + YouTube Studio) paketleniyor..."
cp -R "$ROOT/Extension" "$APP_BUNDLE/Contents/Resources/ChromeExtension"

# 5b. #7: Firefox eklentisi de pakete girer (imzalı sürüm varsa o, yoksa geçici yüklenebilen imzasız sürüm)
if command -v zsh >/dev/null 2>&1 && [ -f "$ROOT/scripts/pack-firefox.sh" ]; then
  EXT_VERSION="$(python3 -c "import json;print(json.load(open('$ROOT/Extension/manifest.json'))['version'])")"
  if AMO_JWT_ISSUER="${AMO_JWT_ISSUER:-}" zsh "$ROOT/scripts/pack-firefox.sh" >/dev/null 2>&1; then
    if [ -f "$BUILD_DIR/oer-download-manager-firefox-$EXT_VERSION-signed.xpi" ]; then
      cp "$BUILD_DIR/oer-download-manager-firefox-$EXT_VERSION-signed.xpi" "$APP_BUNDLE/Contents/Resources/FirefoxExtension.xpi"
    elif [ -f "$BUILD_DIR/oer-download-manager-firefox-$EXT_VERSION.xpi" ]; then
      cp "$BUILD_DIR/oer-download-manager-firefox-$EXT_VERSION.xpi" "$APP_BUNDLE/Contents/Resources/FirefoxExtension-unsigned.xpi"
    fi
  else
    echo "⚠ Firefox eklentisi paketlenemedi (devam ediliyor)"
  fi
fi

# 6. Yerel Tools varsa göm
for tool in yt-dlp ffmpeg gallery-dl; do
  if [ -x "$ROOT/Tools/$tool" ]; then
    cp -f "$ROOT/Tools/$tool" "$APP_BUNDLE/Contents/Helpers/$tool"
    chmod +x "$APP_BUNDLE/Contents/Helpers/$tool"
  fi
done

if [ -x "$ROOT/Tools/yt-dlp-onedir/yt-dlp_macos" ]; then
  ditto "$ROOT/Tools/yt-dlp-onedir" "$APP_BUNDLE/Contents/Resources/yt-dlp-onedir"
fi

# 7. Kod imzalama ve doğrulama
echo "▶ Kod imzalama doğrulanıyor..."
codesign --force --deep --sign - "$APP_BUNDLE"
codesign --verify --deep --strict "$APP_BUNDLE"

# 8. Paylaşılabilir ZIP paketi
echo "▶ ZIP dağıtım paketi oluşturuluyor..."
rm -f "$ZIP_PATH"
ditto -c -k --sequesterRsrc --keepParent "$APP_BUNDLE" "$ZIP_PATH"

# 9. Paylaşılabilir DMG kurulum diski
echo "▶ DMG kurulum paketi oluşturuluyor..."
DMG_STAGE="$BUILD_DIR/dmg_stage"
rm -rf "$DMG_STAGE" "$DMG_PATH"
mkdir -p "$DMG_STAGE"
cp -R "$APP_BUNDLE" "$DMG_STAGE/"
ln -s /Applications "$DMG_STAGE/Applications"
if [ -d "$ROOT/docs/kurulum" ]; then
  mkdir -p "$DMG_STAGE/Kurulum Rehberi"
  cp -R "$ROOT/docs/kurulum/." "$DMG_STAGE/Kurulum Rehberi/"
fi
cat > "$DMG_STAGE/OkuBeni - Ilk Acilis.txt" <<'TXT'
OER Download Manager — Kurulum ve İlk Açılış
============================================

1. "OER Download Manager.app" uygulamasını "Applications" klasörüne sürükleyip bırakın.
2. Uygulamayı Applications klasöründen açın.
3. İlk açılışta macOS "geliştirici doğrulanamadı" uyarısı verirse:
   - Uygulama simgesine SAĞ TIKLAYIN -> "Aç" (Open) seçeneğine tıklayın -> açılan pencerede tekrar "Aç" deyin.
   - macOS Sequoia (15+) kullanıyorsanız: Sistem Ayarları -> Gizlilik ve Güvenlik -> en altta "Yine de Aç" butonuna tıklayın.
4. Uygulama açıldığında üst menü çubuğunda indirme simgesi görünür.
   Güncellemeler GitHub Releases (oerium/OER-Downlaod-Menager) üzerinden ücretsiz ve otomatik kontrol edilir.
TXT
DMG_OK=0
for attempt in 1 2 3; do
  if hdiutil create -fs HFS+ -volname "$APP_NAME" -srcfolder "$DMG_STAGE" -ov -format UDZO "$DMG_PATH" >/dev/null 2>&1; then
    DMG_OK=1
    break
  fi
  sleep 3
done
if [ "$DMG_OK" != "1" ]; then
  if [ "${CI:-}" = "true" ]; then
    echo "✗ CI ortamında DMG oluşturulamadı!" >&2
    rm -rf "$DMG_STAGE"
    exit 1
  fi
  echo "⚠ DMG oluşturma bu sandbox ortamında engellendi; normal Terminalde veya GitHub Actions'ta otomatik oluşur."
fi
rm -rf "$DMG_STAGE"

# 10. /Applications kurulumu (yazılabilirse ve CI değilse)
if [ "${SKIP_INSTALL:-0}" != "1" ] && [ -w "/Applications" ]; then
  rm -rf "/Applications/$APP_NAME.app"
  cp -R "$APP_BUNDLE" "/Applications/$APP_NAME.app"
  echo "✓ /Applications/$APP_NAME.app kuruldu!"
fi

echo ""
echo "✓ Derleme tamamlandı: $APP_BUNDLE"
if [ "$DMG_OK" = "1" ]; then
  echo "✓ DMG kurulum paketi: $DMG_PATH"
fi
echo "✓ ZIP yedek paketi:   $ZIP_PATH"
