# من سيربح الفروجة — بناء Android

1. ارفع محتويات هذا المجلد كما هي إلى مستودع GitHub خاص (فرع main).
2. من تبويب Actions شغّل Build Android (Run workflow).
3. بعد انتهائه حمّل faroja-debug-apk من Artifacts وثبّته على هاتفك.

نسخة الإصدار (APK + AAB موقّعة) تُبنى تلقائيًا فقط عند إضافة أسرار المستودع:
KEYSTORE_BASE64, KEYSTORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD

اسم الحزمة appId في capacitor.config.json — لا يمكن تغييره بعد أول رفع على Google Play.
