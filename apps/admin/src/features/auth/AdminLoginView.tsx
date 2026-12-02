import React, { useState } from "react";
import { Eye, EyeOff, Lock, ShieldCheck, User } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export const AdminLoginView: React.FC = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUsername = username.trim();
    if (cleanUsername.length < 2) {
      setError("يرجى إدخال اسم المستخدم");
      return;
    }
    if (!password) {
      setError("يرجى إدخال كلمة المرور");
      return;
    }

    setSubmitting(true);
    try {
      await login(cleanUsername, password);
    } catch (err: any) {
      setError(err?.message || "تعذر التحقق من بيانات الدخول");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen flex bg-[#F6F8FA]">
      {/* Right Decorative Emerald Panel */}
      <div className="hidden lg:flex w-[42%] bg-gradient-to-b from-[#073619] via-[#09401E] to-[#052310] text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <img
              src="/qatfa_logo.svg"
              alt="شعار منصة قطفة"
              className="h-14 w-auto object-contain rounded-lg shadow-md"
            />
            <div className="border-r border-white/20 pr-3 mr-1">
              <span className="text-[12px] font-bold tracking-[0.2em] bg-white/10 px-2.5 py-1 rounded text-emerald-100">
                لوحة الإدارة | ADMIN
              </span>
            </div>
          </div>

          <h1 className="text-3xl font-extrabold leading-snug mt-14 max-w-md">
            مركز إدارة ومراقبة أسواق القات في الجمهورية اليمنية
          </h1>
          <p className="text-emerald-100/80 text-sm leading-relaxed mt-4 max-w-md">
            إدارة موحدة لطلبات توثيق المقاوتية والأسواق، الرقابة اليدوية على
            البلاغات، متابعة الحجوزات اليومية، وتحديث خرائط الأسواق النشطة.
          </p>
        </div>

        <div className="relative z-10 rounded-2xl overflow-hidden border border-white/15 h-48">
          <img
            src="/images/sidebar-hills.jpg"
            alt="مزارع اليمن"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#052310]/90 via-[#052310]/30 to-transparent flex items-end p-5">
            <span className="text-base font-extrabold text-white">
              معاً .. لننمو أكثر
            </span>
          </div>
        </div>
      </div>

      {/* Left Login Card */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.06)] border border-slate-100 p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-[#E6F6EC] border border-[#15803D]/20 flex items-center justify-center text-[#15803D]">
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-[#111827]">
                تسجيل الدخول للوحة التحكم
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">
                بوابة المشرفين ومديري النظام المعتمدة
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            أدخل اسم المستخدم وكلمة المرور الخاصة بحسابك الإداري للتحقق من
            صلاحياتك والدخول إلى لوحة الإدارة.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label
                htmlFor="admin-username"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                اسم المستخدم
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="admin-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="emad"
                  required
                  className="w-full h-11 pr-10 pl-4 rounded-xl bg-[#F4F6F8] border border-slate-200 focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/15 focus:bg-white focus:outline-none text-sm text-right"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                كلمة المرور
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full h-11 pr-10 pl-11 rounded-xl bg-[#F4F6F8] border border-slate-200 focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/15 focus:bg-white focus:outline-none text-sm text-right"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"
                  }
                  className="absolute left-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-100 text-xs font-semibold text-red-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-gradient-to-l from-[#1D7E36] to-[#0E4F27] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2 text-white font-bold text-sm shadow-sm transition-opacity cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? "جاري التحقق من الحساب..." : "دخول إلى لوحة التحكم"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
