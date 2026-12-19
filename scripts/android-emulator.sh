#!/usr/bin/env bash
# The Android tablet emulator of the native suite (V2-M18 S4, TST-019): `scripts/android-emulator.sh start` creates the AVD and boots it
# without a window, `scripts/android-emulator.sh stop` shuts it down. Needs the Android SDK on PATH (sdkmanager, avdmanager, emulator, adb) and KVM.
# The device is an ~11 inch tablet: the Pixel Tablet profile (10.95 inch, 2560 x 1600, 276 dpi), API 34, x86_64.
set -euo pipefail

AVD_NAME=native-tablet
IMAGE='system-images;android-34;google_apis;x86_64'
DEVICE_PROFILE=pixel_tablet
RAM_MB=4096
CORES=4
BOOT_TIMEOUT_S=600

# setup-android puts only cmdline-tools and platform-tools on PATH; the emulator binary is in $ANDROID_HOME/emulator.
export PATH="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}/emulator:$PATH"

case "${1:-}" in
  start)
    # Not `yes | sdkmanager`: sdkmanager stops reading, yes dies of SIGPIPE (141) and pipefail fails the step.
    sdkmanager --licenses > /dev/null < <(yes)
    sdkmanager "emulator" "$IMAGE" > /dev/null
    echo no | avdmanager create avd --force --name "$AVD_NAME" --package "$IMAGE" --device "$DEVICE_PROFILE"
    config="$HOME/.android/avd/$AVD_NAME.avd/config.ini"
    sed -i '/^hw.ramSize=/d; /^hw.cpu.ncore=/d' "$config"
    printf 'hw.ramSize=%s\nhw.cpu.ncore=%s\n' "$RAM_MB" "$CORES" >> "$config"
    nohup emulator -avd "$AVD_NAME" -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -accel on > emulator.log 2>&1 &
    emulator_pid=$!
    sleep 5
    if ! kill -0 "$emulator_pid" 2> /dev/null; then
      echo "emulator did not start:" >&2
      cat emulator.log >&2
      exit 1
    fi
    timeout "$BOOT_TIMEOUT_S" adb wait-for-device
    for _ in $(seq "$BOOT_TIMEOUT_S"); do
      if [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ]; then
        adb shell input keyevent 82 # unlock the screen
        echo "emulator $AVD_NAME is up"
        exit 0
      fi
      sleep 1
    done
    echo "emulator $AVD_NAME did not boot in ${BOOT_TIMEOUT_S}s" >&2
    tail -n 40 emulator.log >&2
    exit 1
    ;;
  log)
    # What the device logged about crashes and the app, for a failed run (the Playwright error alone only says that the page closed).
    adb logcat -d -t 3000 | grep -iE 'AndroidRuntime|FATAL|SIGSEGV|lowmemorykiller|Process .* has died|am_crash|am_proc_died|chromium|codexmusicae' | tail -n 200 || true
    ;;
  stop)
    adb emu kill || true
    ;;
  *)
    echo "usage: $0 start|log|stop" >&2
    exit 2
    ;;
esac
