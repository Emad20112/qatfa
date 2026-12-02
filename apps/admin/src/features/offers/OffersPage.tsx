import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  Hourglass,
  Package,
  Phone,
  RefreshCw,
  Search,
  Sparkles,
  Store,
  Tag,
  XCircle,
} from "lucide-react";
import {
  adminApi,
  type AdminOfferRow,
  type AdminProductRow,
} from "../../services/api";
import { SparklineCard } from "../../components/ui/SparklineCard";

type StatusTab = "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED" | "ALL";

const STATUS_TABS: Array<{ key: StatusTab; label: string }> = [
  { key: "PENDING", label: "بانتظار المراجعة" },
  { key: "APPROVED", label: "معتمدة" },
  { key: "REJECTED", label: "مرفوضة" },
  { key: "EXPIRED", label: "منتهية" },
  { key: "ALL", label: "الكل" },
];

const STATUS_LABELS: Record<AdminOfferRow["status"], string> = {
  PENDING: "قيد المراجعة",
  APPROVED: "معتمد",
  REJECTED: "مرفوض",
  CANCELLED: "ملغي",
  EXPIRED: "منتهي",
};

const formatPrice = (value: number) =>
  Number(value).toLocaleString("en-US", { maximumFractionDigits: 0 });

const formatDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("ar-YE", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "—";

const minutesLeft = (row: AdminOfferRow): number | null => {
  if (row.offerType !== "VIP" || !row.expiresAt) return null;
  const diff = new Date(row.expiresAt).getTime() - Date.now();
  return diff > 0 ? Math.floor(diff / 60000) : 0;
};

const StatusBadge: React.FC<{ status: AdminOfferRow["status"] }> = ({
  status,
}) => {
  const styles: Record<AdminOfferRow["status"], string> = {
    PENDING: "bg-[#FEF3C7] text-[#B45309]",
    APPROVED: "bg-[#DCFCE7] text-[#15803D]",
    REJECTED: "bg-[#FEE2E2] text-[#B91C1C]",
    CANCELLED: "bg-slate-100 text-slate-600",
    EXPIRED: "bg-[#E0F2FE] text-[#0369A1]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${styles[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
};

const TypeBadge: React.FC<{ type: AdminOfferRow["offerType"] }> = ({
  type,
}) => (
  <span
    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
      type === "VIP"
        ? "bg-gradient-to-l from-[#F59E0B] to-[#D97706] text-white"
        : "bg-slate-100 text-slate-700"
    }`}
  >
    {type === "VIP" ? (
      <Sparkles className="w-3 h-3" aria-hidden="true" />
    ) : (
      <Tag className="w-3 h-3" aria-hidden="true" />
    )}
    {type === "VIP" ? "VIP" : "عادي"}
  </span>
);

export const OffersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<StatusTab>("PENDING");
  const [search, setSearch] = useState("");
  const [decision, setDecision] = useState<{
    offer: AdminOfferRow;
    action: "approve" | "reject";
  } | null>(null);
  const [notes, setNotes] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [showProducts, setShowProducts] = useState(false);

  const offersQuery = useQuery({
    queryKey: ["admin-offers", tab],
    queryFn: () =>
      adminApi.getOffers({ status: tab === "ALL" ? undefined : tab }),
  });

  const productsQuery = useQuery({
    queryKey: ["admin-offer-products", search],
    queryFn: () => adminApi.getAdminProducts({ search }),
    enabled: showProducts,
  });

  const decisionMutation = useMutation({
    mutationFn: async ({
      offer,
      action,
      reason,
    }: {
      offer: AdminOfferRow;
      action: "approve" | "reject";
      reason: string;
    }) =>
      action === "approve"
        ? adminApi.approveOffer(offer.id, reason.trim() || undefined)
        : adminApi.rejectOffer(offer.id, reason.trim()),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-offers"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      setDecision(null);
      setNotes("");
      setActionError(null);
    },
    onError: (error: Error) => setActionError(error.message),
  });

  const rows = offersQuery.data?.data ?? [];
  const summary = offersQuery.data?.summary ?? {};

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      [row.storeName, row.sellerName, row.productTitle, row.offerText]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [rows, search]);

  const openDecision = (offer: AdminOfferRow, action: "approve" | "reject") => {
    setActionError(null);
    setNotes("");
    setDecision({ offer, action });
  };

  const submitDecision = () => {
    if (!decision) return;
    if (decision.action === "reject" && !notes.trim()) {
      setActionError("سبب الرفض مطلوب حتى يصل للبائع بوضوح.");
      return;
    }
    decisionMutation.mutate({
      offer: decision.offer,
      action: decision.action,
      reason: notes,
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#E6F6EC] text-[#115E31] flex items-center justify-center">
            <Tag className="w-5 h-5" aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-extrabold text-[#111827]">
            مراجعة العروض
          </h1>
        </div>
        <p className="text-xs font-semibold text-slate-500 mt-1 mr-11">
          اعتماد طلبات العروض ومراقبة العروض السارية على المنصة. لا يظهر أي عرض
          للمشترين قبل الاعتماد.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SparklineCard
          value={summary.PENDING ?? 0}
          label="طلبات بانتظار القرار"
          trendPercent={0}
          tone="amber"
          icon={<Hourglass className="w-5 h-5" />}
        />
        <SparklineCard
          value={summary.APPROVED ?? 0}
          label="عروض معتمدة"
          trendPercent={0}
          tone="mint"
          icon={<CheckCircle2 className="w-5 h-5" />}
        />
        <SparklineCard
          value={summary.REJECTED ?? 0}
          label="طلبات مرفوضة"
          trendPercent={0}
          tone="rose"
          icon={<XCircle className="w-5 h-5" />}
        />
        <SparklineCard
          value={summary.EXPIRED ?? 0}
          label="عروض منتهية"
          trendPercent={0}
          tone="blue"
          icon={<Clock className="w-5 h-5" />}
        />
      </div>

      <div className="bg-white rounded-2xl p-3 border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم المفرش، البائع، أو المنتج…"
            aria-label="بحث في طلبات العروض"
            className="w-full h-10 pr-10 pl-3 rounded-full bg-[#F8FAFC] border border-slate-200 text-xs font-medium focus:outline-none focus:border-[#115E31]"
          />
        </div>
        <div className="relative min-w-[170px]">
          <select
            value={tab}
            onChange={(e) => setTab(e.target.value as StatusTab)}
            aria-label="تصفية حسب حالة العرض"
            className="w-full h-10 pr-4 pl-8 rounded-full bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-slate-700 appearance-none focus:outline-none focus:border-[#115E31] cursor-pointer"
          >
            {STATUS_TABS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        </div>
        <button
          type="button"
          onClick={() => void offersQuery.refetch()}
          className="h-10 px-5 rounded-full bg-[#0C5A2C] hover:bg-[#094722] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${offersQuery.isFetching ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>تحديث</span>
        </button>
        <button
          type="button"
          onClick={() => setShowProducts((v) => !v)}
          aria-expanded={showProducts}
          className="h-10 px-5 rounded-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Package className="w-3.5 h-3.5" aria-hidden="true" />
          <span>منتجات المفرش</span>
        </button>
      </div>

      {showProducts && (
        <div className="bg-white rounded-2xl border border-slate-100 overflow-x-auto">
          <table className="w-full min-w-[720px] text-right">
            <caption className="sr-only">
              منتجات المفارش وحالة العرض عليها
            </caption>
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-100 text-xs font-extrabold text-slate-600">
                <th scope="col" className="py-3 px-4">
                  المنتج
                </th>
                <th scope="col" className="py-3 px-4">
                  المفرش
                </th>
                <th scope="col" className="py-3 px-4 text-center">
                  السعر
                </th>
                <th scope="col" className="py-3 px-4 text-center">
                  حالة العرض
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {productsQuery.isLoading ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    جارٍ التحميل…
                  </td>
                </tr>
              ) : (productsQuery.data ?? []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    لا توجد منتجات مطابقة.
                  </td>
                </tr>
              ) : (
                (productsQuery.data as AdminProductRow[]).map((product) => (
                  <tr key={product.id} className="hover:bg-[#F8FBF9]">
                    <td className="py-3 px-4 font-bold text-[#111827]">
                      {product.title}
                      <div className="text-[11px] font-medium text-slate-500">
                        {product.qatType} · {product.qualityGrade}
                        {!product.isActive && " · غير منشور"}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {product.storeName ?? "—"}
                      <div className="text-[11px] text-slate-400">
                        {product.marketName ?? ""}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-[#115E31] tabular-nums">
                      {formatPrice(product.price)} ر.ي
                      <div className="text-[11px] font-medium text-slate-400">
                        {product.priceUnit}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {product.offerState ? (
                        <div className="flex flex-col items-center gap-1">
                          <StatusBadge status={product.offerState.status} />
                          <TypeBadge type={product.offerState.offerType} />
                        </div>
                      ) : (
                        <span className="text-slate-400">بلا عرض</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {offersQuery.isError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl bg-[#FEE2E2] text-[#B91C1C] px-4 py-3 text-xs font-bold"
        >
          <AlertCircle className="w-4 h-4" aria-hidden="true" />
          تعذر تحميل طلبات العروض: {(offersQuery.error as Error).message}
        </div>
      )}

      {filteredRows.length === 0 && !offersQuery.isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-100 py-14 text-center">
          <Tag
            className="w-10 h-10 text-slate-300 mx-auto"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm font-bold text-slate-600">
            لا توجد طلبات في هذه الحالة
          </p>
          <p className="mt-1 text-xs text-slate-400">
            ستظهر هنا طلبات البائعين فور إرسالها للمراجعة.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredRows.map((offer) => {
            const vipMinutes = minutesLeft(offer);
            const productTitle =
              offer.productTitle ??
              (offer.product?.title as string | undefined) ??
              (offer.newProduct?.title as string | undefined) ??
              "منتج غير معروف";
            return (
              <article
                key={offer.id}
                className="bg-white rounded-2xl border border-slate-100 shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-4 space-y-3"
              >
                <header className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <TypeBadge type={offer.offerType} />
                      <StatusBadge status={offer.status} />
                      {offer.targetType === "NEW_PRODUCT" && (
                        <span className="text-[10.5px] font-bold text-[#1D4ED8] bg-[#DBEAFE] px-2 py-0.5 rounded-full">
                          منتج جديد
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 text-sm font-extrabold text-[#111827] truncate">
                      {productTitle}
                    </h2>
                    <p className="text-[11.5px] text-slate-500 line-clamp-2">
                      {offer.offerText}
                    </p>
                  </div>
                  {offer.images?.[0] && (
                    <img
                      src={offer.images[0]}
                      alt={`صورة عرض ${productTitle}`}
                      loading="lazy"
                      className="w-16 h-16 rounded-xl object-cover shrink-0 bg-slate-100"
                    />
                  )}
                </header>

                <dl className="grid grid-cols-2 gap-2 text-[11.5px]">
                  <div className="flex items-start gap-2">
                    <Store
                      className="w-3.5 h-3.5 text-slate-400 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <dt className="text-slate-400">المفرش</dt>
                      <dd className="font-bold text-slate-700">
                        {offer.storeName ?? "—"}
                        {offer.storeIsOpenNow === false && (
                          <span className="block text-[10.5px] font-semibold text-[#B91C1C]">
                            مغلق حالياً — لا يمكن الاعتماد
                          </span>
                        )}
                      </dd>
                      <dd className="text-slate-500">
                        {[
                          offer.marketName,
                          offer.stallNumber && `مفرش ${offer.stallNumber}`,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "دون سوق محدد"}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Phone
                      className="w-3.5 h-3.5 text-slate-400 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <dt className="text-slate-400">البائع</dt>
                      <dd className="font-bold text-slate-700">
                        {offer.sellerName ?? "—"}
                      </dd>
                      <dd className="text-slate-500 tabular-nums" dir="ltr">
                        {offer.sellerPhone ?? "—"}
                      </dd>
                    </div>
                  </div>
                  <div>
                    <dt className="text-slate-400">السعر</dt>
                    <dd className="font-extrabold text-[#115E31] tabular-nums">
                      {formatPrice(offer.offerPrice)} ر.ي
                      <span className="text-slate-400 line-through font-medium mr-2">
                        {formatPrice(offer.originalPrice)}
                      </span>
                      <span className="text-slate-500 font-medium">
                        {" "}
                        / {offer.priceUnit}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">الإرسال / الانتهاء</dt>
                    <dd className="font-semibold text-slate-600">
                      {formatDate(offer.submittedAt)}
                      {offer.expiresAt && (
                        <span className="block text-[10.5px] text-slate-400">
                          ينتهي: {formatDate(offer.expiresAt)}
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                {offer.status === "PENDING" && vipMinutes !== null && (
                  <p className="text-[11px] font-semibold text-[#B45309] flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    عند الاعتماد: تبدأ{" "}
                    {vipMinutes > 0 ? "48 ساعة" : "صلاحية VIP"} من لحظة القرار
                  </p>
                )}

                {offer.adminNotes && (
                  <p className="text-[11.5px] text-slate-600 bg-[#F8FAFC] rounded-xl px-3 py-2">
                    ملاحظات المراجعة: {offer.adminNotes}
                  </p>
                )}

                {offer.status === "PENDING" && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openDecision(offer, "approve")}
                      className="flex-1 h-9 rounded-full bg-[#0C5A2C] hover:bg-[#094722] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      اعتماد وتفعيل
                    </button>
                    <button
                      type="button"
                      onClick={() => openDecision(offer, "reject")}
                      className="flex-1 h-9 rounded-full bg-[#FEE2E2] hover:bg-[#FECACA] text-[#B91C1C] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      رفض
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {decision && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="offer-decision-title"
            className="w-full max-w-md bg-white rounded-2xl p-5 space-y-4"
          >
            <h2
              id="offer-decision-title"
              className="text-base font-extrabold text-[#111827]"
            >
              {decision.action === "approve" ? "اعتماد العرض" : "رفض طلب العرض"}
            </h2>
            <div className="text-xs text-slate-600 space-y-1.5 bg-[#F8FAFC] rounded-xl p-3">
              {decision.action === "approve" ? (
                <>
                  <p className="flex items-center gap-1.5">
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-[#15803D]"
                      aria-hidden="true"
                    />
                    {decision.offer.targetType === "NEW_PRODUCT"
                      ? "سيُنشر المنتج الجديد تلقائياً ضمن نفس العملية."
                      : "لن يتغير منتجك الأصلي؛ يُطبَّق سعر العرض على السطح فقط."}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Clock
                      className="w-3.5 h-3.5 text-[#B45309]"
                      aria-hidden="true"
                    />
                    {decision.offer.offerType === "VIP"
                      ? "يبدأ العد فوراً لمدة 48 ساعة خادمية."
                      : "يبدأ العرض العادي فوراً ويظهر في صفحة العروض فقط."}
                  </p>
                  <p className="text-slate-500">
                    مواضع الظهور:{" "}
                    {decision.offer.offerType === "VIP"
                      ? "صفحة العروض + البانر + الاقتراحات بالرئيسية + أسفل تفاصيل المنتج."
                      : "صفحة العروض فقط."}
                  </p>
                </>
              ) : (
                <p>
                  سيصل للبائع سبب الرفض في إشعار داخل التطبيق. اكتب سبباً واضحاً
                  وقابلاً للتصحيح.
                </p>
              )}
            </div>
            <label
              className="block text-xs font-bold text-slate-700"
              htmlFor="offer-decision-notes"
            >
              {decision.action === "reject"
                ? "سبب الرفض (مطلوب)"
                : "ملاحظات داخلية (اختياري)"}
            </label>
            <textarea
              id="offer-decision-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
              rows={3}
              className="w-full rounded-xl border border-slate-200 p-3 text-xs focus:outline-none focus:border-[#115E31]"
              placeholder={
                decision.action === "reject"
                  ? "مثال: صورة العرض غير واضحة"
                  : "ملاحظة للفريق…"
              }
            />
            {actionError && (
              <p role="alert" className="text-xs font-bold text-[#B91C1C]">
                {actionError}
              </p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={submitDecision}
                disabled={decisionMutation.isPending}
                className="flex-1 h-10 rounded-full bg-[#0C5A2C] hover:bg-[#094722] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {decisionMutation.isPending ? "جارٍ التنفيذ…" : "تأكيد"}
              </button>
              <button
                type="button"
                onClick={() => setDecision(null)}
                className="flex-1 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
