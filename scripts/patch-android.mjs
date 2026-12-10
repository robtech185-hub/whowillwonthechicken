// يعدّل مشروع android المولَّد: اتجاه عمودي، رقم الإصدار، والتوقيع من متغيرات البيئة
import { readFileSync, writeFileSync } from "node:fs";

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

const gradlePath = "android/app/build.gradle";
let g = readFileSync(gradlePath, "utf8");

g = g.replace(/versionCode\s+\d+/, 'versionCode Integer.parseInt(System.getenv("VERSION_CODE") ?: "1")');
g = g.replace(/versionName\s+"[^"]*"/, 'versionName System.getenv("VERSION_NAME") ?: "1.0"');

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
writeFileSync(gradlePath, g);
if (!g.includes("signingConfigs.release") || !g.includes("VERSION_CODE")) {
  console.error("build.gradle patch failed — راجع قالب Capacitor");
  process.exit(1);
}
console.log("android project patched");
