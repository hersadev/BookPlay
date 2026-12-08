import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as BeforeInstallPromptEvent;
  notify();
});
window.addEventListener('appinstalled', () => {
  deferred = null;
  notify();
});

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** iPhone o iPad (el iPad con iPadOS se presenta como un Mac, pero con pantalla táctil). */
export const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Navegadores dentro de otras apps (Instagram, WhatsApp, TikTok…): no dejan instalar la web. */
export const isInAppBrowser = () =>
  /FBAN|FBAV|Instagram|WhatsApp|Line\/|Twitter|TikTok|musical_ly|BytedanceWebview|Snapchat/i.test(navigator.userAgent);

export const isMobile = () => isIos() || /Android|Mobi/i.test(navigator.userAgent);

/** Cómo se instala en este dispositivo. */
export type InstallWay =
  | 'installed' // ya se está usando como app
  | 'prompt' // el navegador ofrece su diálogo (Chrome, Edge, Samsung Internet…)
  | 'ios' // Safari en iPhone/iPad: Compartir → Añadir a pantalla de inicio
  | 'open-browser' // dentro de otra app: hay que abrirla en el navegador
  | 'menu'; // otros: desde el menú del navegador

interface Install {
  way: InstallWay;
  /** Lanza el diálogo del navegador (solo con way === 'prompt'). Devuelve si se aceptó. */
  prompt: () => Promise<boolean>;
}

export function useInstall(): Install {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    const mq = window.matchMedia('(display-mode: standalone)');
    mq.addEventListener?.('change', l);
    return () => {
      listeners.delete(l);
      mq.removeEventListener?.('change', l);
    };
  }, []);

  const way: InstallWay = isStandalone()
    ? 'installed'
    : deferred
      ? 'prompt'
      : isInAppBrowser()
        ? 'open-browser'
        : isIos()
          ? 'ios'
          : 'menu';

  return {
    way,
    prompt: async () => {
      const ev = deferred;
      if (!ev) return false;
      await ev.prompt();
      const { outcome } = await ev.userChoice;
      deferred = null;
      notify();
      return outcome === 'accepted';
    },
  };
}

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* sin modo offline, la app funciona igual */
    });
  });
}

/**
 * Pide al navegador que no borre los datos de la biblioteca cuando falte espacio.
 * Instalada como app suele concederlo sin preguntar.
 */
export function persistStorage() {
  navigator.storage?.persist?.().catch(() => {});
}
