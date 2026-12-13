import { create } from 'zustand';

export type QuickActionType =
  | null
  | 'income'
  | 'expense'
  | 'transfer'
  | 'smart_entry'
  | 'task'
  | 'note'
  | 'project'
  | 'application'
  | 'event';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'success' | 'warning' | 'danger';
}

interface UIStoreState {
  mobileDrawerOpen: boolean;
  searchOpen: boolean;
  notificationsOpen: boolean;
  quickAction: QuickActionType;
  toasts: ToastItem[];
  setMobileDrawerOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setNotificationsOpen: (open: boolean) => void;
  openQuickAction: (action: QuickActionType) => void;
  closeQuickAction: () => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

export const useUIStore = create<UIStoreState>((set) => ({
  mobileDrawerOpen: false,
  searchOpen: false,
  notificationsOpen: false,
  quickAction: null,
  toasts: [],
  setMobileDrawerOpen: (mobileDrawerOpen) => set({ mobileDrawerOpen }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  setNotificationsOpen: (notificationsOpen) => set({ notificationsOpen }),
  openQuickAction: (quickAction) => set({ quickAction }),
  closeQuickAction: () => set({ quickAction: null }),
  pushToast: (toast) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4500);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
