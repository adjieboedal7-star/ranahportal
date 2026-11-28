import React from 'react';
import { ArrowRight, ShieldCheck, UserCheck } from 'lucide-react';

interface HomeViewProps {
  onStartStudentLogin: (prefill?: { subject?: string; grade?: string; code?: string }) => void;
  onOpenAdmin: () => void;
}

export function HomeView({ onStartStudentLogin, onOpenAdmin }: HomeViewProps) {
  return (
    <section className="space-y-10">
      <div className="text-center max-w-2xl mx-auto pt-4">
        <p className="text-xs font-semibold text-indigo-600 tracking-wide mb-2">
          Portal Evaluasi Akademik Online
        </p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-3 text-balance">
          Selamat Datang di <span className="text-indigo-600">RANAH BELAJAR GO</span>
        </h1>
        <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
          Silakan masuk menggunakan kode ujian dan token yang diberikan oleh guru atau pengawas,
          atau kelola paket ujian dan rekap nilai siswa melalui portal admin.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto items-stretch">
        <div className="bg-white rounded-2xl p-7 border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center mb-5">
              <UserCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Portal Siswa</h2>
            <p className="text-slate-600 text-sm leading-relaxed mb-6">
              Masuk ke ruang ujian menggunakan mata pelajaran, kelas, nama lengkap, kode ujian,
              serta token yang diberikan guru atau pengawas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onStartStudentLogin()}
            className="w-full py-3 px-5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            <span>Masuk Sebagai Siswa</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-white rounded-2xl p-7 border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="w-12 h-12 bg-slate-100 text-slate-800 rounded-xl flex items-center justify-center mb-5">
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Portal Guru & Admin</h2>
            <p className="text-slate-600 text-sm leading-relaxed mb-6">
              Unggah dokumen soal (.txt, .docx, .pdf) ke Bank Soal online, atur jadwal & token
              ujian, pantau pelanggaran tab, dan unduh rekap nilai.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="w-full py-3 px-5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            <span>Masuk Portal Admin</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
