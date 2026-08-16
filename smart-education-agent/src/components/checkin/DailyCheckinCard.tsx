import React, { useState } from 'react';
import {
  Sparkles,
  Heart,
  Zap,
  Activity,
  CheckCircle2,
  RefreshCw,
  TrendingUp,
  Flame,
  Coffee,
  Brain
} from 'lucide-react';
import { motion } from 'motion/react';
import { DailyCheckinModal } from './DailyCheckinModal';
import { useDailyCheckin } from '../../hooks/useDailyCheckin';

export const DailyCheckinCard: React.FC = () => {
  const { checkin, hasCheckedInToday, isLoading } = useDailyCheckin();
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs animate-pulse">
        <div className="h-5 bg-slate-200 rounded-md w-1/3 mb-4" />
        <div className="h-20 bg-slate-100 rounded-xl w-full" />
      </div>
    );
  }

  const getMoodEmoji = (score: number) => {
    switch (score) {
      case 1: return { emoji: '😢', label: 'Rất mệt mỏi', color: 'text-blue-600 bg-blue-50 border-blue-200' };
      case 2: return { emoji: '🙁', label: 'Hơi uể oải', color: 'text-amber-600 bg-amber-50 border-amber-200' };
      case 3: return { emoji: '😐', label: 'Bình thường', color: 'text-slate-600 bg-slate-50 border-slate-200' };
      case 4: return { emoji: '🙂', label: 'Tích cực', color: 'text-emerald-600 bg-emerald-50 border-emerald-200' };
      case 5: return { emoji: '😄', label: 'Rất hào hứng', color: 'text-teal-700 bg-teal-50 border-teal-200' };
      default: return { emoji: '🙂', label: 'Ổn định', color: 'text-emerald-600 bg-emerald-50 border-emerald-200' };
    }
  };

  const getEnergyData = (score: number) => {
    switch (score) {
      case 1: return { percent: '20%', label: 'Cạn kiệt', color: 'bg-rose-500 text-rose-700' };
      case 2: return { percent: '40%', label: 'Thấp', color: 'bg-orange-500 text-orange-700' };
      case 3: return { percent: '60%', label: 'Vừa phải', color: 'bg-amber-500 text-amber-700' };
      case 4: return { percent: '80%', label: 'Sung sức', color: 'bg-emerald-500 text-emerald-700' };
      case 5: return { percent: '100%', label: 'Đỉnh cao', color: 'bg-teal-500 text-teal-700' };
      default: return { percent: '60%', label: 'Ổn định', color: 'bg-emerald-500 text-emerald-700' };
    }
  };

  const getStressData = (score: number) => {
    switch (score) {
      case 1: return { label: 'Rất thư thái', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
      case 2: return { label: 'Ổn định', color: 'text-teal-700 bg-teal-50 border-teal-200' };
      case 3: return { label: 'Hơi căng thẳng', color: 'text-amber-700 bg-amber-50 border-amber-200' };
      case 4: return { label: 'Áp lực cao', color: 'text-orange-700 bg-orange-50 border-orange-200' };
      case 5: return { label: 'Quá tải', color: 'text-rose-700 bg-rose-50 border-rose-200' };
      default: return { label: 'Ổn định', color: 'text-teal-700 bg-teal-50 border-teal-200' };
    }
  };

  const getAiCoachAdvice = (mood: number, energy: number, stress: number) => {
    if (stress >= 4) {
      return {
        icon: <Coffee className="w-4 h-4 text-orange-600" />,
        badge: 'AI Nhịp học • Giảm tải & Thư giãn',
        text: 'Mức áp lực hôm nay khá cao. Agent khuyên bạn nên chia nhỏ ca học theo chu kỳ Pomodoro 25 phút, uống đủ nước và ưu tiên làm các dạng bài quen thuộc trước.',
      };
    }
    if (energy >= 4) {
      return {
        icon: <Flame className="w-4 h-4 text-teal-600" />,
        badge: 'AI Nhịp học • Tăng tốc tối đa',
        text: 'Năng lượng đang ở mức đỉnh cao! Đây là thời điểm vàng để giải quyết các chuyên đề khó, làm đề thi thử THPT bấm giờ hoặc luyện câu phân hóa 9+.',
      };
    }
    if (energy <= 2) {
      return {
        icon: <Brain className="w-4 h-4 text-amber-600" />,
        badge: 'AI Nhịp học • Khởi động nhẹ nhàng',
        text: 'Năng lượng đang cần được tái tạo. Agent khuyến nghị bạn nên ôn tập lại sơ đồ tư duy lý thuyết và làm bài tập mức độ nhận biết - thông hiểu.',
      };
    }
    return {
      icon: <Sparkles className="w-4 h-4 text-emerald-600" />,
      badge: 'AI Nhịp học • Nhịp độ cân bằng',
      text: 'Trạng thái học tập rất lý tưởng! Hãy bám sát lịch học đã lên và hoàn thành mục tiêu 90 phút tập trung hôm nay.',
    };
  };

  const moodInfo = checkin ? getMoodEmoji(checkin.moodScore) : null;
  const energyInfo = checkin ? getEnergyData(checkin.energyScore) : null;
  const stressInfo = checkin ? getStressData(checkin.stressLevel) : null;
  const advice = checkin ? getAiCoachAdvice(checkin.moodScore, checkin.energyScore, checkin.stressLevel) : null;

  return (
    <>
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 mb-8 relative overflow-hidden">
        {/* If NOT checked in yet today */}
        {!hasCheckedInToday ? (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center shrink-0 shadow-md ring-4 ring-emerald-50">
                <Sparkles className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-xs font-semibold mb-1">
                  <span>Chưa check-in hôm nay</span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight">
                  Khởi động ngày mới: Đánh giá nhịp sinh học & tâm trạng
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5 max-w-xl">
                  Chỉ mất 30 giây để AI Agent thấu hiểu năng lượng của bạn và gợi ý thứ tự môn học tối ưu nhất cho hôm nay.
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsModalOpen(true)}
              className="px-5 py-3 rounded-xl bg-[#004d40] hover:bg-[#00382e] text-white text-xs sm:text-sm font-bold transition shrink-0 flex items-center justify-center gap-2 shadow-sm hover:shadow active:scale-[0.99] cursor-pointer"
            >
              <Zap className="w-4 h-4 text-emerald-300" />
              <span>Check-in ngay</span>
            </button>
          </div>
        ) : (
          /* If ALREADY checked in today */
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#004d40] flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                </div>
                <div>
                  <span className="font-bold text-slate-800 text-sm sm:text-base">
                    Nhịp sinh học hôm nay đã được đồng bộ
                  </span>
                  <span className="ml-2 text-xs text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-md">
                    Đã lưu DB
                  </span>
                </div>
              </div>

              <button
                onClick={() => setIsModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Cập nhật lại</span>
              </button>
            </div>

            {/* 3 Metric Badges */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
              {/* Metric 1: Mood */}
              <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 flex items-center gap-3">
                <span className="text-2xl">{moodInfo?.emoji}</span>
                <div>
                  <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">Tâm trạng</div>
                  <div className="text-xs sm:text-sm font-bold text-slate-800">{moodInfo?.label}</div>
                </div>
              </div>

              {/* Metric 2: Energy */}
              <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold text-xs shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-medium text-slate-400 uppercase tracking-wider">Năng lượng</span>
                    <span className="font-bold text-slate-700">{energyInfo?.percent}</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-1.5 rounded-full ${energyInfo?.color.split(' ')[0]}`}
                      style={{ width: energyInfo?.percent }}
                    />
                  </div>
                </div>
              </div>

              {/* Metric 3: Stress */}
              <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-teal-50 text-[#004d40] flex items-center justify-center font-bold text-xs shrink-0">
                  <Activity className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">Mức áp lực</div>
                  <div className="text-xs sm:text-sm font-bold text-slate-800">{stressInfo?.label}</div>
                </div>
              </div>
            </div>

            {/* AI Coach Suggestion Banner */}
            {advice && (
              <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-50/80 via-teal-50/60 to-slate-50 border border-emerald-200/70 flex items-start gap-3">
                <div className="p-2 rounded-lg bg-white shadow-xs shrink-0 mt-0.5">
                  {advice.icon}
                </div>
                <div className="text-xs">
                  <div className="font-bold text-[#004d40] mb-0.5">{advice.badge}</div>
                  <p className="text-slate-600 leading-relaxed">{advice.text}</p>
                  {checkin?.note && (
                    <div className="mt-2 pt-2 border-t border-emerald-100/80 text-slate-500 italic">
                      "Ghi chú: {checkin.note}"
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Popup */}
      <DailyCheckinModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        initialValues={
          checkin
            ? {
                moodScore: checkin.moodScore,
                energyScore: checkin.energyScore,
                stressLevel: checkin.stressLevel,
                note: checkin.note,
              }
            : undefined
        }
      />
    </>
  );
};
