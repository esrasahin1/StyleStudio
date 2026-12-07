// Gesture-safe editorial slider for HumanForge 3D avatar morph controls inside iOS Modal + ScrollView.
// Two-phase directional intent lock:
// 1. Claims touchStart on the track strip (`onStartShouldSetPanResponder: () => true`) WITHOUT changing
//    the slider value, preventing iOS Modal UIScrollView from preemptively hijacking horizontal drags.
// 2. Once finger moves >= 5px:
//    - Horizontal intent (|dx| > |dy| * 1.1): locks slider drag, disables parent ScrollView via onDragStart,
//      and updates thumb at 60fps via local dragVal + relative dx.
//    - Vertical intent (|dy| >= |dx|): rejects slider drag without modifying value and yields termination
//      back to ScrollView.

import { useCallback, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

const SLIDER_DRAG_SENSITIVITY = 0.95;
const DIRECTION_LOCK_THRESHOLD = 5;

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.66)',
  burgundy: '#792F3D',
  charcoal: '#252525',
  cardSurface: '#EFE8DC',
};

export default function EditorialSlider({
  label,
  value,
  min,
  max,
  step = 0.02,
  onLiveChange,
  onStepCommit,
  onDragStart,
  onDragEnd,
}) {
  const trackWidthRef = useRef(1);
  const safeVal = Number.isFinite(value) ? value : min;
  const clamped = Math.max(min, Math.min(max, safeVal));

  // Local optimistic value while actively dragging for immediate 60fps thumb movement
  const [dragVal, setDragVal] = useState(null);
  const displayVal = dragVal !== null ? dragVal : clamped;

  const ratio = max > min ? (displayVal - min) / (max - min) : 0;
  const isBipolar = min < 0 && max > 0;
  const zeroRatio = isBipolar ? (0 - min) / (max - min) : 0;

  const currentValRef = useRef(displayVal);
  if (dragVal === null) {
    currentValRef.current = clamped;
  }
  const dragStartValRef = useRef(clamped);
  // 'none' | 'horizontal' | 'vertical'
  const gestureLockRef = useRef('none');

  const onLiveChangeRef = useRef(onLiveChange);
  const onDragStartRef = useRef(onDragStart);
  const onDragEndRef = useRef(onDragEnd);
  onLiveChangeRef.current = onLiveChange;
  onDragStartRef.current = onDragStart;
  onDragEndRef.current = onDragEnd;

  const computeValueFromDelta = useCallback(
    (startVal, dx) => {
      const width = Math.max(1, trackWidthRef.current);
      const deltaRatio = (dx / width) * SLIDER_DRAG_SENSITIVITY;
      const raw = startVal + deltaRatio * (max - min);
      const stepped = step > 0 ? Math.round(raw / step) * step : raw;
      const bounded = Math.max(min, Math.min(max, stepped));
      return Number(bounded.toFixed(3));
    },
    [min, max, step]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // Claim touch start ONLY on the slider track strip (never mutating value on touch down!)
        // so iOS Modal UIScrollView does not preemptively steal horizontal slider drags.
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: (_evt, g) =>
          gestureLockRef.current === 'horizontal' ||
          (Math.abs(g.dx) > DIRECTION_LOCK_THRESHOLD &&
            Math.abs(g.dx) > Math.abs(g.dy) * 1.1),
        onMoveShouldSetPanResponderCapture: (_evt, g) =>
          gestureLockRef.current === 'horizontal' ||
          (Math.abs(g.dx) > DIRECTION_LOCK_THRESHOLD &&
            Math.abs(g.dx) > Math.abs(g.dy) * 1.1),
        onShouldBlockNativeResponder: () => gestureLockRef.current !== 'vertical',
        onPanResponderTerminationRequest: () => gestureLockRef.current === 'vertical',
        onPanResponderGrant: () => {
          gestureLockRef.current = 'none';
          dragStartValRef.current = currentValRef.current;
        },
        onPanResponderMove: (_evt, g) => {
          const absX = Math.abs(g.dx);
          const absY = Math.abs(g.dy);

          if (gestureLockRef.current === 'none') {
            if (absX < DIRECTION_LOCK_THRESHOLD && absY < DIRECTION_LOCK_THRESHOLD) {
              return;
            }
            if (absX > absY * 1.1) {
              gestureLockRef.current = 'horizontal';
              setDragVal(dragStartValRef.current);
              if (onDragStartRef.current) {
                onDragStartRef.current();
              }
            } else {
              // Vertical intent: do NOT mutate slider value and allow ScrollView to take over
              gestureLockRef.current = 'vertical';
              return;
            }
          }

          if (gestureLockRef.current !== 'horizontal') {
            return;
          }

          const next = computeValueFromDelta(dragStartValRef.current, g.dx);
          if (next !== currentValRef.current) {
            currentValRef.current = next;
            setDragVal(next);
            if (onLiveChangeRef.current) {
              onLiveChangeRef.current(next);
            }
          }
        },
        onPanResponderRelease: (_evt, g) => {
          const wasHorizontal = gestureLockRef.current === 'horizontal';
          gestureLockRef.current = 'none';
          if (!wasHorizontal) {
            return;
          }
          const next = computeValueFromDelta(dragStartValRef.current, g.dx);
          if (next !== currentValRef.current) {
            currentValRef.current = next;
            if (onLiveChangeRef.current) {
              onLiveChangeRef.current(next);
            }
          }
          setDragVal(null);
          if (onDragEndRef.current) {
            onDragEndRef.current();
          }
        },
        onPanResponderTerminate: () => {
          const wasHorizontal = gestureLockRef.current === 'horizontal';
          gestureLockRef.current = 'none';
          if (!wasHorizontal) {
            return;
          }
          setDragVal(null);
          if (onDragEndRef.current) {
            onDragEndRef.current();
          }
        },
      }),
    [computeValueFromDelta]
  );

  const nudgeStep = Math.max(step, (max - min) * 0.08);
  const nudge = (delta) => {
    const raw = clamped + delta;
    const bounded = Math.max(min, Math.min(max, Number(raw.toFixed(3))));
    if (bounded !== clamped && onStepCommit) {
      onStepCommit(bounded);
    }
  };

  const fillLeftPct = isBipolar ? Math.min(ratio, zeroRatio) * 100 : 0;
  const fillWidthPct = isBipolar
    ? Math.abs(ratio - zeroRatio) * 100
    : ratio * 100;

  return (
    <View style={styles.sliderBlock}>
      <View style={styles.sliderHeader}>
        <Text style={styles.sliderLabel}>{label}</Text>
        <Text style={styles.sliderValue}>
          {isBipolar
            ? displayVal >= 0
              ? `+${Math.round(displayVal * 100)}`
              : `${Math.round(displayVal * 100)}`
            : `${Math.round(ratio * 100)}%`}
        </Text>
      </View>

      <View style={styles.sliderRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
          onPress={() => nudge(-nudgeStep)}
          hitSlop={6}
          style={({ pressed }) => [styles.nudgeBtn, pressed && styles.pressed]}
        >
          <Text style={styles.nudgeText}>−</Text>
        </Pressable>

        <View
          style={styles.trackHitArea}
          collapsable={false}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (w > 0) trackWidthRef.current = w;
          }}
          {...panResponder.panHandlers}
        >
          <View style={styles.trackBg} pointerEvents="none">
            {isBipolar ? (
              <View
                style={[styles.zeroTick, { left: `${zeroRatio * 100}%` }]}
                pointerEvents="none"
              />
            ) : null}
            <View
              style={[
                styles.trackFill,
                { left: `${fillLeftPct}%`, width: `${fillWidthPct}%` },
              ]}
              pointerEvents="none"
            />
          </View>
          <View
            style={[styles.thumb, { left: `${ratio * 100}%` }]}
            pointerEvents="none"
          />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
          onPress={() => nudge(nudgeStep)}
          hitSlop={6}
          style={({ pressed }) => [styles.nudgeBtn, pressed && styles.pressed]}
        >
          <Text style={styles.nudgeText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sliderBlock: {
    marginBottom: 12,
  },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sliderLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  sliderValue: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.espressoMuted,
  },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nudgeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nudgeText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.espresso,
    lineHeight: 18,
  },
  pressed: {
    opacity: 0.72,
  },
  trackHitArea: {
    flex: 1,
    height: 44,
    justifyContent: 'center',
  },
  trackBg: {
    height: 5,
    borderRadius: 2.5,
    backgroundColor: COLORS.sand,
    overflow: 'hidden',
  },
  trackFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: COLORS.burgundy,
  },
  zeroTick: {
    position: 'absolute',
    top: -1,
    bottom: -1,
    width: 2,
    marginLeft: -1,
    backgroundColor: COLORS.espressoMuted,
  },
  thumb: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    marginLeft: -11,
    backgroundColor: COLORS.ivory,
    borderWidth: 2,
    borderColor: COLORS.burgundy,
  },
});
