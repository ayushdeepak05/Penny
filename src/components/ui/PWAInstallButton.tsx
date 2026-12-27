import { useEffect, useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  const isWebKit = /WebKit/.test(ua);
  const notOther = !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
  return isIOS && isWebKit && notOther;
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);
  return online;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() => isStandaloneMode());
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowIosGuide(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const canInstall = !installed && (Boolean(deferredPrompt) || isIosSafari());

  const triggerInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    if (isIosSafari()) {
      setShowIosGuide(true);
    }
  };

  return { canInstall, installed, triggerInstall, showIosGuide, setShowIosGuide };
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { canInstall, triggerInstall, showIosGuide, setShowIosGuide } = usePWAInstall();

  if (!canInstall) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => void triggerInstall()}
        className={`inline-flex items-center gap-1.5 rounded-xl border border-[#12102B]/14 bg-white font-semibold text-[#12102B] transition-colors hover:border-[#FF7AAE] hover:bg-[#FFF0F6] ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs w-full justify-center'
        }`}
      >
        <Download className="h-3.5 w-3.5 text-[#D94682]" />
        <span>Install app</span>
      </button>

      {showIosGuide ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install Penny on iOS"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#12102B]/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-xs rounded-2xl border border-[#12102B]/15 bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#12102B]">Install Penny</h3>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                aria-label="Close install instructions"
                className="rounded-lg p-1 text-[#5D5878] hover:bg-[#FFF8F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="space-y-2 text-xs leading-relaxed text-[#363254]">
              <li className="flex items-center gap-2">
                <span className="font-bold text-[#D94682]">1.</span>
                Tap the <Share className="inline h-3.5 w-3.5" /> Share button in Safari.
              </li>
              <li className="flex items-center gap-2">
                <span className="font-bold text-[#D94682]">2.</span>
                Choose <strong>Add to Home Screen</strong>.
              </li>
              <li className="flex items-center gap-2">
                <span className="font-bold text-[#D94682]">3.</span>
                Tap <strong>Add</strong> to launch Penny like a native app.
              </li>
            </ol>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function OfflineIndicator() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div
      role="status"
      className="fixed top-16 left-1/2 z-40 -translate-x-1/2 inline-flex items-center gap-2 rounded-full border border-[#F5B921]/45 bg-[#FEF6DF] px-3.5 py-1.5 text-xs font-semibold text-[#855C00] shadow-md"
    >
      <WifiOff className="h-3.5 w-3.5" />
      <span>You&apos;re offline — cached views stay available</span>
    </div>
  );
}
