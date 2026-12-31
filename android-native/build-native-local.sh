#!/usr/bin/env bash
# Optional deterministic toolchain path when Gradle cannot reach Maven from the build host.
# Provide verified JDK17, Kotlin 2.1.20, Android36 platform and build-tools36.0.0.
# Signing is intentionally external; never commit a signing key or password.
set -euo pipefail
: "${JAVA_HOME:?Set JDK 17 home}" "${KOTLIN_HOME:?Set Kotlin compiler 2.1.20 home}" "${ANDROID_HOME:?Set Android SDK home}"
export PATH="$JAVA_HOME/bin:$PATH"
cd "$(dirname "$0")"
OUT="${1:-$(pwd)/build/native-local}"
mkdir -p "$OUT/dex"
OUT="$(cd "$OUT" && pwd)"
ANDROID_JAR="$ANDROID_HOME/platforms/android-36/android.jar"
B="$ANDROID_HOME/build-tools/36.0.0"
"$KOTLIN_HOME/bin/kotlinc" app/src/main/java/com/manish/hierarchy/*.kt -classpath "$ANDROID_JAR" -jvm-target 17 -d "$OUT/app-classes.jar"
python3 - "$OUT" <<'PY'
from pathlib import Path
import sys
p=Path('app/src/main/AndroidManifest.xml').read_text()
p=p.replace('<manifest xmlns:android="http://schemas.android.com/apk/res/android">','<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.manish.hierarchy.nativeapp" android:versionCode="1" android:versionName="0.1.0">')
p=p.replace('<activity android:name=".MainActivity"','<activity android:name="com.manish.hierarchy.MainActivity"')
(Path(sys.argv[1])/'AndroidManifest.xml').write_text(p)
PY
"$B/aapt2" compile --dir app/src/main/res -o "$OUT/resources.zip"
"$B/aapt2" link --manifest "$OUT/AndroidManifest.xml" -I "$ANDROID_JAR" --min-sdk-version 26 --target-sdk-version 34 -o "$OUT/base.apk" "$OUT/resources.zip"
"$B/d8" --release --min-api 26 --lib "$ANDROID_JAR" --output "$OUT/dex" "$OUT/app-classes.jar" "$KOTLIN_HOME/lib/kotlin-stdlib.jar"
cp "$OUT/base.apk" "$OUT/unsigned.apk"
python3 - "$OUT" <<'PY'
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import sys
p=Path(sys.argv[1])
with ZipFile(p/'unsigned.apk','a',ZIP_DEFLATED) as z:
 for i in sorted((p/'dex').glob('classes*.dex')):z.write(i,i.name)
PY
"$B/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
echo "Aligned unsigned APK (not installable until signed): $OUT/aligned.apk"
