import React, { useState } from 'react';
import {
  User,
  Flag,
  BookOpen,
  GraduationCap,
  TrendingUp,
  ArrowRight,
  Sparkles,
  Check,
  Clock,
  ChevronDown,
  AlertCircle,
  Loader2,
  Sun,
  Sunrise,
  Moon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AVAILABLE_SUBJECTS, GRADE_OPTIONS } from '../../data/constants';
import { UserProfile, LearningGoal, GradeLevel } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { useProfile } from '../../hooks/useProfile';

interface OnboardingFormProps {
  onComplete: (profile: UserProfile) => void;
  onSkip?: () => void;
}

export const OnboardingForm: React.FC<OnboardingFormProps> = ({
  onComplete,
  onSkip,
}) => {
  const { user } = useAuth();
  const { saveOnboarding } = useProfile();

  // Derive initial values from Supabase Auth user metadata
  const initialName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    '';
  const initialEmail = user?.email || '';

  const [step, setStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState(initialName);
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>('lop_12');
  const [primaryGoal, setPrimaryGoal] = useState<LearningGoal>('university_exam');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(['math', 'physics', 'chemistry']);
  const [studyTimePreference, setStudyTimePreference] = useState<'morning' | 'afternoon' | 'evening'>('morning');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const toggleSubject = (subjectId: string) => {
    if (selectedSubjects.includes(subjectId)) {
      if (selectedSubjects.length > 1) {
        setSelectedSubjects(selectedSubjects.filter((id) => id !== subjectId));
      }
    } else {
      setSelectedSubjects([...selectedSubjects, subjectId]);
    }
  };

  const handleFinish = async () => {
    const profileData: Partial<UserProfile> = {
      fullName: fullName.trim() || 'Học viên',
      gradeLevel,
      primaryGoal,
      selectedSubjects,
      studyTimePreference,
      dailyFocusTargetMinutes: 90,
      isOnboarded: true,
    };

    try {
      setIsSaving(true);
      setSaveError(null);

      // Save to Supabase via the useProfile hook
      await saveOnboarding(profileData);

      // Notify parent with the complete profile
      const completeProfile: UserProfile = {
        id: user?.id || '',
        email: initialEmail,
        fullName: profileData.fullName!,
        avatarUrl: user?.user_metadata?.avatar_url,
        gradeLevel,
        primaryGoal,
        selectedSubjects,
        studyTimePreference,
        dailyFocusTargetMinutes: 90,
        isOnboarded: true,
      };

      onComplete(completeProfile);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Không thể lưu hồ sơ. Vui lòng thử lại.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 md:p-8 bg-gradient-to-br from-[#f8fafc] via-[#f1f5f9] to-[#e6f4f1] relative">
      {/* Soft Ambient Background Elements */}
      <div className="absolute top-12 left-1/4 w-96 h-96 bg-emerald-200/35 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-12 right-1/4 w-96 h-96 bg-teal-100/40 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-3xl relative z-10">
        {/* Header Section */}
        <div className="text-center mb-8">
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold mb-3 shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>Thiết lập hồ sơ cá nhân hóa</span>
          </motion.div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#004d40] tracking-tight">
            Chào mừng đến với Smart Education Agent
          </h1>
          <p className="text-sm sm:text-base text-slate-500 mt-2 max-w-xl mx-auto font-normal">
            Hãy cho chúng tôi biết một chút về bạn để cá nhân hóa lộ trình ôn thi THPT hiệu quả nhất.
          </p>
        </div>

        {/* Stepper Progress Indicator */}
        <div className="flex items-center justify-center gap-2 mb-6">
          <div
            className={`h-1.5 rounded-full transition-all duration-300 ${
              step === 1 ? 'w-8 bg-[#004d40]' : 'w-2 bg-emerald-300'
            }`}
          />
          <div
            className={`h-1.5 rounded-full transition-all duration-300 ${
              step === 2 ? 'w-8 bg-[#004d40]' : 'w-2 bg-slate-200'
            }`}
          />
        </div>

        {/* Main Content Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_10px_35px_rgb(0,0,0,0.05)] p-6 sm:p-8 md:p-10"
        >
          {/* Save error alert */}
          <AnimatePresence>
            {saveError && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-6 overflow-hidden"
              >
                <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200">
                  <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-red-800">Lỗi lưu hồ sơ</p>
                    <p className="text-xs text-red-600 mt-0.5">{saveError}</p>
                  </div>
                  <button
                    onClick={() => setSaveError(null)}
                    className="text-red-400 hover:text-red-600 text-xs font-bold shrink-0 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {step === 1 ? (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                className="space-y-8"
              >
                {/* Section 1: Thông tin cơ bản */}
                <div>
                  <div className="flex items-center gap-2 text-slate-800 font-bold text-base mb-4">
                    <div className="w-6 h-6 rounded-md bg-emerald-50 text-[#004d40] flex items-center justify-center">
                      <User className="w-4 h-4" />
                    </div>
                    <h2>Thông tin cơ bản</h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5" htmlFor="onboarding-fullname">
                        Họ và tên
                      </label>
                      <input
                        id="onboarding-fullname"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nhập tên của bạn"
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-[#004d40] transition"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5" htmlFor="onboarding-grade">
                        Lớp học hiện tại
                      </label>
                      <div className="relative">
                        <select
                          id="onboarding-grade"
                          value={gradeLevel}
                          onChange={(e) => setGradeLevel(e.target.value as GradeLevel)}
                          className="w-full appearance-none px-4 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-[#004d40] transition pr-10 cursor-pointer"
                        >
                          {GRADE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Mục tiêu học tập chính */}
                <div>
                  <div className="flex items-center gap-2 text-slate-800 font-bold text-base mb-1">
                    <div className="w-6 h-6 rounded-md bg-emerald-50 text-[#004d40] flex items-center justify-center">
                      <Flag className="w-4 h-4" />
                    </div>
                    <h2>Mục tiêu học tập chính</h2>
                  </div>
                  <p className="text-xs text-slate-500 mb-4 pl-8">
                    Chọn một mục tiêu ưu tiên nhất để chúng tôi điều chỉnh nội dung.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Goal Card 1: Ôn thi Đại học */}
                    <div
                      id="goal-university-exam"
                      role="button"
                      tabIndex={0}
                      onClick={() => setPrimaryGoal('university_exam')}
                      className={`cursor-pointer rounded-2xl p-5 border-2 transition-all duration-200 relative text-left ${
                        primaryGoal === 'university_exam'
                          ? 'border-[#004d40] bg-emerald-50/40 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="w-10 h-10 rounded-full bg-[#004d40] text-white flex items-center justify-center shrink-0">
                          <GraduationCap className="w-5 h-5 text-emerald-100" />
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-800 text-sm sm:text-base">
                            Ôn thi Đại học
                          </h3>
                          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                            Lộ trình chuyên sâu, bám sát đề thi THPT Quốc gia.
                          </p>
                        </div>
                      </div>
                      {primaryGoal === 'university_exam' && (
                        <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-[#004d40] text-white flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </div>

                    {/* Goal Card 2: Cải thiện điểm số */}
                    <div
                      id="goal-improve-grades"
                      role="button"
                      tabIndex={0}
                      onClick={() => setPrimaryGoal('improve_grades')}
                      className={`cursor-pointer rounded-2xl p-5 border-2 transition-all duration-200 relative text-left ${
                        primaryGoal === 'improve_grades'
                          ? 'border-amber-500 bg-amber-50/40 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="w-10 h-10 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
                          <TrendingUp className="w-5 h-5 text-amber-100" />
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-800 text-sm sm:text-base">
                            Cải thiện điểm số
                          </h3>
                          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                            Củng cố kiến thức nền tảng, nắm chắc bài học trên lớp.
                          </p>
                        </div>
                      </div>
                      {primaryGoal === 'improve_grades' && (
                        <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Section 3: Môn học quan tâm */}
                <div>
                  <div className="flex items-center gap-2 text-slate-800 font-bold text-base mb-1">
                    <div className="w-6 h-6 rounded-md bg-emerald-50 text-[#004d40] flex items-center justify-center">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <h2>Môn học quan tâm</h2>
                  </div>
                  <p className="text-xs text-slate-500 mb-4 pl-8">
                    Chọn các môn học bạn muốn tập trung ôn luyện (có thể chọn nhiều).
                  </p>

                  <div className="flex flex-wrap gap-2.5">
                    {AVAILABLE_SUBJECTS.map((subject) => {
                      const isSelected = selectedSubjects.includes(subject.id);
                      return (
                        <button
                          key={subject.id}
                          type="button"
                          id={`subject-toggle-${subject.id}`}
                          onClick={() => toggleSubject(subject.id)}
                          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all duration-200 cursor-pointer ${
                            isSelected
                              ? 'bg-[#004d40] text-white border-[#004d40] shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <span className="text-base">{subject.icon}</span>
                          <span>{subject.name}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 ml-0.5 text-emerald-200 stroke-[2.5]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            ) : (
              /* Step 2: Khung giờ học tối ưu */
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                className="space-y-6"
              >
                <div>
                  <div className="flex items-center gap-2 text-slate-800 font-bold text-base mb-1">
                    <div className="w-6 h-6 rounded-md bg-emerald-50 text-[#004d40] flex items-center justify-center">
                      <Clock className="w-4 h-4" />
                    </div>
                    <h2>Khung giờ tập trung học tập hiệu quả nhất</h2>
                  </div>
                  <p className="text-xs text-slate-500 mb-5 pl-8">
                    AI Agent sẽ ưu tiên gợi ý các ca học và chuyên đề cần tư duy sâu vào khung giờ này.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[
                      {
                        id: 'morning',
                        label: 'Buổi sáng',
                        time: '08:00 - 11:30',
                        desc: 'Tỉnh táo & tiếp thu nhanh',
                        icon: '🌅',
                      },
                      {
                        id: 'afternoon',
                        label: 'Buổi chiều',
                        time: '14:00 - 17:30',
                        desc: 'Rèn luyện đề & bài tập',
                        icon: '☀️',
                      },
                      {
                        id: 'evening',
                        label: 'Buổi tối',
                        time: '19:30 - 22:30',
                        desc: 'Yên tĩnh & đào sâu tư duy',
                        icon: '🌙',
                      },
                    ].map((item) => {
                      const isSelected = studyTimePreference === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setStudyTimePreference(item.id as 'morning' | 'afternoon' | 'evening')}
                          className={`p-5 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center justify-between ${
                            isSelected
                              ? 'border-[#004d40] bg-emerald-50/60 ring-2 ring-[#004d40]/20 shadow-xs'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="text-3xl mb-2">{item.icon}</div>
                          <div className="font-bold text-slate-800 text-sm">{item.label}</div>
                          <div className="text-xs font-semibold text-[#004d40] mt-0.5">{item.time}</div>
                          <div className="text-[11px] text-slate-500 mt-2">{item.desc}</div>
                          {isSelected && (
                            <div className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-full">
                              <Check className="w-3 h-3 stroke-[3]" />
                              <span>Đã chọn</span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-[#004d40] shrink-0 mt-0.5" />
                  <p>
                    Bạn đã chọn <b>{selectedSubjects.length} môn học</b> với mục tiêu <b>{primaryGoal === 'university_exam' ? 'Ôn thi Đại học' : 'Cải thiện điểm số'}</b>. Hãy bấm <b>Bắt đầu ngay</b> để vào Bảng điều khiển học tập!
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Action Buttons */}
          <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              id="onboarding-skip-button"
              onClick={onSkip || handleFinish}
              disabled={isSaving}
              className="text-xs sm:text-sm font-semibold text-slate-400 hover:text-slate-600 px-3 py-2 transition disabled:opacity-50 cursor-pointer"
            >
              Bỏ qua
            </button>

            <div className="flex items-center gap-3">
              {step === 2 && (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  disabled={isSaving}
                  className="text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-800 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 transition disabled:opacity-50 cursor-pointer"
                >
                  Quay lại
                </button>
              )}

              {step === 1 ? (
                <button
                  type="button"
                  id="onboarding-next-button"
                  onClick={() => setStep(2)}
                  className="py-2.5 px-6 rounded-xl bg-[#004d40] hover:bg-[#00382e] text-white text-xs sm:text-sm font-semibold transition flex items-center gap-2 shadow-sm hover:shadow active:scale-[0.99] cursor-pointer"
                >
                  <span>Tiếp tục</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  id="onboarding-submit-button"
                  onClick={handleFinish}
                  disabled={isSaving}
                  className="py-2.5 px-6 rounded-xl bg-[#004d40] hover:bg-[#00382e] text-white text-xs sm:text-sm font-semibold transition flex items-center gap-2 shadow-sm hover:shadow active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <span>Bắt đầu ngay</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
