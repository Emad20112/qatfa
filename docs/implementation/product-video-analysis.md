# Product Video System — Project Analysis & Architecture Plan

## 1. الوضع الحالي (Current State)

### تطبيق Flutter (`apps/mobile`)
- **الإصدارات**: Flutter `3.50.1`، Dart `3.14.0` (`sdk: ^3.14.0`).
- **البنية**: بنية ميزات (Feature-based) مقسمة إلى `core/`, `data/` (`models`, `repositories`, `services`), `domain/models`, `logic/blocs`, `ui/features/*`.
- **إدارة الحالة**:
  - `flutter_bloc` (`^8.1.6`) + `bloc_concurrency` لشاشات التصفح والأسواق (`DropsFeedBloc`, `MarketsBloc`, `CitySelectorBloc`).
  - `ChangeNotifier` ViewModels (`QuickPublishViewModel`, `SellerPresetsViewModel`) لشاشات البائع.
- **نشر المنتجات والصور**:
  - يتم عبر `QuickPublishScreen` -> `QuickPublishViewModel` -> `SellerRepository.publishQuickDrop` -> `POST /api/v1/products`.
  - معالجة الصور تتم محلياً عبر `CameraImageCompressionService` (`image_picker: ^1.2.4` + `image: ^4.13.1`) لضغط الصور إلى WebP (<= 200KB) وحفظ نسخة مؤقتة في `Directory.systemTemp`.
- **عرض المنتجات**:
  - القوائم تعرض `DropItem.imageUrl` عبر `Image.network`.
  - شاشة التفاصيل `DropDetailScreen` تعرض معرض الصور عبر `PageView.builder` + `InteractiveViewer`.
- **الاتصال والمصادقة**: `DioClient` مع `SessionInterceptor` و`TokenRefreshCoordinator` (JWT Access + Refresh Token عبر `flutter_secure_storage`).

### الخادم الخلفي NestJS (`apps/api`)
- **الإطار**: NestJS 11 + Fastify 5 + TypeORM `0.3.21` + PostgreSQL + Upstash Redis (REST via `@upstash/redis`).
- **الاستضافة**: Vercel Serverless (`apps/api/api/index.ts`, `apps/vercel.json`, `apps/api/vercel.json`).
- **التخزين السحابي (`StorageModule`)**:
  - موجود مسبقاً في `apps/api/src/modules/storage/storage.service.ts` باستخدام `@aws-sdk/client-s3` (`^3.1178.0`) و`@aws-sdk/s3-request-presigner` (`^3.1178.0`).
  - يدعم توليد `Presigned PUT URL` للصور، مع وضع Mock fallback عند غياب متغيرات R2 محلياً.
  - لا يدعم حالياً: `HeadObject`، قراءة النطاقات `GetObject` (Range)، `DeleteObject`، أو إدارة جلسات رفع الفيديو.
- **المنتجات (`ProductsModule`)**:
  - `ProductsController` + `ProductsService` يتحققان من ملكية المتجر (`storeRepository.findOne({ where: { userId } })`).
  - الكاش يدار عبر `RedisService` (`product:{id}`, `feed:drops:*`, `search:*`, `invalidateMarket`, `invalidateStore`).

### قاعدة البيانات (PostgreSQL + TypeORM Migrations)
- تُدار التعديلات حصرياً عبر TypeORM Migrations في `apps/api/src/database/migrations/` (مع تعطيل `synchronize`).
- جدول `products` يحتوي على `images` (`simple-array`) و`blur_hash` ولا يحتوي على `video_url`.
- **لا يوجد** جدول `product_media` ولا جدول اشتراكات (`subscriptions`) أو حدود استخدام.

---

## 2. الملفات والخدمات التي ستتأثر

### Backend (`apps/api`)
- `src/database/entities/product-media.entity.ts` (جديد)
- `src/database/entities/store.entity.ts` (إضافة `subscriptionPlan` اختياري بـ default `FREE`)
- `src/database/index.ts` (تسجيل `ProductMedia`)
- `src/database/migrations/1733900000000-AddProductMediaAndStorePlan.ts` (جديد)
- `src/modules/storage/storage.service.ts` (توسيع لدعم `headObject`, `getObjectRange`, `deleteObject`, `createPresignedPutUrlForKey`, وروابط CDN)
- `src/modules/products/video/` أو `src/modules/product-videos/` (وحدة مستقلة لإدارة جلسات الفيديو، التحقق من MP4، الاستبدال، الحذف، والتنظيف)
- `src/modules/products/products.service.ts` (إرجاع بيانات الفيديو الجاهز `READY` في `findById`, `getFeed`, `searchProducts`)
- `packages/shared-types/src/index.ts` (إضافة أنواع `ProductVideoSummary`, `VideoPlanTier`, `MediaStatus`)

### Mobile (`apps/mobile`)
- `pubspec.yaml` (إضافة حزمة FFmpeg صالحة ومُصانة + `video_player` + `path_provider`)
- `lib/data/services/video_processing_service.dart` (طبقة تجريد مستقلة للضغط والقص واستخراج Thumbnail عبر FFmpeg)
- `lib/data/services/video_upload_service.dart` (رفع مباشر إلى R2 عبر Dio مع Progress/Cancel/Retry)
- `lib/data/repositories/product_video_repository.dart` (التنسيق مع API جلسات الرفع والتأكيد والحذف)
- `lib/data/models/qatfa_models.dart` (إضافة بيانات الفيديو في `DropItem`)
- `lib/ui/features/seller/views/` (مكون اختيار/قص/معاينة/رفع الفيديو داخل `QuickPublishScreen`)
- `lib/ui/features/drop_detail/views/` (مشغل فيديو `video_player` في `DropDetailScreen` مع تحرير الموارد)

---

## 3. آلية رفع الصور الحالية وتخزينها
- الصور تُلتقط في Flutter عبر `image_picker` وتُضغط في Isolate إلى WebP (< 200KB).
- في Backend يوجد `POST /api/v1/storage/presign-upload` لتوليد رابط R2 Presigned PUT لرفع الصور إلى `{folder}/{uuid}.webp` وإرجاع `publicUrl` المبني على `R2_PUBLIC_URL`.
- **لا تتأثر آلية رفع الصور الحالية نهائياً**؛ نظام الفيديو يُبنى بمسارات وكيانات مستقلة.

---

## 4. كيفية تحديد خطة المستخدم (Free vs Paid)
- لا يوجد نظام اشتراكات منفصل حالياً في القاعدة.
- سنضيف عمود `subscription_plan` (`'FREE' | 'PAID'`, افتراضي `'FREE'`) على جدول `stores` في PostgreSQL.
- **مصدر الحقيقة الوحيد هو الخادم وقاعدة البيانات**: يقرأ NestJS خطة المتجر من جدول `stores` (أو يعتبره `FREE` افتراضياً) ويطبق الحدود من `VideoConfig` (القابل للضبط عبر متغيرات البيئة):
  - `FREE`: `maxDurationSeconds = 10`، `maxFileSizeBytes = 4 * 1024 * 1024` (4MB).
  - `PAID`: `maxDurationSeconds = 30`، `maxFileSizeBytes = 8 * 1024 * 1024` (8MB).
- يُرفض أي تلاعب أو إرسال `maxDurationSeconds` من تطبيق Flutter.

---

## 5. المخاطر التقنية وقيود Vercel
1. **قيود Vercel Serverless**:
   - لا يسمح بعمليات طويلة أو خلفيات دائمة (Background Workers) أو تشغيل FFmpeg لتحويل الفيديو.
   - حجم حزمة Serverless Function محدود (250MB غير مضغوط). إضافة `ffprobe-static` يضيف ~40-60MB ويزيد خطر فشل مسار الـ binary في بيئة pnpm monorepo على Vercel.
   - **الحل الهندسي**: تنفيذ **محلل ISO-BMFF (MP4 Box Parser) نقي بلغة TypeScript** في Backend يقرأ ترويسات `ftyp` و`moov` (`mvhd`, `trak`, `mdhd`, `hdlr`, `stsd`) مباشرة عبر `GetObject` Range requests من R2. هذا يتحقق من:
     - نوع الملف الفعلي (MP4 حقيقي وليس ملفاً مزيفاً بامتداد `.mp4`).
     - المدة الفعلية بالمللي ثانية (`duration / timescale * 1000`).
     - الترميز (`avc1` H.264) والأبعاد.
     - بدون أي Binary خارجي، بزمن تنفيذ < 10ms على Vercel.
2. **تراخيص FFmpeg في Flutter**:
   - الحزمة الأصلية `ffmpeg_kit_flutter` متوقفة عن الصيانة.
   - البديل النشط المتوافق مع Flutter 3.50 / Dart 3.14 هو `ffmpeg_kit_flutter_new` (أو `ffmpeg_kit_flutter_new_min_gpl` / `ffmpeg_kit_flutter_new_min`).
   - **ملاحظة الترخيص**: تضمين `libx264` البرمجي يقع تحت ترخيص **GPLv3**، بينما الاعتماد على مشفرات العتاد (`h264_mediacodec` على Android و`h264_videotoolbox` على iOS) متاح في حزم **LGPL**. سيتم توثيق هذا القرار وتغليف FFmpeg خلف واجهة `VideoProcessingService` مستقلة لتسهيل التبديل مستقبلاً.
3. **البيانات غير المؤكدة (Orphaned Files)**:
   - جلسات `PENDING_UPLOAD` التي لم يُستدعَ لها `complete` أو فشلت تُترك في R2.
   - سنوفر Endpoint إداري/داخلي محمي للتنظيف (`POST /api/v1/products/videos/cleanup-orphans`) متوافق مع Vercel Cron Jobs، يعتمد على `expires_at` في جدول `product_media`.

---

## 6. التصميم المقترح وخطة التنفيذ
1. **Task 2 (Database)**: إنشاء جدول `product_media` مع الحالات (`PENDING_UPLOAD`, `UPLOADED`, `VALIDATING`, `READY`, `FAILED`)، وإضافة `subscription_plan` لجدول `stores`، وكتابة Migration واختبارات الترحيل.
2. **Task 3 (R2 Infrastructure)**: توسيع `StorageService` بدوال `createPresignedPutUrlForKey`, `headObject`, `getObjectRange`, `deleteObject`, و`buildPublicUrl` (عبر `R2_PUBLIC_URL` Custom Domain).
3. **Task 4 & 5 (Backend Upload, Validation & Security)**:
   - `POST /api/v1/products/:id/video/upload-session`
   - `POST /api/v1/products/:id/video/complete` (Idempotent + MP4 box verification)
   - `DELETE /api/v1/products/:id/video`
   - اختبارات أمان شاملة (ملكية، خطة مجانية/مدفوعة، ملف مزيف، مدة مزورة، جلسة منتهية، Idempotency).
4. **Task 6 & 7 (Flutter Processing & Upload)**:
   - `VideoProcessingService` (FFprobe/FFmpeg، قص، ضغط H.264/AAC/yuv420p/faststart، Thumbnail، إلغاء، تنظيف ملفات مؤقتة).
   - `VideoUploadService` (رفع PUT مباشر إلى R2 مع Progress وCancel وRetry).
5. **Task 8 & 9 (Flutter UI, Playback & Lifecycle)**:
   - دمج الفيديو في `QuickPublishScreen` و`DropDetailScreen` (`video_player` بتحكم كامل ودورة حياة آمنة).
   - استبدال وحذف الفيديو وتنظيف الملفات اليتيمة.
6. **Task 10 (QA & Docs)**: اختبارات وبناء NestJS وFlutter، وإكمال `docs/implementation/product-video-system.md`.
