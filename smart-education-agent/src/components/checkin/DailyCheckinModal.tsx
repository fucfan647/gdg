import React, { useState } from 'react';
import {
  Sparkles,
  Heart,
  Zap,
  Activity,
  ArrowRight,
  ArrowLeft,
  Check,
  X,
  Smile,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useDailyCheckin } from '../../hooks/useDailyCheckin';
import { CheckinInput } from '../../types';

interface DailyCheckinModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialValues?: CheckinInput;
}

const MOOD_OPTIONS = [
  { score: 1, emoji: '😢', label: 'Rất mệt mỏi', desc: 'Cần nghỉ ngơi nhiều', color: 'text-blue-500 bg-blue-50 border-blue-200' },
  { score: 2, emoji: '🙁', label: 'Hơi uể oải', desc: 'Chưa thực sự sẵn sàng', color: 'text-amber-600 bg-amber-50 border-amber-200' },
  { score: 3, emoji: '😐', label: 'Bình thường', desc: 'Trạng thái ổn định', color: 'text-slate-600 bg-slate-50 border-slate-200' },
  { score: 4, emoji: '🙂', label: 'Tích cực', desc: 'Tinh thần phấn chấn', color: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
  { score: 5, emoji: '😄', label: 'Rất hào hứng', desc: 'Sẵn sàng bứt phá!', color: 'text-teal-700 bg-teal-50 border-teal-200' },
];

const ENERGY_OPTIONS = [
  { score: 1, emoji: '🪫', label: 'Cạn kiệt (20%)', desc: 'Khó tập trung sâu', color: 'text-rose-600 bg-rose-50 border-rose-200' },
  { score: 2, emoji: '🔋', label: 'Thấp (40%)', desc: 'Cần khởi động chậm', color: 'text-orange-600 bg-orange-50 border-orange-200' },
  { score: 3, emoji: '⚡', label: 'Vừa phải (60%)', desc: 'Duy trì đều đặn', color: 'text-amber-600 bg-amber-50 border-amber-200' },
  { score: 4, emoji: '🚀', label: 'Sung sức (80%)', desc: 'Có thể học ca dài', color: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
  { score: 5, emoji: '🔥', label: 'Tối đa (100%)', desc: 'Đỉnh cao phong độ!', color: 'text-teal-700 bg-teal-50 border-teal-200' },
];

const STRESS_OPTIONS = [
  { score: 1, emoji: '🍃', label: 'Rất thư thái', desc: 'Tâm trí nhẹ nhàng', color: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
  { score: 2, emoji: '🌤️', label: 'Ổn định', desc: 'Kiểm soát tốt áp lực', color: 'text-teal-600 bg-teal-50 border-teal-200' },
  { score: 3, emoji: '⚖️', label: 'Hơi căng thẳng', desc: 'Có đôi chút áp lực bài vở', color: 'text-amber-600 bg-amber-50 border-amber-200' },
  { score: 4, emoji: '🌧️', label: 'Áp lực cao', desc: 'Cần phân bổ lại thời gian', color: 'text-orange-600 bg-orange-50 border-orange-200' },
  { score: 5, emoji: '⚡', label: 'Quá tải / Kiệt quệ', desc: 'Cần giảm tải ngay hôm nay', color: 'text-rose-600 bg-rose-50 border-rose-200' },
];

export const DailyCheckinModal: React.FC<DailyCheckinModalProps> = ({
  isOpen,
  onClose,
  initialValues,
}) => {
  const { submitCheckin, isSaving, error } = useDailyCheckin();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [moodScore, setMoodScore] = useState<number>(initialValues?.moodScore || 4);
  const [energyScore, setEnergyScore] = useState<number>(initialValues?.energyScore || 3);
  const [stressLevel, setStressLevel] = useState<number>(initialValues?.stressLevel || 2);
  const [note, setNote] = useState<string>(initialValues?.note || '');
  const [isSuccess, setIsSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    try {
      await submitCheckin({
        moodScore,
        energyScore,
        stressLevel,
        note,
      });
      setIsSuccess(true);
      setTimeout(() => {
        setIsSuccess(false);
        onClose();
      }, 1400);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="w-full max-w-lg bg-white rounded-3xl border border-slate-100 shadow-2xl overflow-hidden relative"
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition z-20 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Success Overlay */}
        <AnimatePresence>
          {isSuccess && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-white/95 backdrop-blur-sm z-30 flex flex-col items-center justify-center p-6 text-center"
            >
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-[#004d40] flex items-center justify-center mb-4 ring-8 ring-emerald-50 animate-bounce">
                <Check className="w-8 h-8 stroke-[3]" />
              </div>
              <h3 className="text-xl font-bold text-slate-800">Check-in thành công! 🎉</h3>
              <p className="text-sm text-slate-500 mt-1">
                AI Agent đã cập nhật nhịp sinh học hôm nay và tối ưu lịch học cho bạn.
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Modal Header */}
        <div className="bg-gradient-to-br from-[#004d40] to-[#00695c] p-6 sm:p-7 text-white relative overflow-hidden">
          <div className="absolute -right-6 -bottom-6 w-36 h-36 bg-emerald-400/20 rounded-full blur-2xl pointer-events-none" />
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-emerald-100 text-xs font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Đánh giá nhịp sinh học hôm nay</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            Khảo sát nhanh 3 bước
          </h2>
          <p className="text-emerald-100/80 text-xs sm:text-sm mt-1">
            Giúp AI Agent hiểu trạng thái năng lượng để điều chỉnh khối lượng bài tập phù hợp.
          </p>

          {/* Stepper Progress */}
          <div className="flex items-center gap-2 mt-4">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  step === s
                    ? 'w-8 bg-white'
                    : step > s
                    ? 'w-4 bg-emerald-300/80'
                    : 'w-2 bg-white/30'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-7">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-left">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <p className="text-xs text-red-700">{error}</p>
            </div>
          )}

          <AnimatePresence mode="wait">
            {/* Step 1: Tâm trạng */}
            {step === 1 && (
              <motion.div
                key="checkin-step-1"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                className="space-y-4"
              >
                <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
                  <div className="w-7 h-7 rounded-lg bg-emerald-50 text-[#004d40] flex items-center justify-center">
                    <Smile className="w-4 h-4" />
                  </div>
                  <span>1. Tâm trạng hiện tại của bạn thế nào?</span>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  {MOOD_OPTIONS.map((opt) => (
                    <button
                      key={opt.score}
                      type="button"
                      onClick={() => setMoodScore(opt.score)}
                      className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all cursor-pointer text-left ${
                        moodScore === opt.score
                          ? 'border-[#004d40] bg-emerald-50/50 ring-2 ring-[#004d40]/20 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{opt.emoji}</span>
                        <div>
                          <div className="text-sm font-bold text-slate-800">{opt.label}</div>
                          <div className="text-xs text-slate-500">{opt.desc}</div>
                        </div>
                      </div>
                      {moodScore === opt.score && (
                        <div className="w-5 h-5 rounded-full bg-[#004d40] text-white flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Step 2: Năng lượng */}
            {step === 2 && (
              <motion.div
                key="checkin-step-2"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                className="space-y-4"
              >
                <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
                  <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                    <Zap className="w-4 h-4" />
                  </div>
                  <span>2. Mức năng lượng học tập hôm nay?</span>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  {ENERGY_OPTIONS.map((opt) => (
                    <button
                      key={opt.score}
                      type="button"
                      onClick={() => setEnergyScore(opt.score)}
                      className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all cursor-pointer text-left ${
                        energyScore === opt.score
                          ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-500/20 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{opt.emoji}</span>
                        <div>
                          <div className="text-sm font-bold text-slate-800">{opt.label}</div>
                          <div className="text-xs text-slate-500">{opt.desc}</div>
                        </div>
                      </div>
                      {energyScore === opt.score && (
                        <div className="w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Step 3: Áp lực & Ghi chú */}
            {step === 3 && (
              <motion.div
                key="checkin-step-3"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                className="space-y-4"
              >
                <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
                  <div className="w-7 h-7 rounded-lg bg-teal-50 text-[#004d40] flex items-center justify-center">
                    <Activity className="w-4 h-4" />
                  </div>
                  <span>3. Mức độ căng thẳng & áp lực bài thi?</span>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {STRESS_OPTIONS.map((opt) => (
                    <button
                      key={opt.score}
                      type="button"
                      onClick={() => setStressLevel(opt.score)}
                      className={`flex items-center justify-between p-3 rounded-2xl border transition-all cursor-pointer text-left ${
                        stressLevel === opt.score
                          ? 'border-[#004d40] bg-emerald-50/50 ring-2 ring-[#004d40]/20 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xl">{opt.emoji}</span>
                        <div>
                          <div className="text-xs sm:text-sm font-bold text-slate-800">{opt.label}</div>
                          <div className="text-[11px] text-slate-500">{opt.desc}</div>
                        </div>
                      </div>
                      {stressLevel === opt.score && (
                        <div className="w-4 h-4 rounded-full bg-[#004d40] text-white flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>

                {/* Optional Note */}
                <div className="pt-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="checkin-note">
                    Ghi chú hôm nay (tùy chọn)
                  </label>
                  <input
                    id="checkin-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="VD: Cần ưu tiên giải 1 đề Toán, tối nay có lớp học thêm..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-[#004d40] transition"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Modal Actions */}
          <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as any)}
                disabled={isSaving}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-50 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Quay lại</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                Để sau
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) as any)}
                className="px-6 py-2.5 rounded-xl bg-[#004d40] hover:bg-[#00382e] text-white text-xs sm:text-sm font-semibold transition flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <span>Tiếp tục</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isSaving}
                className="px-6 py-2.5 rounded-xl bg-[#004d40] hover:bg-[#00382e] text-white text-xs sm:text-sm font-semibold transition flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-60"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <span>Hoàn thành Check-in</span>
                    <Check className="w-4 h-4" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
