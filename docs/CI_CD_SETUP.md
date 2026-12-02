# دليل البناء والتوزيع الآلي (CI/CD) — تطبيق قطفة

يشرح هذا الدليل كيف يُبنى تطبيق Flutter لمنصتي **Android** و**iOS** عبر GitHub Actions،
وكيف تُقرأ المخرجات وتُوزَّع، وما الأسرار المطلوبة للتوقيع.

> جميع الأسرار تُضاف من: **Settings → Secrets and variables → Actions**.
> لا يُخزَّن أي سر أو شهادة أو مفتاح خاص في المستودع.

---

## 1. نظرة عامة على سير العمل

| الملف                               | المنصة  | التشغيل                                          | المخرجات                                     |
| ----------------------------------- | ------- | ------------------------------------------------ | -------------------------------------------- |
| `.github/workflows/android-apk.yml` | Android | Push إلى `main` / فروع `yunis-work-maps*` + يدوي | APK (وAAB عند الطلب)                         |
| `.github/workflows/ios-build.yml`   | iOS     | Push إلى الفروع نفسها + يدوي                     | `Runner.app` غير موقّع، وIPA موقّع عند الطلب |
| `.github/workflows/semgrep.yml`     | أمني    | Push/PR إلى `main` + مجدول                       | SARIF                                        |
| `.github/workflows/osv-scanner.yml` | أمني    | Push/PR إلى `main` + مجدول                       | SARIF                                        |

كلا المسارين يستخدم `concurrency` بمفتاح يتضمن الفرع، مع `cancel-in-progress: true`
لإلغاء أي بناء سابق عند بدء بناء جديد لنفس الفرع.

### الخطوات المشتركة في كل مسار

1. `actions/checkout@v4`
2. `subosito/flutter-action@v2` (قناة `stable`، مع cache)
3. `flutter pub get`
4. `flutter analyze --no-fatal-infos` ← **يفشل البناء عند أي خطأ**
5. `flutter test` ← **يفشل البناء عند أي اختبار فاشل**

> لا يوجد `|| true` ولا تعطيل للتحليل أو الاختبارات: الجودة جزء من البناء.

---

## 2. بناء Android

### قبل البناء

الخطوة `Generate local.properties` تُنشئ `apps/mobile/android/local.properties` أثناء
تشغيل الـ Workflow. هذا ضروري لأن `android/settings.gradle.kts` يقرأ `flutter.sdk`
منه إجبارياً، والملف **غير ملتزم في Git** عمداً لأنه يحتوي مسارات خاصة بالجهاز.

### الأوامر

```bash
flutter build apk --release --build-number=<run_number> --dart-define="GEOAPIFY_API_KEY=<secret>"
flutter build appbundle --release ...   # عند تحديد build_aab
```

### المخرجات والأسماء

| النوع | المسار داخل الـ runner                                         | اسم الـ Artifact           |
| ----- | -------------------------------------------------------------- | -------------------------- |
| APK   | `apps/mobile/build/app/outputs/flutter-apk/app-release.apk`    | `qatfa-android-apk-b<run>` |
| AAB   | `apps/mobile/build/app/outputs/bundle/release/app-release.aab` | `qatfa-android-aab-b<run>` |

اسم الملف داخل الـ Artifact يتضمن المنصة والنوع ورقم البناء وSHA المختصر:
`qatfa-android-apk-release-b42-a1b2c3d.apk`.

### GitHub Releases

عند الدفع (push) إلى فرع مُفعّل، يُنشر الـ APK في Release باسم `v1.0.<run_number>`.
هذه الخطوة وحدها تملك صلاحية `contents: write`؛ بقية الـ Workflow يملك `contents: read` فقط.

### التوقيع

حالياً يُوقَّع Release بمفتاح **debug** (سلوك قالب Flutter الافتراضي في
`android/app/build.gradle.kts`). هذا يسمح بالتثبيت التجريبي لكنه **غير صالح للنشر**
على Google Play. لتفعيل التوقيع الحقيقي راجع القسم 9.

---

## 3. بناء iOS

يتطلب `runs-on: macos-latest` (متاح في GitHub Actions مجاناً للمستودعات العامة، ويُحتسب
من حدود الدقائق للمستودعات الخاصة).

### حدود المنصة المستخدمة فعلياً

| الإعداد                               | القيمة           | المصدر                              |
| ------------------------------------- | ---------------- | ----------------------------------- |
| Plattform في Podfile                  | `15.5`           | `maplibre_gl 0.28.1` يتطلب iOS 15.5 |
| `IPHONEOS_DEPLOYMENT_TARGET` في Xcode | `15.5`           | مرفوع من 15.0                       |
| Bundle Identifier                     | `ye.qatfa.qatfa` | `project.pbxproj`                   |

> `Podfile` غير موجود كان يعني أن `pod install` مستحيل. أُنشئ الآن بالقالب القياسي
> مع `post_install` يوحّد `IPHONEOS_DEPLOYMENT_TARGET` لكل الـ Pods.

### الأذونات المعلنة في `Info.plist`

- `NSCameraUsageDescription` — التقاط صورة القطفة (يستخدمها `image_picker`)
- `NSPhotoLibraryUsageDescription` — اختيار صورة من المعرض
- `NSLocationWhenInUseUsageDescription` — تحديد الموقع مرة واحدة (يستخدمها `geolocator`)

---

## 4. تشغيل Workflow يدوياً

1. افتح تبويب **Actions** في المستودع.
2. اختر الـ Workflow المطلوب (`Build & Publish Android APK` أو `Build iOS (Unsigned & Signed)`).
3. اضغط **Run workflow** وحدد الفرع.
4. خيارات متاحة:
   - **Android:** `build_aab` — لبناء ملف AAB إضافي.
   - **iOS:** `build_signed` — لمحاولة بناء IPA موقّع (يتطلب أسرار Apple كاملة).

---

## 5. تحميل المخرجات

1. **Actions → اختر التشغيل المطلوب → أسفل الصفحة قسم Artifacts.**
2. اضغط على اسم الـ Artifact لتنزيل ملف ZIP يحتوي المخرج.
3. مدة الاحتفاظ:
   - APK/AAB: **30 يوماً**
   - `Runner.app` غير الموقّع: **14 يوماً**
   - IPA الموقّع: **30 يوماً**

للـ APK فقط، يمكن أيضاً التحميل من صفحة **Releases** مباشرة (روابط ثابتة).

---

## 6. الفرق بين IPA الموقّع وغير الموقّع

|                  | غير موقّع (`Runner.app`)                    | IPA موقّع                                               |
| ---------------- | ------------------------------------------- | ------------------------------------------------------- |
| الأمر            | `flutter build ios --release --no-codesign` | `flutter build ipa --release --export-method=app-store` |
| المخرج           | مجلد `Runner.app` مضغوط                     | `build/ios/ipa/*.ipa`                                   |
| الاستخدام        | **التحقق من البناء فقط**                    | التوزيع عبر App Store / TestFlight / Ad Hoc             |
| التثبيت على جهاز | ❌ لا يمكن                                  | ✅ نعم، ضمن قيود نوع التوقيع                            |
| متطلبات          | لا شيء                                      | شهادة Apple + Provisioning Profile + Team ID            |

> وجود ملف `Runner.app` **لا يعني** وجود نسخة قابلة للتثبيت.
> مجرد وجود IPA أيضاً لا يكفي — يجب أن يطابق نوع توقيعه طريقة التوزيع
> (`app-store` للتوزيع عبر TestFlight/App Store، `ad-hoc` لأجهزة محددة مسجلة).

---

## 7. إعداد Apple Developer Account

1. سجّل في [Apple Developer Program](https://developer.apple.com/programs/) (رسوم سنوية).
2. أنشئ **App ID** من Certificates, Identifiers & Profiles بمميزات:
   - Bundle ID: `ye.qatfa.qatfa` (يجب أن يطابق `project.pbxproj` تماماً)
   - Capabilities المطلوبة: Push Notifications (إن لزم)، Associated Domains (إن لزم).
3. أنشئ **Team ID** من صفحة Membership (10 أحرف، مثل `ABCD1234EF`).

---

## 8. إنشاء الشهادة وملف التزويد

### 8.1 Apple Distribution Certificate

1. **Certificates → + → Apple Distribution**.
2. ارفع CSR (من Keychain Access → Certificate Assistant).
3. نزّل الشهادة `.cer` وافتحها → تصبح في Keychain.
4. من Keychain Access: افتح الشهادة → **Export** → `.p12` بكلمة مرور قوية.
5. حوّل الملف إلى Base64 (سطر واحد بلا فواصل):
   ```bash
   base64 -i distribution.p12 | tr -d '\n'
   ```

### 8.2 Provisioning Profile

1. **Profiles → + → App Store** (أو Ad Hoc).
2. اختر App ID `ye.qatfa.qatfa` والشهادة المُنشأة أعلاه.
3. نزّل `.mobileprovision` وحوّله إلى Base64 بنفس الطريقة.
4. استخرج الـ UUID للتحقق:
   ```bash
   security cms -D -i profile.mobileprovision | plutil -extract UUID raw -
   ```

---

## 9. أسماء GitHub Secrets المطلوبة

| الاسم                                   | الاستخدام                                       | مطلوب في                                |
| --------------------------------------- | ----------------------------------------------- | --------------------------------------- |
| `GEOAPIFY_API_KEY`                      | مفتاح بلاطات الخرائط (Vercel style)             | Android + iOS (اختياري — يوجد بديل OSM) |
| `IOS_DISTRIBUTION_CERTIFICATE_BASE64`   | شهادة `.p12` بترميز Base64                      | iOS موقّع                               |
| `IOS_DISTRIBUTION_CERTIFICATE_PASSWORD` | كلمة مرور `.p12`                                | iOS موقّع                               |
| `IOS_KEYCHAIN_PASSWORD`                 | كلمة مرور keychain مؤقت في الـ runner           | iOS موقّع                               |
| `IOS_PROVISIONING_PROFILE_BASE64`       | ملف `.mobileprovision` بصيغة Base64             | iOS موقّع                               |
| `IOS_PROVISIONING_PROFILE_UUID`         | UUID الملف للتحقق المسبق (اختياري لكن مُوصى به) | iOS موقّع                               |
| `APPLE_TEAM_ID`                         | Team ID (10 أحرف)                               | iOS موقّع                               |

> **مهم:** إن لم تكن هذه الأسرار مضبوطة، مسار **iOS غير الموقّع يعمل كاملاً**،
> ومسار **IPA الموقّع** يُظهر رسالة واضحة ويُتخطّى دون إفشال باقي الـ Workflow.

### لتفعيل توقيع Android الحقيقي (اختياري)

| الاسم                       | الاستخدام                              |
| --------------------------- | -------------------------------------- |
| `ANDROID_KEYSTORE_BASE64`   | ملف `upload-keystore.jks` بصيغة Base64 |
| `ANDROID_KEYSTORE_PASSWORD` | كلمة مرور الـ keystore                 |
| `ANDROID_KEY_ALIAS`         | اسم المفتاح                            |
| `ANDROID_KEY_PASSWORD`      | كلمة مرور المفتاح                      |

---

## 10. التوزيع عبر TestFlight

1. اضبط كل أسرار التوقيع (القسم 9).
2. شغّل `Build iOS (Unsigned & Signed)` يدوياً مع `build_signed: true`.
3. نزّل الـ IPA الموقّع من Artifacts.
4. ارفعه عبر **Transporter** (macOS) أو:
   ```bash
   xcrun altool --upload-app -f qatfa-ios-ipa-b<N>.ipa \
     -u <apple-id> -p <app-specific-password>
   ```
5. في App Store Connect → TestFlight: انتظر المعالجة، ثم أضف مختبرين داخليين.
6. **لا تُرسل نسخة أولى لمراجعة App Review قبل التحقق من مراجعة المعايير**
   (الخصوصية، معلومات الاتصال، محتوى التطبيق).

---

## 11. التوقيع الشخصي للتجربة (Personal Team)

التوقيع الشخصي (Free Provisioning) **غير مدعوم في CI** لأنه:

- يتطلب Apple ID بكلمة مرور 2FA تفاعلية في Xcode.
- ينتهي كل 7 أيام ويتطلب إعادة التوقيع.
- يعمل على 3 أجهزة فقط مسجّلة يدوياً.

**للتجربة على جهاز شخصي:** افتح `apps/mobile/ios/Runner.xcworkspace` على macOS،
اختر Team تحت Signing & Capabilities واختر جهازك، ثم `flutter run --release`.
لا تجعل هذا المسار جزءاً من الـ CI.

---

## 12. المشاكل المحتملة وحلولها

### Android

| المشكلة                                               | السبب الفعلي                                                            | الحل                                                                                                                                                                 |
| ----------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flutter.sdk not set in local.properties`             | الملف غير ملتزم في Git                                                  | توليده في الـ Workflow (موجود في `Generate local.properties`)                                                                                                        |
| `Could not resolve androidx.activity:activity:1.13.0` | عدم توافق طبقة حلّ الاعتماديات مع AGP 9 / Gradle 9.5 (وليس نقص الإصدار) | `androidx.activity` موجودة أصلاً في مخزن Gradle؛ تحقق من `flutter pub get` ومجلد `~/.gradle/caches`، ثم `cd apps/mobile/android && ./gradlew --refresh-dependencies` |
| `gradle-wrapper.jar` مفقود                            | `android/.gitignore` يستثنيه                                            | استخدم `flutter build` (يولّده تلقائياً) أو ارفع wrapper رسمياً — **لا تلتزم الملف** كما هو                                                                          |
| Build Debug فقط                                       | `local.properties` يحوي `flutter.buildMode=debug` محلياً                | الـ CI يتخطاه لأن `flutter build` يعيد توليده                                                                                                                        |

### iOS

| المشكلة                                                | السبب الفعلي                     | الحل                                                 |
| ------------------------------------------------------ | -------------------------------- | ---------------------------------------------------- |
| `No Podfile found`                                     | القالب لم يولّد Podfile          | أُنشئ في `apps/mobile/ios/Podfile`                   |
| `maplibre_gl requires iOS 15.5`                        | الحد الأدنى للمكتبة              | Deployment target = 15.5 (مضبوط في Podfile وXcode)   |
| التطبيق ينهار عند التقاط صورة                          | `NSCameraUsageDescription` مفقود | أُضيف إلى `Info.plist`                               |
| `Code signing is required`                             | بناء على جهاز حقيقي بدون فريق    | `--no-codesign` للمسار A                             |
| `No signing certificate found` في المسار B             | أسرار Apple ناقصة/شهادة منتهية   | تحقق من صلاحية الشهادة (سنة واحدة) وأعد تصدير `.p12` |
| `Provisioning profile doesn't match bundle identifier` | Bundle ID مختلف                  | تأكد أن App ID = `ye.qatfa.qatfa`                    |
| `pod install` بطيء                                     | أول تنزيل للـ specs repo         | `--repo-update` مضبوط؛ وذاكرة CocoaPods مفعّلة       |

### عام

| المشكلة                         | الحل                                                                |
| ------------------------------- | ------------------------------------------------------------------- |
| `flutter test` معلّق            | قبض الاختبار على شبكة حقيقية — استخدم مستودعاً بلا شبكة في الاختبار |
| تحذير `use_null_aware_elements` | استخدم `'key': ?value` (Dart 3.9+)                                  |
| `unawaited_return_in_try_block` | أضف `await` قبل إرجاع `Future` داخل `try`                           |

---

## 13. الخرائط ومفتاح Geoapify

- المفتاح يُقرأ من `String.fromEnvironment('GEOAPIFY_API_KEY')` فقط — **لا قيمة افتراضية في الكود**.
- إذا لم يُمرَّر المفتاح، يعرّض التطبيق بلاطات **OpenStreetMap** العامة كبديل يعمل بلا مفتاح.
- لبناء بمفتاح:
  ```bash
  flutter build apk --release --dart-define="GEOAPIFY_API_KEY=$GEOAPIFY_API_KEY"
  ```
- لتجاوز المزوّد كلياً واستخدام نمط خاص:
  ```bash
  flutter build apk --release --dart-define="MAP_TILE_STYLE_URL=https://…/style.json"
  ```

---

## 14. ملاحظات أمنية

- لا توجد أسرار داخل المستودع؛ كل الأسرار عبر GitHub Secrets.
- Certificate والـ Provisioning Profile يُنزَّلان إلى الـ runner المؤقت فقط، ثم
  يُحذف الـ keychain والملف حتى في حال فشل البناء (`if: always()`).
- الأسرار لا تُطبع في السجلات: الخطوات تعرض فقط **أسماء** الأسرار الناقصة، لا قيمها.
- الـ Artifacts لا تتضمن أبداً `*.p12` أو `*.mobileprovision` أو `key.properties`.
