// Reusable Before / After comparison component with draggable split slider
// and quick Original / Split / Recolored toggle.
// Reusable across Try Different Colors and future Virtual Try-On.

import { useRef, useState } from 'react';
import {
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandBorder: '#B8A38E',
  espresso: '#604638',
  burgundy: '#792F3D',
  charcoal: '#252525',
  surface: '#EFE8DC',
  badgeBg: 'rgba(37, 37, 37, 0.72)',
};

export default function BeforeAfterComparison({
  originalUri,
  recoloredUri,
  aspectRatio = 3 / 4,
  onGestureStart,
  onGestureEnd,
}) {
  const [viewMode, setViewMode] = useState('split'); // 'split' | 'original' | 'recolored'
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [frameWidth, setFrameWidth] = useState(0);

  const latestRef = useRef({});
  latestRef.current = { frameWidth, onGestureStart, onGestureEnd };
  const originXRef = useRef(0);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        const { pageX, locationX } = evt.nativeEvent;
        originXRef.current = pageX - locationX;
        if (latestRef.current.onGestureStart) {
          latestRef.current.onGestureStart();
        }
        const w = latestRef.current.frameWidth;
        if (w > 0) {
          setSplitRatio(Math.max(0.05, Math.min(0.95, locationX / w)));
        }
      },
      onPanResponderMove: (evt) => {
        const w = latestRef.current.frameWidth;
        if (w > 0) {
          const relX = evt.nativeEvent.pageX - originXRef.current;
          setSplitRatio(Math.max(0.05, Math.min(0.95, relX / w)));
        }
      },
      onPanResponderRelease: () => {
        if (latestRef.current.onGestureEnd) {
          latestRef.current.onGestureEnd();
        }
      },
      onPanResponderTerminate: () => {
        if (latestRef.current.onGestureEnd) {
          latestRef.current.onGestureEnd();
        }
      },
    })
  ).current;

  const clampedRatio = Math.max(0.55, Math.min(1.4, aspectRatio || 3 / 4));
  const revealWidth = Math.round(frameWidth * splitRatio);

  return (
    <View style={styles.wrapper}>
      {/* Mode Switcher */}
      <View style={styles.modeRow}>
        {[
          { key: 'split', label: 'Split Slider' },
          { key: 'original', label: 'Original' },
          { key: 'recolored', label: 'Recolored' },
        ].map((item) => {
          const active = viewMode === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setViewMode(item.key)}
              style={[styles.modePill, active && styles.modePillActive]}
            >
              <Text
                style={[styles.modeText, active && styles.modeTextActive]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Comparison Viewport */}
      <View
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0) setFrameWidth(w);
        }}
        style={[styles.stage, { aspectRatio: clampedRatio }]}
        {...(viewMode === 'split' ? panResponder.panHandlers : {})}
      >
        {/* Base Layer: Recolored (or Original in original-only mode) */}
        <Image
          source={{
            uri: viewMode === 'original' ? originalUri : recoloredUri || originalUri,
          }}
          style={styles.fullImage}
          resizeMode="contain"
          accessibilityLabel={
            viewMode === 'original' ? 'Original garment photo' : 'Recolored garment photo'
          }
        />

        {/* Split Overlay Layer: Clipped Original on the Left */}
        {viewMode === 'split' && frameWidth > 0 && recoloredUri ? (
          <>
            <View
              pointerEvents="none"
              style={[styles.clipLeft, { width: revealWidth }]}
            >
              <Image
                source={{ uri: originalUri }}
                style={[styles.clippedImage, { width: frameWidth }]}
                resizeMode="contain"
              />
            </View>

            {/* Draggable Vertical Divider & Handle */}
            <View
              pointerEvents="none"
              style={[styles.dividerLine, { left: revealWidth - 1 }]}
            />
            <View
              pointerEvents="none"
              style={[styles.handleCircle, { left: revealWidth - 16 }]}
            >
              <Text style={styles.handleArrows}>‹ ›</Text>
            </View>

            <View pointerEvents="none" style={[styles.cornerBadge, styles.badgeLeft]}>
              <Text style={styles.cornerBadgeText}>ORIGINAL</Text>
            </View>
            <View pointerEvents="none" style={[styles.cornerBadge, styles.badgeRight]}>
              <Text style={styles.cornerBadgeText}>RECOLORED</Text>
            </View>
          </>
        ) : null}
      </View>

      {viewMode === 'split' ? (
        <Text style={styles.dragHint}>
          Drag across the photo to compare original and recolored garment.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 16,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  modePill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
  },
  modePillActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundy,
  },
  modeText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  modeTextActive: {
    color: COLORS.ivory,
  },
  stage: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.surface,
    position: 'relative',
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  clipLeft: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  clippedImage: {
    height: '100%',
  },
  dividerLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: COLORS.ivory,
    shadowColor: '#000000',
    shadowOpacity: 0.4,
    shadowRadius: 3,
  },
  handleCircle: {
    position: 'absolute',
    top: '50%',
    marginTop: -16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.burgundy,
    borderWidth: 2,
    borderColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 4,
  },
  handleArrows: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ivory,
    letterSpacing: 1,
  },
  cornerBadge: {
    position: 'absolute',
    bottom: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: COLORS.badgeBg,
  },
  badgeLeft: {
    left: 10,
  },
  badgeRight: {
    right: 10,
  },
  cornerBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.ivory,
  },
  dragHint: {
    fontSize: 11.5,
    color: COLORS.espresso,
    textAlign: 'center',
    marginTop: 7,
  },
});
