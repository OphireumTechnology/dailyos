import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getDatabase } from '../database/database';
import { buildDefaultSettings } from '../database/seed/defaults';
import { useWorkspaceStore } from '../stores/workspaceStore';
import { formatMoney } from '../utilities/currency';

export function useActiveDb() {
  const workspace = useWorkspaceStore((s) => s.workspace);
  return getDatabase(workspace);
}

export function useSettings() {
  const db = useActiveDb();
  const settings = useLiveQuery(() => db.settings.get('primary'), [db]);
  return settings ?? buildDefaultSettings();
}

export function useProfile() {
  const db = useActiveDb();
  return useLiveQuery(() => db.profiles.get('primary'), [db]);
}

export function useCurrencyFormatter() {
  const settings = useSettings();
  return (amountMinor: number, options?: { showSign?: boolean; ignorePrivacy?: boolean }) =>
    formatMoney(amountMinor, settings.currency, settings.locale, {
      privacyMode: options?.ignorePrivacy ? false : settings.privacyMode,
      showSign: options?.showSign,
    });
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export function useThemeSync() {
  const settings = useSettings();

  useEffect(() => {
    const root = document.documentElement;
    const apply = (mode: 'light' | 'dark' | 'system') => {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const shouldBeDark = mode === 'dark' || (mode === 'system' && prefersDark);
      root.classList.toggle('dark', shouldBeDark);
    };

    apply(settings.theme);
    root.dataset.accent = settings.accentColor || 'blue';
    root.classList.toggle('compact-mode', Boolean(settings.compactMode));

    if (settings.theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = () => apply('system');
      mq.addEventListener?.('change', handler);
      return () => mq.removeEventListener?.('change', handler);
    }
  }, [settings.theme, settings.accentColor, settings.compactMode]);
}
