#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${LED_KEYSTORE:?Absolute path to your production Android keystore}"
: "${LED_KEY_ALIAS:?Set LED_KEY_ALIAS}" "${LED_STORE_PASSWORD:?Set LED_STORE_PASSWORD}" "${LED_KEY_PASSWORD:?Set LED_KEY_PASSWORD}"
mkdir -p android/dist server/dist
(cd web && npm ci --ignore-scripts && npm run bundle)
(cd server
 go test -buildvcs=false -mod=vendor ./...
 CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -buildvcs=false -trimpath -mod=vendor -ldflags="-s -w" -o dist/led-server-linux-amd64 .
 CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -buildvcs=false -trimpath -mod=vendor -ldflags="-s -w" -o dist/led-server-windows-amd64.exe .)
(cd android && ./gradlew :app:testDebugUnitTest :app:assembleRelease)
cp android/app/build/outputs/apk/release/app-release.apk android/dist/LED-Player-release.apk
sha256sum android/dist/LED-Player-*.apk server/dist/led-server-linux-amd64 server/dist/led-server-windows-amd64.exe > SHA256SUMS.txt
