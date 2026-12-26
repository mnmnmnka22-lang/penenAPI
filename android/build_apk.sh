#!/usr/bin/env bash
# Сборка APK без Gradle. Нужны: JDK 17+, aapt, zipalign, apksigner, dalvik-exchange (dx), android.jar (API 23).
# Ubuntu/Debian:  sudo apt install default-jdk-headless aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
# Пароль к ключу подписи берётся ТОЛЬКО из переменной окружения и в репозиторий не попадает:
#   KEYSTORE_PASS='придумай-пароль' ./build_apk.sh
set -euo pipefail
cd "$(dirname "$0")"
AJ="${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}"
KS="${KEYSTORE:-$HOME/.penenapi/release.jks}"
: "${KEYSTORE_PASS:?Задай KEYSTORE_PASS (пароль к ключу подписи) переменной окружения}"
rm -rf build assets && mkdir -p build/classes assets
cp -r ../web/* assets/
if [ ! -f "$KS" ]; then
  mkdir -p "$(dirname "$KS")"
  keytool -genkeypair -keystore "$KS" -storepass "$KEYSTORE_PASS" -keypass "$KEYSTORE_PASS" -alias app -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=penenAPI"
  echo "Создан ключ подписи: $KS — сохрани его: им нужно подписывать все будущие версии."
fi
javac -nowarn -source 8 -target 8 -bootclasspath "$AJ" -d build/classes src/com/screenshotai/app/*.java
dalvik-exchange --dex --output=build/classes.dex build/classes
aapt package -f -M AndroidManifest.xml -S res -A assets -I "$AJ" -F build/unsigned.apk
( cd build && aapt add unsigned.apk classes.dex >/dev/null && zipalign -f 4 unsigned.apk aligned.apk )
apksigner sign --ks "$KS" --ks-pass env:KEYSTORE_PASS --key-pass env:KEYSTORE_PASS --out build/penenAPI.apk build/aligned.apk
apksigner verify build/penenAPI.apk && echo "Готово: android/build/penenAPI.apk"
