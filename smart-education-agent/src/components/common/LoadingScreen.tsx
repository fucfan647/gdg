import React from 'react';
import { GraduationCap } from 'lucide-react';
import { motion } from 'motion/react';

interface LoadingScreenProps {
  message?: string;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  message = 'Đang kiểm tra phiên đăng nhập...',
}) => {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-[#f1f5f9] via-[#f8fafc] to-[#e6f4f1] relative overflow-hidden">
      {/* Decorative ambient glows */}
      <div className="absolute top-10 left-10 w-96 h-96 bg-emerald-200/40 rounded-full blur-3xl pointer-events-none animate-pulse" />
      <div className="absolute bottom-10 right-10 w-[450px] h-[450px] bg-teal-200/30 rounded-full blur-3xl pointer-events-none animate-pulse" />

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="flex flex-col items-center gap-5 relative z-10"
      >
        {/* Animated Logo */}
        <motion.div
          animate={{ rotate: [0, 10, -10, 0] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="w-16 h-16 rounded-full bg-[#004d40] text-white flex items-center justify-center shadow-lg ring-4 ring-emerald-100"
        >
          <GraduationCap className="w-8 h-8 text-emerald-100" />
        </motion.div>

        {/* Spinner */}
        <div className="relative w-10 h-10">
          <div className="absolute inset-0 rounded-full border-[3px] border-slate-200" />
          <div className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-[#004d40] animate-spin" />
        </div>

        {/* Loading Message */}
        <p className="text-sm font-semibold text-slate-500 tracking-tight">
          {message}
        </p>
      </motion.div>
    </div>
  );
};
