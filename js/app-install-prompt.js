/* BranZar Android app invitation — show again on later visits until Install is chosen. */
(() => {
  'use strict';

  const APP_ID = 'app.vercel.branzar.twa';
  const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=' + APP_ID;
  const INSTALL_CHOSEN_KEY = 'bzr-play-install-chosen-v1';
  const SHOW_AFTER_MS = 8000;
  const INSTALL_CHECK_TIMEOUT_MS = 3500;

  const getPlatform = () => {
    const hintedPlatform = navigator.userAgentData && navigator.userAgentData.platform;
    return (hintedPlatform || navigator.userAgent || '').toLowerCase();
  };

  const isAndroid = () => getPlatform().includes('android');

  const isAlreadyInstalledExperience = () => {
    try {
      return Boolean(
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        navigator.standalone === true
      );
    } catch (_) {
      return false;
    }
  };

  const installWasChosen = () => {
    try {
      return window.localStorage.getItem(INSTALL_CHOSEN_KEY) === 'yes';
    } catch (_) {
      return false;
    }
  };

  const markInstallChosen = () => {
    try {
      window.localStorage.setItem(INSTALL_CHOSEN_KEY, 'yes');
    } catch (_) {
      // Storage may be unavailable; the Google Play link must still work.
    }
  };

  const checkRelatedAndroidApp = () => new Promise((resolve) => {
    if (typeof navigator.getInstalledRelatedApps !== 'function') {
      resolve(false);
      return;
    }

    let settled = false;
    const finish = (isInstalled) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      resolve(isInstalled);
    };
    const timeoutId = window.setTimeout(() => finish(false), INSTALL_CHECK_TIMEOUT_MS);

    try {
      navigator.getInstalledRelatedApps()
        .then((apps) => finish(Array.isArray(apps) && apps.some((app) => app && app.platform === 'play' && app.id === APP_ID)))
        .catch(() => finish(false));
    } catch (_) {
      finish(false);
    }
  });

  const initializePrompt = () => {
    const overlay = document.getElementById('bzrAppInstallPrompt');
    const dialog = overlay && overlay.querySelector('.bzr-install-card');
    const installButton = document.getElementById('bzrInstallButton');
    const cancelButton = document.getElementById('bzrInstallCancel');
    const closeButton = document.getElementById('bzrInstallClose');

    if (!overlay || !dialog || !installButton || !cancelButton || !closeButton) return;
    if (!isAndroid() || isAlreadyInstalledExperience() || installWasChosen()) return;

    installButton.href = PLAY_STORE_URL;
    let previouslyFocusedElement = null;

    const dismiss = () => {
      if (overlay.hidden) return;
      overlay.hidden = true;
      document.body.classList.remove('bzr-install-prompt-open');
      if (previouslyFocusedElement && previouslyFocusedElement.isConnected && typeof previouslyFocusedElement.focus === 'function') {
        try { previouslyFocusedElement.focus({ preventScroll: true }); } catch (_) { previouslyFocusedElement.focus(); }
      }
    };

    const show = () => {
      if (installWasChosen()) return;
      previouslyFocusedElement = document.activeElement;
      overlay.hidden = false;
      document.body.classList.add('bzr-install-prompt-open');
      window.requestAnimationFrame(() => {
        try { installButton.focus({ preventScroll: true }); } catch (_) { installButton.focus(); }
      });
    };

    cancelButton.addEventListener('click', dismiss);
    closeButton.addEventListener('click', dismiss);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) dismiss();
    });
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const focusable = Array.from(dialog.querySelectorAll('a[href], button:not([disabled])'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !overlay.hidden) dismiss();
    });
    installButton.addEventListener('click', (event) => {
      event.preventDefault();
      markInstallChosen();
      // Keep the anchor's real href as a fallback if the script cannot navigate.
      window.location.assign(PLAY_STORE_URL);
    });

    const installedAppCheck = checkRelatedAndroidApp();
    window.setTimeout(async () => {
      if (await installedAppCheck) return;
      show();
    }, SHOW_AFTER_MS);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializePrompt, { once: true });
  } else {
    initializePrompt();
  }
})();
