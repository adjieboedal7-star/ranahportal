import React, { useState } from 'react';
import { Loader2, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface AdminLoginViewProps {
  onBack: () => void;
  onAuthenticated: () => void;
}

export function AdminLoginView({ onBack, onAuthenticated }: AdminLoginViewProps) {
  const { signInWithGoogle } = useAuth();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const user = await signInWithGoogle();
      if (user) {
        onAuthenticated();
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan akun Google. Pastikan popup diizinkan browser.';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="max-w-md mx-auto bg-white rounded-2xl p-6 sm:p-8 border border-slate-200">
      <div className="text-center mb-6">
        <div className="w-12 h-12 bg-slate-900 text-white rounded-xl flex items-center justify-center mx-auto mb-3">
          <Shield className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">Login Portal Guru & Admin</h1>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
          Masuk menggunakan akun Google untuk mengelola bank soal, paket ujian, dan rekap nilai
          siswa secara online.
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

      <div className="space-y-3">
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGoogleLogin()}
          className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
          )}
          <span>{loading ? 'Menghubungkan Akun...' : 'Masuk dengan Google'}</span>
        </button>

        <button
          type="button"
          onClick={onBack}
          disabled={loading}
          className="w-full py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50 transition-colors"
        >
          Kembali ke Beranda
        </button>
      </div>
    </section>
  );
}
