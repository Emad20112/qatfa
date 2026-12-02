import React, { useState } from "react";
import { ArrowLeft, Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export const AdminLoginView: React.FC = () => {
  const { authStatus, isLoadingStatus, login, claim } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isFirstRunSetup =
    !isLoadingStatus &&
    authStatus &&
    !authStatus.isClaimed &&
    !authStatus.hasEnvPasscode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isFirstRunSetup && password !== confirmPassword) {
      setError("كلمتا المرور غير متطابقتين");
      return;
    }

    if (password.trim().length < 6) {
      setError("يرجى إدخال كلمة مرور لا تقل عن 6 أحرف");
      return;
    }

    setSubmitting(true);
    try {
      if (isFirstRunSetup) {
        await claim(password);
      } else {
        await login(password);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "تعذر التحقق من بيانات الدخول");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main dir="rtl" className="min-h-screen bg-[#f4f6f2] text-[#17352a] lg:flex">
      <section className="relative hidden min-h-screen w-[43%] flex-col justify-between overflow-hidden bg-[#123c2d] p-10 text-white lg:flex xl:p-14">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(116,167,119,0.2),transparent_55%)]" aria-hidden="true" />
        <div className="relative">
          <div className="flex items-center gap-4">
            <img src="/qatfa_logo.svg" alt="قطفة" className="h-14 w-14 rounded-xl bg-white object-contain p-1" />
            <div className="border-r border-white/20 pr-4">
              <p className="text-lg font-extrabold">قطفة</p>
              <p className="mt-1 text-xs font-medium text-emerald-100/75">لوحة إدارة المنصة</p>
            </div>
          </div>
          <div className="mt-20 max-w-sm">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-3 py-1.5 text-xs text-emerald-100">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" /> مساحة الإدارة
            </span>
            <h1 className="mt-7 text-3xl font-extrabold leading-[1.6] xl:text-4xl">كل ما تحتاجه لإدارة منصتك، في مكان واحد.</h1>
            <p className="mt-5 text-sm leading-8 text-emerald-50/75">تابع نشاط المنصة وأدر الطلبات والأسواق من لوحة تحكم مصممة لتمنحك رؤية أوضح لكل التفاصيل.</p>
          </div>
        </div>
        <div className="relative mt-12 overflow-hidden rounded-2xl border border-white/15">
          <img src="/images/sidebar-hills.jpg" alt="" className="h-40 w-full object-cover" />
          <div className="absolute inset-0 flex items-end bg-gradient-to-t from-[#08291b]/90 to-transparent p-5">
            <p className="text-sm font-bold">معاً، ننمو بصورة أفضل</p>
          </div>
        </div>
      </section>

      <section className="flex min-h-screen flex-1 flex-col px-6 py-7 sm:px-10 lg:px-16">
        <div className="flex items-center gap-3 lg:justify-end">
          <img src="/qatfa_logo.svg" alt="قطفة" className="h-10 w-10 rounded-lg object-contain lg:hidden" />
          <span className="text-xs font-bold text-[#557064]">لوحة الإدارة <span className="mx-2 text-[#c0cbc4]">/</span> تسجيل الدخول</span>
        </div>
        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-[410px]">
            <div className="mb-7 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-[#dce9df] bg-[#e9f2e9] text-[#277348]">
              <LockKeyhole className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="text-xs font-bold tracking-wide text-[#3c8057]">مرحباً بك في قطفة</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#15372a]">
              {isFirstRunSetup ? "إعداد حساب الإدارة" : "تسجيل الدخول"}
            </h2>
            <p className="mt-3 text-sm leading-7 text-[#687b70]">
              {isFirstRunSetup ? "عيّن كلمة مرور لحساب الإدارة للمتابعة إلى لوحة التحكم." : "أدخل كلمة مرور الإدارة للمتابعة إلى لوحة التحكم."}
            </p>

            <form onSubmit={handleSubmit} className="mt-9 space-y-5">
              <div>
                <label htmlFor="admin-password" className="mb-2 block text-sm font-bold text-[#304b3e]">كلمة المرور</label>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#82978a]" aria-hidden="true" />
                  <input id="admin-password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="أدخل كلمة المرور" autoComplete={isFirstRunSetup ? "new-password" : "current-password"} required className="h-14 w-full rounded-xl border border-[#dce5dd] bg-white pr-11 pl-12 text-sm text-[#17352a] outline-none transition placeholder:text-[#9aaba0] focus:border-[#38845a] focus:ring-4 focus:ring-[#38845a]/10" />
                  <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} aria-pressed={showPassword} className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#738a7d] hover:bg-[#eff5ef] focus-visible:outline-2 focus-visible:outline-[#38845a]">
                    {showPassword ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
                  </button>
                </div>
              </div>
              {isFirstRunSetup && (
                <div>
                  <label htmlFor="admin-confirm-password" className="mb-2 block text-sm font-bold text-[#304b3e]">تأكيد كلمة المرور</label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#82978a]" aria-hidden="true" />
                    <input id="admin-confirm-password" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="أعد إدخال كلمة المرور" autoComplete="new-password" required className="h-14 w-full rounded-xl border border-[#dce5dd] bg-white pr-11 pl-4 text-sm outline-none transition placeholder:text-[#9aaba0] focus:border-[#38845a] focus:ring-4 focus:ring-[#38845a]/10" />
                  </div>
                </div>
              )}
              {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700">{error}</div>}
              <button type="submit" disabled={submitting || isLoadingStatus} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#226b43] text-sm font-bold text-white shadow-[0_8px_20px_rgba(34,107,67,0.16)] transition hover:bg-[#195936] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#226b43] disabled:cursor-not-allowed disabled:opacity-60">
                {submitting ? "جارٍ التحقق..." : isFirstRunSetup ? "تعيين كلمة المرور والدخول" : "الدخول إلى لوحة التحكم"}
                {!submitting && <ArrowLeft className="h-4 w-4" aria-hidden="true" />}
              </button>
            </form>
            <div className="mt-8 flex items-start gap-3 rounded-xl border border-[#e2ebe2] bg-[#edf3ed] p-4 text-[#5c7465]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#43805a]" aria-hidden="true" />
              <p className="text-xs leading-6">هذه الصفحة مخصصة للمصرح لهم بإدارة المنصة فقط.</p>
            </div>
          </div>
        </div>
        <p className="text-center text-xs text-[#809186]">قطفة <span className="mx-1">·</span> لوحة إدارة المنصة</p>
      </section>
    </main>
  );
};
