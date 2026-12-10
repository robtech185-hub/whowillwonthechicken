// يعدّل مشروع android المولَّد: اتجاه عمودي، رقم الإصدار، والتوقيع من متغيرات البيئة
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync } from "node:fs";

const manifestPath = "android/app/src/main/AndroidManifest.xml";
let m = readFileSync(manifestPath, "utf8");
if (!/android:screenOrientation=/.test(m)) {
  m = m.replace(/<activity\b/, '<activity\n            android:screenOrientation="portrait"');
}
if (!/android:allowBackup=/.test(m)) {
  m = m.replace(/<application\b/, '<application\n        android:allowBackup="true"');
}
writeFileSync(manifestPath, m);
if (!/screenOrientation="portrait"/.test(m)) { console.error("manifest patch failed"); process.exit(1); }


// ---- أيقونة الإشعارات (ديك أبيض شفاف) ولون التمييز ----
const resDir = "android/app/src/main/res";
for (const d of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
  const from = `assets/notification/drawable-${d}/ic_stat_notify.png`;
  if (!existsSync(from)) { console.error("missing " + from); process.exit(1); }
  mkdirSync(`${resDir}/drawable-${d}`, { recursive: true });
  copyFileSync(from, `${resDir}/drawable-${d}/ic_stat_notify.png`);
}
mkdirSync(`${resDir}/values`, { recursive: true });
writeFileSync(`${resDir}/values/notification_colors.xml`,
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="notification_accent">#E04A3A</color>\n</resources>\n');

let m2 = readFileSync(manifestPath, "utf8");
if (!m2.includes("default_notification_icon")) {
  m2 = m2.replace("</application>",
    '    <meta-data android:name="com.google.firebase.messaging.default_notification_icon" android:resource="@drawable/ic_stat_notify" />\n' +
    '        <meta-data android:name="com.google.firebase.messaging.default_notification_color" android:resource="@color/notification_accent" />\n' +
    '    </application>');
  writeFileSync(manifestPath, m2);
}
if (!m2.includes("default_notification_icon")) { console.error("notification meta-data patch failed"); process.exit(1); }

if (!m2.includes("POST_NOTIFICATIONS")) {
  m2 = m2.replace("</manifest>", '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n</manifest>');
  writeFileSync(manifestPath, m2);
}
if (!m2.includes("POST_NOTIFICATIONS")) { console.error("POST_NOTIFICATIONS patch failed"); process.exit(1); }

// ---- Android 15+/targetSdk 36: العرض حافة-لحافة إجباري، فنضيف حشوة أشرطة النظام للمحتوى ----
const appId = JSON.parse(readFileSync("capacitor.config.json", "utf8")).appId;
const actPath = `android/app/src/main/java/${appId.replace(/\./g, "/")}/MainActivity.java`;
if (!existsSync(actPath)) { console.error("MainActivity.java not found: " + actPath); process.exit(1); }
writeFileSync(actPath, `package ${appId};

import android.graphics.Color;
import android.os.Bundle;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#FFF1C1"));
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightStatusBars(true);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightNavigationBars(true);
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(android.R.id.content), (v, insets) -> {
            Insets bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars()
                | WindowInsetsCompat.Type.displayCutout()
                | WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
    }
}
`);

const gradlePath = "android/app/build.gradle";
let g = readFileSync(gradlePath, "utf8");

g = g.replace(/versionCode\s*=?\s*\d+/, 'versionCode = Integer.parseInt(System.getenv("VERSION_CODE") ?: "1")');
g = g.replace(/versionName\s*=?\s*"[^"]*"/, 'versionName = System.getenv("VERSION_NAME") ?: "1.0"');

if (!g.includes("signingConfigs.release")) {
  const signing = `
    signingConfigs {
        release {
            if (System.getenv("KEYSTORE_PATH")) {
                storeFile file(System.getenv("KEYSTORE_PATH"))
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            if (System.getenv("KEYSTORE_PATH")) {
                signingConfig signingConfigs.release
            }`;
  g = g.replace(/buildTypes\s*\{\s*release\s*\{/, signing);
}
if (!g.includes("google-services")) {
  g += `
try {
    def servicesJSON = file('google-services.json')
    if (servicesJSON.text) {
        apply plugin: 'com.google.gms.google-services'
    }
} catch(Exception e) {
    logger.info("google-services.json not found, google-services plugin not applied")
}
`;
}
const rootPath = "android/build.gradle";
let rg = readFileSync(rootPath, "utf8");
if (!rg.includes("com.google.gms:google-services")) {
  rg = rg.replace(/(buildscript\s*\{[\s\S]*?dependencies\s*\{)/, "$1\n        classpath 'com.google.gms:google-services:4.4.2'");
  writeFileSync(rootPath, rg);
}
if (!rg.includes("com.google.gms:google-services")) { console.error("root build.gradle google-services patch failed"); process.exit(1); }
writeFileSync(gradlePath, g);
if (!g.includes("signingConfigs.release") || !g.includes("VERSION_CODE")) {
  console.error("build.gradle patch failed — راجع قالب Capacitor");
  process.exit(1);
}
console.log("android project patched");
