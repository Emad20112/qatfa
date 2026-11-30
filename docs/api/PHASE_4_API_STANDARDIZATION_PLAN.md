# خطة المرحلة الرابعة: توحيد واجهات API ورفع جاهزيتها للإنتاج
**Phase 4 – API Standardization & Production Readiness Plan**

تاريخ التقرير: 30 نوفمبر 2026  
المعد: Senior Backend Engineer & API Architect / Web & Mobile Security Specialist  
المستودع: `qtfh` (منصة قطفة لتجارة واستكشاف القات في الجمهورية اليمنية)  
الفرع: `main`

---

## 1. ملخص الوضع الحالي (Current State Summary)

تم إجراء تدقيق فني ومعماري وأمني شامل على كافة أجزاء النظام:
1. **الواجهة الخلفية (NestJS / Fastify / TypeORM)**:
   - توجد بنية جيدة لفلتر الاستثناءات `AllExceptionsFilter` والمعترض `TransformInterceptor` في `apps/api/src/common/`.
   - ومع ذلك، تعاني عدة وحدات (وخاصة `AdminController` و`StoresController` و`UsersController` و`ProductsController`) من غياب الـ DTOs والاعتماد على أنواع TypeScript المضمنة (`inline types`) أو `any`، مما يُعطل التحقق من صحة المدخلات وقت التشغيل (`ValidationPipe`).
   - إعدادات CORS في `main.ts` مضبوطة على `origin: true` مع `credentials: true`، وهو خطر أمني فادح (OWASP API8) يعكس أي Origin في بيئة الإنتاج.
   - توثيق Swagger/OpenAPI غير مكتمل؛ معظم المتحكمات تفتقر إلى مزخرفات Swagger (`@ApiTags`, `@ApiOperation`, `@ApiResponse`, `@ApiBody`, `@ApiQuery`).

2. **تطبيق الجوال (Flutter / Dart)**:
   - بنية Dio مهيأة عبر `DioClient` و`SessionInterceptor`، مع حماية السجلات من تسريب الرموز `_redactLog`.
   - المشكلة الجوهرية: في `DropsRepositoryImpl` وبعض خدمات البيانات، يتم التحقق `if (response.data is List)`، بينما الواجهة البرمجية تُعيد استجابة موحدة بصيغة Map: `{ success: true, statusCode: 200, data: [...] }`. هذا الخلل جعل التطبيق يفشل دائماً في قراءة استجابة الخادم الحقيقية والتراجع الصامت للبيانات الوهمية (`MockQatfaData`).
   - عناوين الخادم في `ApiEndpoints.dart` ثابتة على `http://10.0.2.2:3000/api/v1` و`http://localhost:3000/api/v1` عبر بروتوكول HTTP غير المشفر ودون دعم لمتغيرات بيئة البناء (`String.fromEnvironment`).

3. **لوحة التحكم الإدارية (React / TypeScript / Vite)**:
   - تستخدم `apiFetch` في `apps/admin/src/services/api.ts` وتستخلص `payload.data`.
   - تستخدم مسارات نسبية `/api/v1` وتعتمد على Vite Proxy محلياً أو Vercel rewrites، ولكنها تفتقر إلى تكوين بيئة موحد ومرن لبيئات الإنتاج المنفصلة (`VITE_API_BASE_URL`).

---

## 2. المشكلات المكتشفة مع مسارات الملفات والأسطر

| المشكلة | مسار الملف والأسطر | الوصف والأثر |
|---------|-------------------|--------------|
| **CORS مفتوح بالكامل مع Credentials** | `apps/api/src/main.ts:93-97` | استخدام `origin: true` مع `credentials: true` يسمح لأي موقع خبيث بتنفيذ طلبات مصادق عليها نيابة عن المشرف أو المستخدم. |
| **غياب DTOs في لوحة الإدارة** | `apps/api/src/modules/admin/admin.controller.ts:215-487` | استخدام `body: { ... }` كأنواع مضمنة في 10+ مسارات، مما يُبطل عمل `ValidationPipe` ويسمح بحقن حقول غير متوقعة. |
| **استخدام `any` في بيانات المتاجر والمستخدمين** | `apps/api/src/modules/stores/stores.controller.ts:23,35,41,49` <br> `apps/api/src/modules/users/users.controller.ts:18` | استقبال مدخلات مجهولة دون تحقق، مما يعرض النظام لثغرات Mass Assignment. |
| **غياب التحقق في PresignUploadDto** | `apps/api/src/modules/storage/storage.controller.ts:7-11` | كلاس DTO خالي من أي مزخرفات `class-validator`. |
| **خطأ استهلاك استجابة الـ API في فلاتر** | `apps/mobile/lib/data/repositories/drops_repository_impl.dart:54,86,102` | فحص `response.data is List` بدلاً من استخراج `response.data['data']`، مما يمنع استهلاك عروض القطفات الفعلية من الخادم. |
| **عناوين HTTP محلية صلبة في فلاتر** | `apps/mobile/lib/data/services/api_endpoints.dart:6-7` | استخدام `http://10.0.2.2` و`http://localhost` حتى في نسخ Release دون تشفير HTTPS ودون متغيرات بيئة. |
| **غياب توثيق Swagger في معظم Controllers** | `apps/api/src/modules/**.controller.ts` | غياب `@ApiTags`, `@ApiOperation`, `@ApiResponse`، مما يجعل مواصفة OpenAPI غير دقيقة للمطورين والتكاملات. |
| **forbidNonWhitelisted غير مفعّل بحزم** | `apps/api/src/main.ts:121` | السماح بحقول إضافية غير معروفة دون رفض الطلب بـ 400 في بيئة الإنتاج. |

---

## 3. المخاطر الأمنية والتقنية (Security & Technical Risks)

1. **OWASP API3:2023 - Broken Object Property Level Authorization / Mass Assignment**:
   عدم استخدام DTOs محددة بحقول معتمدة ومحققة يسمح للمهاجمين بتمرير معلمات إضافية وتعديل حالات المفرش أو الحسابات.
2. **OWASP API8:2023 - Security Misconfiguration**:
   انعكاس الـ Origin في CORS والسماح ببروتوكول HTTP غير المشفر وعرض تفاصيل غير مرغوبة.
3. **OWASP API4:2023 - Unrestricted Resource Consumption**:
   غياب قيود معتمدة على معلمات الترقيم `limit` في بعض استعلامات الإدارة والبحث.
4. **Data Desynchronization (Silent Fallback)**:
   تطبيق الجوال يعرض عروضاً محلية قديمة لأنه يفشل في قراءة بنية الاستجابة الموحدة.

---

## 4. الشكل الموحد المقترح لعقود API (Standardized Contracts)

### 4.1 استجابة النجاح القياسية (Standard Success Response)
```json
{
  "success": true,
  "statusCode": 200,
  "message": "تمت العملية بنجاح",
  "data": { ... },
  "meta": null,
  "pagination": null,
  "error": null
}
```

### 4.2 استجابة الترقيم القياسية (Paginated Response)
```json
{
  "success": true,
  "statusCode": 200,
  "message": "تم جلب البيانات بنجاح",
  "data": [ ... ],
  "meta": {
    "page": 1,
    "limit": 20,
    "totalItems": 100,
    "totalPages": 5
  },
  "pagination": {
    "nextCursor": "...",
    "hasMore": true,
    "limit": 20
  },
  "error": null
}
```

### 4.3 استجابة الأخطاء الموحدة (Standard Error Response)
```json
{
  "success": false,
  "statusCode": 400,
  "message": "البيانات المدخلة غير صحيحة",
  "data": null,
  "error": {
    "code": "VALIDATION_ERROR",
    "details": ["اسم المستخدم مطلوب"]
  }
}
```

---

## 5. خطة التغييرات المطلوبة (Implementation Plan by Domain)

### 5.1 الباك إند (NestJS):
1. **توحيد الـ DTOs**:
   - إنشاء DTOs موحدة للـ Pagination والـ Filtering والـ Sorting في `src/common/dto/`.
   - استبدال الـ inline types في `admin.controller.ts` بكلاسات DTOs معتمدة ومحققة بـ `class-validator`.
   - استبدال `any` في `stores.controller.ts` بـ `CreateStoreDto`, `UpdateStoreDto`, `ToggleStoreStatusDto`.
   - استبدال `any` في `users.controller.ts` بـ `UpdateProfileDto`.
   - تحديث `PresignUploadDto` في `storage.controller.ts` بمزخرفات التحقق الصارمة.
   - ضبط `ValidationPipe` في `main.ts` لضمان رفض الحقول المجهولة وتطبيق التحويل الآمن `transform: true`.
2. **توحيد استجابات الـ API**:
   - تحسين `TransformInterceptor` و`AllExceptionsFilter` لمواءمة نموذج `error` الموحد مع كود الخطأ وقائمة التفاصيل دون كشف أي أسرار أو تفاصيل داخلية لقاعدة البيانات.
3. **تقييد إعدادات CORS**:
   - دعم متغير البيئة `CORS_ALLOWED_ORIGINS` كقائمة مفصولة بفواصل.
   - في الإنتاج: رفض أي Origin غير موجود في القائمة البيضاء الصريحة.
   - حظر استخدام `origin: true` مع `credentials: true`.
4. **تحديث وتوثيق Swagger**:
   - تزيين جميع وحدات ومسارات النظام بـ `@ApiTags`, `@ApiOperation`, `@ApiResponse`, `@ApiBearerAuth`.
   - توثيق DTOs بنماذج وأمثلة توضيحية خالية من البيانات الحساسة.
   - إعداد خوادم Swagger حسب البيئة مع إبراز خادم HTTPS الإنتاجي.

### 5.2 تطبيق الجوال (Flutter):
1. **توحيد معالجة استجابات الـ API**:
   - إنشاء كلاس موحد `ApiResponse<T>` في `apps/mobile/lib/data/models/api_response.dart` لاستخراج `data` و`meta` و`message` بشكل قياسي وآمن من النوع.
   - تحديث `DropsRepositoryImpl` و`StoresService` و`FeedbackService` لاستخراج البيانات بشكل صحيح من الحقل الموحد `data`.
2. **عناوين الإنتاج وإلزام HTTPS**:
   - تحديث `ApiEndpoints.dart` لقراءة `API_BASE_URL` من متغيرات البيئة أثناء البناء:
     `const String.fromEnvironment('API_BASE_URL', defaultValue: ...)`
   - إضافة تدقيق برمجي في بيئة Release يمنع تشغيل التطبيق على روابط `http://` أو `localhost`.

### 5.3 لوحة التحكم الإدارية (React Admin):
1. **توحيد الأنواع مع الباك إند**:
   - مواءمة استجابة `apiFetch` مع عقود `ApiResponse<T>` الموحدة.
   - إضافة دعم لمتغير البيئة `VITE_API_BASE_URL` لدعم النشر على نطاقات منفصلة مع توفير الرابط النسبي كافتراضي عند وجود Proxy.

---

## 6. خطة الاختبارات والتحقق (Testing & Verification Strategy)

1. **اختبارات الباك إند**:
   - كتابة اختبارات E2E وUnit تغطي:
     - رفض الحقول المجهولة وغير الصالحة في الـ DTOs (HTTP 400).
     - بنية استجابات النجاح والترقيم والأخطاء.
     - سياسة CORS (قبول الـ Origins المصرح بها ورفض الغريبة).
     - توثيق ومواصفات Swagger JSON.
2. **اختبارات فلاتر**:
   - كتابة اختبارات لتحليل `ApiResponse` واستخراج القوائم والكائنات وتجربة أخطاء الشبكة والتحقق من عدم حدوث تراجع وهمي للبيانات المحلية عند نجاح الـ API.
3. **اختبارات لوحة الإدارة**:
   - تشغيل فحص التوافقية والنوع واختبارات سياسة الجلسات.

---

## 7. ترتيب التنفيذ والالتزامات (Execution Sequence & Git Commits)

سيتم تنفيذ المهام بتسلسل منطقي يضمن عدم كسر النظام، مع إنشاء Commit عربي مستقل بعد كل خطوة:
1. `docs: توثيق خطة توحيد واجهات API ورفع جاهزيتها للإنتاج`
2. `feat(api): توحيد عقود DTOs وتفعيل التحقق الصارم في جميع الوحدات`
3. `feat(api): توحيد بنية استجابات API وفلاتر معالجة الاستثناءات`
4. `feat(mobile): توحيد استهلاك استجابات API وضبط عناوين الإنتاج في فلاتر`
5. `feat(admin): توحيد عقود واجهات لوحة التحكم وضبط عناوين الاتصال`
6. `docs(api): توثيق كامل واجهات ومسارات النظام عبر Swagger OpenAPI`
7. `feat(security): تقييد إعدادات CORS وإلزام HTTPS وحماية بيئة الإنتاج`
8. `test: إضافة اختبارات شاملة لتوحيد API وسياسات الأمان`
9. `docs: التقرير النهائي للمرحلة الرابعة وتحقيق معايير القبول`
