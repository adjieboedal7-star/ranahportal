import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import {
  clearAllExamResults,
  clearAllTabViolations,
  findExamByCodeAndSubject,
  findExamById,
  insertTabViolation,
  listAllExams,
  listExamResults,
  listQuestionBank,
  listTabViolations,
  removeExamById,
  removeQuestionBankItem,
  upsertExam,
  upsertExamResult,
  upsertQuestionBankItem,
} from './src/db/examsRepo.ts';
import { analyzeResultsWithHighThinking, parseQuestionsWithHighThinking } from './src/lib/gemini.ts';
import { type AuthRequest, requireAuth } from './src/middleware/auth.ts';
import type { PublicQuestionItem, QuestionItem } from './src/types/exam.ts';
import { calculateExamScore } from './src/utils/questionParser.ts';

dotenv.config();

const STUDENT_SESSION_SECRET =
  process.env.STUDENT_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface StudentSessionPayload {
  resultId: string;
  examId: string;
  studentName: string;
  grade: string;
  subject: string;
  exp: number;
}

function signStudentToken(payload: StudentSessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', STUDENT_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyStudentToken(token: string): StudentSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', STUDENT_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as StudentSessionPayload;
    if (!decoded.resultId || !decoded.examId || Date.now() > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function stripAnswers(questions: QuestionItem[]): PublicQuestionItem[] {
  return questions.map(({ answer: _answer, ...rest }) => rest);
}

function formatNowIndonesian(): string {
  return new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '5mb' }));

  // Student login & start exam session
  app.post('/api/student/enter', async (req, res) => {
    try {
      const { subject, grade, code, studentName, credential } = req.body ?? {};
      if (
        typeof subject !== 'string' ||
        typeof grade !== 'string' ||
        typeof code !== 'string' ||
        typeof studentName !== 'string' ||
        typeof credential !== 'string' ||
        !code.trim() ||
        !studentName.trim() ||
        !credential.trim()
      ) {
        return res.status(400).json({ error: 'Semua kolom login ujian wajib diisi.' });
      }

      const foundExam = await findExamByCodeAndSubject(code, subject);
      const trimmedCred = credential.trim();
      const credentialValid =
        foundExam &&
        ((foundExam.token && foundExam.token.toUpperCase() === trimmedCred.toUpperCase()) ||
          (foundExam.password && foundExam.password === trimmedCred));

      if (!foundExam || !credentialValid) {
        return res.status(401).json({
          error:
            'Kode ujian, mata pelajaran, atau token/password tidak sesuai. Pastikan paket ujian sudah aktif.',
        });
      }

      const resultId = `res_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const questions = Array.isArray(foundExam.questions) ? foundExam.questions : [];

      await upsertExamResult({
        id: resultId,
        examId: foundExam.id,
        studentName: studentName.trim(),
        grade: grade.trim(),
        subject: foundExam.subject,
        examTitle: foundExam.title,
        finishedAt: 'Sedang Berlangsung',
        score: 0,
        answeredCount: 0,
        totalQuestions: questions.length,
        answers: {},
        status: 'Sedang Mengerjakan',
      });

      const sessionToken = signStudentToken({
        resultId,
        examId: foundExam.id,
        studentName: studentName.trim(),
        grade: grade.trim(),
        subject: foundExam.subject,
        exp: Date.now() + 6 * 60 * 60 * 1000,
      });

      res.json({
        sessionToken,
        resultId,
        exam: {
          id: foundExam.id,
          title: foundExam.title,
          subject: foundExam.subject,
          grade: grade.trim(),
          code: foundExam.code,
          duration: foundExam.duration,
          questions: stripAnswers(questions),
        },
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memulai sesi ujian.';
      res.status(500).json({ error: msg });
    }
  });

  // Student live progress autosave
  app.post('/api/student/progress', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Sesi ujian tidak valid.' });
      }
      const session = verifyStudentToken(authHeader.split('Bearer ')[1]);
      if (!session) {
        return res.status(401).json({ error: 'Sesi ujian telah berakhir.' });
      }

      const { answers, status } = req.body ?? {};
      const cleanAnswers: Record<string, string> =
        answers && typeof answers === 'object' ? answers : {};

      const exam = await findExamById(session.examId);
      if (!exam) {
        return res.status(404).json({ error: 'Paket ujian tidak ditemukan.' });
      }

      const calc = calculateExamScore(exam.questions, cleanAnswers);
      const statusLabel =
        typeof status === 'string' && status.trim() ? status.trim() : 'Sedang Mengerjakan';

      await upsertExamResult({
        id: session.resultId,
        examId: exam.id,
        studentName: session.studentName,
        grade: session.grade,
        subject: session.subject,
        examTitle: exam.title,
        finishedAt: statusLabel === 'Sedang Mengerjakan' ? 'Sedang Berlangsung' : formatNowIndonesian(),
        score: calc.score,
        answeredCount: calc.answered,
        totalQuestions: calc.total,
        answers: cleanAnswers,
        status: statusLabel,
        progressOnly: true,
      });

      res.json({ ok: true, answeredCount: calc.answered, totalQuestions: calc.total });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan progres jawaban.';
      res.status(500).json({ error: msg });
    }
  });

  // Student final submit
  app.post('/api/student/submit', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Sesi ujian tidak valid.' });
      }
      const session = verifyStudentToken(authHeader.split('Bearer ')[1]);
      if (!session) {
        return res.status(401).json({ error: 'Sesi ujian telah berakhir.' });
      }

      const { answers, finalStatus } = req.body ?? {};
      const cleanAnswers: Record<string, string> =
        answers && typeof answers === 'object' ? answers : {};

      const exam = await findExamById(session.examId);
      if (!exam) {
        return res.status(404).json({ error: 'Paket ujian tidak ditemukan.' });
      }

      const calc = calculateExamScore(exam.questions, cleanAnswers);
      const statusLabel =
        typeof finalStatus === 'string' && finalStatus.trim()
          ? finalStatus.trim()
          : 'Selesai Normal';

      const saved = await upsertExamResult({
        id: session.resultId,
        examId: exam.id,
        studentName: session.studentName,
        grade: session.grade,
        subject: session.subject,
        examTitle: exam.title,
        finishedAt: formatNowIndonesian(),
        score: calc.score,
        answeredCount: calc.answered,
        totalQuestions: calc.total,
        answers: cleanAnswers,
        status: statusLabel,
      });

      res.json({
        score: saved.score,
        answeredCount: saved.answeredCount,
        totalQuestions: saved.totalQuestions,
        status: saved.status,
        finishedAt: saved.finishedAt,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal mengirim hasil ujian.';
      res.status(500).json({ error: msg });
    }
  });

  // Student tab violation logger
  app.post('/api/student/violation', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Sesi ujian tidak valid.' });
      }
      const session = verifyStudentToken(authHeader.split('Bearer ')[1]);
      if (!session) {
        return res.status(401).json({ error: 'Sesi ujian telah berakhir.' });
      }

      const { count, answers } = req.body ?? {};
      const violationCount = typeof count === 'number' && count > 0 ? Math.floor(count) : 1;
      const cleanAnswers: Record<string, string> =
        answers && typeof answers === 'object' ? answers : {};

      const exam = await findExamById(session.examId);
      if (!exam) {
        return res.status(404).json({ error: 'Paket ujian tidak ditemukan.' });
      }

      const calc = calculateExamScore(exam.questions, cleanAnswers);
      const nowLabel = formatNowIndonesian();
      const statusText =
        violationCount === 1
          ? 'Keluar Tab 1x (Peringatan Diberikan)'
          : `Keluar Tab ${violationCount}x (Ujian Dihentikan Otomatis)`;

      await insertTabViolation({
        id: `viol_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        examId: exam.id,
        resultId: session.resultId,
        studentName: session.studentName,
        grade: session.grade,
        subject: session.subject,
        examTitle: exam.title,
        count: violationCount,
        scoreSnapshot: calc.score,
        answeredSnapshot: `${calc.answered}/${calc.total}`,
        statusText,
        timeLabel: nowLabel,
      });

      const resultStatus =
        violationCount === 1
          ? 'Sedang Mengerjakan (Pelanggaran 1x)'
          : 'Auto-Selesai: Pelanggaran Keluar Tab 2x';

      await upsertExamResult({
        id: session.resultId,
        examId: exam.id,
        studentName: session.studentName,
        grade: session.grade,
        subject: session.subject,
        examTitle: exam.title,
        finishedAt: violationCount >= 2 ? nowLabel : 'Sedang Berlangsung',
        score: calc.score,
        answeredCount: calc.answered,
        totalQuestions: calc.total,
        answers: cleanAnswers,
        status: resultStatus,
      });

      res.json({
        ok: true,
        violationCount,
        autoSubmitted: violationCount >= 2,
        score: calc.score,
        answeredCount: calc.answered,
        totalQuestions: calc.total,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal mencatat pelanggaran tab.';
      res.status(500).json({ error: msg });
    }
  });

  // Protected Admin Routes (Firebase Auth Verified)
  app.get('/api/admin/me', requireAuth, (req: AuthRequest, res) => {
    res.json({
      uid: req.user?.uid,
      email: req.user?.email || '',
      displayName: req.user?.name || req.user?.email || 'Guru / Admin',
    });
  });

  app.get('/api/admin/exams', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const data = await listAllExams();
      res.json({ exams: data });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat paket ujian.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/exams', requireAuth, async (req: AuthRequest, res) => {
    try {
      const {
        id,
        subject,
        grade,
        title,
        code,
        duration,
        token,
        password,
        documentName,
        questionBankId,
        questions,
        isActive,
      } = req.body ?? {};

      if (
        typeof subject !== 'string' ||
        typeof grade !== 'string' ||
        typeof title !== 'string' ||
        typeof code !== 'string' ||
        typeof token !== 'string' ||
        typeof password !== 'string' ||
        !title.trim() ||
        !code.trim()
      ) {
        return res.status(400).json({ error: 'Data paket ujian tidak lengkap.' });
      }

      const validQuestions: QuestionItem[] = Array.isArray(questions) ? questions : [];
      const examId = typeof id === 'string' && id.trim() ? id.trim() : `exam_${Date.now()}`;

      let resolvedBankId =
        typeof questionBankId === 'string' && questionBankId.trim() ? questionBankId.trim() : null;

      if (!resolvedBankId && typeof documentName === 'string' && documentName.trim() && validQuestions.length > 0) {
        resolvedBankId = `bank_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
        await upsertQuestionBankItem({
          id: resolvedBankId,
          name: documentName.trim(),
          subject: subject.trim(),
          questions: validQuestions,
          createdByUid: req.user?.uid || null,
        });
      }

      const saved = await upsertExam({
        id: examId,
        subject: subject.trim(),
        grade: grade.trim(),
        title: title.trim(),
        code: code.trim().toUpperCase(),
        duration: Math.max(1, Number(duration) || 45),
        token: token.trim().toUpperCase(),
        password: password.trim(),
        documentName: typeof documentName === 'string' ? documentName.trim() : '',
        questionBankId: resolvedBankId,
        questions: validQuestions,
        isActive: isActive !== false,
        createdByUid: req.user?.uid || null,
      });

      res.json({ exam: saved });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan paket ujian.';
      res.status(500).json({ error: msg });
    }
  });

  app.put('/api/admin/exams/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const examId = String(req.params.id || '').trim();
      if (!examId) {
        return res.status(400).json({ error: 'ID ujian tidak valid.' });
      }

      const existing = await findExamById(examId);
      if (!existing) {
        return res.status(404).json({ error: 'Paket ujian tidak ditemukan.' });
      }

      const {
        subject,
        grade,
        title,
        code,
        duration,
        token,
        password,
        documentName,
        questionBankId,
        questions,
        isActive,
      } = req.body ?? {};

      const saved = await upsertExam({
        id: examId,
        subject: typeof subject === 'string' ? subject.trim() : existing.subject,
        grade: typeof grade === 'string' ? grade.trim() : existing.grade,
        title: typeof title === 'string' ? title.trim() : existing.title,
        code: typeof code === 'string' ? code.trim().toUpperCase() : existing.code,
        duration: duration !== undefined ? Math.max(1, Number(duration) || 45) : existing.duration,
        token: typeof token === 'string' ? token.trim().toUpperCase() : existing.token,
        password: typeof password === 'string' ? password.trim() : existing.password,
        documentName:
          typeof documentName === 'string' ? documentName.trim() : existing.documentName,
        questionBankId:
          questionBankId !== undefined ? questionBankId : existing.questionBankId || null,
        questions: Array.isArray(questions) ? questions : existing.questions,
        isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        createdByUid: existing.createdByUid || req.user?.uid || null,
      });

      res.json({ exam: saved });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memperbarui paket ujian.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/admin/exams/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const examId = String(req.params.id || '').trim();
      if (!examId) {
        return res.status(400).json({ error: 'ID ujian tidak valid.' });
      }
      await removeExamById(examId);
      res.json({ ok: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menghapus paket ujian.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/admin/question-bank', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const bank = await listQuestionBank();
      res.json({ questionBank: bank });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat Bank Soal.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/question-bank', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { id, name, subject, questions } = req.body ?? {};
      if (
        typeof name !== 'string' ||
        typeof subject !== 'string' ||
        !name.trim() ||
        !Array.isArray(questions) ||
        questions.length === 0
      ) {
        return res.status(400).json({ error: 'Dokumen soal dan daftar butir soal wajib valid.' });
      }

      const bankId =
        typeof id === 'string' && id.trim()
          ? id.trim()
          : `bank_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;

      const saved = await upsertQuestionBankItem({
        id: bankId,
        name: name.trim(),
        subject: subject.trim(),
        questions,
        createdByUid: req.user?.uid || null,
      });

      res.json({ item: saved });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan Bank Soal.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/admin/question-bank/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) {
        return res.status(400).json({ error: 'ID bank soal tidak valid.' });
      }
      await removeQuestionBankItem(id);
      res.json({ ok: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menghapus Bank Soal.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/admin/results', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const results = await listExamResults();
      res.json({ results });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat rekap nilai.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/admin/results', requireAuth, async (_req: AuthRequest, res) => {
    try {
      await clearAllExamResults();
      res.json({ ok: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal mereset rekap nilai.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/admin/violations', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const violations = await listTabViolations();
      res.json({ violations });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat log pelanggaran.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/admin/violations', requireAuth, async (_req: AuthRequest, res) => {
    try {
      await clearAllTabViolations();
      res.json({ ok: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal membersihkan log pelanggaran.';
      res.status(500).json({ error: msg });
    }
  });

  // AI High-Thinking Endpoints
  app.post('/api/admin/ai/parse-questions', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { rawText, subject } = req.body ?? {};
      if (typeof rawText !== 'string' || !rawText.trim()) {
        return res.status(400).json({ error: 'Teks dokumen tidak boleh kosong.' });
      }
      const questions = await parseQuestionsWithHighThinking(
        rawText,
        typeof subject === 'string' && subject.trim() ? subject.trim() : 'Umum'
      );
      res.json({ questions });
    } catch (error: unknown) {
      console.error('AI parse-questions error:', error);
      const msg =
        error instanceof Error ? error.message : 'Gagal mengekstrak soal dengan AI.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/ai/analyze-results', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const [results, violations] = await Promise.all([listExamResults(), listTabViolations()]);
      if (results.length === 0) {
        return res.status(400).json({ error: 'Belum ada data hasil ujian untuk dianalisis.' });
      }
      const analysis = await analyzeResultsWithHighThinking(results, violations);
      res.json({ analysis });
    } catch (error: unknown) {
      console.error('AI analyze-results error:', error);
      const msg =
        error instanceof Error ? error.message : 'Gagal menganalisis hasil ujian dengan AI.';
      res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        const template = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const html = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
