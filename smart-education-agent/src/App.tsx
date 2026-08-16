import React, { useState, useEffect, useCallback } from 'react';
import { LoginView } from './components/auth/LoginView';
import { AuthCallback } from './components/auth/AuthCallback';
import { OnboardingForm } from './components/onboarding/OnboardingForm';
import { LoadingScreen } from './components/common/LoadingScreen';
import { DailyCheckinCard } from './components/checkin/DailyCheckinCard';
import { useAuth } from './contexts/AuthContext';
import { useProfile } from './hooks/useProfile';
import { AVAILABLE_SUBJECTS, GRADE_OPTIONS } from './data/constants';
import {
  GraduationCap,
  LogOut,
  Sparkles,
  Target,
  Clock,
  BookOpen,
  CheckCircle2,
  Settings,
  RefreshCw,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function App() {
  const { isAuthenticated, isLoading: authLoading, signOut } = useAuth();
  const { profile, isLoading: profileLoading, refetch: refetchProfile } = useProfile();

  // State-driven callback detection
  const [isCallbackRoute, setIsCallbackRoute] = useState(() => {
    return (
      window.location.pathname === '/auth/callback' ||
      window.location.hash.includes('access_token') ||
      window.location.search.includes('code=') ||
      window.location.search.includes('error=')
    );
  });

  const handleCallbackSuccess = useCallback(() => {
    setIsCallbackRoute(false);
    refetchProfile();
  }, [refetchProfile]);

  // Determine if onboarding should be shown
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    if (isAuthenticated && profile && !profile.isOnboarded) {
      setShowOnboarding(true);
    } else {
      setShowOnboarding(false);
    }
  }, [isAuthenticated, profile]);

  // 1. Handle OAuth callback first if on callback route
  if (isCallbackRoute) {
    return <AuthCallback onSuccess={handleCallbackSuccess} />;
  }

  // 2. Show loading while verifying initial auth session
  if (authLoading) {
    return <LoadingScreen />;
  }

  // 3. Not authenticated → show login
  if (!isAuthenticated) {
    return <LoginView />;
  }

  // 4. Authenticated but profile still loading from DB
  if (profileLoading) {
    return <LoadingScreen message="Đang tải hồ sơ học tập..." />;
  }

  // 5. Authenticated + need onboarding
  if (showOnboarding || (profile && !profile.isOnboarded)) {
    return (
      <OnboardingForm
        onComplete={() => {
          setShowOnboarding(false);
          refetchProfile();
        }}
        onSkip={async () => {
          setShowOnboarding(false);
          refetchProfile();
        }}
      />
    );
  }

  // 6. Authenticated + onboarded → Dashboard preview
  const handleLogout = async () => {
    await signOut();
  };

  const handleEditOnboarding = () => {
    setShowOnboarding(true);
  };

  const getGradeLabel = (val?: string) => {
    const found = GRADE_OPTIONS.find((g) => g.value === val);
    return found ? found.label : 'Lớp 12';
  };

  const getStudyTimeLabel = (val?: string) => {
    switch (val) {
      case 'morning':
        return { label: 'Buổi sáng', time: '08:00 - 11:30', icon: '🌅' };
      case 'afternoon':
        return { label: 'Buổi chiều', time: '14:00 - 17:30', icon: '☀️' };
      case 'evening':
        return { label: 'Buổi tối', time: '19:30 - 22:30', icon: '🌙' };
      default:
        return { label: 'Buổi sáng', time: '08:00 - 11:30', icon: '🌅' };
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-800 flex flex-col font-sans">
      {/* Clean top bar */}
      <nav className="bg-white/85 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-40 px-4 py-2.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#004d40] text-white flex items-center justify-center shadow-xs">
              <GraduationCap className="w-5 h-5 text-emerald-100" />
            </div>
            <span className="font-bold text-slate-800 text-sm tracking-tight">Smart Education Agent</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-block text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
              {profile?.email}
            </span>
            <button
              onClick={handleLogout}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Dashboard Content */}
      <main className="flex-1 flex flex-col">
        <AnimatePresence mode="wait">
          {profile && (
            <motion.div
              key="screen-dashboard-preview"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex-1 p-4 sm:p-6 md:p-8 max-w-5xl mx-auto w-full"
            >
              {/* Top Banner with Personalized Welcome */}
              <div className="bg-gradient-to-r from-[#004d40] to-[#00695c] rounded-2xl p-6 sm:p-8 text-white shadow-md mb-6 relative overflow-hidden">
                <div className="absolute -right-8 -bottom-8 w-48 h-48 bg-emerald-400/20 rounded-full blur-2xl pointer-events-none" />
                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-emerald-100 text-xs font-semibold mb-2">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Hồ sơ học tập cá nhân hóa</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                      Chào mừng, {profile.fullName}! 👋
                    </h1>
                    <p className="text-emerald-100/90 text-sm mt-1">
                      {profile.primaryGoal === 'university_exam'
                        ? `Lộ trình trọng tâm: Ôn thi Đại học - ${getGradeLabel(profile.gradeLevel)}`
                        : `Mục tiêu trọng tâm: Cải thiện điểm số - ${getGradeLabel(profile.gradeLevel)}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleEditOnboarding}
                      className="px-4 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer backdrop-blur-sm"
                    >
                      <Settings className="w-4 h-4" />
                      <span>Sửa Onboarding</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 1. Daily Check-in Widget (Trạng thái hôm nay & Nhịp sinh học) */}
              <DailyCheckinCard />

              {/* 2. Profile Config Cards Breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
                {/* Card 1: Goal */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                  <div className="flex items-center gap-2.5 text-slate-800 font-bold text-sm mb-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#004d40] flex items-center justify-center">
                      <Target className="w-4 h-4" />
                    </div>
                    <span>Mục tiêu học tập</span>
                  </div>
                  <div className="text-lg font-bold text-slate-800">
                    {profile.primaryGoal === 'university_exam' ? 'Ôn thi THPT Quốc Gia' : 'Cải thiện điểm số lớp học'}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {profile.primaryGoal === 'university_exam'
                      ? 'Lộ trình bài giảng & đề thi bám sát cấu trúc đề Bộ GD&ĐT'
                      : 'Bám sát chương trình sách giáo khoa trên lớp'}
                  </p>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                    <span>Cấp học:</span>
                    <span className="font-semibold text-[#004d40]">{getGradeLabel(profile.gradeLevel)}</span>
                  </div>
                </div>

                {/* Card 2: Subjects */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                  <div className="flex items-center gap-2.5 text-slate-800 font-bold text-sm mb-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#004d40] flex items-center justify-center">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <span>Môn học quan tâm ({profile.selectedSubjects.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {profile.selectedSubjects.map((subId) => {
                      const sub = AVAILABLE_SUBJECTS.find((s) => s.id === subId);
                      return (
                        <span
                          key={subId}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium"
                        >
                          <span>{sub?.icon || '📚'}</span>
                          <span>{sub?.name || subId}</span>
                        </span>
                      );
                    })}
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
                    Agent sẽ ưu tiên gợi ý bài tập & lịch học cho các môn này.
                  </div>
                </div>

                {/* Card 3: Preferred Study Time */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                  <div className="flex items-center gap-2.5 text-slate-800 font-bold text-sm mb-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#004d40] flex items-center justify-center">
                      <Clock className="w-4 h-4" />
                    </div>
                    <span>Khung giờ tập trung</span>
                  </div>
                  {(() => {
                    const timeInfo = getStudyTimeLabel(profile.studyTimePreference);
                    return (
                      <>
                        <div className="flex items-center gap-2 text-lg font-bold text-slate-800">
                          <span>{timeInfo.icon}</span>
                          <span>{timeInfo.label}</span>
                        </div>
                        <p className="text-xs text-emerald-700 font-semibold mt-1">
                          Thời gian tối ưu: {timeInfo.time}
                        </p>
                      </>
                    );
                  })()}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Đã đồng bộ nhịp sinh học với AI Agent</span>
                  </div>
                </div>
              </div>

              {/* Next steps CTA banner */}
              <div className="p-6 rounded-2xl bg-white border border-emerald-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-bold text-slate-800 text-base">
                    Hồ sơ & Trạng thái đã sẵn sàng!
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Các phân hệ tiếp theo: <b>Lịch học theo tuần (Schedule)</b>, <b>Quản lý thói quen (Habits)</b>, <b>Phân tích tiến độ (Analytics)</b>.
                  </p>
                </div>
                <button
                  onClick={handleEditOnboarding}
                  className="px-4 py-2.5 rounded-xl bg-[#004d40] hover:bg-[#00382e] text-white text-xs sm:text-sm font-semibold transition shrink-0 flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Sửa thông tin Onboarding</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
