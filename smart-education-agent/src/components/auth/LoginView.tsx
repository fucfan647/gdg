import React from 'react';
import { GraduationCap, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../contexts/AuthContext';

/**
 * LoginView — Google OAuth sign-in screen.
 * Uses Supabase Auth for real Google OAuth (no hardcoded users).
 */
export const LoginView: React.FC = () => {
  const { signInWithGoogle, isLoading, authError, clearError } = useAuth();

  const handleGoogleLogin = async () => {
    await signInWithGoogle();
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 relative overflow-hidden bg-gradient-to-br from-[#f1f5f9] via-[#f8fafc] to-[#e6f4f1]">
      {/* Decorative ambient background glows */}
      <div className="absolute top-10 left-10 w-96 h-96 bg-emerald-200/40 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-[450px] h-[450px] bg-teal-200/30 rounded-full blur-3xl pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="w-full max-w-sm sm:max-w-md bg-white rounded-2xl border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.06)] p-8 sm:p-10 relative z-10 text-center"
      >
        {/* Logo Icon */}
        <div className="flex flex-col items-center">
          <div className="w-16 h-16 rounded-full bg-[#004d40] text-white flex items-center justify-center shadow-md mb-4 ring-4 ring-emerald-50">
            <GraduationCap className="w-8 h-8 text-emerald-100" />
          </div>

          <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
            Smart Education Agent
          </h1>
          <p className="text-sm text-slate-500 mt-1 font-medium">
            Trợ lý ôn thi THPT thông minh
          </p>
        </div>

        {/* Error Alert */}
        <AnimatePresence>
          {authError && (
            <motion.div
              initial={{ opacity: 0, height: 0, marginTop: 0 }}
              animate={{ opacity: 1, height: 'auto', marginTop: 24 }}
              exit={{ opacity: 0, height: 0, marginTop: 0 }}
              className="overflow-hidden"
            >
              <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-left">
                <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-red-800">Đăng nhập thất bại</p>
                  <p className="text-xs text-red-600 mt-0.5">{authError}</p>
                </div>
                <button
                  onClick={clearError}
                  className="text-red-400 hover:text-red-600 text-xs font-bold shrink-0"
                  aria-label="Đóng thông báo lỗi"
                >
                  ✕
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Google OAuth Button */}
        <div className="mt-8">
          <button
            type="button"
            id="google-login-button"
            onClick={handleGoogleLogin}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-3 py-3.5 px-5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-700 font-semibold text-sm transition-all duration-200 shadow-xs hover:shadow active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                <span>Đang kết nối Google...</span>
              </>
            ) : (
              <>
                {/* Google Colorful G SVG Logo */}
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Đăng nhập bằng Google</span>
              </>
            )}
          </button>
        </div>

        {/* Info text */}
        <div className="mt-6 text-center text-xs text-slate-500">
          <p>Chúng tôi chỉ sử dụng Google để xác thực danh tính.</p>
          <p className="mt-0.5">Không có mật khẩu, không thu thập dữ liệu cá nhân ngoài email.</p>
        </div>

        {/* Footer Security Badge */}
        <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-center gap-1.5 text-xs text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span>Bảo mật qua Google & Supabase Auth</span>
        </div>
      </motion.div>
    </div>
  );
};
