import React, { useEffect, useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import type { PublicQuestionItem } from '../types/exam.ts';
import { getGradesBySubject } from '../utils/questionParser.ts';

export interface ActiveExamSession {
  sessionToken: string;
  resultId: string;
  exam: {
    id: string;
    title: string;
    subject: string;
    grade: string;
    code: string;
    duration: number;
    questions: PublicQuestionItem[];
  };
  studentName: string;
}

interface StudentLoginViewProps {
  initialPrefill?: { subject?: string; grade?: string; code?: string };
  onBack: () => void;
  onSessionStarted: (session: ActiveExamSession) => void;
}

export function StudentLoginView({
  initialPrefill,
  onBack,
  onSessionStarted,
}: StudentLoginViewProps) {
  const [subject, setSubject] = useState(initialPrefill?.subject || 'Sejarah');
  const grades = getGradesBySubject(subject);
  const [grade, setGrade] = useState(initialPrefill?.grade || grades[0]);
  const [code, setCode] = useState(initialPrefill?.code || '');
  const [studentName, setStudentName] = useState('');
  const [credential, setCredential] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialPrefill?.subject) {
      setSubject(initialPrefill.subject);
      const nextGrades = getGradesBySubject(initialPrefill.subject);
      setGrade(
        initialPrefill.grade && nextGrades.includes(initialPrefill.grade)
          ? initialPrefill.grade
          : nextGrades[0]
      );
    }
    if (initialPrefill?.code) {
      setCode(initialPrefill.code);
    }
  }, [initialPrefill]);

  const handleSubjectChange = (nextSubject: string) => {
    setSubject(nextSubject);
    const nextGrades = getGradesBySubject(nextSubject);
    setGrade(nextGrades[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/student/enter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject,
          grade,
          code: code.trim().toUpperCase(),
          studentName: studentName.trim(),
          credential: credential.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal masuk ke ruang ujian.');
        return;
      }

      onSessionStarted({
        sessionToken: data.sessionToken,
        resultId: data.resultId,
        exam: data.exam,
        studentName: studentName.trim(),
      });
    } catch {
      setErrorMsg('Koneksi ke server terganggu. Silakan coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-md mx-auto bg-white rounded-2xl p-6 sm:p-8 border border-slate-200">
      <div className="text-center mb-6">
        <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center mx-auto mb-3">
          <KeyRound className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">Login Ujian Siswa</h1>
        <p className="text-xs text-slate-500 mt-1">
          Lengkapi identitas dan token ujian untuk memulai sesi
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium"
        >
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="student-subject"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Mata Pelajaran
          </label>
          <select
            id="student-subject"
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
            htmlFor="student-grade"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Kelas
          </label>
          <select
            id="student-grade"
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

        <div>
          <label
            htmlFor="student-exam-code"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Kode Ujian
          </label>
          <input
            id="student-exam-code"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Contoh: SEJ-X1"
            required
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-semibold uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label
            htmlFor="student-username"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Nama Lengkap Siswa
          </label>
          <input
            id="student-username"
            type="text"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="Masukkan nama lengkap"
            required
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label
            htmlFor="student-password"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Token Ujian / Password
          </label>
          <input
            id="student-password"
            type="password"
            value={credential}
            onChange={(e) => setCredential(e.target.value)}
            placeholder="Masukkan token atau password"
            required
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onBack}
            disabled={submitting}
            className="w-full sm:w-1/3 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50 transition-colors"
          >
            Kembali
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-2/3 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{submitting ? 'Memverifikasi...' : 'Mulai Ujian'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
