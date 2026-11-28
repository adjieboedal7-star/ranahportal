import React from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, Info } from 'lucide-react';

export interface DialogState {
  open: boolean;
  type: 'alert' | 'confirm';
  tone: 'info' | 'success' | 'warning' | 'danger';
  title: string;
  message: string;
  onConfirm?: () => void;
}

interface DialogModalProps {
  dialog: DialogState;
  onClose: () => void;
}

export function DialogModal({ dialog, onClose }: DialogModalProps) {
  if (!dialog.open) return null;

  const iconMap = {
    info: <Info className="w-6 h-6 text-indigo-600" aria-hidden="true" />,
    success: <CheckCircle2 className="w-6 h-6 text-emerald-600" aria-hidden="true" />,
    warning: <AlertTriangle className="w-6 h-6 text-amber-600" aria-hidden="true" />,
    danger: <AlertTriangle className="w-6 h-6 text-rose-600" aria-hidden="true" />,
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-modal-title"
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 border border-slate-200 shadow-xl text-center">
        <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mx-auto mb-3">
          {dialog.type === 'confirm' ? (
            <HelpCircle className="w-6 h-6 text-indigo-600" aria-hidden="true" />
          ) : (
            iconMap[dialog.tone]
          )}
        </div>
        <h3 id="dialog-modal-title" className="text-lg font-bold text-slate-900 mb-1.5">
          {dialog.title}
        </h3>
        <p className="text-sm text-slate-600 mb-6 leading-relaxed">{dialog.message}</p>

        {dialog.type === 'confirm' ? (
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="w-1/2 py-2.5 px-4 border border-slate-300 text-slate-700 text-sm font-semibold rounded-xl hover:bg-slate-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                const cb = dialog.onConfirm;
                onClose();
                cb?.();
              }}
              className="w-1/2 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors"
            >
              Ya, Lanjutkan
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors"
          >
            Mengerti
          </button>
        )}
      </div>
    </div>
  );
}
