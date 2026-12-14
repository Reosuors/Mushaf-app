from pathlib import Path

root = Path(__file__).resolve().parents[1]
java_dir = root / "android/app/src/main/java/com/ahmad/mushaf"
res_dir = root / "android/app/src/main/res"
java_dir.mkdir(parents=True, exist_ok=True)

for source in (root / "android-widget/java/com/ahmad/mushaf").glob("*.java"):
    (java_dir / source.name).write_text(source.read_text())

# copy every widget resource (layouts for small / medium / large, drawables, provider info)
for kind in ["layout", "drawable", "xml"]:
    for source in sorted((root / "android-widget/res" / kind).glob("*.xml")):
        target = res_dir / kind / source.name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(source.read_text())

main = java_dir / "MainActivity.java"
text = main.read_text()
if "WidgetBridgePlugin" not in text:
    text = text.replace(
        "package com.ahmad.mushaf;\n",
        "package com.ahmad.mushaf;\n\nimport android.os.Bundle;\n",
        1,
    )
    text = text.replace(
        "import com.getcapacitor.BridgeActivity;",
        "import com.getcapacitor.BridgeActivity;\n\nimport com.ahmad.mushaf.WidgetBridgePlugin;\nimport com.ahmad.mushaf.PlayBillingPlugin;\nimport com.ahmad.mushaf.AudioServicePlugin;",
        1,
    )
    text = text.replace(
        "public class MainActivity extends BridgeActivity {",
        "public class MainActivity extends BridgeActivity {\n"
        "    @Override\n"
        "    public void onCreate(Bundle savedInstanceState) {\n"
        "        registerPlugin(WidgetBridgePlugin.class);\n"
        "        registerPlugin(PlayBillingPlugin.class);\n"
        "        registerPlugin(AudioServicePlugin.class);\n"
        "        super.onCreate(savedInstanceState);\n"
        "    }",
        1,
    )
if "registerPlugin(RecitePlugin.class);" not in text:
    marker = "        super.onCreate(savedInstanceState);"
    if marker not in text:
        raise RuntimeError("Couldn't register the recitation plugin in MainActivity")
    text = text.replace(marker, "        registerPlugin(RecitePlugin.class);\n" + marker, 1)
main.write_text(text)

manifest = root / "android/app/src/main/AndroidManifest.xml"
text = manifest.read_text()
# Insert every permission independently: any earlier build step may already have added
# some of them, and a block-level guard would silently drop the rest (that is how the
# FOREGROUND_SERVICE* permissions went missing from the release manifest).
PERMISSIONS = [
    "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.ACCESS_FINE_LOCATION",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.RECORD_AUDIO",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
]
start = text.find(">", text.find("<manifest ")) + 1
for perm in PERMISSIONS:
    if perm not in text:
        text = text[:start] + f'\n    <uses-permission android:name=\"{perm}\" />' + text[start:]
# Google Play Billing (donations in the Play install): declared explicitly as well as by the library.
if "com.android.vending.BILLING" not in text:
    start = text.find(">", text.find("<manifest ")) + 1
    text = text[:start] + "\n    <uses-permission android:name=\"com.android.vending.BILLING\" />\n" + text[start:]

receivers = """        <receiver
            android:name=\".MushafWidgetProvider\"
            android:exported=\"true\">
            <intent-filter>
                <action android:name=\"android.appwidget.action.APPWIDGET_UPDATE\" />
                <action android:name=\"com.ahmad.mushaf.WIDGET_DAILY_UPDATE\" />
            </intent-filter>
            <meta-data android:name=\"android.appwidget.provider\" android:resource=\"@xml/widget_ayah_info\" />
        </receiver>
        <receiver
            android:name=\".PrayerWidgetProvider\"
            android:exported=\"true\">
            <intent-filter>
                <action android:name=\"android.appwidget.action.APPWIDGET_UPDATE\" />
                <action android:name=\"com.ahmad.mushaf.PRAYER_WIDGET_DAILY_UPDATE\" />
            </intent-filter>
            <meta-data android:name=\"android.appwidget.provider\" android:resource=\"@xml/widget_prayer_info\" />
        </receiver>
"""
if "android:name=\".PrayerWidgetProvider\"" not in text:
    text = text.replace("</application>", receivers + "    </application>", 1)
service = """        <service
            android:name=\".PlaybackService\"
            android:exported=\"false\"
            android:foregroundServiceType=\"mediaPlayback\"
            android:stopWithTask=\"true\" />
"""
if "android:name=\".PlaybackService\"" not in text:
    text = text.replace("</application>", service + "    </application>", 1)
# Android 11+ package visibility for SpeechRecognizer.isRecognitionAvailable.
if 'android.speech.RecognitionService' not in text:
    query = '        <intent><action android:name="android.speech.RecognitionService" /></intent>\n'
    if '</queries>' in text:
        text = text.replace('</queries>', query + '    </queries>', 1)
    else:
        text = text[:start] + '\n    <queries>\n' + query + '    </queries>\n' + text[start:]
manifest.write_text(text)

# Google Play Billing Library (Play requires version 8 or later; 9.x is current).
app_gradle = root / "android/app/build.gradle"
g = app_gradle.read_text()
if "com.android.billingclient:billing" not in g:
    g += """

// MUSHAF_PLAY_BILLING: one-time consumable "support_*" donations in the Google Play install
dependencies {
    implementation "com.android.billingclient:billing:9.1.0"
}
"""
    app_gradle.write_text(g)
print("widgets + Play Billing prepared")
