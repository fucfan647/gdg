export type LearningGoal = 'university_exam' | 'improve_grades';

export type GradeLevel = 'lop_10' | 'lop_11' | 'lop_12' | 'on_thi_lai' | 'other';

export interface SubjectOption {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  gradeLevel: GradeLevel;
  primaryGoal: LearningGoal;
  targetMajorOrUniversity?: string;
  targetExamGroup?: string; // e.g. "A00", "A01", "D01"
  selectedSubjects: string[];
  isOnboarded: boolean;
  studyTimePreference?: 'morning' | 'afternoon' | 'evening' | 'flexible';
  dailyFocusTargetMinutes: number;
}

export interface AuthState {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export interface DailyCheckin {
  id?: string;
  userId: string;
  checkinDate: string; // YYYY-MM-DD
  moodScore: number; // 1-5 (1: Rất mệt, 2: Mệt mỏi, 3: Bình thường, 4: Vui vẻ, 5: Rất hào hứng)
  energyScore: number; // 1-5 (1: Cạn kiệt, 2: Thấp, 3: Vừa phải, 4: Sung sức, 5: Tràn đầy năng lượng)
  stressLevel: number; // 1-5 (1: Thư thái, 2: Ổn định, 3: Hơi căng thẳng, 4: Áp lực cao, 5: Kiệt quệ)
  note?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CheckinInput {
  moodScore: number;
  energyScore: number;
  stressLevel: number;
  note?: string;
}
