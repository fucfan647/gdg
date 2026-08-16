import { SubjectOption } from '../types';

export const AVAILABLE_SUBJECTS: SubjectOption[] = [
  { id: 'math', name: 'Toán học', icon: '📐', color: 'emerald' },
  { id: 'physics', name: 'Vật lý', icon: '⚛️', color: 'blue' },
  { id: 'chemistry', name: 'Hóa học', icon: '🧪', color: 'amber' },
  { id: 'english', name: 'Tiếng Anh', icon: '🌐', color: 'indigo' },
  { id: 'literature', name: 'Ngữ văn', icon: '📖', color: 'rose' },
  { id: 'biology', name: 'Sinh học', icon: '🧬', color: 'teal' },
  { id: 'history', name: 'Lịch sử', icon: '🏛️', color: 'orange' },
  { id: 'geography', name: 'Địa lý', icon: '🗺️', color: 'cyan' },
];

export const GRADE_OPTIONS = [
  { value: 'lop_12', label: 'Lớp 12 (Ôn thi THPT QG)' },
  { value: 'lop_11', label: 'Lớp 11' },
  { value: 'lop_10', label: 'Lớp 10' },
  { value: 'on_thi_lai', label: 'Tốt nghiệp / Ôn thi lại' },
  { value: 'other', label: 'Khác' },
];

export const EXAM_GROUPS = [
  { code: 'A00', subjects: 'Toán, Lý, Hóa' },
  { code: 'A01', subjects: 'Toán, Lý, Anh' },
  { code: 'B00', subjects: 'Toán, Hóa, Sinh' },
  { code: 'C00', subjects: 'Văn, Sử, Địa' },
  { code: 'D01', subjects: 'Toán, Văn, Anh' },
  { code: 'D07', subjects: 'Toán, Hóa, Anh' },
];
