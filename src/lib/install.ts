import { createStore } from './store';

/** Instalar o app na tela inicial (PWA). Chrome/Edge/Android avisam com `beforeinstallprompt`; o iPhone não. */
interface PromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: PromptEvent | null = null;

function standalone(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

const ios = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

export const installState = createStore<{ canPrompt: boolean; installed: boolean; ios: boolean }>(null, {
  canPrompt: false,
  installed: typeof window !== 'undefined' && standalone(),
  ios,
});

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as PromptEvent;
    installState.set({ canPrompt: true });
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installState.set({ canPrompt: false, installed: true });
  });
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const e = deferred;
  deferred = null;
  installState.set({ canPrompt: false });
  await e.prompt();
  const choice = await e.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
  return choice.outcome === 'accepted';
}
