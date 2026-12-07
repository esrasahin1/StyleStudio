// Offline 3D GLB Avatar viewer rendered inside react-native-webview using
// locally bundled Three.js + GLTFLoader + OrbitControls.
// Automatically notifies parent to fall back to the 2D SVG avatar on any error.

import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { buildAvatar3dHtmlDocument } from '../utils/avatar3dViewerHtml';

const THREE_BUNDLE_ASSET = require('../../assets/models/three-viewer-bundle.txt');
const AVATAR_GLB_ASSET = require('../../assets/models/avatar-base.glb');

const CHUNK_SIZE = 512 * 1024; // 512 KB base64 chunks for safe bridge transfer
const LOAD_TIMEOUT_MS = 18000;

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.72)',
  cardSurface: '#EFE8DC',
  pillBg: 'rgba(245, 240, 232, 0.86)',
};

// Module-level caches so re-opening modals reuses resolved offline assets immediately.
let cachedHtmlPromise = null;
let cachedGlbBase64Promise = null;

async function resolveAssetLocalUri(moduleAsset) {
  const asset = Asset.fromModule(moduleAsset);
  if (!asset.localUri) {
    await asset.downloadAsync();
  }
  const uri = asset.localUri || asset.uri;
  if (!uri || !uri.startsWith('file://')) {
    throw new Error('Local offline asset URI could not be resolved.');
  }
  return uri;
}

function loadOfflineViewerHtml() {
  if (!cachedHtmlPromise) {
    cachedHtmlPromise = (async () => {
      const bundleUri = await resolveAssetLocalUri(THREE_BUNDLE_ASSET);
      const bundleJs = await new File(bundleUri).text();
      if (!bundleJs || bundleJs.length < 1000) {
        throw new Error('Offline Three.js bundle is empty.');
      }
      return buildAvatar3dHtmlDocument(bundleJs);
    })().catch((err) => {
      cachedHtmlPromise = null;
      throw err;
    });
  }
  return cachedHtmlPromise;
}

function loadOfflineGlbBase64() {
  if (!cachedGlbBase64Promise) {
    cachedGlbBase64Promise = (async () => {
      const glbUri = await resolveAssetLocalUri(AVATAR_GLB_ASSET);
      const b64 = await new File(glbUri).base64();
      if (!b64 || b64.length < 100) {
        throw new Error('Local GLB asset is empty.');
      }
      return b64;
    })().catch((err) => {
      cachedGlbBase64Promise = null;
      throw err;
    });
  }
  return cachedGlbBase64Promise;
}

export default function Avatar3DCanvasView({
  height = 340,
  width,
  style,
  onFallbackTo2D,
  onGestureStart,
  onGestureEnd,
}) {
  const webViewRef = useRef(null);
  const isMountedRef = useRef(true);
  const hasFallenBackRef = useRef(false);
  const transferStartedRef = useRef(false);

  const [viewerHtml, setViewerHtml] = useState(null);
  const [isModelReady, setIsModelReady] = useState(false);

  const triggerFallback = useCallback(
    (reason) => {
      if (!isMountedRef.current || hasFallenBackRef.current) {
        return;
      }
      hasFallenBackRef.current = true;
      if (onFallbackTo2D) {
        onFallbackTo2D(reason || '3d_load_failed');
      }
    },
    [onFallbackTo2D]
  );

  useEffect(() => {
    isMountedRef.current = true;
    hasFallenBackRef.current = false;
    transferStartedRef.current = false;

    loadOfflineViewerHtml()
      .then((html) => {
        if (isMountedRef.current) {
          setViewerHtml(html);
        }
      })
      .catch((err) => {
        triggerFallback(err && err.message ? err.message : 'html_prepare_error');
      });

    // Start warming up the GLB read in parallel so it is ready as soon as WebView mounts.
    loadOfflineGlbBase64().catch(() => {});

    return () => {
      isMountedRef.current = false;
    };
  }, [triggerFallback]);

  useEffect(() => {
    if (isModelReady) {
      return undefined;
    }
    const timer = setTimeout(() => {
      if (isMountedRef.current && !isModelReady) {
        triggerFallback('3d_load_timeout');
      }
    }, LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isModelReady, triggerFallback]);

  const streamGlbToWebView = useCallback(async () => {
    if (transferStartedRef.current || !webViewRef.current) {
      return;
    }
    transferStartedRef.current = true;

    try {
      const b64 = await loadOfflineGlbBase64();
      if (!isMountedRef.current || !webViewRef.current) {
        return;
      }

      webViewRef.current.injectJavaScript(
        'window.__ssResetGlbChunks && window.__ssResetGlbChunks(); true;'
      );

      for (let offset = 0; offset < b64.length; offset += CHUNK_SIZE) {
        if (!isMountedRef.current || !webViewRef.current) {
          return;
        }
        const chunk = b64.slice(offset, offset + CHUNK_SIZE);
        webViewRef.current.injectJavaScript(
          `window.__ssAppendGlbChunk && window.__ssAppendGlbChunk(${JSON.stringify(chunk)}); true;`
        );
        // Yield briefly between chunks so the JS thread stays responsive.
        await new Promise((resolve) => setTimeout(resolve, 0));
      }

      if (!isMountedRef.current || !webViewRef.current) {
        return;
      }
      webViewRef.current.injectJavaScript(
        'window.__ssLoadGlbFromChunks && window.__ssLoadGlbFromChunks(); true;'
      );
    } catch (err) {
      triggerFallback(err && err.message ? err.message : 'glb_stream_error');
    }
  }, [triggerFallback]);

  const handleMessage = useCallback(
    (event) => {
      let msg;
      try {
        msg = JSON.parse(event.nativeEvent.data);
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') {
        return;
      }

      if (msg.type === 'VIEWER_READY') {
        streamGlbToWebView();
      } else if (msg.type === 'MODEL_LOADED') {
        if (isMountedRef.current) {
          setIsModelReady(true);
        }
      } else if (msg.type === 'GESTURE_START') {
        if (onGestureStart) onGestureStart();
      } else if (msg.type === 'GESTURE_END') {
        if (onGestureEnd) onGestureEnd();
      } else if (msg.type === 'ERROR') {
        triggerFallback(msg.reason || msg.message || 'webview_3d_error');
      }
    },
    [streamGlbToWebView, onGestureStart, onGestureEnd, triggerFallback]
  );

  const handleResetView = useCallback(() => {
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(
        'window.__ssResetCamera && window.__ssResetCamera(); true;'
      );
    }
  }, []);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Interactive 3D Avatar preview"
      style={[
        styles.frame,
        { height, width: width || '100%' },
        style,
      ]}
    >
      {viewerHtml ? (
        <WebView
          ref={webViewRef}
          originWhitelist={['about:blank', 'data:*']}
          source={{ html: viewerHtml }}
          onMessage={handleMessage}
          onShouldStartLoadWithRequest={(request) =>
            !request ||
            !request.url ||
            request.url === 'about:blank' ||
            request.url.startsWith('data:')
          }
          onError={() => triggerFallback('webview_native_error')}
          onRenderProcessGone={() => triggerFallback('webview_process_gone')}
          onContentProcessDidTerminate={() =>
            triggerFallback('webview_process_terminated')
          }
          javaScriptEnabled
          domStorageEnabled={false}
          allowFileAccess={false}
          thirdPartyCookiesEnabled={false}
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          scalesPageToFit={false}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          style={styles.webView}
        />
      ) : null}

      {!isModelReady ? (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color={COLORS.espresso} />
          <Text style={styles.loadingText}>Loading 3D Avatar…</Text>
        </View>
      ) : (
        <View style={styles.bottomHud} pointerEvents="box-none">
          <View style={styles.hintPill} pointerEvents="none">
            <Text style={styles.hintText}>Drag to rotate · 360°</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset 3D avatar camera"
            onPress={handleResetView}
            hitSlop={8}
            style={({ pressed }) => [
              styles.resetBtn,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.resetText}>Reset</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'center',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  webView: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.espressoMuted,
  },
  bottomHud: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hintPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: COLORS.pillBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  hintText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.espressoMuted,
  },
  resetBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: COLORS.pillBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  resetText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  pressed: {
    opacity: 0.72,
  },
});
