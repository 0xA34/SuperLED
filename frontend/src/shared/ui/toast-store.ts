import { create } from 'zustand';

export type ToastTone = 'ok' | 'danger' | 'warn' | 'info';

export interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
  /** ms, mặc định 3800 */
  duration?: number;
}

interface ToastState {
  toasts: ToastItem[];
  push: (toast: Omit<ToastItem, 'id'>) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (toast) => {
    const id = nextId++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    const duration = toast.duration ?? 3800;
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
    }, duration);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

/** Helper gọi ngoài component (trong mutation callback, handler...). */
export const toast = {
  ok: (title: string, description?: string) => useToastStore.getState().push({ tone: 'ok', title, description }),
  error: (title: string, description?: string) =>
    useToastStore.getState().push({ tone: 'danger', title, description, duration: 5600 }),
  warn: (title: string, description?: string) => useToastStore.getState().push({ tone: 'warn', title, description, duration: 5000 }),
  info: (title: string, description?: string) => useToastStore.getState().push({ tone: 'info', title, description }),
};
