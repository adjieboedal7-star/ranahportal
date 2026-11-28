import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookMarked,
  Copy,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  LogOut,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type {
  ExamRecord,
  ExamResultRecord,
  QuestionBankRecord,
  TabViolationRecord,
} from '../types/exam.ts';
import { extractTextFromDocument } from '../utils/fileExtractor.ts';
import {
  buildResultsCsv,
  formatPointsPerQuestion,
  parseDocumentQuestions,
} from '../utils/questionParser.ts';
import { ExamModal } from './ExamModal.tsx';

type AdminTab = 'exams' | 'bank' | 'results' | 'alerts';

interface AiAnalysis {
  summary: string;
  averageScore: number;
  recommendations: string[];
  integrityNote: string;
}

interface AdminDashboardViewProps {
  onShowAlert: (
    title: string,
    message: string,
    tone?: 'info' | 'success' | 'warning' | 'danger'
  ) => void;
  onShowConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onExamsUpdated?: () => void;
  onSignedOut: () => void;
}

export function AdminDashboardView({
  onShowAlert,
  onShowConfirm,
  onExamsUpdated,
  onSignedOut,
}: AdminDashboardViewProps) {
  const { user, getIdToken, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('exams');

  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [questionBank, setQuestionBank] = useState<QuestionBankRecord[]>([]);
  const [results, setResults] = useState<ExamResultRecord[]>([]);
  const [violations, setViolations] = useState<TabViolationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamRecord | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [bankSubject, setBankSubject] = useState('Sejarah');
  const [uploadingBank, setUploadingBank] = useState(false);

  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<AiAnalysis | null>(null);

  const fetchAllAdminData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const token = await getIdToken();
        if (!token) return;
        const headers = { Authorization: `Bearer ${token}` };

        const [exRes, bankRes, resRes, violRes] = await Promise.all([
          fetch('/api/admin/exams', { headers }),
          fetch('/api/admin/question-bank', { headers }),
          fetch('/api/admin/results', { headers }),
          fetch('/api/admin/violations', { headers }),
        ]);

        if (exRes.ok) {
          const data = await exRes.json();
          setExams(data.exams || []);
        }
        if (bankRes.ok) {
          const data = await bankRes.json();
          setQuestionBank(data.questionBank || []);
        }
        if (resRes.ok) {
          const data = await resRes.json();
          setResults(data.results || []);
        }
        if (violRes.ok) {
          const data = await violRes.json();
          setViolations(data.violations || []);
        }
      } catch (err) {
        console.error('Admin fetch error:', err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [getIdToken]
  );

  useEffect(() => {
    void fetchAllAdminData(false);
    const interval = window.setInterval(() => {
      void fetchAllAdminData(true);
    }, 6000);
    return () => window.clearInterval(interval);
  }, [fetchAllAdminData]);

  const handleCopyExamLink = async (ex: ExamRecord) => {
    const shareUrl = `${window.location.origin}/?code=${encodeURIComponent(ex.code)}&subject=${encodeURIComponent(ex.subject)}&grade=${encodeURIComponent(ex.grade)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      onShowAlert(
        'Link Ujian Disalin',
        `Tautan ujian ${ex.code} (${shareUrl}) siap dibagikan ke siswa. Token ujian: ${ex.token}`,
        'success'
      );
    } catch {
      onShowAlert('Tautan Ujian', `Bagikan URL berikut ke siswa: ${shareUrl}`, 'info');
    }
  };

  const handleDeleteExam = (ex: ExamRecord) => {
    onShowConfirm(
      'Hapus Paket Ujian?',
      `Paket "${ex.title}" akan dihapus. Arsip dokumen di Bank Soal tetap tersimpan aman.`,
      async () => {
        try {
          const token = await getIdToken();
          if (!token) return;
          const res = await fetch(`/api/admin/exams/${encodeURIComponent(ex.id)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) throw new Error('Gagal menghapus paket ujian.');
          await fetchAllAdminData(true);
          onExamsUpdated?.();
        } catch (err: unknown) {
          onShowAlert(
            'Gagal Menghapus',
            err instanceof Error ? err.message : 'Gagal menghapus ujian.',
            'danger'
          );
        }
      }
    );
  };

  const handleDirectBankUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBank(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Sesi login tidak ditemukan.');

      const rawText = await extractTextFromDocument(file);
      let questions = parseDocumentQuestions(rawText);

      if (questions.length === 0 && rawText.trim().length > 20) {
        const aiRes = await fetch('/api/admin/ai/parse-questions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ rawText, subject: bankSubject }),
        });
        if (aiRes.ok) {
          const aiData = await aiRes.json();
          if (Array.isArray(aiData.questions)) {
            questions = aiData.questions;
          }
        }
      }

      if (questions.length === 0) {
        onShowAlert(
          'Format Soal Tidak Ditemukan',
          'Pastikan dokumen memuat soal pilihan ganda dengan pilihan A-D dan kunci jawaban.',
          'warning'
        );
        return;
      }

      const saveRes = await fetch('/api/admin/question-bank', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: file.name,
          subject: bankSubject,
          questions,
        }),
      });
      if (!saveRes.ok) throw new Error('Gagal menyimpan ke Bank Soal online.');

      await fetchAllAdminData(true);
      onShowAlert(
        'Soal Tersimpan Online',
        `Dokumen "${file.name}" (${questions.length} soal) berhasil disimpan ke database online.`,
        'success'
      );
    } catch (err: unknown) {
      onShowAlert(
        'Gagal Mengunggah Soal',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat mengunggah dokumen.',
        'danger'
      );
    } finally {
      setUploadingBank(false);
      e.target.value = '';
    }
  };

  const handleDeleteBankItem = (item: QuestionBankRecord) => {
    onShowConfirm(
      'Hapus dari Bank Soal?',
      `Dokumen "${item.name}" akan dihapus permanen dari Bank Soal online.`,
      async () => {
        try {
          const token = await getIdToken();
          if (!token) return;
          const res = await fetch(`/api/admin/question-bank/${encodeURIComponent(item.id)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) throw new Error('Gagal menghapus dokumen Bank Soal.');
          await fetchAllAdminData(true);
        } catch (err: unknown) {
          onShowAlert(
            'Gagal Menghapus',
            err instanceof Error ? err.message : 'Gagal menghapus dokumen.',
            'danger'
          );
        }
      }
    );
  };

  const handleClearResults = () => {
    onShowConfirm(
      'Reset Rekap Nilai?',
      'Semua riwayat nilai siswa pada tabel ini akan dihapus dari database.',
      async () => {
        try {
          const token = await getIdToken();
          if (!token) return;
          const res = await fetch('/api/admin/results', {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) throw new Error('Gagal mereset rekap nilai.');
          setAiAnalysis(null);
          await fetchAllAdminData(true);
        } catch (err: unknown) {
          onShowAlert(
            'Gagal Mereset',
            err instanceof Error ? err.message : 'Gagal mereset data.',
            'danger'
          );
        }
      }
    );
  };

  const handleClearViolations = () => {
    onShowConfirm(
      'Bersihkan Log Pelanggaran?',
      'Semua riwayat peringatan keluar tab akan dihapus dari database.',
      async () => {
        try {
          const token = await getIdToken();
          if (!token) return;
          const res = await fetch('/api/admin/violations', {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) throw new Error('Gagal membersihkan log pelanggaran.');
          await fetchAllAdminData(true);
        } catch (err: unknown) {
          onShowAlert(
            'Gagal Membersihkan',
            err instanceof Error ? err.message : 'Gagal membersihkan log.',
            'danger'
          );
        }
      }
    );
  };

  const handleExportCsv = () => {
    if (results.length === 0) {
      onShowAlert('Data Kosong', 'Belum ada data nilai siswa untuk diunduh.', 'info');
      return;
    }
    const csvContent = buildResultsCsv(results);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Rekap_Nilai_RANAH_BELAJAR_GO_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleAnalyzeWithAi = async () => {
    if (results.length === 0) {
      onShowAlert('Data Belum Tersedia', 'Belum ada hasil ujian siswa untuk dianalisis.', 'info');
      return;
    }

    setAnalyzingAi(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Sesi login admin berakhir.');
      const res = await fetch('/api/admin/ai/analyze-results', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menganalisis hasil ujian.');
      setAiAnalysis(data.analysis);
    } catch (err: unknown) {
      onShowAlert(
        'Analisis AI Gagal',
        err instanceof Error ? err.message : 'Gagal menganalisis hasil ujian.',
        'danger'
      );
    } finally {
      setAnalyzingAi(false);
    }
  };

  const filteredResults = results.filter((r) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      r.studentName.toLowerCase().includes(q) ||
      r.grade.toLowerCase().includes(q) ||
      r.subject.toLowerCase().includes(q) ||
      r.examTitle.toLowerCase().includes(q)
    );
  });

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Dashboard Guru & Admin</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {user?.email ? `Masuk sebagai ${user.email} · ` : ''}
            Semua soal, paket ujian, dan hasil siswa tersimpan online di PostgreSQL.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setEditingExam(null);
              setModalOpen(true);
            }}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Buat Ujian Baru</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              await logout();
              onSignedOut();
            }}
            className="px-3.5 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Menu panel admin"
        className="flex flex-wrap border-b border-slate-200 gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'exams'}
          onClick={() => setActiveTab('exams')}
          className={`px-4 py-2.5 text-sm border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'exams'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800 font-medium'
          }`}
        >
          <FolderOpen className="w-4 h-4" aria-hidden="true" />
          <span>Daftar Ujian ({exams.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'bank'}
          onClick={() => setActiveTab('bank')}
          className={`px-4 py-2.5 text-sm border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'bank'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800 font-medium'
          }`}
        >
          <BookMarked className="w-4 h-4" aria-hidden="true" />
          <span>Bank Soal ({questionBank.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'results'}
          onClick={() => setActiveTab('results')}
          className={`px-4 py-2.5 text-sm border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'results'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800 font-medium'
          }`}
        >
          <BarChart3 className="w-4 h-4" aria-hidden="true" />
          <span>Rekap Nilai ({results.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'alerts'}
          onClick={() => setActiveTab('alerts')}
          className={`px-4 py-2.5 text-sm border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'alerts'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800 font-medium'
          }`}
        >
          <AlertTriangle className="w-4 h-4 text-rose-500" aria-hidden="true" />
          <span>Log Pelanggaran ({violations.length})</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-600" aria-hidden="true" />
          <span>Memuat data dari database online...</span>
        </div>
      ) : (
        <>
          {/* Tab 1: Exams Grid */}
          {activeTab === 'exams' && (
            <div>
              {exams.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center text-slate-500 text-sm">
                  Belum ada paket ujian. Klik tombol <strong>Buat Ujian Baru</strong> untuk
                  membuat ujian pertama.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {exams.map((ex) => (
                    <article
                      key={ex.id}
                      className="bg-white rounded-2xl p-5 border border-slate-200 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                          <span>
                            {ex.subject} · Kelas {ex.grade}
                          </span>
                          <span className="font-mono font-bold text-slate-800">{ex.code}</span>
                        </div>
                        <h2 className="font-bold text-slate-900 text-base mb-4 leading-snug">
                          {ex.title}
                        </h2>
                        <dl className="space-y-1.5 text-xs text-slate-600 mb-4 border-t border-slate-100 pt-3">
                          <div className="flex items-center justify-between">
                            <dt>Durasi</dt>
                            <dd className="font-semibold text-slate-800 tabular-nums">
                              {ex.duration} Menit
                            </dd>
                          </div>
                          <div className="flex items-center justify-between">
                            <dt>Token / Pass</dt>
                            <dd className="font-mono font-bold text-indigo-600">
                              {ex.token} / {ex.password}
                            </dd>
                          </div>
                          <div className="flex items-center justify-between">
                            <dt>Dokumen Soal</dt>
                            <dd className="font-semibold text-emerald-700 tabular-nums truncate max-w-[190px]">
                              {ex.questions.length} Soal ·{' '}
                              {formatPointsPerQuestion(ex.questions.length)} poin/soal
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExam(ex);
                            setModalOpen(true);
                          }}
                          className="flex-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors"
                        >
                          Edit / Unggah Soal
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyExamLink(ex)}
                          aria-label={`Salin link ujian ${ex.title}`}
                          title="Salin Link Ujian Online"
                          className="py-2 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteExam(ex)}
                          aria-label={`Hapus ujian ${ex.title}`}
                          title="Hapus Ujian"
                          className="py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Bank Soal Online */}
          {activeTab === 'bank' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-bold text-slate-900 text-base">
                    Bank Soal Tersimpan Online
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Unggah file soal sekali, lalu gunakan kembali kapan saja di perangkat mana pun.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Mata pelajaran untuk dokumen baru"
                    value={bankSubject}
                    onChange={(e) => setBankSubject(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="Sejarah">Sejarah</option>
                    <option value="Sosiologi">Sosiologi</option>
                    <option value="Umum">Umum</option>
                  </select>

                  <label className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1.5">
                    {uploadingBank ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{uploadingBank ? 'Mengunggah...' : 'Unggah Dokumen Soal'}</span>
                    <input
                      type="file"
                      accept=".txt,.doc,.docx,.pdf"
                      disabled={uploadingBank}
                      onChange={(e) => void handleDirectBankUpload(e)}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {questionBank.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Belum ada dokumen di Bank Soal. Unggah file `.txt`, `.docx`, atau `.pdf` di atas.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {questionBank.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-bold text-slate-900 text-sm">{item.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {item.subject} · {item.questions.length} Butir Soal
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteBankItem(item)}
                        aria-label={`Hapus bank soal ${item.name}`}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 self-start sm:self-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Rekap Nilai Siswa */}
          {activeTab === 'results' && (
            <div className="space-y-4">
              {aiAnalysis && (
                <div className="bg-white rounded-2xl border border-indigo-200 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                      <span>Ringkasan Evaluasi AI (Mode Analisis Mendalam)</span>
                    </h3>
                    <span className="text-xs font-bold text-indigo-700 tabular-nums">
                      Rata-rata Kelas: {aiAnalysis.averageScore}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">{aiAnalysis.summary}</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
                    <div>
                      <p className="font-bold text-slate-800 mb-1.5">Rekomendasi Tindak Lanjut:</p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-600">
                        {aiAnalysis.recommendations.map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-bold text-slate-800 mb-1.5">Catatan Integritas Ujian:</p>
                      <p className="text-slate-600 leading-relaxed">{aiAnalysis.integrityNote}</p>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-bold text-slate-900 text-base">
                      Riwayat & Hasil Ujian Siswa
                    </h2>
                    <p className="text-xs text-slate-500">
                      Data diperbarui otomatis saat siswa mengerjakan dan mengumpulkan ujian.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search
                        className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        aria-label="Cari siswa, kelas, atau ujian"
                        placeholder="Cari nama / kelas..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs w-44 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={analyzingAi || results.length === 0}
                      onClick={() => void handleAnalyzeWithAi()}
                      className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {analyzingAi ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{analyzingAi ? 'Menganalisis...' : 'Analisis AI'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleClearResults}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset Rekap</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Download CSV</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                        <th className="py-3 px-4 font-bold">Nama Siswa</th>
                        <th className="py-3 px-4 font-bold">Kelas</th>
                        <th className="py-3 px-4 font-bold">Mapel</th>
                        <th className="py-3 px-4 font-bold">Judul Ujian</th>
                        <th className="py-3 px-4 font-bold">Waktu Selesai</th>
                        <th className="py-3 px-4 font-bold">Nilai & Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredResults.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500 text-xs sm:text-sm">
                            Belum ada data siswa yang cocok atau tercatat.
                          </td>
                        </tr>
                      ) : (
                        filteredResults.map((r) => {
                          const isViolation =
                            r.status.includes('Keluar Tab') || r.status.includes('Pelanggaran');
                          const isRunning = r.status.startsWith('Sedang Mengerjakan');
                          const statusColor = isViolation
                            ? 'text-rose-700'
                            : isRunning
                              ? 'text-amber-700'
                              : 'text-emerald-700';

                          return (
                            <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 px-4 font-bold text-slate-900">
                                {r.studentName}
                              </td>
                              <td className="py-3 px-4 text-slate-700">{r.grade}</td>
                              <td className="py-3 px-4 text-slate-700">{r.subject}</td>
                              <td className="py-3 px-4 text-slate-800 font-medium">
                                {r.examTitle}
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                                {r.finishedAt}
                              </td>
                              <td className="py-3 px-4 tabular-nums">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-bold text-indigo-700 text-sm">
                                    {r.score}
                                  </span>
                                  <span className="text-slate-500">
                                    ({r.answeredCount}/{r.totalQuestions})
                                  </span>
                                  <span className={`font-semibold ${statusColor}`}>
                                    · {r.status}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Tab 4: Log Pelanggaran Tab */}
          {activeTab === 'alerts' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-slate-900 text-base">
                    Pemberitahuan Siswa Keluar Tab / Layar
                  </h2>
                  <p className="text-xs text-slate-500">
                    Pemantauan otomatis aktivitas siswa yang meninggalkan layar ujian.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClearViolations}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 self-start sm:self-auto"
                >
                  <Download className="w-3.5 h-3.5 hidden" aria-hidden="true" />
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Bersihkan Log</span>
                </button>
              </div>

              {violations.length === 0 ? (
                <div className="py-8 text-center text-slate-500 text-xs sm:text-sm">
                  Belum ada siswa yang terdeteksi keluar tab.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {violations.map((v) => {
                    const isSevere = v.count >= 2;
                    return (
                      <div
                        key={v.id}
                        className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                              isSevere
                                ? 'bg-rose-100 text-rose-600'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {v.studentName}{' '}
                              <span className="font-normal text-slate-500 text-xs">
                                · Kelas {v.grade} · {v.subject}
                              </span>
                            </p>
                            <p
                              className={`text-xs font-semibold mt-0.5 ${
                                isSevere ? 'text-rose-700' : 'text-amber-700'
                              }`}
                            >
                              {v.statusText}
                            </p>
                            <p className="text-xs text-slate-500 mt-1 tabular-nums">
                              Ujian: <strong>{v.examTitle}</strong> · Terjawab:{' '}
                              <strong>{v.answeredSnapshot}</strong> · Nilai Sementara:{' '}
                              <strong>{v.scoreSnapshot}</strong>
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                          {v.timeLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      <ExamModal
        open={modalOpen}
        editingExam={editingExam}
        questionBank={questionBank}
        getAuthToken={getIdToken}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          void fetchAllAdminData(true);
          onExamsUpdated?.();
        }}
        onShowAlert={onShowAlert}
      />
    </section>
  );
}
