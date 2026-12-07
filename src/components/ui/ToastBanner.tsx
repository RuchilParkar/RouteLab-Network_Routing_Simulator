import React, { useEffect } from 'react';
import { create } from 'zustand';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

interface ToastStore {
  toasts: ToastItem[];
  push: (message: string, tone?: ToastTone) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (message, tone = 'info') => {
    const id = `toast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-3), { id, message, tone }],
    }));
  },
  dismiss: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
}));

export function notify(message: string, tone: ToastTone = 'info'): void {
  useToastStore.getState().push(message, tone);
}

const SingleToast: React.FC<{ item: ToastItem; onDismiss: (id: string) => void }> = ({
  item,
  onDismiss,
}) => {
  useEffect(() => {
    const t = window.setTimeout(() => onDismiss(item.id), 3000);
    return () => window.clearTimeout(t);
  }, [item.id, onDismiss]);

  const cls =
    item.tone === 'success'
      ? 'border-[#16A085]/35 bg-[#FFFFFF] text-[#117A65]'
      : item.tone === 'warning'
        ? 'border-[#D99A35]/40 bg-[#FFFFFF] text-[#A46B13]'
        : item.tone === 'error'
          ? 'border-[#DC626B]/40 bg-[#FFFFFF] text-[#BE3B46]'
          : 'border-[#E8EBF0] bg-[#FFFFFF] text-[#252B36]';

  const Icon =
    item.tone === 'success'
      ? CheckCircle2
      : item.tone === 'warning' || item.tone === 'error'
        ? AlertTriangle
        : Info;

  return (
    <div
      role="status"
      className={`pointer-events-auto flex items-center gap-2 rounded-md border px-3 py-2 text-xs shadow-sm ${cls}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
      <span className="max-w-[260px] leading-snug">{item.message}</span>
      <button
        onClick={() => onDismiss(item.id)}
        aria-label="Dismiss notification"
        className="ml-1 text-[#94A3B8] hover:text-[#252B36]"
      >
        <X className="h-3 w-3" strokeWidth={1.75} />
      </button>
    </div>
  );
};

export const ToastContainer: React.FC = () => {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2"
    >
      {toasts.map((item) => (
        <SingleToast key={item.id} item={item} onDismiss={dismiss} />
      ))}
    </div>
  );
};
