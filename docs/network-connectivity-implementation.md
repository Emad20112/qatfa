# توثيق تنفيذ نظام مراقبة الاتصال بالإنترنت ومعالجة أخطاء الشبكة (Qatfa)

> **تاريخ التنفيذ:** 2026-12-04  
> **الفرع:** `feat/upstash-redis-migration`  
> **المرجع السابق:** [`docs/network-connectivity-audit.md`](./network-connectivity-audit.md)

---

## 1. المعمارية النهائية (Final Architecture)

تم بناء طبقة شبكة واتصال مركزية مستقلة تحت `apps/mobile/lib/core/network/` دون استبدال نظام إدارة الحالة الحالي (`flutter_bloc` + `ChangeNotifier`):

```text
apps/mobile/lib/core/network/
├── models/
│   ├── connectivity_status.dart      # ConnectivityStatus, NetworkInterfaceType, ConnectivitySnapshot
│   ├── app_network_error.dart        # NetworkErrorCategory (11 فئة), NetworkOperationContext, AppNetworkError
│   └── network_log_entry.dart        # NetworkLogEntry, NetworkLogEventType
├── error/
│   └── network_error_mapper.dart     # NetworkErrorMapper + تعقيم رسائل الخادم ومنع التسريب التقني
├── logging/
│   └── network_logger.dart           # NetworkLogger (Ring Buffer + Redaction)
├── retry/
│   └── retry_policy.dart             # RetryPolicy (Exponential Backoff) + InFlightOperationGuard
├── connectivity/
│   ├── network_interface_monitor.dart # NetworkInterfaceMonitor + ConnectivityPlusInterfaceMonitor
│   ├── server_health_checker.dart    # ServerHealthChecker (/system/health + latency + DNS fallback)
│   └── network_connectivity_manager.dart # المصدر المركزي الواحد (ChangeNotifier + Streams)
└── widgets/
    ├── connectivity_banner_host.dart # عارض تنبيهات الاتصال العربية الموحّد + ربط Lifecycle
    ├── qatfa_state_views.dart        # QatfaLoadingView, QatfaEmptyView, QatfaErrorView, QatfaOfflineView, QatfaInlineErrorBanner
    └── qatfa_feedback_toast.dart     # QatfaFeedbackToast (إشعارات موحدة خالية من التكدس)
```

---

## 2. مسؤولية كل مكون

- **`NetworkConnectivityManager`**: المصدر المركزي الوحيد لحالة الاتصال على مستوى التطبيق (`initializing`, `checking`, `online`, `offline`, `serverUnavailable`, `serverSlow`, `recovering`). يدير Debouncing (500ms)، منع الفحوصات المتزامنة (Single-Flight)، فترة تبريد (5 ثوانٍ)، ومؤقت استعادة (15 ثانية) يعمل في المقدمة فقط.
- **`NetworkInterfaceMonitor` / `ConnectivityPlusInterfaceMonitor`**: عزل حزمة `connectivity_plus` خلف واجهة تجريدية لالتقاط تغييرات Wi-Fi / Mobile / None مع إمكانية الاختبار بالـ Mock.
- **`ServerHealthChecker`**: يفحص نقطة `GET /api/v1/system/health` التابعة لخادم قطفة، ويقيس زمن الاستجابة. عند تعذر الوصول للخادم، يجري فحص DNS خفيف (`one.one.one.one`) للتمييز الدقيق بين انقطاع الإنترنت على الجهاز (`offline`) وبين توقف خادم قطفة (`serverUnavailable`).
- **`NetworkErrorMapper` & `AppNetworkError`**: يحول جميع أخطاء `DioException`, `SocketException`, `TimeoutException`, `FormatException`, `NetworkException`, ورموز HTTP إلى رسائل عربية واضحة حسب سياق العملية (`auth`, `feed`, `booking`, `payment`, `upload`, إلخ)، مع حظر أي تسريب لأسماء الاستثناءات أو SQL أو أرقام الحالة.
- **`RetryPolicy` & `InFlightOperationGuard`**: يوفر إعادة محاولة مع Exponential Backoff لطلبات `GET`/`HEAD`/`OPTIONS` فقط، ويمنع إعادة `POST`/`PUT`/`PATCH`/`DELETE` تلقائياً إلا عند وجود `Idempotency-Key` صريح.
- **`NetworkLogger`**: سجل داخلي منظم (Ring Buffer بسعة 100 حدث) يسجل الانقطاع/العودة، أخطاء الطلبات، ومحاولات الإعادة مع تعقيم تلقائي للـ Bearer Tokens، OTP، كلمات المرور، وأرقام الهواتف.
- **`ConnectivityBannerHost` & `QatfaStateViews`**: يعرض تنبيهات عربية متوافقة مع RTL والوضعين الفاتح/الداكن دون حجب التطبيق أو تكرار الرسائل.

---

## 3. دورة اكتشاف انقطاع الإنترنت وعودته وفحص الخادم

1. عند تشغيل التطبيق (`main.dart`)، تُطلق تهيئة `NetworkConnectivityManager.instance.initialize()` دون حجب واجهة الإقلاع.
2. عند تغير واجهة الشبكة (أو تلقي إشارة فشل شبكة/خادم من `DioClient.onNetworkSignal`):
   - يتم تطبيق Debounce (500ms) لتجنب التذبذب.
   - إذا كانت الواجهة `none`، ينتقل النظام فوراً إلى `offline` ويُسجّل `hadConfirmedOutage = true`.
   - إذا كانت الواجهة متاحة (`wifi` / `mobile`)، لا يُفترض توفر الإنترنت تلقائياً، بل يُنفّذ فحص فعلي عبر `ServerHealthChecker.check()`.
3. عند عودة الاستجابة السليمة من `/system/health`:
   - إذا كان `hadConfirmedOutage == true`، يبث المراقب حدث `ConnectivityRecoveryEvent` عبر `onRecovered`.
   - يعرض `ConnectivityBannerHost` رسالة `"عاد الاتصال بالإنترنت"` لمدة 4 ثوانٍ ثم يخفيها تلقائياً.
   - تستقبل `DropsFeedBloc` و`MarketsBloc` الحدث وتعيدان تحميل البيانات تلقائياً إذا كانتا في حالة خطأ.
4. عند الانتقال من Wi-Fi إلى Mobile Data دون انقطاع حقيقي (`hadConfirmedOutage == false`)، لا تظهر رسالة عودة الاتصال المزعجة.
5. لبطء الاتصال (`serverSlow`)، يتطلب النظام فحصين متتاليين بطيئين (>= 2500ms) قبل إظهار تنبيه `"الاتصال بالإنترنت ضعيف"`.

---

## 4. الحزمة المضافة وأسباب اختيارها

| الحزمة | الإصدار | السبب |
|---|---|---|
| `connectivity_plus` | `^7.3.1` | لم تكن هناك أي حزمة لمراقبة تغير واجهات الشبكة على مستوى نظام التشغيل (Wi-Fi / Mobile / None) في `pubspec.yaml`، وتدعم Android وiOS والويب وسطح المكتب. تم عزلها خلف `NetworkInterfaceMonitor` لضمان عدم الاعتماد المباشر عليها في بقية الطبقات. |

---

## 5. الاختبارات المنفذة ونتائجها

- **التحليل الساكن (`flutter analyze --no-pub`):** `No issues found!` (0 أخطاء، 0 تحذيرات).
- **اختبارات المشروع الكاملة (`flutter test --no-pub`):** نجاح **109 اختبارات من أصل 109** (`All tests passed!`)، وتشمل:
  - `test/network_error_mapper_test.dart`: تغطية رموز `400, 401, 403, 404, 409, 422, 429, 500, 502, 503`، `Timeout`، `SocketException`، `FormatException`، منع تسريب SQL/Stack/Status Codes، وتنقيح `NetworkLogger`.
  - `test/network_connectivity_system_test.dart`: بدء التطبيق متصلاً ومنقطعاً، الانقطاع والعودة، التبديل بين Wi-Fi وMobile، توقف الخادم مع وجود إنترنت، بطء الخادم، Debouncing التذبذب، دورة حياة التطبيق، واختبار Widget لـ `ConnectivityBannerHost`.
  - `test/network_retry_and_operations_test.dart`: إعادة محاولة `GET` مع Exponential Backoff، منع إعادة `POST` بدون `Idempotency-Key`، `InFlightOperationGuard`، والاستعادة التلقائية في `DropsFeedBloc`.
  - جميع الاختبارات السابقة في التطبيق (`auth_security_hardening_test.dart`، `agent2_screens_test.dart`، `seller_bookings_profile_test.dart`، إلخ).
