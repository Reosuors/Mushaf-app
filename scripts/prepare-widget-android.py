import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
java_dir = root / "android/app/src/main/java/com/ahmad/mushaf"
res_dir = root / "android/app/src/main/res"
java_dir.mkdir(parents=True, exist_ok=True)

for source in (root / "android-widget/java/com/ahmad/mushaf").glob("*.java"):
    (java_dir / source.name).write_text(source.read_text())

# copy every widget resource (layouts for small / medium / large, drawables, provider info)
# bitmap widget art (rendered from android-widget/preview/assets.html) ships as-is, no density scaling
nodpi_src = root / "android-widget/res/drawable-nodpi"
if nodpi_src.is_dir():
    nodpi_dst = res_dir / "drawable-nodpi"
    nodpi_dst.mkdir(parents=True, exist_ok=True)
    for png in sorted(nodpi_src.glob("*.png")):
        (nodpi_dst / png.name).write_bytes(png.read_bytes())

for kind in ["layout", "drawable", "xml"]:
    for source in sorted((root / "android-widget/res" / kind).glob("*.xml")):
        target = res_dir / kind / source.name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(source.read_text())

main = java_dir / "MainActivity.java"
if not main.exists():
    # the trial build keeps its activity one package down
    main = java_dir / "trial/MainActivity.java"
text = main.read_text()
if "WidgetBridgePlugin" not in text:
    text = text.replace(
        "package com.ahmad.mushaf;\n",
        "package com.ahmad.mushaf;\n\nimport android.os.Bundle;\n",
        1,
    )
    text = text.replace(
        "import com.getcapacitor.BridgeActivity;",
        "import com.getcapacitor.BridgeActivity;\n\nimport com.ahmad.mushaf.WidgetBridgePlugin;\nimport com.ahmad.mushaf.PlayBillingPlugin;\nimport com.ahmad.mushaf.AudioServicePlugin;\nimport com.ahmad.mushaf.SpeechPlugin;",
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
if "registerPlugin(SpeechPlugin.class);" not in text:
    marker = "        super.onCreate(savedInstanceState);"
    if marker not in text:
        raise RuntimeError("Couldn't register the speech plugin in MainActivity")
    text = text.replace(marker, "        registerPlugin(SpeechPlugin.class);\n" + marker, 1)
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

# Widget receivers and the playback service. These are ALWAYS written as fully-qualified
# class names: the app namespace is com.ahmad.mushaf while the classes live in
# com.ahmad.mushaf, so a leading dot resolved to a class that does not exist and Android
# could never deliver APPWIDGET_UPDATE to the widget (the widget stayed on its static card).
# The block is removed and re-inserted so repeated runs cannot stack duplicates.
WIDGET_BLOCK = """        <receiver
            android:name="com.ahmad.mushaf.MushafWidgetProvider"
            android:exported="true">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="com.ahmad.mushaf.WIDGET_DAILY_UPDATE" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/widget_ayah_info" />
        </receiver>
        <receiver
            android:name="com.ahmad.mushaf.PrayerWidgetProvider"
            android:exported="true">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="com.ahmad.mushaf.PRAYER_WIDGET_DAILY_UPDATE" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/widget_prayer_info" />
        </receiver>
        <service
            android:name="com.ahmad.mushaf.PlaybackService"
            android:exported="false"
            android:foregroundServiceType="mediaPlayback"
            android:stopWithTask="true" />
"""
MANAGED = [
    re.compile(r"\s*<receiver[^>]*?(?:MushafWidgetProvider|PrayerWidgetProvider)[^>]*>.*?</receiver>", re.S),
    re.compile(r"\s*<service[^>]*?PlaybackService[^>]*?/>", re.S),
]
for pat in MANAGED:
    text = pat.sub("", text)
text = text.replace("</application>", WIDGET_BLOCK + "    </application>", 1)
manifest.write_text(text)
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
