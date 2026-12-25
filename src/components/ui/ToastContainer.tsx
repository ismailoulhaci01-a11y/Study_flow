import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();

  return (
    <div className="pointer-events-none fixed bottom-5 end-5 z-[70] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0">
      <AnimatePresence>
        {toasts.map((toast) => {
          const icon =
            toast.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="h-5 w-5 text-rose-400" />
            ) : toast.type === 'warning' ? (
              <AlertTriangle className="h-5 w-5 text-amber-400" />
            ) : (
              <Info className="h-5 w-5 text-violet-400" />
            );

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto flex items-start gap-3 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)]/95 p-3.5 shadow-xl shadow-purple-950/30 backdrop-blur-md"
            >
              <div className="mt-0.5 shrink-0">{icon}</div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--sf-text)]">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-xs text-[var(--sf-text-secondary)]">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="shrink-0 rounded-md p-1 text-[var(--sf-text-muted)] hover:bg-[var(--sf-surface-2)] hover:text-[var(--sf-text)]"
                aria-label="Dismiss"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
