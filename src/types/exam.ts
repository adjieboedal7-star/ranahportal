export interface QuestionItem {
  number: number;
  text: string;
  options: Record<string, string>;
  answer: string;
}

export type PublicQuestionItem = Omit<QuestionItem, 'answer'>;

export interface ExamRecord {
  id: string;
  subject: string;
  grade: string;
  title: string;
  code: string;
  duration: number;
  token: string;
  password: string;
  documentName: string;
  questionBankId?: string | null;
  questions: QuestionItem[];
  isActive: boolean;
  createdByUid?: string | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface QuestionBankRecord {
  id: string;
  name: string;
  subject: string;
  questions: QuestionItem[];
  createdByUid?: string | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface ExamResultRecord {
  id: string;
  examId?: string | null;
  studentName: string;
  grade: string;
  subject: string;
  examTitle: string;
  finishedAt: string;
  score: number;
  answeredCount: number;
  totalQuestions: number;
  answers?: Record<string, string>;
  status: string;
  updatedAt?: string | Date;
}

export interface TabViolationRecord {
  id: string;
  examId?: string | null;
  resultId?: string | null;
  studentName: string;
  grade: string;
  subject: string;
  examTitle: string;
  count: number;
  scoreSnapshot: number;
  answeredSnapshot: string;
  statusText: string;
  timeLabel: string;
  createdAt?: string | Date;
}
