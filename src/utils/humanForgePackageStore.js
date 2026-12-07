// Shared in-memory singleton loader for HumanForge assets & editor.
// - Downloads & caches the HumanForge package ONCE on first avatar usage.
// - Prevents re-downloading on every AvatarCustomizerModal / OutfitPreviewModal open.
// - Enforces a CDN timeout so offline / slow networks cleanly trigger 2D SVG fallback.

import { useEffect, useState } from 'react';
import { createHumanEditor } from 'humanforge/human';
import { preloadHumanPackage } from 'humanforge/native';
import {
  HUMANFORGE_ASSETS_URL,
  HUMANFORGE_EDITOR_OPTIONS,
} from './humanForgeConfigBridge';

const DEFAULT_CDN_TIMEOUT_MS = 25000;

const storeState = {
  status: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
  pkg: null,
  editor: null,
  progress: 0,
  error: null,
  inFlightPromise: null,
};

const listeners = new Set();

function notifyListeners() {
  const snapshot = getHumanForgeStoreSnapshot();
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function getHumanForgeStoreSnapshot() {
  return {
    status: storeState.status,
    pkg: storeState.pkg,
    editor: storeState.editor,
    ready: storeState.status === 'ready' && Boolean(storeState.pkg && storeState.editor),
    progress: storeState.progress,
    error: storeState.error,
  };
}

function formatError(err) {
  if (!err) return 'Unable to load 3D avatar assets.';
  if (err instanceof Error) return err.message || err.name;
  return String(err);
}

/**
 * Ensures the shared HumanForge package is loaded once in memory.
 * Safe to call repeatedly across modals; concurrent calls share the same promise.
 */
export function ensureSharedHumanForgePackage({
  forceRetry = false,
  timeoutMs = DEFAULT_CDN_TIMEOUT_MS,
} = {}) {
  if (storeState.status === 'ready' && storeState.pkg && storeState.editor) {
    return Promise.resolve(getHumanForgeStoreSnapshot());
  }

  if (storeState.inFlightPromise && !forceRetry) {
    return storeState.inFlightPromise;
  }

  storeState.status = 'loading';
  storeState.error = null;
  storeState.progress = 0.05;
  notifyListeners();

  let timeoutId = null;
  let settled = false;

  const loadPromise = new Promise((resolve) => {
    timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      storeState.status = 'error';
      storeState.error =
        '3D avatar assets timed out. Check your internet connection or continue with 2D Avatar.';
      storeState.inFlightPromise = null;
      notifyListeners();
      resolve(getHumanForgeStoreSnapshot());
    }, timeoutMs);

    preloadHumanPackage(HUMANFORGE_ASSETS_URL, {
      textureSize: '1k',
      normalMaps: true,
      onProgress: (done, total) => {
        if (settled) return;
        const ratio = total > 0 ? Math.max(0.05, Math.min(0.98, done / total)) : 0.2;
        if (Math.abs(ratio - storeState.progress) >= 0.03) {
          storeState.progress = ratio;
          notifyListeners();
        }
      },
    })
      .then((pkg) => {
        if (settled) return;
        settled = true;
        if (timeoutId) clearTimeout(timeoutId);
        const editor = createHumanEditor(pkg, HUMANFORGE_EDITOR_OPTIONS);
        storeState.pkg = pkg;
        storeState.editor = editor;
        storeState.progress = 1;
        storeState.error = null;
        storeState.status = 'ready';
        storeState.inFlightPromise = null;
        notifyListeners();
        resolve(getHumanForgeStoreSnapshot());
      })
      .catch((err) => {
        if (settled) return;
        settled = true;
        if (timeoutId) clearTimeout(timeoutId);
        storeState.status = 'error';
        storeState.error = formatError(err);
        storeState.inFlightPromise = null;
        notifyListeners();
        resolve(getHumanForgeStoreSnapshot());
      });
  });

  storeState.inFlightPromise = loadPromise;
  return loadPromise;
}

/**
 * React hook subscribing to the shared in-memory HumanForge package store.
 * Starts loading lazily only when `enabled` is true.
 */
export function useSharedHumanForgePackage(enabled = true) {
  const [snapshot, setSnapshot] = useState(() => getHumanForgeStoreSnapshot());

  useEffect(() => {
    const handleUpdate = (next) => setSnapshot(next);
    listeners.add(handleUpdate);
    setSnapshot(getHumanForgeStoreSnapshot());

    if (enabled && storeState.status === 'idle') {
      ensureSharedHumanForgePackage();
    }

    return () => {
      listeners.delete(handleUpdate);
    };
  }, [enabled]);

  return {
    ...snapshot,
    retry: () => ensureSharedHumanForgePackage({ forceRetry: true }),
  };
}
