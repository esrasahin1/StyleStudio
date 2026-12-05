import { useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { hsvToHex } from '../utils/colorHarmony';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  charcoal: '#252525',
  surface: '#EFE8DC',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const SEGMENT_COUNT = 72;
const RING_THICKNESS = 29;
const SEGMENT_WIDTH = 14;
const THUMB_SIZE = 23;

// 6 brightness rows x 10 saturation cols for compact secondary shade selector
const SHADE_ROWS = [96, 82, 66, 50, 34, 16];
const SHADE_COLS = [6, 16, 26, 36, 46, 56, 66, 76, 86, 96];

export default function ColorPickerWheel({
  hue,
  saturation,
  brightness,
  onChangeHue,
  onChangeShade,
  onGestureStart,
  onGestureEnd,
  activeSlotLabel,
}) {
  const { width: screenWidth } = useWindowDimensions();
  const wheelSize = Math.min(252, Math.max(212, Math.floor(screenWidth - 88)));
  const wheelCenter = wheelSize / 2;
  const wheelRadius = wheelSize / 2 - RING_THICKNESS / 2 - 2;
  const centerCutoutSize = Math.round(wheelSize - RING_THICKNESS * 2 - 14);
  const innerDeadzoneRadius = centerCutoutSize / 2 - 6;

  const [padSize, setPadSize] = useState({ width: 0, height: 112 });

  // Latest props & layout refs so PanResponders never capture stale closures
  const latestRef = useRef({});
  latestRef.current = {
    onChangeHue,
    onChangeShade,
    onGestureStart,
    onGestureEnd,
    wheelCenter,
    innerDeadzoneRadius,
    padSize,
  };

  const wheelOriginRef = useRef({ x: 0, y: 0 });
  const padOriginRef = useRef({ x: 0, y: 0 });

  const hueSegments = useMemo(
    () =>
      Array.from({ length: SEGMENT_COUNT }, (_, index) => {
        const deg = (index * 360) / SEGMENT_COUNT;
        const rad = ((deg - 90) * Math.PI) / 180;
        const x = wheelCenter + wheelRadius * Math.cos(rad);
        const y = wheelCenter + wheelRadius * Math.sin(rad);
        return {
          deg,
          x,
          y,
          color: hsvToHex(deg, 92, 92),
        };
      }),
    [wheelCenter, wheelRadius]
  );

  const updateHueFromPoint = (relX, relY, ignoreDeadzone) => {
    const {
      wheelCenter: cx,
      innerDeadzoneRadius: deadR,
      onChangeHue: emitHue,
    } = latestRef.current;
    const dx = relX - cx;
    const dy = relY - cx;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (ignoreDeadzone && dist < deadR) {
      return false;
    }
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    const normalizedHue = Math.round((angle + 360) % 360) % 360;
    if (emitHue) {
      emitHue(normalizedHue);
    }
    return true;
  };

  const updateShadeFromPoint = (relX, relY) => {
    const { padSize: ps, onChangeShade: emitShade } = latestRef.current;
    if (!ps.width || !ps.height) {
      return;
    }
    const clampedX = Math.max(0, Math.min(ps.width, relX));
    const clampedY = Math.max(0, Math.min(ps.height, relY));
    const s = Math.max(0, Math.min(100, Math.round((clampedX / ps.width) * 100)));
    const v = Math.max(
      8,
      Math.min(100, Math.round((1 - clampedY / ps.height) * 100))
    );
    if (emitShade) {
      emitShade(s, v);
    }
  };

  const wheelPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const { wheelCenter: cx, innerDeadzoneRadius: deadR } =
          latestRef.current;
        const dx = locationX - cx;
        const dy = locationY - cx;
        return Math.sqrt(dx * dx + dy * dy) >= deadR;
      },
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        const { pageX, pageY, locationX, locationY } = evt.nativeEvent;
        wheelOriginRef.current = {
          x: pageX - locationX,
          y: pageY - locationY,
        };
        if (latestRef.current.onGestureStart) {
          latestRef.current.onGestureStart();
        }
        updateHueFromPoint(locationX, locationY, true);
      },
      onPanResponderMove: (evt) => {
        const { pageX, pageY } = evt.nativeEvent;
        const relX = pageX - wheelOriginRef.current.x;
        const relY = pageY - wheelOriginRef.current.y;
        // Clamp angle continuously to ring even when finger moves outside ring
        updateHueFromPoint(relX, relY, false);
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

  const shadePanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        const { pageX, pageY, locationX, locationY } = evt.nativeEvent;
        padOriginRef.current = {
          x: pageX - locationX,
          y: pageY - locationY,
        };
        if (latestRef.current.onGestureStart) {
          latestRef.current.onGestureStart();
        }
        updateShadeFromPoint(locationX, locationY);
      },
      onPanResponderMove: (evt) => {
        const { pageX, pageY } = evt.nativeEvent;
        const relX = pageX - padOriginRef.current.x;
        const relY = pageY - padOriginRef.current.y;
        updateShadeFromPoint(relX, relY);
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

  const currentHex = hsvToHex(hue, saturation, brightness);

  const thumbRad = ((hue - 90) * Math.PI) / 180;
  const thumbX = wheelCenter + wheelRadius * Math.cos(thumbRad) - THUMB_SIZE / 2;
  const thumbY = wheelCenter + wheelRadius * Math.sin(thumbRad) - THUMB_SIZE / 2;

  const shadeThumbLeft =
    padSize.width > 0
      ? Math.max(
          0,
          Math.min(
            padSize.width - THUMB_SIZE,
            (saturation / 100) * padSize.width - THUMB_SIZE / 2
          )
        )
      : 0;
  const shadeThumbTop =
    padSize.height > 0
      ? Math.max(
          0,
          Math.min(
            padSize.height - THUMB_SIZE,
            ((100 - brightness) / 100) * padSize.height - THUMB_SIZE / 2
          )
        )
      : 0;

  return (
    <View style={styles.wrapper}>
      {activeSlotLabel ? (
        <View style={styles.editingBanner}>
          <Text style={styles.editingBannerText}>{activeSlotLabel}</Text>
          <Text style={styles.editingHexPill}>{currentHex}</Text>
        </View>
      ) : null}

      {/* Primary Hero Control: Draggable Circular Hue Wheel */}
      <Text style={styles.subLabel}>1 · DRAG OR TAP COLOR WHEEL</Text>
      <View style={styles.wheelCenterWrap}>
        <View
          accessibilityRole="adjustable"
          accessibilityLabel="Draggable circular hue color wheel"
          style={[
            styles.wheelTouchArea,
            { width: wheelSize, height: wheelSize },
          ]}
          {...wheelPanResponder.panHandlers}
        >
          <View
            pointerEvents="none"
            style={[
              styles.wheelVisualLayer,
              { width: wheelSize, height: wheelSize },
            ]}
          >
            {hueSegments.map((seg) => (
              <View
                key={seg.deg}
                style={[
                  styles.hueSegment,
                  {
                    backgroundColor: seg.color,
                    left: seg.x - SEGMENT_WIDTH / 2,
                    top: seg.y - RING_THICKNESS / 2,
                    transform: [{ rotate: `${seg.deg}deg` }],
                  },
                ]}
              />
            ))}

            {/* Clean Center Preview: Live Swatch + HEX Only */}
            <View
              style={[
                styles.wheelCenterCutout,
                {
                  width: centerCutoutSize,
                  height: centerCutoutSize,
                  borderRadius: centerCutoutSize / 2,
                },
              ]}
            >
              <View
                style={[styles.centerSwatch, { backgroundColor: currentHex }]}
              />
              <Text style={styles.centerHex}>{currentHex}</Text>
            </View>

            {/* Hue Selection Thumb */}
            <View
              style={[
                styles.wheelThumb,
                {
                  left: thumbX,
                  top: thumbY,
                  backgroundColor: hsvToHex(hue, 92, 92),
                },
              ]}
            />
          </View>
        </View>
      </View>

      {/* Secondary Control: Compact Draggable Shade Pad */}
      <View style={styles.shadeSection}>
        <Text style={styles.subLabel}>2 · REFINE SHADE</Text>

        <View style={styles.axisRow}>
          <Text style={styles.axisLabel}>Light / Pastel</Text>
          <Text style={styles.axisLabel}>Vivid</Text>
        </View>

        <View
          accessibilityRole="adjustable"
          accessibilityLabel="Draggable color shade selector"
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            if (width > 0 && height > 0) {
              setPadSize({ width, height });
            }
          }}
          style={styles.shadePad}
          {...shadePanResponder.panHandlers}
        >
          <View pointerEvents="none" style={styles.shadeGrid}>
            {SHADE_ROWS.map((val) => (
              <View key={val} style={styles.shadeGridRow}>
                {SHADE_COLS.map((sat) => (
                  <View
                    key={`${val}-${sat}`}
                    style={[
                      styles.shadeCell,
                      { backgroundColor: hsvToHex(hue, sat, val) },
                    ]}
                  />
                ))}
              </View>
            ))}

            {padSize.width > 0 ? (
              <View
                style={[
                  styles.shadeThumb,
                  {
                    left: shadeThumbLeft,
                    top: shadeThumbTop,
                    backgroundColor: currentHex,
                  },
                ]}
              />
            ) : null}
          </View>
        </View>

        <View style={styles.axisRow}>
          <Text style={styles.axisLabel}>Muted / Dark</Text>
          <Text style={styles.axisLabel}>Deep</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 16,
    marginBottom: 22,
  },
  editingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    marginBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.sand,
  },
  editingBannerText: {
    fontFamily: SERIF_FONT,
    fontSize: 16,
    color: COLORS.charcoal,
  },
  editingHexPill: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.8,
    color: COLORS.burgundy,
    backgroundColor: COLORS.ivory,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  subLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.7,
    color: COLORS.espresso,
    marginBottom: 10,
  },
  wheelCenterWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  wheelTouchArea: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelVisualLayer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hueSegment: {
    position: 'absolute',
    width: SEGMENT_WIDTH,
    height: RING_THICKNESS,
    borderRadius: 5,
  },
  wheelCenterCutout: {
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  centerSwatch: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: COLORS.sand,
    marginBottom: 8,
  },
  centerHex: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.charcoal,
  },
  wheelThumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 3,
    borderColor: COLORS.ivory,
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 4,
  },
  shadeSection: {
    width: '100%',
  },
  axisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 3,
  },
  axisLabel: {
    fontSize: 10,
    color: COLORS.espresso,
    opacity: 0.85,
  },
  shadePad: {
    width: '100%',
    height: 112,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  shadeGrid: {
    flex: 1,
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  shadeGridRow: {
    flex: 1,
    flexDirection: 'row',
  },
  shadeCell: {
    flex: 1,
    height: '100%',
  },
  shadeThumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 3,
    borderColor: COLORS.ivory,
    shadowColor: '#000000',
    shadowOpacity: 0.32,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 4,
  },
});
