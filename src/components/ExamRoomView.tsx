import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2, Send } from 'lucide-react';
import type { ActiveExamSession } from './StudentLoginView.tsx';
import { formatPointsPerQuestion } from '../utils/questionParser.ts';

interface ExamRoomViewProps {
  session: ActiveExamSession;
  onShowAlert: (
    title: string,
    message: string,
    tone?: 'info' | 'success' | 'warning' | 'danger'
  ) => void;
  onShowConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onExamCompleted: (resultSummary: {
    studentName: string;
    answeredCount: number;
    totalQuestions: number;
    score: number;
    status: string;
  }) => void;
}

export function ExamRoomView({
  session,
  onShowAlert,
  onShowConfirm,
  onExamCompleted,
}: ExamRoomViewProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [timeRemaining, setTimeRemaining] = useState(() => (session.exam.duration || 45) * 60);
  const [tabLeaveCount, setTabLeaveCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const answersRef = useRef<Record<string, string>>({});
  const tabLeaveCountRef = useRef(0);
  const lastLeaveTsRef = useRef(0);
  const completedRef = useRef(false);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const submitFinal = useCallback(
    async (finalStatus: string) => {
      if (completedRef.current) return;
      completedRef.current = true;
      setSubmitting(true);

      try {
        const res = await fetch('/api/student/submit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.sessionToken}`,
          },
          body: JSON.stringify({
            answers: answersRef.current,
            finalStatus,
          }),
        });
        const data = await res.json();
        onExamCompleted({
          studentName: session.studentName,
          answeredCount: data.answeredCount ?? Object.keys(answersRef.current).length,
          totalQuestions: data.totalQuestions ?? session.exam.questions.length,
          score: data.score ?? 0,
          status: data.status ?? finalStatus,
        });
      } catch {
        onExamCompleted({
          studentName: session.studentName,
          answeredCount: Object.keys(answersRef.current).length,
          totalQuestions: session.exam.questions.length,
          score: 0,
          status: finalStatus,
        });
      } finally {
        setSubmitting(false);
      }
    },
    [onExamCompleted, session]
  );

  // Countdown Timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void submitFinal('Selesai (Waktu Habis)');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [submitFinal]);

  // Anti-tab-switch detection
  useEffect(() => {
    const handleTabLeave = async () => {
      if (completedRef.current) return;
      const now = Date.now();
      if (now - lastLeaveTsRef.current < 1200) return;
      lastLeaveTsRef.current = now;

      const nextCount = tabLeaveCountRef.current + 1;
      tabLeaveCountRef.current = nextCount;
      setTabLeaveCount(nextCount);

      try {
        await fetch('/api/student/violation', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.sessionToken}`,
          },
          body: JSON.stringify({
            count: nextCount,
            answers: answersRef.current,
          }),
        });
      } catch {
        // Ignore transient network errors during tab switch
      }

      if (nextCount === 1) {
        onShowAlert(
          'Peringatan Keluar Tab (1x)',
          'Sistem mendeteksi Anda meninggalkan layar ujian. Aktivitas ini tercatat di Log Pelanggaran Admin dan progres Anda otomatis tersimpan. Jika keluar tab lagi (2x), ujian otomatis berhenti.',
          'warning'
        );
      } else if (nextCount >= 2) {
        void submitFinal('Auto-Selesai: Pelanggaran Keluar Tab 2x');
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        void handleTabLeave();
      }
    };
    const onBlur = () => {
      void handleTabLeave();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
    };
  }, [onShowAlert, session.sessionToken, submitFinal]);

  const handleSelectAnswer = async (qIndex: number, optionKey: string) => {
    if (completedRef.current) return;
    const updated = { ...answers, [String(qIndex)]: optionKey };
    setAnswers(updated);
    answersRef.current = updated;

    try {
      await fetch('/api/student/progress', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.sessionToken}`,
        },
        body: JSON.stringify({
          answers: updated,
          status:
            tabLeaveCountRef.current === 1
              ? 'Sedang Mengerjakan (Pelanggaran 1x)'
              : 'Sedang Mengerjakan',
        }),
      });
    } catch {
      // Autosave silently retries on next interaction or submit
    }
  };

  const mins = Math.floor(Math.max(0, timeRemaining) / 60);
  const secs = Math.max(0, timeRemaining) % 60;
  const formattedTimer = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const answeredCount = Object.keys(answers).length;
  const totalCount = session.exam.questions.length;

  const handleConfirmSubmit = () => {
    onShowConfirm(
      'Kumpulkan Ujian?',
      `Anda telah menjawab ${answeredCount} dari ${totalCount} soal. Yakin ingin mengakhiri dan mengirim jawaban sekarang?`,
      () => void submitFinal('Selesai Normal')
    );
  };

  return (
    <section className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-indigo-600 mb-1">
            {session.studentName} · Kelas {session.exam.grade} ({session.exam.subject})
          </p>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">{session.exam.title}</h1>
          {tabLeaveCount > 0 && (
            <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                Peringatan Keluar Tab: {tabLeaveCount}x (Batas maksimal 2x sebelum ujian berhenti)
              </span>
            </div>
          )}
        </div>

        <div className="bg-rose-50 border border-rose-200 px-4 py-2.5 rounded-xl text-center min-w-[130px] shrink-0">
          <span className="block text-[11px] font-semibold text-rose-600">Sisa Waktu</span>
          <span className="font-mono text-xl font-bold text-rose-700 tabular-nums">
            {formattedTimer}
          </span>
        </div>
      </div>

      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-6 border-b border-slate-100 text-xs text-slate-600 font-medium tabular-nums">
          <span>
            Terjawab: <strong className="text-slate-900">{answeredCount}</strong> / {totalCount}
          </span>
          <span>
            Total {totalCount} Butir Soal · {formatPointsPerQuestion(totalCount)} poin/soal (Maks
            100)
          </span>
        </div>

        {totalCount === 0 ? (
          <div className="p-6 text-center bg-slate-50 rounded-xl border border-slate-200 text-slate-500 text-sm">
            Belum ada butir soal pada paket ujian ini. Silakan hubungi guru atau admin.
          </div>
        ) : (
          <div className="space-y-6 mb-8">
            {session.exam.questions.map((q, idx) => (
              <fieldset
                key={`${q.number}-${idx}`}
                className="p-5 rounded-xl border border-slate-200 bg-slate-50/50"
              >
                <div className="flex items-start gap-3 mb-4">
                  <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {q.number || idx + 1}
                  </span>
                  <legend className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed">
                    {q.text}
                  </legend>
                </div>

                <div className="space-y-2.5 sm:pl-10">
                  {Object.entries(q.options || {}).map(([optKey, optVal]) => {
                    const checked = answers[String(idx)] === optKey;
                    return (
                      <label
                        key={optKey}
                        className={`flex items-center p-3 rounded-xl border cursor-pointer transition-colors ${
                          checked
                            ? 'border-indigo-500 bg-indigo-50/70'
                            : 'border-slate-200 bg-white hover:border-indigo-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`question_${idx}`}
                          value={optKey}
                          checked={checked}
                          onChange={() => void handleSelectAnswer(idx, optKey)}
                          className="w-4 h-4 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="ml-3 text-xs sm:text-sm font-medium text-slate-700">
                          <strong className="text-slate-900 mr-1.5">{optKey}.</strong>
                          {optVal}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        )}

        <div className="pt-4 border-t border-slate-100 text-center">
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirmSubmit}
            className="w-full sm:w-auto px-8 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{submitting ? 'Mengirim Jawaban...' : 'Selesai & Kirim Ujian'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
