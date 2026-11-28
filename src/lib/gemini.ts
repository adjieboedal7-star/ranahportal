import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { ExamResultRecord, QuestionItem, TabViolationRecord } from '../types/exam.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function parseQuestionsWithHighThinking(
  rawText: string,
  subject: string
): Promise<QuestionItem[]> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Ekstrak seluruh soal pilihan ganda mata pelajaran ${subject} dari teks dokumen berikut menjadi array JSON terstruktur. Pertahankan redaksi asli soal dan opsi jawaban (A, B, C, D, dan E jika ada). Jika kunci jawaban tertulis di dokumen (misal "Jawaban: A" atau tanda bintang/kunci di bagian akhir), isi field answer dengan huruf kapital (A/B/C/D/E). Jika kunci jawaban tidak tertera, kosongkan string answer.\n\nTEKS DOKUMEN:\n${rawText.slice(0, 45000)}`,
    config: {
      systemInstruction:
        'Anda adalah asisten akademik ahli penyusunan soal ujian di Indonesia. Kembalikan hanya data soal pilihan ganda yang akurat dan terstruktur.',
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.HIGH,
      },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            number: { type: Type.INTEGER, description: 'Nomor urut soal.' },
            text: { type: Type.STRING, description: 'Teks pertanyaan lengkap.' },
            optionA: { type: Type.STRING, description: 'Teks pilihan A.' },
            optionB: { type: Type.STRING, description: 'Teks pilihan B.' },
            optionC: { type: Type.STRING, description: 'Teks pilihan C (opsional).' },
            optionD: { type: Type.STRING, description: 'Teks pilihan D (opsional).' },
            optionE: { type: Type.STRING, description: 'Teks pilihan E (opsional).' },
            answer: { type: Type.STRING, description: 'Huruf kunci jawaban (A, B, C, D, E) atau kosong.' },
          },
          required: ['number', 'text', 'optionA', 'optionB'],
        },
      },
    },
  });

  const jsonStr = (response.text ?? '[]').trim();
  const parsed = JSON.parse(jsonStr) as Array<{
    number: number;
    text: string;
    optionA: string;
    optionB: string;
    optionC?: string;
    optionD?: string;
    optionE?: string;
    answer?: string;
  }>;

  return parsed.map((item, index) => {
    const options: Record<string, string> = {};
    if (item.optionA) options.A = item.optionA.trim();
    if (item.optionB) options.B = item.optionB.trim();
    if (item.optionC) options.C = item.optionC.trim();
    if (item.optionD) options.D = item.optionD.trim();
    if (item.optionE) options.E = item.optionE.trim();

    return {
      number: item.number || index + 1,
      text: item.text.trim(),
      options,
      answer: (item.answer || '').trim().toUpperCase().slice(0, 1),
    };
  });
}

export async function analyzeResultsWithHighThinking(
  results: ExamResultRecord[],
  violations: TabViolationRecord[]
): Promise<{
  summary: string;
  averageScore: number;
  recommendations: string[];
  integrityNote: string;
}> {
  const ai = getGeminiClient();

  const compactResults = results.slice(0, 80).map((r) => ({
    student: r.studentName,
    grade: r.grade,
    subject: r.subject,
    examTitle: r.examTitle,
    score: r.score,
    answered: `${r.answeredCount}/${r.totalQuestions}`,
    status: r.status,
  }));

  const compactViolations = violations.slice(0, 40).map((v) => ({
    student: v.studentName,
    grade: v.grade,
    examTitle: v.examTitle,
    count: v.count,
    statusText: v.statusText,
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analisis rekap nilai ujian dan log pelanggaran tab berikut dalam bahasa Indonesia yang ringkas, objektif, dan membantu guru:\n\nREKAP NILAI:\n${JSON.stringify(compactResults)}\n\nLOG PELANGGARAN TAB:\n${JSON.stringify(compactViolations)}`,
    config: {
      systemInstruction:
        'Anda adalah analis evaluasi pendidikan. Berikan ringkasan performa kelas, rata-rata nilai, 3 rekomendasi tindak lanjut pengajaran/remedial yang konkret, dan catatan integritas ujian.',
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.HIGH,
      },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING, description: 'Ringkasan performa ujian secara menyeluruh.' },
          averageScore: { type: Type.NUMBER, description: 'Rata-rata nilai seluruh siswa (0-100).' },
          recommendations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Maksimal 3 rekomendasi tindak lanjut pedagogis.',
          },
          integrityNote: { type: Type.STRING, description: 'Catatan ringkas terkait kedisiplinan / pelanggaran tab.' },
        },
        required: ['summary', 'averageScore', 'recommendations', 'integrityNote'],
      },
    },
  });

  const jsonStr = (response.text ?? '{}').trim();
  return JSON.parse(jsonStr);
}
