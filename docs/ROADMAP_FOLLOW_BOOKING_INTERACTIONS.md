# خطة تطوير: المتابعة + طلب الحجز + مركز تفاعلات البائع

> **الحالة:** خطة معتمدة للتنفيذ (مرجع تنفيذي، لا وثيقة تسويقية).
> **النطاق:** الباك اند (`apps/api`)، قاعدة البيانات (PostgreSQL + TypeORM)، تطبيق Flutter (`apps/mobile`)، لوحة التحكم (`apps/admin`) عند الحاجة.
> **آخر تحديث:** 2026-11-30

---

## 0. ملخص تنفيذي

نبني ثلاث قدرات مترابطة:

1. **المتابعة (Follow):** متابعة متجر/مقاوتي، وطلب حجز من منتجاته.
2. **طلب الحجز (Booking Request):** نيّة موثّقة تُرسل للبائع عبر إشعار داخل التطبيق أو واتساب أو SMS. **ليست** حجزاً مالياً، ولا تُخصم منها كمية.
3. **مركز تفاعلات البائع:** شاشة تحل مكان «حجوزاتي» عند البائع، وتعرض: طلبات الحجز، التقييمات، البلاغات، المفضلة، عدد المشاهدات، المتابعين.

وفي الخلف نُهيّئ — **بالتصميم فقط، دون تنفيذ** — لميزتين مستقبليتين:

4. **العرض الجماعي للبائع:** إرسال عرض/إشعار إلى من تابعه + قيّمه + أضاف منتجه أو متجره للمفضلة.
5. **عرض المتاجر في الشاشة الرئيسية للمشتري:** قسم متاجر مميّزة بجانب قسم القطفات.

### القرارات المحسومة (غير قابلة للنقاش أثناء التنفيذ)

| #   | القرار                                                                                                                                                                                                                                                | السبب                                                                   |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| D1  | **لا يوجد حقل «كمية» في الحجوزات إطلاقاً.** الحجز = النوع + الصنف (الجودة) + الوحدة + السعر + ملاحظة.                                                                                                                                                 | لا توجد ميزة كمية في المنتج أصلاً؛ وجودها يخلق واجهة تكذب على المستخدم. |
| D2  | لا «حجز مالي»، لا دفع، لا خصم مخزون.                                                                                                                                                                                                                  | البيع كاش في المفرش، والتواصل بين المشتري والبائع.                      |
| D3  | لا تُعرض حالات «مكتمل» أو «قيد المراجعة» للمشتري. الحالات الحقيقية فقط: `SENT` → `SEEN` → (`EXPIRED` / `WITHDRAWN`).                                                                                                                                  | المنصة لا تعرف نتيجة التواصل، فلا تدّعيها.                              |
| D4  | **لا إعادة هيكلة لمعمارية Flutter.** نستخدم نفس الطبقات القائمة حرفياً: `logic/blocs` (flutter_bloc) للتدفقات العامة، و`ui/features/<feature>/view_models` (ChangeNotifier) لشاشات الميزات، و`data/services` + `data/repositories` + `domain/models`. | تقليل المخاطر وحجم الديف، واحترام قرار المستخدم.                        |
| D5  | الخادم هو مصدر الحقيقة الوحيد. لا `MockQatfaData` في أي مسار جديد.                                                                                                                                                                                    | كل الميزات الجديدة تُقرأ من API.                                        |
| D6  | لا Push عبر Firebase في هذه المرحلة (الحزمة غير موجودة في المشروع). الإشعار داخل التطبيق + واتساب Deep Link فقط.                                                                                                                                      | لا نضيف اعتمادية ثقيلة دون طلب صريح.                                    |
| D7  | كل القوائم cursor pagination + Redis cache. كل العدّادات أعمدة مُشتقة عبر Trigger.                                                                                                                                                                    | الأداء على شبكات 3G وأجهزة ضعيفة.                                       |

---

## 1. خط الأساس الحالي (ما وجدته فعلياً في الكود)

### 1.1 قاعدة البيانات

| الكيان             | الحالة            | ما يخصنا                                                                                 |
| ------------------ | ----------------- | ---------------------------------------------------------------------------------------- |
| `users`            | موجود             | `phone_number` فريد، `role`, `fcm_token`, `token_version`                                |
| `stores`           | موجود             | `followers_count`, `average_rating`, `ratings_count`, `is_open_now`, `slug`              |
| `products`         | موجود             | `qat_type`, `quality_grade`, `price_unit`, `stock_status`, `stock_quantity`, `drop_date` |
| `reviews`          | موجود             | `UNIQUE(user_id, store_id)` — تقييم واحد للمتجر، **بلا `is_approved`**                   |
| `reports`          | موجود             | `UNIQUE(user_id, target_type, target_id)`                                                |
| `lead_clicks`      | موجود لكن **ميت** | لا يكتب فيه أحد، ولا تقرأه الإحصاءات                                                     |
| `store_followers`  | ❌ غير موجود      | مطلوب                                                                                    |
| `favorites`        | ❌ غير موجود      | مطلوب                                                                                    |
| `booking_requests` | ❌ غير موجود      | مطلوب                                                                                    |
| `product_views`    | ❌ غير موجود      | مطلوب                                                                                    |
| `notifications`    | ❌ غير موجود      | مطلوب                                                                                    |

> **مهم:** `apps/api/src/database/config/resolve-migrations.ts` يُنفّذ ملفات `.ts`/`.js` فقط، وملفات `.sql` الحالية (مثل `20261129-create-user-sessions.sql`) **مرجعية ولا تُنفَّذ تلقائياً**. كل Migration جديدة يجب أن تكون TypeScript.

### 1.2 الباك اند

- `StoresService.findAll` — cursor على `createdAt` + Redis 60s، يُرجع المتاجر **المفتوحة فقط**.
- `StoresService.findBySlugOrId` — يجلب المتجر + **20 منتجاً فقط** بلا ترقيم (سنحتاج مسار منتجات مرقّم).
- `ProductsService` — cursor keyset ممتاز، `normalizeArabic` مطبّق في البحث.
- `FeedbackService` — تقييمات/بلاغات حقيقية، لكن **لا يحدّث `stores.average_rating`**.
- `RedisService` — rate limit ذري + fallback في الذاكرة + `invalidateStore/invalidateMarket`. **جاهز للاستخدام.**
- `TransformInterceptor` — يغلّف كل رد في `{ success, statusCode, message, data, meta, pagination }` + ETag.
- `AdminService` — الحجوزات كلها مصفوفة وهمية في الذاكرة (`bk-1..bk-4`)، والإحصاءات أرقام صلبة.

### 1.3 تطبيق Flutter — المعمارية التي سنلتزم بها

```
lib/
├── main.dart                  MultiBlocProvider: CitySelectorBloc, DropsFeedBloc, MarketsBloc
├── app/                       app_router.dart, main_shell_screen.dart
├── core/                      theme, widgets, utils, responsive, constants
├── logic/blocs/               ← flutter_bloc (تدفقات عامة)
├── data/
│   ├── models/                qatfa_models.dart, drop_model.dart, auth_models.dart
│   ├── services/              DioClient, api_endpoints, auth_session, feedback_service, ...
│   └── repositories/          qatfa_repositories.dart (عقود), qatfa_repositories_impl.dart
├── domain/models/             booking_models, profile_models, seller_models
└── ui/features/<feature>/
    ├── views/                 الشاشات
    └── view_models/           ChangeNotifier ViewModels
```

**قاعدة الالتزام:** أي ميزة جديدة = `domain/models` + `data/services` + `data/repositories` + `ui/features/<x>/view_models` + `ui/features/<x>/views`. أما التدفقات التي تظهر في الشاشة الرئيسية (مثل قسم المتاجر) فتُضاف كـ **Bloc جديد في `logic/blocs`** ويُسجَّل في `MultiBlocProvider` بنفس نمط `DropsFeedBloc`. **لا DI جديد، لا Riverpod، لا GetIt، لا إعادة تنظيم مجلدات.**

---

## 2. التغيير الأول: حذف «الكمية» نهائياً من الحجوزات

### 2.1 مبدأ التصميم

نموذج الحجز يصبح: **النوع (`qatType`) + الصنف/الجودة (`qualityGrade`) + الوحدة (`priceUnit`) + السعر (`price`) + ملاحظة اختيارية + قناة التواصل**. لا `quantity` بأي شكل، لا في DB، لا في DTO، لا في الواجهة، لا في رسالة واتساب.

### 2.2 الملفات المتأثرة (قائمة تنفيذ دقيقة)

| الملف                                                             | السطر/الموضع       | التغيير                                                             |
| ----------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------- |
| `apps/mobile/lib/domain/models/booking_models.dart`               | 19, 35, 52, 68     | حذف `quantity` من الحقول و`copyWith` والـ constructor               |
| `apps/mobile/lib/core/widgets/cards/booking_card.dart`            | 14, 30, 107-110    | حذف الحقل والافتراضي `'1 حزمة (كيلو)'` وسطر «الكمية: …»             |
| `apps/mobile/lib/data/services/bookings_service.dart`             | 14, 28, 42         | حذف `quantity:` من البيانات (وسيُستبدل الملف كلياً في المرحلة 5)    |
| `apps/mobile/lib/core/utils/whatsapp_helper.dart`                 | 84, 95             | حذف معامل `quantity` وسطر `📦 الكمية:`                              |
| `apps/mobile/lib/ui/features/bookings/views/bookings_screen.dart` | 153, 178, 410, 437 | حذف تمرير الكمية، واستبدال «السعر المتفق عليه (الكمية)» بـ «الوحدة» |
| `apps/mobile/test/whatsapp_booking_test.dart`                     | 86, 94             | حذف `quantity:` وحذف توقّع `📦 الكمية: 2 حزمة`                      |
| `apps/mobile/test/seller_bookings_profile_test.dart`              | 218                | تحديث توقّع الإجمالي بعد إزالة أي احتساب كمية (الإجمالي سعري فقط)   |

### 2.3 ما لا نلمسه الآن

- `products.stock_quantity`: العمود يبقى (لا كسر للمخطط)، لكن **يُزال من DTO والواجهة** ولا يُستخدم في أي مسار حجز. يُسجَّل كـ «مهجور» ويُسقط في Migration لاحقة بعد نسخة احتياطية.
- `StockStatus` (`AVAILABLE` / `LOW_STOCK` / `SOLD_OUT`) يبقى — فهو «توفر» لا «كمية».
- نص «نفدت الكمية» في شارات المخزون يبقى (تسمية حالة، لا رقم).

### 2.4 معيار القبول

- `grep -rn "quantity" apps/mobile/lib` لا يُرجع أي نتيجة في مسار الحجوزات.
- `grep -rn "الكمية:" apps/mobile/lib` لا يُرجع سوى شارات حالة المخزون.
- `flutter test` ينجح، ورسالة واتساب لا تحتوي سطر الكمية.

---

## 3. قاعدة البيانات: الكيانات والـ Migrations

> كل ما يلي TypeScript Migrations في `apps/api/src/database/migrations/`. مع إضافة الكيانات إلى `apps/api/src/database/index.ts` (`AllEntities`) وإلى `InMemoryStore` + `uuidEntities` في `apps/api/src/database/in-memory-database.module.ts` حتى لا تنكسر الاختبارات.

### 3.1 `store_followers`

```sql
CREATE TABLE store_followers (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  store_id   uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_follow UNIQUE (user_id, store_id)
);
CREATE INDEX idx_follow_user  ON store_followers (user_id, created_at DESC);
CREATE INDEX idx_follow_store ON store_followers (store_id, created_at DESC);

CREATE OR REPLACE FUNCTION fn_sync_followers_count() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE stores SET followers_count = followers_count + 1 WHERE id = NEW.store_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE stores SET followers_count = GREATEST(followers_count - 1, 0) WHERE id = OLD.store_id;
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_followers
AFTER INSERT OR DELETE ON store_followers
FOR EACH ROW EXECUTE FUNCTION fn_sync_followers_count();
```

**قاعدة صارمة:** العدّاد يُدار في DB فقط. لا كود يكتب `followers_count` مباشرة.

### 3.2 `favorites` (متجر أو منتج)

```sql
CREATE TABLE favorites (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type varchar(10) NOT NULL CHECK (target_type IN ('STORE','PRODUCT')),
  target_id   uuid NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_favorite UNIQUE (user_id, target_type, target_id)
);
CREATE INDEX idx_fav_target ON favorites (target_type, target_id);
CREATE INDEX idx_fav_user   ON favorites (user_id, created_at DESC);
```

> `target_id` polymorphic بلا FK. الحماية من التحقق في الخدمة (وجود المنتج/المتجر) + حذف المفضلة عند حذف المنتج (Trigger اختياري أو `ON DELETE` في مسار الحذف).

### 3.3 `booking_requests` — **بلا كمية**

```sql
CREATE TABLE booking_requests (
  id             uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference_code varchar(24) NOT NULL UNIQUE,          -- QTF-2026-7F3K9A (عشوائي)
  buyer_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  store_id       uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  product_id     uuid REFERENCES products(id) ON DELETE SET NULL,

  -- لقطة (snapshot) وقت الطلب — السعر/العنوان قد يتغيّران لاحقاً
  product_title  varchar(150) NOT NULL,
  qat_type       varchar(60)  NOT NULL,
  quality_grade  varchar(50)  NOT NULL,
  price_unit     varchar(50)  NOT NULL,                -- حبة / قبضة / قلايد / كيس / كيلو
  agreed_price   numeric(12,2) NOT NULL,

  note           varchar(300),
  contact_pref   varchar(10) NOT NULL DEFAULT 'APP'
                 CHECK (contact_pref IN ('APP','WHATSAPP','SMS')),
  status         varchar(12) NOT NULL DEFAULT 'SENT'
                 CHECK (status IN ('SENT','SEEN','EXPIRED','WITHDRAWN')),
  seen_at        timestamptz,
  expires_at     timestamptz NOT NULL DEFAULT now() + interval '14 days',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_br_buyer ON booking_requests (buyer_id, created_at DESC);
CREATE INDEX idx_br_store ON booking_requests (store_id, status, created_at DESC);
CREATE INDEX idx_br_expiry ON booking_requests (expires_at) WHERE status IN ('SENT','SEEN');

-- منع طلبين متطابقين لنفس المشتري/المنتج في نفس اليوم
CREATE UNIQUE INDEX uq_br_recent ON booking_requests
  (buyer_id, product_id, date_trunc('day', created_at))
  WHERE status IN ('SENT','SEEN');
```

**لماذا Snapshot؟** لو حذف البائع المنتج أو غيّر السعر، يجب أن يظل المشتري يرى ما طلبه فعلاً. `product_id` يبقى `SET NULL` حتى لا يُحذف الطلب مع المنتج.

**لماذا `reference_code` عشوائي؟** الكود الحالي `WhatsAppBookingHelper.generateBookingCode` مشتق من `product.id` → كل ضغطات الحجز على نفس القطفة تُنتج نفس الكود، فلا تتبّع. الجديد: `crypto.randomBytes(5)` → Base32 → `QTF-2026-XXXXXX` (فريد، غير قابل للاستنتاج).

### 3.4 `product_views` + `product_view_daily`

```sql
CREATE TABLE product_views (
  id         bigserial PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  store_id   uuid NOT NULL,
  viewer_key varchar(64) NOT NULL,   -- hash(userId) أو hash(ip+ua) للزائر
  viewed_on  date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_view_day UNIQUE (product_id, viewer_key, viewed_on)
);
CREATE INDEX idx_views_store_day ON product_views (store_id, viewed_on);

CREATE TABLE product_view_daily (
  store_id   uuid NOT NULL,
  product_id uuid NOT NULL,
  day        date NOT NULL,
  views      int  NOT NULL DEFAULT 0,
  PRIMARY KEY (store_id, product_id, day)
);
```

**آلية الكتابة:** `INSERT ... ON CONFLICT DO NOTHING` على `product_views`؛ وعند نجاح الإدخال فقط، `INSERT ... ON CONFLICT (store_id, product_id, day) DO UPDATE SET views = views + 1`. الزيارة المكرّرة من نفس الجهاز في نفس اليوم = صفر كتابة إضافية.

### 3.5 `notifications`

```sql
CREATE TABLE notifications (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       varchar(32) NOT NULL,   -- NEW_BOOKING_REQUEST | REQUEST_SEEN | NEW_FOLLOWER | NEW_REVIEW | SELLER_OFFER
  title      varchar(120) NOT NULL,
  body       varchar(500) NOT NULL,
  data       jsonb,                  -- { storeId, bookingId, deepLink }
  is_read    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_notif_user_unread ON notifications (user_id, is_read, created_at DESC);
```

> الإشعار يُنشأ **داخل نفس transaction** الخاص بإنشاء طلب الحجز. لا طلب بلا إشعار.

### 3.6 إصلاح `reviews` + مزامنة متوسط التقييم

```sql
ALTER TABLE reviews
  ADD COLUMN IF NOT EXISTS is_approved boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS tags text[];

CREATE OR REPLACE FUNCTION fn_sync_store_rating() RETURNS TRIGGER AS $$
DECLARE sid uuid;
BEGIN
  sid := COALESCE(NEW.store_id, OLD.store_id);
  UPDATE stores SET
    average_rating = COALESCE((SELECT ROUND(AVG(rating)::numeric,2) FROM reviews
                               WHERE store_id = sid AND is_approved), 0),
    ratings_count  = (SELECT COUNT(*) FROM reviews WHERE store_id = sid AND is_approved)
  WHERE id = sid;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_store_rating
AFTER INSERT OR UPDATE OF rating, is_approved OR DELETE ON reviews
FOR EACH ROW EXECUTE FUNCTION fn_sync_store_rating();
```

**قرار:** نُبقي `UNIQUE(user_id, store_id)` — تقييم واحد لكل متجر. هذا يمنع التلاعب، ويعني أن التقييم «للمتجر» لا «لحجز». لذلك يُحذف `userRating`/`userReviewNote` من نموذج الحجز (يوحي بعلاقة غير موجودة).

### 3.7 هيكل مستقبلي جاهز: العرض الجماعي

**لا يُنفَّذ الآن** — يُنشأ التصميم فقط، لأن الجداول لا تُبنى بلا قرار تنفيذي:

```sql
-- (مستقبلي) حملات عروض البائع
CREATE TABLE seller_broadcasts (
  id           uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  store_id     uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  product_id   uuid REFERENCES products(id) ON DELETE SET NULL,
  title        varchar(120) NOT NULL,
  body         varchar(500) NOT NULL,
  audience     varchar(24) NOT NULL,  -- FOLLOWERS | REVIEWERS | FAVORITERS | ALL_INTERACTED
  channel      varchar(16) NOT NULL DEFAULT 'APP',  -- APP | WHATSAPP_DEEPLINK
  recipients_count int NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- (مستقبلي) قائمة المستلمين المجمّدة وقت الإرسال
CREATE TABLE seller_broadcast_recipients (
  id           bigserial PRIMARY KEY,
  broadcast_id uuid NOT NULL REFERENCES seller_broadcasts(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delivered_at timestamptz,
  CONSTRAINT uq_broadcast_recipient UNIQUE (broadcast_id, user_id)
);
```

**لماذا تجميد المستلمين؟** لأن جمهور «من قيّمني» يتغيّر؛ يجب أن نعرف بالضبط من استلم العرض، لأغراض الإحصاء ومنع التكرار.

---

## 4. واجهات API الجديدة

### 4.1 المتابعة

| Method | Path                   | Auth   | ملاحظات                                                                                   |
| ------ | ---------------------- | ------ | ----------------------------------------------------------------------------------------- |
| `POST` | `/stores/:id/follow`   | JWT    | **Toggle idempotent** → `{ isFollowing, followersCount }`. ممنوع متابعة متجرك (403).      |
| `GET`  | `/me/following`        | JWT    | cursor، يرجّع المتاجر مع آخر منتجين وحالة الفتح.                                          |
| `GET`  | `/stores/:id/products` | Public | **مطلوب**: منتجات المتجر بترقيم cursor (بديل `findBySlugOrId` الذي يحدّ بـ 20 بلا ترقيم). |

**ضوابط:** `rateLimit('follow:'+userId, 30, 60)`، وإبطال `store:detail:{id}` + `stores:*` بعد التغيير عبر `redisService.invalidateStore`. لا إشعار عند المتابعة (ضجيج) — فقط عدّاد.

### 4.2 طلب الحجز

| Method  | Path                              | Auth         | ملاحظات                                  |
| ------- | --------------------------------- | ------------ | ---------------------------------------- |
| `POST`  | `/bookings/requests`              | JWT          | **بلا كمية**. تحقق كامل أدناه.           |
| `GET`   | `/bookings/requests/me`           | JWT          | آخر 20، آخر 14 يوماً فقط، بترقيم cursor. |
| `PATCH` | `/bookings/requests/:id/withdraw` | JWT (المالك) | `SENT/SEEN → WITHDRAWN` فقط.             |
| `GET`   | `/bookings/requests/inbox`        | JWT (SELLER) | طلبات متجره، فلتر `status`، cursor.      |
| `PATCH` | `/bookings/requests/:id/seen`     | JWT (SELLER) | `SENT → SEEN` فقط (لا رجوع).             |

**DTO (`CreateBookingRequestDto`) — بلا حقل كمية:**

```ts
class CreateBookingRequestDto {
  @IsUUID() productId: string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
  @IsIn(["APP", "WHATSAPP", "SMS"]) contactPref: "APP" | "WHATSAPP" | "SMS";
  // لا quantity. لا سعر من العميل (يُؤخذ من المنتج = مصدر الحقيقة).
}
```

**التحقق في الخدمة (أهم نقطة أمنية):**

```ts
const product = await productRepo.findOne({
  where: { id: dto.productId, isActive: true },
  relations: ["store"],
});
if (!product) throw new NotFoundException("القطفة غير متاحة");
if (product.store.userId === user.id)
  throw new ForbiddenException("لا يمكنك طلب حجز من متجرك");
if (!product.store.isOpenNow) throw new ConflictException("المفرش مغلق حالياً");

// السعر والوحدة والنوع من المنتج — لا من العميل
const snapshot = {
  productTitle: product.title,
  qatType: product.qatType,
  qualityGrade: product.qualityGrade,
  priceUnit: product.priceUnit,
  agreedPrice: product.price,
};
```

**Idempotency:** هيدر `Idempotency-Key` اختياري يُخزَّن في Redis 10 دقائق → يمنع الضغط المزدوج على شبكة ضعيفة. إضافة إلى قيد `uq_br_recent` في DB كحزام ثانٍ.

**الإرسال:** الخادم **لا يرسل** واتساب/SMS. يُرجع `contact_pref` وتفاصيل الرسالة الجاهزة، والعميل يفتح الـ Deep Link. هذا يمنع أي تكلفة أو مفتاح مزوّد، ويجعل الإشعار داخل التطبيق هو القناة المضمونة.

### 4.3 تسجيل المشاهدة والنقر

| Method | Path                 | Auth         | ملاحظات                                                                                              |
| ------ | -------------------- | ------------ | ---------------------------------------------------------------------------------------------------- |
| `POST` | `/products/:id/view` | Public       | Fire-and-forget. `viewer_key = hash(userId ?? ip+ua)`. Rate limit 60/دقيقة/IP.                       |
| `POST` | `/leads`             | Optional JWT | يكتب في `lead_clicks` عند ضغط واتساب/اتصال. **هذا يُفعّل الجدول الميت** ويجعل إحصاءات اللوحة حقيقية. |

### 4.4 مركز تفاعلات البائع

| Method | Path                             | يرجع                                                                                                                                      |
| ------ | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/seller/interactions/summary`   | `{ followers, newFollowers7d, productViews7d, favorites, reviews, avgRating, reportsOpen, requestsNew }` — استعلام واحد مجمّع + Redis 60s |
| `GET`  | `/seller/interactions/views`     | أعلى المنتجات مشاهدة (7/30 يوم) من `product_view_daily`                                                                                   |
| `GET`  | `/seller/interactions/favorites` | عدّاد المفضلة لكل منتج (أرقام فقط، لا هويات)                                                                                              |
| `GET`  | `/seller/interactions/leads`     | من `lead_clicks` (واتساب/اتصال)                                                                                                           |
| `GET`  | `/seller/interactions/reviews`   | التقييمات (`is_approved = true`)                                                                                                          |
| `GET`  | `/seller/interactions/reports`   | البلاغات على منتجاته                                                                                                                      |
| `GET`  | `/seller/interactions/followers` | المتابعون (الاسم الأول + تاريخ)                                                                                                           |

**حماية:** `@Roles(SELLER, ADMIN)` + تحقق `store.userId === user.id` في **كل** مسار. لا يكفي وجود الدور.

### 4.5 (مستقبلي) العرض الجماعي

```
POST /seller/offers
  body: { title, body, audience: 'FOLLOWERS'|'REVIEWERS'|'FAVORITERS'|'ALL_INTERACTED', productId? }
  → يُجمّد المستلمين في seller_broadcast_recipients داخل transaction
  → يُنشئ صفوف notifications (batch insert، دفعات 1000)
GET  /seller/offers            → تاريخ الحملات
GET  /seller/offers/:id/stats  → { recipients, delivered, read }
```

**قيود تصميمية الآن (لأنها تؤثر على الجداول):**

- **حد أقصى 1 حملة لكل متجر كل 24 ساعة** (Rate limit + فحص DB) — منع الإزعاج.
- **حد أقصى 5000 مستلم لكل حملة** في المرحلة الأولى — batch insert، لا حلقة واحدة.
- **لا هواتف في الحملة**: العرض داخل التطبيق فقط. واتساب يبقى Deep Link فردي يدوي.
- **منع التكرار**: `uq_broadcast_recipient`.
- **قابلية الإلغاء**: `notifications.type = 'SELLER_OFFER'` يمكن تصفيتها/كتمها من إعدادات المستخدم لاحقاً.

---

## 5. تطبيق Flutter — بلا إعادة هيكلة

### 5.1 الطبقات الجديدة (بنفس الأنماط القائمة)

```
lib/
├── domain/models/
│   ├── store_profile_models.dart      ← StoreProfile, StoreReview, StoreProductCard
│   ├── booking_request_models.dart    ← BookingRequest (بلا كمية)
│   ├── interaction_models.dart        ← SellerInteractionsSummary, ProductViewStat, ...
│   └── notification_models.dart
├── data/services/
│   ├── stores_service.dart            ← توسيع الملف الحالي (follow, products, profile)
│   ├── bookings_service.dart          ← إعادة كتابة كاملة (HTTP)
│   ├── interactions_service.dart
│   ├── notifications_service.dart
│   └── view_tracking_service.dart
├── data/repositories/
│   ├── stores_repository.dart
│   ├── bookings_repository.dart       ← نفس الواجهة، تنفيذ جديد
│   └── interactions_repository.dart
└── ui/features/
    ├── store_profile/{views,view_models}/
    ├── bookings/{views,view_models}/          ← تعديل
    ├── seller_interactions/{views,view_models}/
    └── notifications/{views,view_models}/
```

> كل خدمة تستخدم `DioClient` القائم (يضيف Authorization وتجديد 401 تلقائياً)، وتُرجع `NetworkException` الموحّد. كل ViewModel يورث `ChangeNotifier` ويُدار كما في `BookingsViewModel` (بما فيه `_ownsViewModel`/`dispose`).

### 5.2 الشاشات

| الشاشة                     | الحالة     | التفاصيل                                                                                                                                                                                                                 |
| -------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `StoreProfileScreen`       | جديدة      | `CustomScrollView`: غلاف + شعار + bio + تقييم + عدد متابعين + زر متابعة + `SliverGrid` منتجات (cursor) + تقييمات. تُفتح من بطاقة المنتج ومن بطاقة المتجر.                                                                |
| `BookingRequestSheet`      | جديدة      | `showModalBottomSheet` + `Form` + `_formKey.currentState!.validate()` (حسب دليل UI/UX). المحتوى: النوع/الصنف/الوحدة (قراءة فقط من المنتج) + السعر + ملاحظة + قناة التواصل + زر إرسال بحالة تحميل. **لا Stepper للكمية.** |
| `BookingsScreen` (مشتري)   | تعديل      | قائمة آخر الطلبات فقط + شارات `أُرسل` / `شوهد` / `انتهت` + زر سحب + زر «تذكير واتساب». حذف تبويب «مكتمل». إضافة حالة خطأ + `RefreshIndicator`.                                                                           |
| `SellerInteractionsScreen` | جديدة      | 5 بطاقات KPI + تبويبات: طلبات / مشاهدات / مفضلة / تقييمات / بلاغات / متابعون.                                                                                                                                            |
| `NotificationsSheet`       | جديدة      | من أيقونة الجرس، cursor، mark-as-read.                                                                                                                                                                                   |
| `MainShellScreen`          | تعديل      | index 2 → `isSeller ? SellerInteractionsScreen : BookingsScreen`. الحفاظ على الحالة عبر `AutomaticKeepAliveClientMixin`.                                                                                                 |
| `HomeScreen`               | تعديل لاحق | قسم «متاجر مميزة» (المرحلة 8) — يُصمَّم الآن، يُنفَّذ لاحقاً.                                                                                                                                                            |

### 5.3 تبديل تبويب الحجوزات حسب الدور

`main_shell_screen.dart` يستخدم `IndexedStack` يبني الأربعة معاً. سنُبقي `IndexedStack` (لا تغيير معماري)، لكن:

```dart
IndexedStack(
  index: _currentIndex,
  children: [
    HomeScreen(...),
    const MarketsScreen(),
    // نفس الموضع (index 2) — يتغيّر المحتوى حسب الدور
    _bookingsTab(),
    ProfileScreen(...),
  ],
)

Widget _bookingsTab() {
  final isSeller = AuthSession.instance.currentUser?.isSeller ?? false;
  return isSeller ? const SellerInteractionsScreen() : const BookingsScreen();
}
```

مع `AutomaticKeepAliveClientMixin` على الشاشتين لتفادي إعادة الجلب عند كل تبديل، وعدم بدء طلب شبكة في `initState` قبل التفعيل الأول.

### 5.4 تتبع المشاهدات دون إغراق الشبكة

```dart
class ViewTrackingService {
  final Map<String, DateTime> _recent = {};
  Future<void> trackProduct(String productId) async {
    final last = _recent[productId];
    if (last != null && DateTime.now().difference(last) < const Duration(hours: 6)) return;
    _recent[productId] = DateTime.now();
    unawaited(_post(productId)); // لا ننتظر
  }
}
```

مع كاش `SharedPreferences` (المتاح) لتفادي الإرسال بعد إعادة التشغيل. لا `connectivity_plus` (غير موجود في المشروع) — نتعامل مع فشل الشبكة بصمت، والتتبع غير حرج.

### 5.5 إصلاحات إلزامية ضمن النطاق

| #   | الملف                      | المشكلة                                                                        | الإصلاح                                                                     |
| --- | -------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| F1  | `whatsapp_helper.dart`     | `generateBookingCode` مشتق من `product.id` → كود غير فريد                      | يُحذف توليد الكود محلياً؛ الكود يأتي من الخادم                              |
| F2  | `bookings_view_model.dart` | `totalValueYer` يجمع كل الحجوزات بلا تمييز                                     | يُحسب على الطلبات النشطة فقط، ويُعاد تسميته `activeValueYer`                |
| F3  | `profile_service.dart`     | `activeBookingsCount: 0` دائماً                                                | يُربط بـ `/users/me` أو `/bookings/requests/me?countOnly=true`              |
| F4  | `feedback_service.dart`    | يُعيد `success: true` عند فشل الشبكة (سطور 45-55، 116-120) — يكذب على المستخدم | حذف الـ fallback المزيف أو إرجاع `success: false` مع إمكانية إعادة المحاولة |
| F5  | `feedback_service.dart`    | يقرأ `alreadyReported` والخادم يُرجع `hasReported`                             | تصحيح اسم الحقل                                                             |
| F6  | `main.ts:107`              | exclude لـ `/bookings` بلا معنى مع `@Controller("admin")`                      | إزالة السطر                                                                 |
| F7  | `admin.service.ts`         | حجوزات وهمية + `12476 +` + `1846 +`                                            | استبدالها بقراءة `booking_requests` الحقيقية في المرحلة 7                   |

---

## 6. الأداء: كيف نضمنه

| المخاطرة                   | الحل                                          | الأثر                       |
| -------------------------- | --------------------------------------------- | --------------------------- |
| `COUNT(*)` في كل بطاقة     | أعمدة مُشتقة + Trigger                        | قراءة O(1)                  |
| لوحة البائع تستعلم 7 جداول | استعلام مجمّع واحد + Redis 60s                | طلب واحد، < 50ms من الكاش   |
| جدول مشاهدات ينمو بلا حد   | dedupe يومي + `product_view_daily`            | كتابة ≈ عدد الزوار الفريدين |
| طلبات مكررة على شبكة ضعيفة | `Idempotency-Key` + `uq_br_recent`            | صفر تكرار                   |
| قوائم بلا نهاية            | cursor على كل المسارات                        | لا `OFFSET`                 |
| كاش قديم بعد متابعة/طلب    | إبطال `store:{id}` + `interactions:{storeId}` | طزاجة ≤ TTL                 |
| Redis معطّل                | `RedisService` يملك fallback في الذاكرة       | يعمل بلا Redis              |
| جداول أحداث ضخمة           | partitioning شهري لاحقاً                      | مؤجل بوعي                   |

**قاعدة:** لا `JOIN` في مسار القوائم. البطاقة تحتاج أعمدة مسطّحة أو كاش.

---

## 7. الأمان والخصوصية

| #   | التهديد                         | الضابط                                                                                                                |
| --- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1   | spam المتابعة                   | `rateLimit` + `UNIQUE`                                                                                                |
| 2   | طلب حجز لمنتج محذوف/متجر مغلق   | تحقق `isActive` + `isOpenNow` في الخادم                                                                               |
| 3   | طلب حجز من صاحب المتجر          | `ForbiddenException`                                                                                                  |
| 4   | انتحال هوية المشتري             | `buyer_id` من JWT فقط                                                                                                 |
| 5   | IDOR على `booking_requests/:id` | UUID + تحقق ملكية في كل `PATCH`                                                                                       |
| 6   | تضخيم المشاهدات                 | dedupe + rate limit                                                                                                   |
| 7   | كشف هوية من شاهد/فضّل           | **أرقام فقط، لا هويات**                                                                                               |
| 8   | تسريب رقم المشتري               | يُكشف فقط للبائع بعد طلب صريح، ويُقنَّع في القوائم بـ `maskPhoneNumber` (الموجود في `common/utils/redaction.util.ts`) |
| 9   | إساءة SMS                       | لا إرسال من الخادم                                                                                                    |
| 10  | قيم `contact_pref` عشوائية      | `@IsIn` في DTO                                                                                                        |
| 11  | إشعارات مزيّفة                  | تُنشأ في الخادم فقط                                                                                                   |
| 12  | سعر مُزوَّر من العميل           | السعر من المنتج، لا من الطلب                                                                                          |

> المشروع لا يستخدم Supabase، فلا RLS. **كل التحقق في الخدمة** — لا حزام أمان ثانٍ.

---

## 8. الاختبارات المطلوبة

| الطبقة         | الحالة   | التفاصيل                                                                                       |
| -------------- | -------- | ---------------------------------------------------------------------------------------------- |
| Unit (API)     | متابعة   | toggle مرتين لا يزيد العدّاد؛ إلغاء ينقصه؛ متابعة متجرك = 403                                  |
| Unit (API)     | حجز      | طلبان متطابقان = 409؛ منتج مغلق = 409؛ طلب من صاحب المتجر = 403؛ الإشعار يُنشأ دائماً          |
| Unit (API)     | كود      | `reference_code` فريد وغير مشتق من `product.id`                                                |
| e2e (API)      | كامل     | مشتري: متابعة → طلب → يرى في `me`؛ بائع: يرى في `inbox` ويعلّم `seen`                          |
| DB             | Triggers | `INSERT/DELETE` متتالي على `store_followers` و`reviews` يُنتج عدّادات صحيحة                    |
| Flutter widget | شاشات    | `BookingsScreen` بحالاتها الأربع؛ `SellerInteractionsScreen`؛ تبديل الدور في `MainShellScreen` |
| Flutter widget | حجز      | `BookingRequestSheet` يتحقق قبل الإرسال، ويعرض حالة تحميل                                      |
| أمني           | يدوي/آلي | قراءة inbox متجر آخر؛ طلب بملكية مزيفة؛ spam على `/products/:id/view`                          |

**أوامر التحقق:** `pnpm run test` + `pnpm run lint` + `flutter analyze` + `dart format`.

---

## 9. المراحل والجدول

| #     | المرحلة                       | المدة    | المخرجات                                                                        | معيار القبول                                         |
| ----- | ----------------------------- | -------- | ------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **1** | حذف الكمية (D1)               | 0.5 يوم  | تعديل 7 ملفات + الاختبارات                                                      | `grep quantity` نظيف، الاختبارات خضراء               |
| **2** | Migrations + الكيانات         | 2-3 أيام | 6 جداول + Triggers + تحديث `AllEntities`/`InMemoryStore`                        | `migration-runner --show` بلا معلّق، `--revert` يعمل |
| **3** | المتابعة + المفضلة            | 2 أيام   | مسارات follow/favorites + `GET /stores/:id/products`                            | e2e متابعة/إلغاء ناجح                                |
| **4** | طلب الحجز                     | 3-4 أيام | `BookingsModule` + view/leads + cron `EXPIRED`                                  | كل قواعد 4.2 مطبّقة                                  |
| **5** | مركز تفاعلات البائع (API)     | 3 أيام   | 7 مسارات + استعلام مجمّع + كاش                                                  | `EXPLAIN` < 20ms على 10k صف                          |
| **6** | Flutter: القراءة              | 4-5 أيام | `StoreProfileScreen` + `BookingRequestSheet` + إعادة كتابة الحجوزات + الإشعارات | سيناريو كامل ناجح                                    |
| **7** | Flutter: البائع + الإصلاحات   | 3-4 أيام | `SellerInteractionsScreen` + تبديل الدور + F1-F7                                | اختبار widget للتبديل                                |
| **8** | (مستقبلي) المتاجر في الرئيسية | 3 أيام   | `StoresShowcaseBloc` + قسم في `HomeScreen`                                      | يُنفَّذ بعد استقرار 1-7                              |
| **9** | (مستقبلي) العرض الجماعي       | 5-7 أيام | جداول 3.7 + مسارات 4.5 + واجهة بسيطة                                            | يُنفَّذ بعد 8                                        |

**الإجمالي للـ MVP (1→7):** 18-22 يوم عمل لمطور واحد، أو 10-12 يوماً لمطورين اثنين (المراحل 1→5 تسلسلية، 6 و7 متوازيتان بعد 4).

---

## 10. الميزات المستقبلية: ما نصمّمه الآن ولا ننفّذه

### 10.1 عرض المتاجر في الشاشة الرئيسية (تصميم مسبق)

**الهدف:** قسم «متاجر مميزة» في `HomeScreen` بجانب قسم القطفات، ليصل المشتري إلى المتاجر مباشرة.

**التصميم المسبق (يؤثر على المرحلة 2 و3):**

1. **ترتيب مقترح للمرحلة الأولى:** `followers_count DESC, average_rating DESC, id DESC` — يستخدم أعمدة موجودة، بلا أعمدة جديدة.
2. **cursor مخصّص:** `encodeCursor(sortValue = followers_count, id)` — `cursor.util.ts` يدعم قيماً رقمية أصلاً.
3. **فهرس مطلوب:** `CREATE INDEX idx_stores_showcase ON stores (is_open_now, followers_count DESC, id DESC)`.
4. **مسار:** `GET /stores?sort=showcase&cursor=&limit=` — يُضاف كخيار على `StoreQueryDto`، **لا مسار جديد**.
5. **في Flutter:** `StoresShowcaseBloc` جديد في `logic/blocs/` بنفس نمط `DropsFeedBloc` (sealed events/states + `bloc_concurrency`), يُسجَّل في `MultiBlocProvider` داخل `main.dart`، ويُستهلك بـ `BlocBuilder` في `HomeScreen` كـ `SliverToBoxAdapter` + `SizedBox(height:)` + `ListView.builder` أفقي.
6. **قيد تصميمي:** القسم لا يزيد عن 8 متاجر أفقياً، ولا يُحمّل صوراً كاملة — فقط `logoUrl` + `blurHash`.

**متى نضيف `is_featured`؟** فقط عند وجود دفع/اشتراك للبائعين. حينها: `stores.featured_until timestamptz` + `is_featured` مُشتق. لا نضيف عموداً بلا حاجة.

### 10.2 العرض الجماعي للبائع (تصميم مسبق)

**الهدف:** البائع يرسل عرضاً إلى: متابعيه + من قيّمه + من أضاف منتجه أو متجره للمفضلة.

**الجمهور = اتحاد ثلاث مجموعات (Deduplicated):**

```sql
-- FOLLOWERS
SELECT user_id FROM store_followers WHERE store_id = :storeId
UNION
-- REVIEWERS
SELECT user_id FROM reviews WHERE store_id = :storeId AND is_approved
UNION
-- FAVORITERS (منتج أو متجر)
SELECT user_id FROM favorites
WHERE (target_type = 'STORE' AND target_id = :storeId)
   OR (target_type = 'PRODUCT' AND target_id IN
       (SELECT id FROM products WHERE store_id = :storeId))
```

**قرارات تصميمية حرجة (تُحسم الآن لأنها تحمي المستخدم):**

- `UNION` لا `UNION ALL` → لا إشعار مزدوج لمن هو متابع ومقيّم ومفضّل.
- **الاستثناء الإلزامي:** استبعاد `store.userId` (البائع نفسه) من المستلمين.
- **الحد:** 5000 مستلم/حملة في المرحلة الأولى، وحملة واحدة/24 ساعة/متجر.
- **الاحترام:** من كتم إشعارات المتجر (`muteReviewNotifications` أو إعداد مستقبلي) يُستبعد.
- **القناة:** داخل التطبيق فقط. واتساب جماعي = غير مسموح (سياسة واتساب + تكلفة + خطر حظر الرقم).
- **الجداول:** كما في 3.7. تُضاف في Migration مستقلة عند التنفيذ، لا الآن.

**لماذا لا نُنفّذ الآن؟** لأنها تعتمد على المتابعة والمفضلة والتقييمات — كلها ستُبنى في المراحل 2-5. تنفيذها قبلها يعني بناء جدول مستلمين على جداول غير موجودة.

---

## 11. المخاطر والتخفيف

| المخاطرة                                | الأثر                                           | التخفيف                                                   |
| --------------------------------------- | ----------------------------------------------- | --------------------------------------------------------- |
| `IndexedStack` يبني شاشتين ثقيلتين      | بطء إقلاع                                       | بناء كسول + `AutomaticKeepAliveClientMixin`               |
| لا Firebase → لا Push                   | البائع لا يُنبَّه فوراً                         | إشعار داخل التطبيق + جلب عند الفتح؛ Firebase مرحلة مستقلة |
| `MockQatfaData` لا يزال مصدر شاشات أخرى | تضارب: منتج يظهر في الرئيسية ولا يظهر في المتجر | توحيد تدريجي؛ كل شاشة جديدة تقرأ من API                   |
| Trigger + `save()` مزدوج                | عدّاد مضاعف                                     | قاعدة: العدّادات في DB فقط، الكود لا يلمسها               |
| بلا حالة «تم»                           | سؤال المستخدم «ماذا حدث؟»                       | `EXPIRED` الواضح + زر تذكير واتساب + نص إرشادي            |
| `stock_quantity` مهجور                  | لبس للمطورين                                    | تعليق `@deprecated` + إسقاط في Migration لاحقة            |
| تقديرات الوقت                           | قد تتضاعف                                       | المرحلة 4 هي الأثقل؛ راجعها بعد المرحلة 3                 |

---

## 12. القرارات المفتوحة (تحتاج حسمك قبل المرحلة 4)

| #   | القرار                                     | التوصية                                            |
| --- | ------------------------------------------ | -------------------------------------------------- |
| Q1  | مدة صلاحية طلب الحجز                       | 14 يوماً                                           |
| Q2  | هل يرى البائع رقم المشتري كاملاً؟          | نعم بعد الطلب فقط، ومقنّعاً في القوائم             |
| Q3  | تقييم المتجر: مرة واحدة أم شهرياً؟         | مرة واحدة (القيد الحالي)                           |
| Q4  | SMS: تأجيل كامل أم واجهة جاهزة؟            | واجهة فقط، بلا مزوّد                               |
| Q5  | لوحة الإدارة: إصلاح الحجوزات الوهمية الآن؟ | نعم في المرحلة 7 (خطر تشغيلي ترك وهمي بجانب حقيقي) |
| Q6  | المفضلة في هذه النسخة؟                     | نعم — البائع طلبها كإحصاء                          |

---

## 13. ملفات الخطة المرجعية

- هذه الوثيقة: `docs/ROADMAP_FOLLOW_BOOKING_INTERACTIONS.md`
- مخطط ERD الأساسي: `docs/26-complete-erd.md` (يحتاج تحديثاً بعد التنفيذ — يذكر جداول غير موجودة حالياً)
- تصميم API: `docs/12-api-design.md` (يحتاج تحديثاً بعد المرحلة 4)
- سجل التقدم: `docs/COMPREHENSIVE_PROGRESS_AND_TASK_DISTRIBUTION.md` (يذكر `POST /api/v1/bookings` و`bookings` جدولاً — غير صحيح، يُصحَّح)

---

**الخطوة التالية الفورية:** تنفيذ المرحلة 1 (حذف الكمية) لأنها لا تعتمد على أي شيء، وتزيل مصدر لبس في الكود والاختبارات قبل بناء النموذج الجديد.
