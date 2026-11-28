import React, { useCallback, useEffect, useState } from 'react';
import { AdminDashboardView } from './components/AdminDashboardView.tsx';
import { AdminLoginView } from './components/AdminLoginView.tsx';
import { DialogModal, DialogState } from './components/DialogModal.tsx';
import { ExamRoomView } from './components/ExamRoomView.tsx';
import { HomeView } from './components/HomeView.tsx';
import { AppView, Navbar } from './components/Navbar.tsx';
import { ActiveExamSession, StudentLoginView } from './components/StudentLoginView.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';

function PortalApp() {
  const { user, loading: authLoading } = useAuth();
  const [currentView, setCurrentView] = useState<AppView>('home');
  const [studentPrefill, setStudentPrefill] = useState<
    { subject?: string; grade?: string; code?: string } | undefined
  >(undefined);
  const [activeSession, setActiveSession] = useState<ActiveExamSession | null>(null);

  const [dialog, setDialog] = useState<DialogState>({
    open: false,
    type: 'alert',
    tone: 'info',
    title: '',
    message: '',
  });

  const showAlert = useCallback(
    (
      title: string,
      message: string,
      tone: 'info' | 'success' | 'warning' | 'danger' = 'info'
    ) => {
      setDialog({ open: true, type: 'alert', tone, title, message });
    },
    []
  );

  const showConfirm = useCallback(
    (title: string, message: string, onConfirm: () => void) => {
      setDialog({
        open: true,
        type: 'confirm',
        tone: 'info',
        title,
        message,
        onConfirm,
      });
    },
    []
  );

  useEffect(() => {
    // Support direct exam share links: ?code=...&subject=...&grade=...
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const subject = params.get('subject');
    const grade = params.get('grade');
    if (code) {
      setStudentPrefill({
        code: code.toUpperCase(),
        subject: subject || undefined,
        grade: grade || undefined,
      });
      setCurrentView('student-login');
    }
  }, []);

  const handleNavigate = (targetView: AppView) => {
    if (activeSession && targetView !== 'exam-room') {
      showAlert(
        'Akses Terkunci',
        'Anda sedang dalam sesi ujian aktif. Selesaikan ujian terlebih dahulu sebelum berpindah halaman.',
        'danger'
      );
      return;
    }

    if (targetView === 'admin-dashboard') {
      if (!authLoading && !user) {
        setCurrentView('admin-login');
        return;
      }
    }

    setCurrentView(targetView);
  };

  const resolvedView: AppView =
    currentView === 'admin-dashboard' && !authLoading && !user
      ? 'admin-login'
      : currentView;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        currentView={resolvedView}
        examLocked={Boolean(activeSession)}
        onNavigate={handleNavigate}
      />

      <main className="flex-grow max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {resolvedView === 'home' && (
          <HomeView
            onStartStudentLogin={(prefill) => {
              setStudentPrefill(prefill);
              setCurrentView('student-login');
            }}
            onOpenAdmin={() => handleNavigate('admin-dashboard')}
          />
        )}

        {resolvedView === 'student-login' && (
          <StudentLoginView
            initialPrefill={studentPrefill}
            onBack={() => setCurrentView('home')}
            onSessionStarted={(session) => {
              setActiveSession(session);
              setCurrentView('exam-room');
            }}
          />
        )}

        {resolvedView === 'exam-room' && activeSession && (
          <ExamRoomView
            session={activeSession}
            onShowAlert={showAlert}
            onShowConfirm={showConfirm}
            onExamCompleted={(summary) => {
              setActiveSession(null);
              setCurrentView('home');
              showAlert(
                'Ujian Telah Dikumpulkan',
                `Terima kasih ${summary.studentName}. Jawaban Anda (${summary.answeredCount}/${summary.totalQuestions} soal) telah tersimpan di database dengan nilai akhir: ${summary.score}.`,
                'success'
              );
            }}
          />
        )}

        {resolvedView === 'admin-login' && (
          <AdminLoginView
            onBack={() => setCurrentView('home')}
            onAuthenticated={() => setCurrentView('admin-dashboard')}
          />
        )}

        {resolvedView === 'admin-dashboard' && user && (
          <AdminDashboardView
            onShowAlert={showAlert}
            onShowConfirm={showConfirm}
            onSignedOut={() => setCurrentView('home')}
          />
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-5 mt-auto">
        <div className="max-w-6xl mx-auto px-4 text-center text-xs text-slate-500">
          &copy; 2026 <span className="font-semibold text-slate-700">RANAH BELAJAR GO</span>.
          Portal Ujian Berbasis Digital.
        </div>
      </footer>

      <DialogModal
        dialog={dialog}
        onClose={() => setDialog((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <PortalApp />
    </AuthProvider>
  );
}
