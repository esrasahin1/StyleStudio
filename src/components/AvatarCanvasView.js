// Reusable offline fashion avatar viewer.
// Displays the local 3D GLB avatar inside react-native-webview (Three.js +
// GLTFLoader + OrbitControls) by default, with an automatic fallback and
// manual toggle to the deterministic local 2D SVG editorial avatar.

import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import {
  AVATAR_VIEWBOX_HEIGHT,
  AVATAR_VIEWBOX_WIDTH,
  buildAvatarHtmlDocument,
} from '../utils/avatarSvgRenderer';
import Avatar3DCanvasView from './Avatar3DCanvasView';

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

  const computedWidth = Math.round(height * AVATAR_ASPECT_RATIO);

  return (
    <View style={[styles.wrapper, style]}>
      {show3D ? (
        <Avatar3DCanvasView
          height={height}
          width="100%"
          onFallbackTo2D={handleFallbackTo2D}
        />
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
});
