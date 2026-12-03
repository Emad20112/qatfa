# نظام فيديوهات المنتجات في قطفة (QATFA Product Video System)

## 1. المعمارية العامة
يعتمد النظام على فصل تام بين معالجة/نقل الفيديو ومنطق الخادم:
- **Flutter (`apps/mobile`)**: اختيار الفيديو، قراءة بياناته عبر `FFprobeKit`، قصّه وضغطه محلياً عبر `FFmpegKit`، استخراج الصورة المصغرة، رفعه مباشرة إلى Cloudflare R2، وتشغيله عند الطلب عبر `video_player`.
- **NestJS (`apps/api` على Vercel)**: التحقق من JWT وملكية المتجر للمنتج، تحديد خطة المتجر من قاعدة البيانات، إصدار روابط `Presigned PUT URL` قصيرة الأجل، التحقق الأمني من الملف النهائي في R2، إدارة الاستبدال والحذف وتنظيف الملفات اليتيمة.
- **Cloudflare R2 + Custom CDN**: تخزين ملفات MP4 والصور المصغرة وتوصيلها للمستخدمين عبر نطاق مخصص يدعم `HTTP Range` (`206 Partial Content`).

**قاعدة أمنية ومعمارية**: لا تمر ملفات الفيديو عبر NestJS إطلاقاً أثناء الرفع أو المشاهدة، ولا يعمل FFmpeg داخل وظائف Vercel.

---

## 2. مسار الرفع (Upload Flow)
1. يطلب التطبيق `GET /api/v1/products/video/policy` لعرض الحد المسموح لخطة المتجر الحالية (`FREE`: 10ث / 4MB، `PAID`: 30ث / 8MB).
2. يختار البائع فيديو في `QuickPublishScreen`.
3. يفحص `FfmpegVideoProcessingService.probeVideo` المدة والدقة والترميز:
   - إذا تجاوزت المدة حد الخطة، تظهر نافذة القص (`_VideoTrimSheet`) لاختيار مقطع ضمن الحد المسموح.
   - إذا كان الفيديو مستوفياً للمواصفات (`MP4 / H.264 / AAC / <= 1280px / <= 30fps`) ولم يُطلب قصه، يُتخطى إعادة الترميز توفيراً للبطارية والوقت.
   - غير ذلك، يُضغط الفيديو بترميز العتاد (`h264_mediacodec` / `h264_videotoolbox`) مع بديل برمجي (`libx264`) وإعدادات `yuv420p` و`-movflags +faststart`، مع استخراج صورة مصغرة JPEG.
4. عند نشر المنتج، يطلب التطبيق `POST /api/v1/products/:id/video/upload-session`.
5. ينشئ NestJS سجلاً في `product_media` بحالة `PENDING_UPLOAD` ومفاتيح تخزين آمنة (`products/{productId}/videos/{uuid}.mp4` و`.jpg`) ويرجع `Presigned PUT URLs`.
6. يرفع Flutter الفيديو والمصغرة مباشرة إلى R2 عبر `Stream` (`VideoUploadService`) بدون إرسال `Authorization` Header.
7. يستدعي Flutter `POST /api/v1/products/:id/video/complete` (Idempotent) لتأكيد الرفع.

---

## 3. مسار المشاهدة (Playback Flow)
- لا يُعرض أي فيديو في استجابات المنتجات قبل بلوغ الحالة `READY`.
- في قوائم المنتجات، لا يتم إنشاء أي `VideoPlayerController` ولا تحميل أي ملفات فيديو تلقائياً.
- في `DropDetailScreen`، يعرض `ProductVideoPlayerWidget` الصورة المصغرة وزر التشغيل فقط، ولا يبدأ التحميل عبر `VideoPlayerController.networkUrl` إلا عند نقر المستخدم، مع إيقاف التشغيل عند خروج الشاشة أو دخول التطبيق للخلفية.

---

## 4. حزمة FFmpeg والترخيص
- **الحزمة المختارة**: `ffmpeg_kit_flutter_new_min_gpl: ^3.0.0` (بديل نشط ومُصان لحزمة `ffmpeg_kit_flutter` المتوقفة، متوافق مع Flutter 3.50.1 وDart 3.14.0).
- **الترخيص**: تتضمن حزمة `min_gpl` مشفّر `libx264` الخاضع لترخيص **GPLv3**.
  - *ملاحظة قانونية*: عند توزيع التطبيق تجارياً مع حزمة GPLv3، يجب الالتزام بشروط GPLv3 أو التبديل إلى حزمة `ffmpeg_kit_flutter_new_min` (LGPL) والاعتماد حصرياً على مشفرات العتاد (`h264_mediacodec` و`h264_videotoolbox`). طبقة `VideoProcessor` في التطبيق معزولة لتسهيل هذا التبديل دون تعديل أي منطق أعمال.
- **حزم إضافية**: `video_player: ^2.14.1` (BSD-3-Clause) و`path_provider: ^2.1.6` (BSD-3-Clause).

---

## 5. التحقق الأمني على خادم Vercel
نظراً لقيود حجم الحزمة (250MB) وبيئة Serverless في Vercel، تم تنفيذ محلل ترويسات MP4 نقي بلغة TypeScript (`mp4-inspector.util.ts`) يقرأ الصناديق (`ftyp`, `moov`, `mvhd`, `trak`, `tkhd`, `mdhd`, `hdlr`, `stsd`) عبر طلبات `GetObject Range` من R2 للتحقق من:
1. ملكية المتجر للمنتج وصلاحية الجلسة وعدم انتهائها.
2. أن الملف حاوية MP4 حقيقية (وليس صورة أو ملفاً بامتداد `.mp4` مزيف).
3. أن ترميز الفيديو `H.264` (`avc1`/`avc3`).
4. أن المدة الفعلية (أكبر قيمة بين `mvhd` و`vide mdhd`) لا تتجاوز حد الخطة المخزن في الجلسة (`maxDurationSeconds`).
5. أن الحجم الفعلي (`HeadObject ContentLength`) لا يتجاوز `maxFileSizeBytes`.
6. حذف الملف غير الصالح تلقائياً من R2 عند فشل التحقق.

---

## 6. قاعدة البيانات وحالات الفيديو
- **Migration**: `apps/api/src/database/migrations/1733900000000-AddProductMediaAndStorePlan.ts`
  - يضيف عمود `subscription_plan` (`'FREE' | 'PAID'`, افتراضي `'FREE'`) إلى جدول `stores`.
  - ينشئ جدول `product_media` بالحالات: `PENDING_UPLOAD`, `UPLOADED`, `VALIDATING`, `READY`, `FAILED`.
  - يفرض فهرساً فريداً جزئياً (`uq_product_media_ready_video`) لضمان وجود فيديو `READY` واحد فقط لكل منتج.

---

## 7. متغيرات البيئة (`.env.example`)
```env
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET_NAME=qatfa-media
R2_PUBLIC_URL=https://media.qatfa.com

VIDEO_FREE_MAX_DURATION_SECONDS=10
VIDEO_FREE_MAX_SIZE_BYTES=4194304
VIDEO_PAID_MAX_DURATION_SECONDS=30
VIDEO_PAID_MAX_SIZE_BYTES=8388608
VIDEO_UPLOAD_SESSION_TTL_SECONDS=300
VIDEO_THUMBNAIL_MAX_SIZE_BYTES=524288
VIDEO_CRON_SECRET=change_to_strong_cron_secret
```

---

## 8. إعدادات CORS في Cloudflare R2 (مطلوب يدوياً)
```json
[
  {
    "AllowedOrigins": [
      "https://qatfa.ye",
      "https://admin.qatfa.ye"
    ],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type", "Cache-Control", "x-amz-*"],
    "ExposeHeaders": ["ETag", "Content-Length", "Accept-Ranges", "Content-Range"],
    "MaxAgeSeconds": 3600
  }
]
```
*(تطبيقات الموبايل الأصلية لا تخضع لقيود CORS في المتصفح، لكن هذا الإعداد ضروري لبيئة الويب ولوحة التحكم، مع عدم استخدام `*` في الإنتاج).*

---

## 9. قائمة الإعدادات اليدوية المطلوبة (لم تُنفذ تلقائياً)
1. **Cloudflare R2**:
   - ربط نطاق Custom Domain (مثل `media.qatfa.com`) بحاوية `qatfa-media` وتعيين `R2_PUBLIC_URL` إليه (عدم استخدام `r2.dev`).
   - تطبيق سياسة CORS أعلاه على الحاوية.
   - التحقق من استجابة `curl -I -H "Range: bytes=0-1023" https://media.qatfa.com/...mp4` لإرجاع `206 Partial Content` و`Accept-Ranges: bytes`.
2. **Supabase / PostgreSQL**:
   - تشغيل المايجريشن `npm run db:migration:run` في `apps/api` لتطبيق `1733900000000-AddProductMediaAndStorePlan`.
3. **Vercel**:
   - إضافة متغيرات `R2_*` و`VIDEO_*` في إعدادات البيئة على Vercel.
   - (اختياري) جدولة Vercel Cron لاستدعاء `POST /api/v1/products/videos/cleanup-orphans` مع ترويسة `x-cron-secret`.
