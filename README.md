# من سيربح الفروجة — بناء Android (Capacitor 8)

1. ارفع محتويات هذا المجلد كما هي إلى مستودع GitHub خاص (فرع main).
2. Actions ← Build Android ← Run workflow ← حمّل faroja-debug-apk وجرّبه على هاتفك.
3. نسخة الإصدار (APK + AAB موقّعة) تُبنى تلقائيًا عند إضافة أسرار المستودع:
   KEYSTORE_BASE64, KEYSTORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD
   (لإنشاء المفتاح مرة واحدة شغّل Create Keystore (one time) من Actions).

اسم الحزمة appId في capacitor.config.json (com.faroja.whowins) — لا يمكن تغييره بعد أول رفع على Google Play.
Google Play يتطلب targetSdk 36 للتطبيقات الجديدة، وهذا يعني Capacitor 8 + Node 22 + Java 21.

## الإشعارات (Firebase)
أسرار GitHub (Actions): GOOGLE_SERVICES_JSON = محتوى google-services.json كاملًا.
أسرار Supabase (Edge Functions): FCM_SERVICE_ACCOUNT و WEBHOOK_SECRET.
لا ترفع ملفات المفاتيح إلى المستودع أبدًا.
