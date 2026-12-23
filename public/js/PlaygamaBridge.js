/**
 * Playgama Bridge SDK & cross-origin server URL adapter.
 * No-ops gracefully when running directly on Render / localhost without window.bridge.
 */

const BRIDGE_STORAGE_KEY = 'dont_drop_it_profile_v1';
let readySent = false;

export function getServerBaseUrl() {
  if (typeof window !== 'undefined' && typeof window.DDI_SERVER_URL === 'string') {
    return window.DDI_SERVER_URL.trim().replace(/\/+$/, '');
  }
  return '';
}

export function apiUrl(path) {
  const base = getServerBaseUrl();
  if (!base) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export function isPlaygamaAvailable() {
  return typeof window !== 'undefined' && Boolean(window.bridge);
}

export async function initPlaygamaBridge({ onPauseChange, onAudioChange } = {}) {
  if (!isPlaygamaAvailable()) {
    return { enabled: false, profileJson: null };
  }

  const bridge = window.bridge;
  let platformPaused = false;
  let adPaused = false;
  let platformAudioEnabled = true;

  const syncPause = () => onPauseChange?.(platformPaused || adPaused);
  const syncAudio = () => onAudioChange?.(!platformAudioEnabled || platformPaused || adPaused);

  try {
    await Promise.race([
      bridge.initialize(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Playgama Bridge init timeout')), 8000))
    ]);

    if (typeof bridge.platform?.isAudioEnabled === 'boolean') {
      platformAudioEnabled = bridge.platform.isAudioEnabled;
    }
    syncAudio();

    const EVENT_NAME = bridge.EVENT_NAME || {};
    if (bridge.platform?.on) {
      if (EVENT_NAME.AUDIO_STATE_CHANGED) {
        bridge.platform.on(EVENT_NAME.AUDIO_STATE_CHANGED, (isEnabled) => {
          platformAudioEnabled = Boolean(isEnabled);
          syncAudio();
        });
      }
      if (EVENT_NAME.PAUSE_STATE_CHANGED) {
        bridge.platform.on(EVENT_NAME.PAUSE_STATE_CHANGED, (isPaused) => {
          platformPaused = Boolean(isPaused);
          syncPause();
          syncAudio();
        });
      }
    }

    if (bridge.advertisement?.on && EVENT_NAME.INTERSTITIAL_STATE_CHANGED) {
      bridge.advertisement.on(EVENT_NAME.INTERSTITIAL_STATE_CHANGED, (state) => {
        if (state === 'opened') {
          adPaused = true;
        } else if (state === 'closed' || state === 'failed') {
          adPaused = false;
        }
        syncPause();
        syncAudio();
      });
    }

    let profileJson = null;
    if (bridge.storage?.get) {
      try {
        const data = await bridge.storage.get([BRIDGE_STORAGE_KEY]);
        if (Array.isArray(data) && data[0] != null) {
          profileJson = typeof data[0] === 'string' ? data[0] : JSON.stringify(data[0]);
        }
      } catch (err) {
        console.warn('[PlaygamaBridge] storage.get failed:', err?.message || err);
      }
    }

    return { enabled: true, profileJson };
  } catch (err) {
    console.warn('[PlaygamaBridge] Initialization warning:', err?.message || err);
    return { enabled: false, profileJson: null };
  }
}

export function saveBridgeProfile(profile) {
  if (!isPlaygamaAvailable() || !window.bridge.storage?.set) return;
  try {
    const serialized = typeof profile === 'string' ? profile : JSON.stringify(profile);
    Promise.resolve(window.bridge.storage.set(BRIDGE_STORAGE_KEY, serialized)).catch((err) => {
      console.warn('[PlaygamaBridge] storage.set failed:', err?.message || err);
    });
  } catch (err) {
    console.warn('[PlaygamaBridge] storage.set error:', err?.message || err);
  }
}

export function signalGameReady() {
  if (readySent || !isPlaygamaAvailable()) return;
  readySent = true;
  try {
    window.bridge.platform?.sendMessage?.('game_ready');
  } catch (err) {
    console.warn('[PlaygamaBridge] game_ready failed:', err?.message || err);
  }
}

export function showBridgeInterstitial() {
  if (!isPlaygamaAvailable() || !window.bridge.advertisement?.showInterstitial) return;
  try {
    if (window.bridge.advertisement.isInterstitialSupported === false) return;
    window.bridge.advertisement.showInterstitial();
  } catch (err) {
    console.warn('[PlaygamaBridge] showInterstitial failed:', err?.message || err);
  }
}
