// Reusable fashion avatar viewer.
// Displays the live HumanForge 3D avatar (single-GLView Three.js) by default,
// with automatic fallback and manual toggle to the deterministic local 2D SVG
// editorial avatar when offline or if 3D initialization fails.

import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import {
  AVATAR_VIEWBOX_HEIGHT,
  AVATAR_VIEWBOX_WIDTH,
  buildAvatarHtmlDocument,
} from '../utils/avatarSvgRenderer';
import { ensureSharedHumanForgePackage } from '../utils/humanForgePackageStore';
import HumanForgeAvatarView from './HumanForgeAvatarView';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  cardSurface: '#EFE8DC',
  pillBg: 'rgba(245, 240, 232, 0.90)',
};

const AVATAR_ASPECT_RATIO = AVATAR_VIEWBOX_WIDTH / AVATAR_VIEWBOX_HEIGHT;

export default function AvatarCanvasView({
  avatarProfile = null,
  outfit = null,
  outfitSlots = null,
  wardrobeItems = [],
  height = 340,
  initialRenderMode = '3d',
  allowModeToggle = true,
  isVisible = true,
  framing = 'body',
  onRotateStart,
  onRotateEnd,
  style,
}) {
  const [renderMode, setRenderMode] = useState(
    initialRenderMode === '2d' ? '2d' : '3d'
  );
  const [fallbackTriggered, setFallbackTriggered] = useState(false);

  const show3D = renderMode === '3d' && !fallbackTriggered;

  const html = useMemo(
    () =>
      show3D
        ? null
        : buildAvatarHtmlDocument(
            avatarProfile,
            outfitSlots || outfit,
            wardrobeItems
          ),
    [show3D, avatarProfile, outfitSlots, outfit, wardrobeItems]
  );

  const handleFallbackTo2D = useCallback(() => {
    setFallbackTriggered(true);
    setRenderMode('2d');
  }, []);

  const handleRetry3D = useCallback(() => {
    setFallbackTriggered(false);
    setRenderMode('3d');
    ensureSharedHumanForgePackage({ forceRetry: true });
  }, []);

  const computedWidth = Math.round(height * AVATAR_ASPECT_RATIO);

  return (
    <View style={[styles.wrapper, style]}>
      {show3D ? (
        isVisible ? (
          <HumanForgeAvatarView
            avatarProfile={avatarProfile}
            height={height}
            width="100%"
            framing={framing}
            showFramingToggle
            onRotateStart={onRotateStart}
            onRotateEnd={onRotateEnd}
            onFallbackTo2D={handleFallbackTo2D}
          />
        ) : (
          <View style={[styles.frame, { height, width: '100%' }]} />
        )
      ) : (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel="2D Editorial Fashion Avatar preview"
          style={[styles.frame, { height, width: computedWidth }]}
        >
          <WebView
            originWhitelist={['*']}
            source={{ html: html || '' }}
            onShouldStartLoadWithRequest={(request) =>
              !request ||
              !request.url ||
              request.url === 'about:blank' ||
              request.url.startsWith('data:')
            }
            javaScriptEnabled={false}
            domStorageEnabled={false}
            allowFileAccess={false}
            thirdPartyCookiesEnabled={false}
            scrollEnabled={false}
            bounces={false}
            overScrollMode="never"
            scalesPageToFit={false}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            pointerEvents="none"
            style={styles.webView}
          />
        </View>
      )}

      {allowModeToggle && fallbackTriggered ? (
        <View style={styles.modeToggleRow}>
          <Text style={styles.fallbackNoticeText}>
            2D offline fallback active
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry 3D Avatar"
            onPress={handleRetry3D}
            hitSlop={6}
            style={({ pressed }) => [
              styles.togglePill,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.toggleText}>Retry 3D</Text>
          </Pressable>
        </View>
      ) : null}

      {allowModeToggle && !fallbackTriggered ? (
        <View style={styles.modeToggleRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: show3D }}
            accessibilityLabel="Switch to 3D Avatar view"
            onPress={() => setRenderMode('3d')}
            hitSlop={6}
            style={({ pressed }) => [
              styles.togglePill,
              show3D && styles.togglePillActive,
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[
                styles.toggleText,
                show3D && styles.toggleTextActive,
              ]}
            >
              3D
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: !show3D }}
            accessibilityLabel="Switch to 2D SVG Avatar view"
            onPress={() => setRenderMode('2d')}
            hitSlop={6}
            style={({ pressed }) => [
              styles.togglePill,
              !show3D && styles.togglePillActive,
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[
                styles.toggleText,
                !show3D && styles.toggleTextActive,
              ]}
            >
              2D
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    alignItems: 'center',
    gap: 8,
  },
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
  modeToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  togglePill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.pillBg,
  },
  togglePillActive: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  toggleText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.espresso,
  },
  toggleTextActive: {
    color: COLORS.ivory,
  },
  pressed: {
    opacity: 0.75,
  },
  fallbackNoticeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
});
