import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type { ExamRecord, QuestionBankRecord, QuestionItem } from '../types/exam.ts';
import { extractTextFromDocument } from '../utils/fileExtractor.ts';
import {
  formatPointsPerQuestion,
  generateRandomToken,
  getGradesBySubject,
  parseDocumentQuestions,
} from '../utils/questionParser.ts';

interface ExamModalProps {
  open: boolean;
  editingExam: ExamRecord | null;
  questionBank: QuestionBankRecord[];
  getAuthToken: () => Promise<string | null>;
  onClose: () => void;
  onSaved: () => void;
  onShowAlert: (
    title: string,
    message: string,
    tone?: 'info' | 'success' | 'warning' | 'danger'
  ) => void;
}

export function ExamModal({
  open,
  editingExam,
  questionBank,
  getAuthToken,
  onClose,
  onSaved,
  onShowAlert,
}: ExamModalProps) {
  const [subject, setSubject] = useState('Sejarah');
  const [grade, setGrade] = useState('X 1');
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [duration, setDuration] = useState(45);
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('123');
  const [documentName, setDocumentName] = useState('');
  const [questionBankId, setQuestionBankId] = useState<string>('');
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [rawExtractedText, setRawExtractedText] = useState('');
  const [parsingFile, setParsingFile] = useState(false);
  const [aiExtracting, setAiExtracting] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingExam) {
      setSubject(editingExam.subject);
      setGrade(editingExam.grade);
      setTitle(editingExam.title);
      setCode(editingExam.code);
      setDuration(editingExam.duration || 45);
      setToken(editingExam.token);
      setPassword(editingExam.password);
      setDocumentName(editingExam.documentName || '');
      setQuestionBankId(editingExam.questionBankId || '');
      setQuestions(editingExam.questions || []);
      setRawExtractedText('');
    } else {
      setSubject('Sejarah');
      setGrade('X 1');
      setTitle('');
      setCode('');
      setDuration(45);
      setToken(generateRandomToken());
      setPassword('123');
      setDocumentName('');
      setQuestionBankId('');
      setQuestions([]);
      setRawExtractedText('');
    }
  }, [open, editingExam]);

  if (!open) return null;

  const grades = getGradesBySubject(subject);

  const handleSubjectChange = (nextSubject: string) => {
    setSubject(nextSubject);
    const nextGrades = getGradesBySubject(nextSubject);
    if (!nextGrades.includes(grade)) {
      setGrade(nextGrades[0]);
    }
  };

  const saveToServerQuestionBank = async (
    fileName: string,
    subj: string,
    parsedQuestions: QuestionItem[]
  ): Promise<string | null> => {
    const authToken = await getAuthToken();
    if (!authToken) return null;

    const existing = questionBank.find((b) => b.name === fileName);
    const res = await fetch('/api/admin/question-bank', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        id: existing?.id,
        name: fileName,
        subject: subj,
        questions: parsedQuestions,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal menyimpan dokumen ke Bank Soal online.');
    }

    const data = await res.json();
    return data.item?.id || null;
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParsingFile(true);
    try {
      const rawText = await extractTextFromDocument(file);
      setRawExtractedText(rawText);
      let extracted = parseDocumentQuestions(rawText);

      if (extracted.length === 0 && rawText.trim().length > 20) {
        // Fallback automatically to AI high-thinking extraction when document format is non-standard
        const authToken = await getAuthToken();
        if (authToken) {
          const aiRes = await fetch('/api/admin/ai/parse-questions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({ rawText, subject }),
          });
          if (aiRes.ok) {
            const aiData = await aiRes.json();
            if (Array.isArray(aiData.questions) && aiData.questions.length > 0) {
              extracted = aiData.questions;
            }
          }
        }
      }

      if (extracted.length === 0) {
        onShowAlert(
          'Soal Tidak Terbaca',
          'Pastikan format penulisan soal menggunakan nomor (1. ...), pilihan (A. ..., B. ..., C. ..., D. ...), dan kunci (Jawaban: A), atau coba tombol Ekstrak Cerdas (AI).',
          'warning'
        );
        return;
      }

      const bankId = await saveToServerQuestionBank(file.name, subject, extracted);
      setDocumentName(file.name);
      if (bankId) setQuestionBankId(bankId);
      setQuestions(extracted);
      onSaved();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Terjadi kesalahan saat membaca dokumen.';
      onShowAlert('Gagal Membaca Dokumen', msg, 'danger');
    } finally {
      setParsingFile(false);
    }
  };

  const handleAiSmartExtract = async () => {
    if (!rawExtractedText.trim()) {
      onShowAlert(
        'Pilih Dokumen Dahulu',
        'Unggah file .txt, .docx, atau .pdf terlebih dahulu sebelum menjalankan ekstraksi cerdas AI.',
        'info'
      );
      return;
    }

    setAiExtracting(true);
    try {
      const authToken = await getAuthToken();
      if (!authToken) throw new Error('Sesi login admin tidak ditemukan.');

      const res = await fetch('/api/admin/ai/parse-questions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ rawText: rawExtractedText, subject }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengekstrak soal dengan AI.');
      }

      const aiQuestions = Array.isArray(data.questions) ? data.questions : [];
      if (aiQuestions.length === 0) {
        onShowAlert(
          'Tidak Ada Soal Ditemukan',
          'AI tidak menemukan soal pilihan ganda pada teks dokumen yang diunggah.',
          'warning'
        );
        return;
      }

      const fileName = documentName || `Dokumen_AI_${Date.now()}.txt`;
      const bankId = await saveToServerQuestionBank(fileName, subject, aiQuestions);
      setDocumentName(fileName);
      if (bankId) setQuestionBankId(bankId);
      setQuestions(aiQuestions);
      onSaved();
      onShowAlert(
        'Ekstraksi AI Berhasil',
        `${aiQuestions.length} butir soal berhasil diekstrak dan disimpan permanen ke Bank Soal online.`,
        'success'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekstrak soal dengan AI.';
      onShowAlert('Ekstraksi AI Gagal', msg, 'danger');
    } finally {
      setAiExtracting(false);
    }
  };

  const handleSelectBank = (selectedId: string) => {
    setQuestionBankId(selectedId);
    if (!selectedId) return;
    const found = questionBank.find((b) => b.id === selectedId);
    if (!found) return;
    setDocumentName(found.name);
    setQuestions(found.questions);
  };

  const handleDownloadSample = () => {
    const sampleText = [
      '1. Secara etimologis, kata sejarah berasal dari bahasa Arab, yaitu syajaratun yang memiliki arti ....',
      'A. Pohon',
      'B. Batu prasasti',
      'C. Cerita rakyat',
      'D. Masa lampau',
      'Jawaban: A',
      '',
      '2. Kerajaan Hindu tertua di Indonesia yang terletak di tepi Sungai Mahakam, Kalimantan Timur adalah ....',
      'A. Tarumanegara',
      'B. Majapahit',
      'C. Kutai',
      'D. Sriwijaya',
      'Jawaban: C',
    ].join('\n');

    const blob = new Blob([sampleText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template_dokumen_soal.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      const authToken = await getAuthToken();
      if (!authToken) {
        throw new Error('Sesi login admin berakhir. Silakan masuk ulang.');
      }

      const endpoint = editingExam
        ? `/api/admin/exams/${encodeURIComponent(editingExam.id)}`
        : '/api/admin/exams';
      const method = editingExam ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          subject,
          grade,
          title: title.trim(),
          code: code.trim().toUpperCase(),
          duration: Math.max(1, Number(duration) || 45),
          token: token.trim().toUpperCase(),
          password: password.trim(),
          documentName,
          questionBankId: questionBankId || null,
          questions,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan paket ujian.');
      }

      onSaved();
      onClose();
      onShowAlert(
        'Tersimpan Online',
        'Paket ujian dan butir soal telah tersimpan permanen di database PostgreSQL dan siap diakses siswa dari mana saja.',
        'success'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan paket ujian.';
      onShowAlert('Gagal Menyimpan', msg, 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-modal-heading"
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-slate-200 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <h2 id="exam-modal-heading" className="text-lg font-bold text-slate-900">
            {editingExam ? 'Edit Paket Ujian' : 'Buat Ujian Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal ujian"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                Unggah Dokumen Soal (.txt, .docx, .pdf)
              </span>
              <button
                type="button"
                onClick={handleDownloadSample}
                className="text-indigo-600 hover:underline font-semibold inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Format Dokumen</span>
              </button>
            </div>

            <input
              type="file"
              aria-label="Unggah file dokumen soal"
              accept=".txt,.doc,.docx,.pdf"
              onChange={(e) => void handleDocumentUpload(e)}
              disabled={parsingFile || aiExtracting}
              className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 bg-white border border-slate-300 rounded-xl p-1.5"
            />

            {(parsingFile || aiExtracting) && (
              <div className="flex items-center gap-2 text-xs font-medium text-indigo-700">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>
                  {aiExtracting
                    ? 'Menganalisis dokumen soal dengan AI...'
                    : 'Membaca dokumen & menyimpan ke database...'}
                </span>
              </div>
            )}

            {questions.length > 0 && (
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl tabular-nums">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>
                  {documentName || 'Dokumen Soal'} · {questions.length} soal (
                  {formatPointsPerQuestion(questions.length)} poin/soal · Maks 100)
                </span>
              </div>
            )}

            {rawExtractedText && (
              <button
                type="button"
                disabled={aiExtracting || parsingFile}
                onClick={() => void handleAiSmartExtract()}
                className="w-full py-2 px-3 rounded-xl bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ekstrak Ulang dengan AI (Dokumen Kompleks)</span>
              </button>
            )}

            <div className="pt-2 border-t border-slate-200">
              <label
                htmlFor="modal-question-bank-select"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Atau Pilih dari Bank Soal Online:
              </label>
              <select
                id="modal-question-bank-select"
                value={questionBankId}
                onChange={(e) => handleSelectBank(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">-- Pilih dokumen soal tersimpan --</option>
                {questionBank.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.questions.length} Soal · {item.subject})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="modal-exam-subject"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mata Pelajaran
              </label>
              <select
                id="modal-exam-subject"
                value={subject}
                onChange={(e) => handleSubjectChange(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Sejarah">Sejarah</option>
                <option value="Sosiologi">Sosiologi</option>
                <option value="Umum">Mata Pelajaran Lainnya</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="modal-exam-grade"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Kelas
              </label>
              <select
                id="modal-exam-grade"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {grades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="modal-exam-title"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Judul Ujian
            </label>
            <input
              id="modal-exam-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Penilaian Harian Sejarah Bab 1"
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="modal-exam-code"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Kode Ujian
              </label>
              <input
                id="modal-exam-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="SEJ-X2"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-semibold uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="modal-exam-duration"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Durasi (Menit)
              </label>
              <input
                id="modal-exam-duration"
                type="number"
                min={1}
                value={duration}
                onChange={(e) => setDuration(parseInt(e.target.value, 10) || 45)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="modal-exam-token"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Token Dinamis
              </label>
              <div className="flex gap-1.5">
                <input
                  id="modal-exam-token"
                  type="text"
                  value={token}
                  onChange={(e) => setToken(e.target.value.toUpperCase())}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm font-bold uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setToken(generateRandomToken())}
                  aria-label="Acak token ujian baru"
                  className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="modal-exam-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Password Alternatif
              </label>
              <input
                id="modal-exam-password"
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || parsingFile || aiExtracting}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Menyimpan...' : 'Simpan Ujian'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
