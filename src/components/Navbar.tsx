import React from 'react';
import { GraduationCap } from 'lucide-react';

export type AppView =
  | 'home'
  | 'student-login'
  | 'exam-room'
  | 'admin-login'
  | 'admin-dashboard';

interface NavbarProps {
  currentView: AppView;
  examLocked: boolean;
  onNavigate: (view: AppView) => void;
}

export function Navbar({ currentView, examLocked, onNavigate }: NavbarProps) {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded-lg"
        >
          <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="font-bold text-base sm:text-lg tracking-tight text-slate-900">
            RANAH BELAJAR GO
          </span>
        </button>

        {!examLocked && (
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-slate-900 ${
                currentView === 'home' ? 'text-indigo-600 font-semibold' : ''
              }`}
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => onNavigate('student-login')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-slate-900 ${
                currentView === 'student-login' ? 'text-indigo-600 font-semibold' : ''
              }`}
            >
              Portal Siswa
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin-dashboard')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-slate-900 ${
                currentView === 'admin-login' || currentView === 'admin-dashboard'
                  ? 'text-indigo-600 font-semibold'
                  : ''
              }`}
            >
              Portal Guru
            </button>
          </nav>
        )}

        <div className="flex items-center shrink-0">
          {examLocked ? (
            <span className="text-xs font-semibold text-rose-700 whitespace-nowrap shrink-0">
              Sesi Ujian Berlangsung
            </span>
          ) : (
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  currentView === 'admin-dashboard' ? 'home' : 'admin-dashboard'
                )
              }
              className="px-4 py-2 text-xs sm:text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {currentView === 'admin-dashboard' ? 'Keluar Panel' : 'Masuk Admin'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
