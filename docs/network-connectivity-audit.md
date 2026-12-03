# تدقيق الوضع الحالي: نظام مراقبة الاتصال بالإنترنت ومعالجة أخطاء الشبكة في تطبيق Qatfa

> **تاريخ التدقيق:** 2026-12-04  
> **النطاق:** تطبيق الموبايل (`apps/mobile`) ونقاط الفحص الخادمية (`apps/api`)  
> **الفرع الحالي:** `feat/upstash-redis-migration`

---

## 1. ملخص الوضع الحالي (Current State)

### 1.1 المعمارية وتنظيم الطبقات
يتبع تطبيق `apps/mobile` (Flutter 3.50.1 / Dart 3.14.0) بنية متعددة الطبقات (Layered Architecture):
- **طبقة العرض (`lib/ui/features/**`):** شاشات (`views/`) ونماذج عرض (`view_models/`) مبنية على `ChangeNotifier` مع `ListenableBuilder` / `AnimatedBuilder`، بالإضافة إلى مكونات مشتركة في `lib/core/widgets/`.
- **طبقة المنطق (`lib/logic/blocs/`):** تستخدم `flutter_bloc` (`^8.1.6`) و`bloc_concurrency` (`^0.2.5`) في ثلاث كتل رئيسية:
  - `DropsFeedBloc`
  - `MarketsBloc`
  - `CitySelectorBloc`
- **طبقة البيانات (`lib/data/`):**
  - `services/`: عميل الشبكة `DioClient`، نقاط النهاية `ApiEndpoints`، إدارة الجلسة `SessionManager`، `SessionInterceptor`، `TokenRefreshCoordinator`، وخدمات متخصصة (`BookingsService`، `FeedbackService`، `InteractionsService`، `NotificationsService`، `StoresService`، `VideoUploadService`، `ViewTrackingService`).
  - `repositories/`: مستودعات مثل `AuthRepository`، `DropsRepositoryImpl`، `MarketsRepositoryImpl`، `OffersRepository`، `BookingsRepository`، `ProfileRepository`، `SellerRepository`، `ProductVideoRepository`.
  - `models/` و `domain/models/`: نماذج البيانات.
- **حقن الاعتماديات (DI):** لا توجد حاوية DI مركزية مثل `get_it`؛ يتم إنشاء `DioClient()` افتراضياً داخل كل Service/Repository عبر معاملات اختيارية في الـ Constructor (`DioClient? client`).

### 1.2 نظام إدارة الحالة الحالي
التطبيق يعتمد نهجاً هجيناً:
- `MultiBlocProvider` في `QatfaApp` (`lib/main.dart`) لـ `CitySelectorBloc` و`DropsFeedBloc` و`MarketsBloc`.
- `ChangeNotifier` ViewModels محلية داخل الشاشات (مثل `AuthViewModel`، `BookingsViewModel`، `DropsFeedViewModel`، `OffersFeedViewModel`، `SellerOffersViewModel`، `ProfileViewModel`، `NotificationsViewModel`، `QuickPublishViewModel`).
- **الالتزام:** سيتم الإبقاء على نفس نظام إدارة الحالة (`flutter_bloc` + `ChangeNotifier`) دون استبداله.

### 1.3 طريقة تنفيذ طلبات HTTP والاتصال بالـ API
- يتم استخدام حزمة `dio` (`^5.7.0`) عبر `DioClient` (`lib/data/services/dio_client.dart`).
- إعدادات المهلة الحالية في `DioClient`:
  - `connectTimeout: Duration(seconds: 10)`
  - `receiveTimeout: Duration(seconds: 15)`
  - `sendTimeout`: غير محدد في `DioClient` (محدد فقط في `VideoUploadService` بـ 3 دقائق لرفع الفيديو إلى R2).
- `DioClient` يوفر فقط دوال مغلّفة لـ `get()` و `post()`، بينما **لا يغلف** `put()` أو `patch()` أو `delete()` أو `head()`.
- معظم الخدمات والمستودعات تتجاوز `DioClient.get/post` وتستخدم `_client.dioInstance.get/post/patch/delete` مباشرة (مثل `BookingsService`، `FeedbackService`، `OffersRepository`، `StoresService`، `InteractionsService`، `NotificationsService`، `SellerRepository`، `ProductVideoRepository`، `AuthRepository`).
- **نقطة فحص الخادم المتوفرة في الـ API (`apps/api/src/modules/system/system.controller.ts`):**
  - `GET /api/v1/system/health` (Liveness Probe - خفيف لا يتصل بقاعدة البيانات، `@Public()`).
  - `GET /api/v1/system/readiness` (Readiness Probe - يفحص PostgreSQL وMigrations وRedis ويعيد 503 عند عدم الجاهزية، `@Public()`).
  - كلا المسارين معرّفان بالفعل في `ApiEndpoints.systemHealth` و`ApiEndpoints.systemReadiness` لكنهما **غير مستخدمين** في تطبيق الموبايل.

### 1.4 فحص جميع نقاط الاتصال بالشبكة
| المجال | الملفات المعنية | السلوك الحالي عند الخطأ |
|---|---|---|
| **المصادقة وOTP** | `AuthRepository`, `AuthViewModel`, `LoginScreen`, `OtpVerificationScreen` | يعرّف `AuthRepository` استثناءات مخصصة (`NetworkException`، `RequestTimeoutException`، `RateLimitException`، `InvalidOtpException`، `ServerException`)، لكن `AuthViewModel` يعرض `e.toString().replaceFirst('Exception: ', '')`. |
| **القطفات والتصنيفات** | `DropsRepositoryImpl`, `DropsFeedBloc`, `DropsFeedViewModel`, `HomeScreen` | `DropsRepositoryImpl` يبتلع أي خطأ (`catch (_)`) ويعيد `MockQatfaData` الوهمية في صمت! و`DropsFeedViewModel` يعرض `'حدث خطأ أثناء تحميل القطفات: $e'` (تسريب نص `Exception`). |
| **البحث والتصفية** | `DropsRepositoryImpl.searchDropsByBudget`, `SmartBudgetSearchModal` | يعتمد على `CancelToken` عند البحث، لكنه يتراجع للبيانات المحلية الوهمية عند أي خطأ دون إبلاغ المستخدم. |
| **الأسواق والمفارش** | `MarketsRepositoryImpl`, `MarketsBloc`, `MarketsViewModel`, `MarketsScreen`, `StoresService` | `MarketsRepositoryImpl` يبتلع الأخطاء ويعيد `MockQatfaData`؛ و`MarketsBloc` في `SelectMarketStalls` يبتلع الخطأ بصمت `catch (_) {}`. |
| **تفاصيل القطفة والفيديو** | `DropDetailScreen`, `ProductVideoPlayerWidget`, `ViewTrackingService`, `VideoUploadService` | `ViewTrackingService` يبتلع الأخطاء بصمت؛ `VideoUploadService` يملك Retry بسيطاً (محاولتان) خاصاً برفع R2 فقط. |
| **الحجوزات والطلبات** | `BookingsService`, `BookingsRepository`, `BookingsViewModel`, `BookingRequestSheet` | `BookingsService` يستخدم `dioInstance` مباشرة بدون تغليف `NetworkException`؛ `BookingsViewModel.withdrawBookingRequest` يبتلع الأخطاء بصمت. |
| **العروض** | `OffersRepository`, `OffersFeedViewModel`, `SellerOffersViewModel`, `OfferStates` | `OffersRepository` يرمي `NetworkException.fromDioError(e)` (التي قد تحتوي نصوص خادم إنجليزية أو أرقام status). |
| **الملف الشخصي والبلاغات والتقييمات** | `ProfileService`, `ProfileViewModel`, `FeedbackService`, `ReportBottomSheet`, `ReviewBottomSheet` | `FeedbackService` يكرر `on DioException` لكل دالة ويعيد `Map` بنص مكرر. |
| **الإشعارات والتفاعلات** | `NotificationsService`, `InteractionsService`, `SellerInteractionsViewModel` | يستخدم `dioInstance` مباشرة. |
| **تحديث الجلسة** | `SessionInterceptor`, `TokenRefreshCoordinator` | مصمم جيداً (Single-Flight للـ 401، ولا يعيد POST تلقائياً عبر `autoRetryForUnsafeMethods = false`). |

---

## 2. المشكلات المكتشفة ونقاط الضعف

1. **عدم وجود مراقبة مركزية للاتصال بالإنترنت:**
   - لا توجد أي حزمة أو خدمة تراقب تغير واجهات الشبكة (Wi-Fi / Mobile Data / Offline) أو حالة توفر الخادم.
   - لا يوجد تمييز بين انقطاع الإنترنت وتوقف الخادم أو بطء الاستجابة.
2. **تضارب وتكرار تعريف `NetworkException`:**
   - يوجد صنفان مختلفان بنفس الاسم `NetworkException`!
     - الأول في `lib/data/services/network_exceptions.dart`.
     - الثاني في `lib/data/repositories/auth_repository.dart` (يرث من `AuthException`).
3. **تسريب تفاصيل تقنية للمستخدم:**
   - `NetworkException.fromDioError` في `network_exceptions.dart` ينشئ رسالة: `'حدث خطأ في الخادم ($status)'` (يظهر رقم HTTP Status Code).
   - كما يمرر `data['message'].toString()` مباشرة من الخادم دون تنقيح أو فحص أمان، ما قد يُظهر رسائل إنجليزية أو تقنية.
   - `DropsFeedBloc` يرمي `DropsFeedError('تعذر جلب عروض اليوم: ${e.toString()}')` و`MarketsBloc` يرمي `MarketsError('تعذر جلب قائمة الأسواق: ${e.toString()}')` و`DropsFeedViewModel` يمرر `$e` في `errorMessage`، ما يؤدي لظهور `NetworkException: ... (code: 500)` أو `DioException [...]` في الواجهة.
4. **التراجع الصامت إلى البيانات الوهمية (Silent Mock Fallback):**
   - `DropsRepositoryImpl` و`MarketsRepositoryImpl` يبتلعان جميع الأخطاء (`catch (_)`) ويعيدان `MockQatfaData`، ما يخفي انقطاع الإنترنت أو تعطل الخادم عن المستخدم ويجعله يظن أنه يرى بيانات حية حقيقية.
5. **تجاوز تغليف `DioClient`:**
   - أكثر من 10 خدمات ومستودعات تستدعي `_client.dioInstance.get/post/patch/delete` مباشرة، فترمي `DioException` خاماً بدلاً من استثناء موحد.
6. **غياب آلية Retry موحدة وآمنة:**
   - لا يوجد `RetryPolicy` موحد مع Exponential Backoff لطلبات `GET`، ولا آلية لاستعادة البيانات تلقائياً عند عودة الاتصال.
   - في المقابل، `SessionInterceptor` يحمي من إعادة طلبات `POST` عند `401`، لكن يجب تعميم حماية العمليات غير الآمنة (مثل الحجز، البلاغات، الدفع، إنشاء العرض) على طبقة Retry أيضاً.
7. **تشتت عرض الإشعارات وحالات الواجهة:**
   - استخدام متفرق لـ `ScaffoldMessenger.of(context).showSnackBar(...)` في 8+ شاشات بألوان وأنماط غير موحدة.
   - وجود `OfferErrorState` و`OfferEmptyState` داخل ميزة العروض فقط، بينما بقية الشاشات تستخدم `CircularProgressIndicator` أو نصوصاً مبعثرة.
8. **غياب التسجيل المنظم لحالة الشبكة (Network Telemetry/Logging):**
   - يوجد فقط `LogInterceptor` في `DioClient` بوضع `kDebugMode`، دون تسجيل منظم لأحداث انقطاع/عودة الاتصال، مدة الطلبات، نوع الخطأ، أو حالة الخادم مع ضمان عدم تسجيل البيانات الحساسة.

---

## 3. البنية المقترحة (Target Architecture)

سيتم بناء طبقة شبكة واتصال مركزية تحت `lib/core/network/` متكاملة مع `DioClient` و`MainShellScreen` وجميع الشاشات:

```text
lib/core/network/
├── models/
│   ├── connectivity_status.dart      # حالات الاتصال: initializing, checking, online, offline, serverUnavailable, serverSlow, recovering
│   ├── app_network_error.dart        # نموذج الخطأ الموحد + NetworkErrorCategory (10 فئات)
│   └── network_log_entry.dart        # نموذج السجل التقني المنظم (خالي من الأسرار)
├── error/
│   └── network_error_mapper.dart     # تحويل DioException/Exception/Status إلى AppNetworkError برسالة عربية آمنة
├── logging/
│   └── network_logger.dart           # مسجل أحداث الشبكة والأخطاء مع تعقيم (Redaction) في Debug/Release
├── retry/
│   └── retry_policy.dart             # سياسة Retry مع Exponential Backoff، حد أقصى، وحماية POST/الحجز/الدفع
├── connectivity/
│   ├── network_interface_monitor.dart # واجهة + تنفيذ مراقبة تغير واجهات الشبكة (connectivity_plus)
│   ├── server_health_checker.dart    # فحص فعلي للاتصال والخادم عبر /system/health مع قياس الكمون (Latency)
│   └── network_connectivity_manager.dart # المصدر المركزي الواحد (ChangeNotifier + Stream) مع Debouncing وSingle-Flight وLifecycle
└── widgets/
    ├── connectivity_banner_host.dart # عارض إشعارات الاتصال الموحد (Offline / ServerUnavailable / Slow / Recovering / Back Online)
    └── qatfa_state_views.dart        # مكونات موحدة: QatfaLoadingView, QatfaEmptyView, QatfaErrorView, QatfaOfflineView
```

### نقاط التكامل الرئيسية
1. **إضافة حزمة `connectivity_plus` فقط** (بعد التحقق من عدم وجود بديل في `pubspec.yaml` لمراقبة تغير واجهات الشبكة على Android/iOS/Desktop/Web)، وعزلها خلف واجهة `NetworkInterfaceMonitor` لسهولة الاختبار بالـ Mock.
2. **ترقية `DioClient`:**
   - إضافة دوال مغلّفة لـ `put` و `patch` و `delete` و `head` بجانب `get` و `post`.
   - ربط `NetworkErrorMapper` و`NetworkLogger` و`RetryPolicy` (للطلبات الآمنة `GET`/`HEAD` فقط أو عند وجود `Idempotency-Key` صريح).
   - إخطار `NetworkConnectivityManager` عند فشل الاتصال أو استجابة الخادم بـ 5xx أو نجاحه (لتحديث حالة الاتصال فوراً دون انتظار الفحص الدوري).
3. **الربط على مستوى التطبيق (`QatfaApp` / `MainShellScreen`):**
   - تهيئة `NetworkConnectivityManager` مركزياً ومراقبة دورة حياة التطبيق (`AppLifecycleState.resumed` / `paused`).
   - تغليف الواجهة بـ `ConnectivityBannerHost` لعرض التنبيهات العربية الموحدة دون حجب التطبيق أو تكرار الرسائل.
   - استعادة البيانات تلقائياً في `DropsFeedBloc` و`MarketsBloc` عند الانتقال من `offline` / `serverUnavailable` إلى `online`.

---

## 4. قائمة الملفات المخطط إنشاؤها وتعديلها

### ملفات جديدة
- `docs/network-connectivity-audit.md` (هذا الملف)
- `apps/mobile/lib/core/network/models/connectivity_status.dart`
- `apps/mobile/lib/core/network/models/app_network_error.dart`
- `apps/mobile/lib/core/network/models/network_log_entry.dart`
- `apps/mobile/lib/core/network/error/network_error_mapper.dart`
- `apps/mobile/lib/core/network/logging/network_logger.dart`
- `apps/mobile/lib/core/network/retry/retry_policy.dart`
- `apps/mobile/lib/core/network/connectivity/network_interface_monitor.dart`
- `apps/mobile/lib/core/network/connectivity/server_health_checker.dart`
- `apps/mobile/lib/core/network/connectivity/network_connectivity_manager.dart`
- `apps/mobile/lib/core/network/widgets/connectivity_banner_host.dart`
- `apps/mobile/lib/core/network/widgets/qatfa_state_views.dart`
- `apps/mobile/test/network_connectivity_system_test.dart`
- `apps/mobile/test/network_error_mapper_test.dart`
- `apps/mobile/test/network_retry_and_operations_test.dart`
- `docs/network-connectivity-implementation.md`

### ملفات سيتم تعديلها
- `apps/mobile/pubspec.yaml` (إضافة `connectivity_plus`)
- `apps/mobile/lib/data/services/network_exceptions.dart` (توحيدها مع `AppNetworkError` و`NetworkErrorMapper`)
- `apps/mobile/lib/data/services/dio_client.dart` (إضافة `put/patch/delete/head`، Retry، Logging، وربط `NetworkConnectivityManager`)
- `apps/mobile/lib/data/repositories/auth_repository.dart` (الاعتماد على `NetworkErrorMapper` ومنع تسريب الرسائل التقنية)
- `apps/mobile/lib/data/repositories/drops_repository_impl.dart` و `markets_repository_impl.dart` (إزالة الابتلاع الصامت للأخطاء، مع إبقاء بيانات الطوارئ في حالات الاختبار فقط أو تمرير الخطأ الحقيقي للواجهة)
- `apps/mobile/lib/data/repositories/offers_repository.dart` وخدمات `bookings_service.dart`, `feedback_service.dart`, `stores_service.dart`, `interactions_service.dart`, `notifications_service.dart`
- `apps/mobile/lib/logic/blocs/drops_feed_bloc.dart` و `markets_bloc.dart` (رسائل عربية نظيفة + استعادة تلقائية عند عودة الاتصال)
- `apps/mobile/lib/ui/features/**` (تحديث `AuthViewModel`, `DropsFeedViewModel`, `BookingsViewModel`, `HomeScreen`, `MarketsScreen`, `BookingsScreen`, `OffersScreen` لاستخدام الرسائل الموحدة ومكونات الحالة الموحدة)
- `apps/mobile/lib/main.dart` و `apps/mobile/lib/app/main_shell_screen.dart` (ربط `NetworkConnectivityManager` و`ConnectivityBannerHost`)
