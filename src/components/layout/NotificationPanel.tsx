import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Bell, Check, CheckCheck, Info, Trash2, X } from 'lucide-react';
import { useActiveDb } from '../../hooks/useAppHooks';
import { useUIStore } from '../../stores/uiStore';
import { Button } from '../ui/Primitives';

export const NotificationPanel: React.FC = () => {
  const open = useUIStore((s) => s.notificationsOpen);
  const setOpen = useUIStore((s) => s.setNotificationsOpen);
  const db = useActiveDb();
  const navigate = useNavigate();

  const notifications = useLiveQuery(
    () =>
      db.notifications
        .orderBy('createdAt')
        .reverse()
        .filter((n) => !n.dismissed)
        .toArray(),
    [db]
  );

  const list = notifications ?? [];
  const unreadCount = list.filter((n) => !n.read).length;

  const markRead = async (id: string) => {
    await db.notifications.update(id, { read: true });
  };

  const markAllRead = async () => {
    await db.notifications
      .filter((n) => !n.read)
      .modify({ read: true });
  };

  const dismiss = async (id: string) => {
    await db.notifications.update(id, { dismissed: true, read: true });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Notification Center"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <motion.div
            initial={{ x: 28, opacity: 0.92 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 28, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md bg-white dark:bg-[#0E1525] border-l border-slate-200/90 dark:border-slate-800/90 h-full flex flex-col shadow-2xl"
          >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Notifications
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {unreadCount} unread local alerts
            </p>
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <Button size="sm" variant="ghost" onClick={() => void markAllRead()}>
                <CheckCheck className="w-4 h-4" />
                Mark all read
              </Button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close notifications"
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {list.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-center px-6">
              <Bell className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                All caught up
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Budget alerts, upcoming bills, interviews, and task deadlines appear here.
              </p>
            </div>
          ) : (
            list.map((n) => (
              <div
                key={n.id}
                className={`p-4 transition-colors ${
                  n.read ? 'bg-transparent' : 'bg-blue-50/40 dark:bg-blue-950/20'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">
                    {n.severity === 'danger' || n.severity === 'warning' ? (
                      <AlertTriangle
                        className={`w-4 h-4 ${
                          n.severity === 'danger' ? 'text-red-500' : 'text-amber-500'
                        }`}
                      />
                    ) : (
                      <Info className="w-4 h-4 text-blue-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => {
                        void markRead(n.id);
                        if (n.route) {
                          setOpen(false);
                          navigate(n.route);
                        }
                      }}
                      className="text-left w-full group cursor-pointer"
                    >
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-[#2563EB]">
                        {n.title}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {n.message}
                      </p>
                    </button>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="capitalize">{n.category}</span>
                      <div className="flex items-center gap-2">
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => void markRead(n.id)}
                            className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          >
                            <Check className="w-3 h-3" /> Read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void dismiss(n.id)}
                          className="inline-flex items-center gap-1 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Dismiss
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
