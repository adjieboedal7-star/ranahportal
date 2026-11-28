import type { ExamResultRecord, QuestionItem } from '../types/exam.ts';

export function getGradesBySubject(subject: string): string[] {
  if (subject === 'Sejarah') {
    return ['X 1', 'X 2', 'X 3', 'X 4', 'X 5'];
  }
  if (subject === 'Sosiologi') {
    return ['X 6', 'X 7', 'X 8', 'X 9', 'X 10'];
  }
  return ['X 1', 'X 2', 'X 3', 'X 4', 'X 5', 'X 6', 'X 7', 'X 8', 'X 9', 'X 10'];
}

export function generateRandomToken(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let token = '';
  for (let i = 0; i < length; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

export function parseDocumentQuestions(rawText: string): QuestionItem[] {
  if (!rawText || typeof rawText !== 'string') {
    return [];
  }

  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const questions: QuestionItem[] = [];
  let currentQ: QuestionItem | null = null;

  const qRegex = /^(\d+)[\.\)]\s*(.+)$/;
  const optRegex = /^([A-Ea-e])[\.\)]\s*(.+)$/;
  const ansRegex = /^(?:Jawaban|Kunci(?:\s*Jawaban)?|Answer)\s*[:=]\s*([A-Ea-e])/i;

  for (const line of lines) {
    const ansMatch = line.match(ansRegex);
    const optMatch = line.match(optRegex);
    const qMatch = line.match(qRegex);

    if (ansMatch && currentQ) {
      currentQ.answer = ansMatch[1].toUpperCase();
    } else if (qMatch) {
      if (currentQ && Object.keys(currentQ.options).length >= 2) {
        questions.push(currentQ);
      }
      currentQ = {
        number: parseInt(qMatch[1], 10),
        text: qMatch[2].trim(),
        options: {},
        answer: '',
      };
    } else if (optMatch && currentQ) {
      const key = optMatch[1].toUpperCase();
      currentQ.options[key] = optMatch[2].trim();
    } else if (currentQ && Object.keys(currentQ.options).length === 0) {
      currentQ.text = `${currentQ.text} ${line}`.trim();
    }
  }

  if (currentQ && Object.keys(currentQ.options).length >= 2) {
    questions.push(currentQ);
  }

  return questions;
}

export function formatPointsPerQuestion(totalQuestions: number): string {
  if (!totalQuestions || totalQuestions <= 0) return '0';
  const raw = 100 / totalQuestions;
  if (Number.isInteger(raw)) {
    return String(raw);
  }
  return raw.toFixed(2).replace('.', ',');
}

export function calculateExamScore(
  questions: QuestionItem[],
  answers: Record<string, string>
): { total: number; answered: number; correct: number; score: number; pointsPerQuestion: number } {
  const total = Array.isArray(questions) ? questions.length : 0;
  let answered = 0;
  let correct = 0;

  if (!Array.isArray(questions) || total === 0) {
    return { total: 0, answered: 0, correct: 0, score: 0, pointsPerQuestion: 0 };
  }

  questions.forEach((q, idx) => {
    const ans = answers?.[String(idx)];
    if (ans && typeof ans === 'string' && ans.trim().length > 0) {
      answered++;
      if (q.answer && ans.trim().toUpperCase() === q.answer.trim().toUpperCase()) {
        correct++;
      }
    }
  });

  const pointsPerQuestion = 100 / total;
  const score = correct === total ? 100 : Math.round((correct / total) * 100);
  return { total, answered, correct, score, pointsPerQuestion };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildResultsCsv(results: ExamResultRecord[]): string {
  const headers = [
    'Nama Siswa',
    'Kelas',
    'Mata Pelajaran',
    'Judul Ujian',
    'Waktu Selesai',
    'Soal Terjawab',
    'Nilai',
    'Status',
  ];

  const rows = results.map((r) => [
    escapeCsvCell(r.studentName || ''),
    escapeCsvCell(r.grade || ''),
    escapeCsvCell(r.subject || ''),
    escapeCsvCell(r.examTitle || ''),
    escapeCsvCell(r.finishedAt || ''),
    escapeCsvCell(`${r.answeredCount || 0}/${r.totalQuestions || 0}`),
    String(r.score ?? 0),
    escapeCsvCell(r.status || ''),
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}
