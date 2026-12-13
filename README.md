# Adem Fitt Auto X — تطبيق بطاقة الوفاء

- `www/index.html` : بطاقة الزبون (أختام + QR)
- `www/staff.html` : لوحة العامل (مسح QR، إضافة ختم، التخفيض، الإعدادات). داخل التطبيق: اضغط على الشعار 5 مرات.
- `android/` : تطبيق أندرويد (Capacitor) مع تنبيه القرب من المحل (Geofence).

كل دفع (push) إلى `main` يبني ملف APK جديد وينشره في Releases باسم `AdemFittAutoX.apk`، ويحدّث نسخة الويب على GitHub Pages.

قاعدة البيانات: Firebase project `adem-fitt-auto-x`.
