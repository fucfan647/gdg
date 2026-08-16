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
