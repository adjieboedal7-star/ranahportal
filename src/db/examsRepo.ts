import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { examResults, exams, questionBank, tabViolations } from './schema.ts';
import type {
  ExamRecord,
  ExamResultRecord,
  QuestionBankRecord,
  QuestionItem,
  TabViolationRecord,
} from '../types/exam.ts';

let seedPromise: Promise<void> | null = null;

const SEED_BANKS: Array<{ id: string; name: string; subject: string; questions: QuestionItem[] }> = [
  {
    id: 'bank_sejarah_dasar',
    name: 'Soal_Sejarah_Dasar.txt',
    subject: 'Sejarah',
    questions: [
      {
        number: 1,
        text: 'Secara etimologis, kata sejarah berasal dari bahasa Arab, yaitu syajaratun yang memiliki arti ....',
        options: {
          A: 'Pohon',
          B: 'Batu prasasti',
          C: 'Cerita rakyat',
          D: 'Masa lampau',
        },
        answer: 'A',
      },
      {
        number: 2,
        text: 'Kerajaan Hindu tertua di Indonesia yang terletak di tepi Sungai Mahakam, Kalimantan Timur adalah ....',
        options: {
          A: 'Tarumanegara',
          B: 'Majapahit',
          C: 'Kutai',
          D: 'Sriwijaya',
        },
        answer: 'C',
      },
    ],
  },
  {
    id: 'bank_sosiologi_dasar',
    name: 'Soal_Sosiologi_Dasar.txt',
    subject: 'Sosiologi',
    questions: [
      {
        number: 1,
        text: 'Tokoh yang pertama kali mencetuskan istilah sosiologi dan dijuluki sebagai Bapak Sosiologi adalah ....',
        options: {
          A: 'Karl Marx',
          B: 'Auguste Comte',
          C: 'Max Weber',
          D: 'Emile Durkheim',
        },
        answer: 'B',
      },
    ],
  },
];

const SEED_EXAMS: Array<{
  id: string;
  subject: string;
  grade: string;
  title: string;
  code: string;
  duration: number;
  token: string;
  password: string;
  documentName: string;
  questionBankId: string;
  questions: QuestionItem[];
}> = [
  {
    id: 'exam_sejarah_1',
    subject: 'Sejarah',
    grade: 'X 1',
    title: 'Evaluasi Sejarah Indonesia - Kerajaan Nusantara',
    code: 'SEJ-X1',
    duration: 45,
    token: 'SEJ2026',
    password: '123',
    documentName: 'Soal_Sejarah_Dasar.txt',
    questionBankId: 'bank_sejarah_dasar',
    questions: SEED_BANKS[0].questions,
  },
  {
    id: 'exam_sosiologi_1',
    subject: 'Sosiologi',
    grade: 'X 6',
    title: 'Evaluasi Sosiologi - Interaksi & Lembaga Sosial',
    code: 'SOS-X6',
    duration: 45,
    token: 'SOS2026',
    password: '123',
    documentName: 'Soal_Sosiologi_Dasar.txt',
    questionBankId: 'bank_sosiologi_dasar',
    questions: SEED_BANKS[1].questions,
  },
];

export async function ensureSeededExams(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        const existing = await db.select({ id: exams.id }).from(exams).limit(1);
        if (existing.length > 0) return;

        for (const bank of SEED_BANKS) {
          await db
            .insert(questionBank)
            .values({
              id: bank.id,
              name: bank.name,
              subject: bank.subject,
              questions: bank.questions,
            })
            .onConflictDoNothing();
        }

        for (const ex of SEED_EXAMS) {
          await db
            .insert(exams)
            .values({
              id: ex.id,
              subject: ex.subject,
              grade: ex.grade,
              title: ex.title,
              code: ex.code,
              duration: ex.duration,
              token: ex.token,
              password: ex.password,
              documentName: ex.documentName,
              questionBankId: ex.questionBankId,
              questions: ex.questions,
              isActive: true,
            })
            .onConflictDoNothing();
        }
      } catch (error) {
        seedPromise = null;
        console.error('Database seed error:', error);
        throw new Error('Gagal menyiapkan data awal ujian.', { cause: error });
      }
    })();
  }
  return seedPromise;
}

export async function listPublicExamMeta() {
  try {
    await ensureSeededExams();
    const rows = await db
      .select({
        id: exams.id,
        subject: exams.subject,
        grade: exams.grade,
        title: exams.title,
        code: exams.code,
        duration: exams.duration,
        isActive: exams.isActive,
      })
      .from(exams)
      .where(eq(exams.isActive, true))
      .orderBy(desc(exams.updatedAt));
    return rows;
  } catch (error) {
    console.error('Database error in listPublicExamMeta:', error);
    throw new Error('Gagal memuat daftar ujian aktif.', { cause: error });
  }
}

export async function listAllExams(): Promise<ExamRecord[]> {
  try {
    await ensureSeededExams();
    const rows = await db.select().from(exams).orderBy(desc(exams.updatedAt));
    return rows.map((r) => ({
      ...r,
      questions: Array.isArray(r.questions) ? r.questions : [],
    }));
  } catch (error) {
    console.error('Database error in listAllExams:', error);
    throw new Error('Gagal memuat daftar paket ujian.', { cause: error });
  }
}

export async function findExamByCodeAndSubject(code: string, subject: string): Promise<ExamRecord | null> {
  try {
    await ensureSeededExams();
    const normalizedCode = code.trim().toUpperCase();
    const rows = await db
      .select()
      .from(exams)
      .where(eq(exams.code, normalizedCode))
      .limit(1);

    const found = rows[0];
    if (!found || found.subject !== subject || !found.isActive) {
      return null;
    }

    let resolvedQuestions = Array.isArray(found.questions) ? found.questions : [];
    if (resolvedQuestions.length === 0 && found.questionBankId) {
      const bankRows = await db
        .select()
        .from(questionBank)
        .where(eq(questionBank.id, found.questionBankId))
        .limit(1);
      if (bankRows[0] && Array.isArray(bankRows[0].questions)) {
        resolvedQuestions = bankRows[0].questions;
      }
    }

    return {
      ...found,
      questions: resolvedQuestions,
    };
  } catch (error) {
    console.error('Database error in findExamByCodeAndSubject:', error);
    throw new Error('Gagal memverifikasi kode ujian.', { cause: error });
  }
}

export async function findExamById(examId: string): Promise<ExamRecord | null> {
  try {
    const rows = await db.select().from(exams).where(eq(exams.id, examId)).limit(1);
    const found = rows[0];
    if (!found) return null;
    return {
      ...found,
      questions: Array.isArray(found.questions) ? found.questions : [],
    };
  } catch (error) {
    console.error('Database error in findExamById:', error);
    throw new Error('Gagal mengambil detail paket ujian.', { cause: error });
  }
}

export async function upsertExam(data: {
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
  isActive?: boolean;
  createdByUid?: string | null;
}): Promise<ExamRecord> {
  try {
    const now = new Date();
    const rows = await db
      .insert(exams)
      .values({
        id: data.id,
        subject: data.subject,
        grade: data.grade,
        title: data.title,
        code: data.code.trim().toUpperCase(),
        duration: data.duration,
        token: data.token.trim().toUpperCase(),
        password: data.password.trim(),
        documentName: data.documentName || '',
        questionBankId: data.questionBankId || null,
        questions: data.questions || [],
        isActive: data.isActive ?? true,
        createdByUid: data.createdByUid || null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: exams.id,
        set: {
          subject: data.subject,
          grade: data.grade,
          title: data.title,
          code: data.code.trim().toUpperCase(),
          duration: data.duration,
          token: data.token.trim().toUpperCase(),
          password: data.password.trim(),
          documentName: data.documentName || '',
          questionBankId: data.questionBankId || null,
          questions: data.questions || [],
          isActive: data.isActive ?? true,
          updatedAt: now,
        },
      })
      .returning();

    return {
      ...rows[0],
      questions: Array.isArray(rows[0].questions) ? rows[0].questions : [],
    };
  } catch (error: unknown) {
    console.error('Database error in upsertExam:', error);
    const errMsg =
      error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === '23505'
        ? 'Kode ujian sudah digunakan oleh paket ujian lain.'
        : 'Gagal menyimpan paket ujian ke database.';
    throw new Error(errMsg, { cause: error });
  }
}

export async function removeExamById(examId: string): Promise<void> {
  try {
    await db.delete(exams).where(eq(exams.id, examId));
  } catch (error) {
    console.error('Database error in removeExamById:', error);
    throw new Error('Gagal menghapus paket ujian.', { cause: error });
  }
}

export async function listQuestionBank(): Promise<QuestionBankRecord[]> {
  try {
    await ensureSeededExams();
    const rows = await db.select().from(questionBank).orderBy(desc(questionBank.updatedAt));
    return rows.map((r) => ({
      ...r,
      questions: Array.isArray(r.questions) ? r.questions : [],
    }));
  } catch (error) {
    console.error('Database error in listQuestionBank:', error);
    throw new Error('Gagal memuat Bank Soal.', { cause: error });
  }
}

export async function upsertQuestionBankItem(data: {
  id: string;
  name: string;
  subject: string;
  questions: QuestionItem[];
  createdByUid?: string | null;
}): Promise<QuestionBankRecord> {
  try {
    const now = new Date();
    const rows = await db
      .insert(questionBank)
      .values({
        id: data.id,
        name: data.name,
        subject: data.subject,
        questions: data.questions,
        createdByUid: data.createdByUid || null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: questionBank.id,
        set: {
          name: data.name,
          subject: data.subject,
          questions: data.questions,
          updatedAt: now,
        },
      })
      .returning();

    return {
      ...rows[0],
      questions: Array.isArray(rows[0].questions) ? rows[0].questions : [],
    };
  } catch (error) {
    console.error('Database error in upsertQuestionBankItem:', error);
    throw new Error('Gagal menyimpan dokumen ke Bank Soal.', { cause: error });
  }
}

export async function removeQuestionBankItem(id: string): Promise<void> {
  try {
    await db.delete(questionBank).where(eq(questionBank.id, id));
  } catch (error) {
    console.error('Database error in removeQuestionBankItem:', error);
    throw new Error('Gagal menghapus dokumen dari Bank Soal.', { cause: error });
  }
}

export async function upsertExamResult(data: {
  id: string;
  examId: string;
  studentName: string;
  grade: string;
  subject: string;
  examTitle: string;
  finishedAt: string;
  score: number;
  answeredCount: number;
  totalQuestions: number;
  answers: Record<string, string>;
  status: string;
  progressOnly?: boolean;
}): Promise<ExamResultRecord> {
  try {
    if (data.progressOnly) {
      const existing = await db
        .select()
        .from(examResults)
        .where(eq(examResults.id, data.id))
        .limit(1);
      if (existing[0] && existing[0].finishedAt !== 'Sedang Berlangsung') {
        return existing[0];
      }
    }

    const now = new Date();
    const rows = await db
      .insert(examResults)
      .values({
        id: data.id,
        examId: data.examId,
        studentName: data.studentName,
        grade: data.grade,
        subject: data.subject,
        examTitle: data.examTitle,
        finishedAt: data.finishedAt,
        score: data.score,
        answeredCount: data.answeredCount,
        totalQuestions: data.totalQuestions,
        answers: data.answers || {},
        status: data.status,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: examResults.id,
        set: {
          finishedAt: data.finishedAt,
          score: data.score,
          answeredCount: data.answeredCount,
          totalQuestions: data.totalQuestions,
          answers: data.answers || {},
          status: data.status,
          updatedAt: now,
        },
      })
      .returning();

    return rows[0];
  } catch (error) {
    console.error('Database error in upsertExamResult:', error);
    throw new Error('Gagal menyimpan hasil ujian siswa.', { cause: error });
  }
}

export async function listExamResults(): Promise<ExamResultRecord[]> {
  try {
    return await db.select().from(examResults).orderBy(desc(examResults.updatedAt));
  } catch (error) {
    console.error('Database error in listExamResults:', error);
    throw new Error('Gagal memuat rekap nilai siswa.', { cause: error });
  }
}

export async function clearAllExamResults(): Promise<void> {
  try {
    await db.delete(examResults);
  } catch (error) {
    console.error('Database error in clearAllExamResults:', error);
    throw new Error('Gagal mereset rekap nilai siswa.', { cause: error });
  }
}

export async function insertTabViolation(data: TabViolationRecord): Promise<TabViolationRecord> {
  try {
    const rows = await db
      .insert(tabViolations)
      .values({
        id: data.id,
        examId: data.examId || null,
        resultId: data.resultId || null,
        studentName: data.studentName,
        grade: data.grade,
        subject: data.subject,
        examTitle: data.examTitle,
        count: data.count,
        scoreSnapshot: data.scoreSnapshot,
        answeredSnapshot: data.answeredSnapshot,
        statusText: data.statusText,
        timeLabel: data.timeLabel,
      })
      .returning();

    return rows[0];
  } catch (error) {
    console.error('Database error in insertTabViolation:', error);
    throw new Error('Gagal mencatat log pelanggaran tab.', { cause: error });
  }
}

export async function listTabViolations(): Promise<TabViolationRecord[]> {
  try {
    return await db.select().from(tabViolations).orderBy(desc(tabViolations.createdAt));
  } catch (error) {
    console.error('Database error in listTabViolations:', error);
    throw new Error('Gagal memuat log pelanggaran tab.', { cause: error });
  }
}

export async function clearAllTabViolations(): Promise<void> {
  try {
    await db.delete(tabViolations);
  } catch (error) {
    console.error('Database error in clearAllTabViolations:', error);
    throw new Error('Gagal membersihkan log pelanggaran tab.', { cause: error });
  }
}
