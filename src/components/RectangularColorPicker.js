// Dedicated rectangular full-spectrum color picker for Try Different Colors.
// Supports continuous touch & drag on a wide 2D Saturation/Brightness surface,
// continuous touch & drag on a wide horizontal Hue spectrum bar, live preview,
// arbitrary custom HEX input, and optional quick editorial suggestions.
// Does NOT modify or replace the existing circular ColorPickerWheel.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  isValidHexColor,
  normalizeStrictHex,
} from '../services/imageProcessing/contracts';
import { hexToHsv, hsvToHex } from '../utils/colorHarmony';
import { describeHexColor } from '../utils/colorHarmonyGenerator';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandBorder: '#B8A38E',
  espresso: '#604638',
  burgundy: '#792F3D',
  burgundyTint: 'rgba(121, 47, 61, 0.08)',
  charcoal: '#252525',
  surface: '#EFE8DC',
  error: '#9E2A2B',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

// 10 brightness rows x 14 saturation columns for smooth rectangular shade field
const BRIGHTNESS_STEPS = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10];
const SATURATION_STEPS = [0, 8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 94, 100];
const HUE_BAR_SEGMENTS = 36;
const THUMB_SIZE = 24;
const HUE_THUMB_WIDTH = 14;

const OPTIONAL_QUICK_SUGGESTIONS = [
  { name: 'Burgundy', hex: '#792F3D' },
  { name: 'Camel', hex: '#C8A986' },
  { name: 'Olive', hex: '#666E4C' },
  { name: 'Navy', hex: '#233044' },
  { name: 'Terracotta', hex: '#B66E52' },
  { name: 'Sage', hex: '#8C9685' },
  { name: 'Espresso', hex: '#604638' },
  { name: 'Ivory', hex: '#F5F0E8' },
];

export default function RectangularColorPicker({
  valueHex = '#792F3D',
  onChangeHex,
  onGestureStart,
  onGestureEnd,
  disabled = false,
}) {
  const normalizedValue = normalizeStrictHex(valueHex) || '#792F3D';
  const [hsv, setHsv] = useState(() => hexToHsv(normalizedValue));
  const [hexDraft, setHexDraft] = useState(normalizedValue);
  const [hexError, setHexError] = useState('');
  const [surfaceSize, setSurfaceSize] = useState({ width: 0, height: 164 });
  const [hueBarWidth, setHueBarWidth] = useState(0);

  // Sync external valueHex changes (e.g., reopening a saved experiment or reset)
  useEffect(() => {
    const currentFromHsv = hsvToHex(hsv.h, hsv.s, hsv.v);
    if (normalizedValue !== currentFromHsv) {
      setHsv(hexToHsv(normalizedValue));
    }
    setHexDraft(normalizedValue);
    setHexError('');
  }, [normalizedValue]);

  const latestRef = useRef({});
  latestRef.current = {
    hsv,
    surfaceSize,
    hueBarWidth,
    disabled,
    onChangeHex,
    onGestureStart,
    onGestureEnd,
  };

  const surfaceOriginRef = useRef({ x: 0, y: 0 });
  const hueOriginRef = useRef({ x: 0 });

  const emitHsv = (nextHsv) => {
    setHsv(nextHsv);
    const nextHex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
    setHexDraft(nextHex);
    setHexError('');
    if (latestRef.current.onChangeHex) {
      latestRef.current.onChangeHex(nextHex);
    }
  };

  const updateSurfaceFromPoint = (relX, relY) => {
    const { surfaceSize: sz, hsv: curr, disabled: isOff } = latestRef.current;
    if (isOff || !sz.width || !sz.height) return;
    const clampedX = Math.max(0, Math.min(sz.width, relX));
    const clampedY = Math.max(0, Math.min(sz.height, relY));
    const nextS = Math.max(0, Math.min(100, Math.round((clampedX / sz.width) * 100)));
    const nextV = Math.max(
      4,
      Math.min(100, Math.round((1 - clampedY / sz.height) * 100))
    );
    emitHsv({ h: curr.h, s: nextS, v: nextV });
  };

  const updateHueFromX = (relX) => {
    const { hueBarWidth: w, hsv: curr, disabled: isOff } = latestRef.current;
    if (isOff || !w) return;
    const clampedX = Math.max(0, Math.min(w, relX));
    const nextH = Math.max(0, Math.min(359, Math.round((clampedX / w) * 359)));
    emitHsv({ h: nextH, s: curr.s, v: curr.v });
  };

  const surfacePanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !latestRef.current.disabled,
      onMoveShouldSetPanResponder: () => !latestRef.current.disabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        const { pageX, pageY, locationX, locationY } = evt.nativeEvent;
        surfaceOriginRef.current = {
          x: pageX - locationX,
          y: pageY - locationY,
        };
        if (latestRef.current.onGestureStart) {
          latestRef.current.onGestureStart();
        }
        updateSurfaceFromPoint(locationX, locationY);
      },
      onPanResponderMove: (evt) => {
        const { pageX, pageY } = evt.nativeEvent;
        updateSurfaceFromPoint(
          pageX - surfaceOriginRef.current.x,
          pageY - surfaceOriginRef.current.y
        );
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

  const huePanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !latestRef.current.disabled,
      onMoveShouldSetPanResponder: () => !latestRef.current.disabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        const { pageX, locationX } = evt.nativeEvent;
        hueOriginRef.current = { x: pageX - locationX };
        if (latestRef.current.onGestureStart) {
          latestRef.current.onGestureStart();
        }
        updateHueFromX(locationX);
      },
      onPanResponderMove: (evt) => {
        const { pageX } = evt.nativeEvent;
        updateHueFromX(pageX - hueOriginRef.current.x);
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

  const hueSegments = useMemo(
    () =>
      Array.from({ length: HUE_BAR_SEGMENTS }, (_, i) => ({
        hue: Math.round((i * 360) / HUE_BAR_SEGMENTS),
        color: hsvToHex((i * 360) / HUE_BAR_SEGMENTS, 95, 95),
      })),
    []
  );

  const currentHex = hsvToHex(hsv.h, hsv.s, hsv.v);
  const colorInfo = describeHexColor(currentHex);

  const handleHexInputChange = (text) => {
    const cleaned = text.toUpperCase().replace(/[^#0-9A-F]/g, '').slice(0, 7);
    setHexDraft(cleaned);
    if (cleaned.length === 0) {
      setHexError('');
      return;
    }
    const candidate = cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
    if (/^#[0-9A-F]{6}$/.test(candidate)) {
      const normalized = normalizeStrictHex(candidate);
      setHsv(hexToHsv(normalized));
      setHexError('');
      if (onChangeHex) {
        onChangeHex(normalized);
      }
    } else if (cleaned.replace('#', '').length === 6) {
      setHexError('Enter a valid 6-digit HEX code (e.g. #792F3D).');
    } else {
      setHexError('');
    }
  };

  const handleHexSubmit = () => {
    if (!isValidHexColor(hexDraft)) {
      setHexError('Enter a valid HEX color like #792F3D.');
      return;
    }
    const normalized = normalizeStrictHex(hexDraft);
    setHexDraft(normalized);
    setHexError('');
    setHsv(hexToHsv(normalized));
    if (onChangeHex) {
      onChangeHex(normalized);
    }
  };

  const handleSelectQuickSuggestion = (hex) => {
    if (disabled) return;
    const normalized = normalizeStrictHex(hex);
    if (!normalized) return;
    setHsv(hexToHsv(normalized));
    setHexDraft(normalized);
    setHexError('');
    if (onChangeHex) {
      onChangeHex(normalized);
    }
  };

  const thumbLeft =
    surfaceSize.width > 0
      ? Math.max(
          0,
          Math.min(
            surfaceSize.width - THUMB_SIZE,
            (hsv.s / 100) * surfaceSize.width - THUMB_SIZE / 2
          )
        )
      : 0;
  const thumbTop =
    surfaceSize.height > 0
      ? Math.max(
          0,
          Math.min(
            surfaceSize.height - THUMB_SIZE,
            ((100 - hsv.v) / 100) * surfaceSize.height - THUMB_SIZE / 2
          )
        )
      : 0;

  const hueThumbLeft =
    hueBarWidth > 0
      ? Math.max(
          0,
          Math.min(
            hueBarWidth - HUE_THUMB_WIDTH,
            (hsv.h / 359) * hueBarWidth - HUE_THUMB_WIDTH / 2
          )
        )
      : 0;

  return (
    <View style={[styles.card, disabled && styles.cardDisabled]}>
      {/* Live Preview Header */}
      <View style={styles.previewRow}>
        <View
          style={[styles.liveSwatch, { backgroundColor: currentHex }]}
          accessibilityLabel={`Selected color preview ${currentHex}`}
        />
        <View style={styles.previewMeta}>
          <Text style={styles.eyebrow}>SELECTED GARMENT COLOR</Text>
          <Text style={styles.colorName} numberOfLines={1}>
            {colorInfo.name}
          </Text>
        </View>
        <View style={styles.hexBadge}>
          <Text style={styles.hexBadgeText}>{currentHex}</Text>
        </View>
      </View>

      {/* Wide Rectangular Saturation x Brightness Field */}
      <Text style={styles.subLabel}>1 · DRAG OR TAP TO CHOOSE SHADE</Text>
      <View
        accessibilityRole="adjustable"
        accessibilityLabel="Rectangular saturation and brightness color picker"
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) {
            setSurfaceSize({ width, height });
          }
        }}
        style={styles.surfaceBox}
        {...surfacePanResponder.panHandlers}
      >
        <View pointerEvents="none" style={styles.surfaceGrid}>
          {BRIGHTNESS_STEPS.map((val) => (
            <View key={val} style={styles.surfaceRow}>
              {SATURATION_STEPS.map((sat) => (
                <View
                  key={`${val}-${sat}`}
                  style={[
                    styles.surfaceCell,
                    { backgroundColor: hsvToHex(hsv.h, sat, val) },
                  ]}
                />
              ))}
            </View>
          ))}

          {surfaceSize.width > 0 ? (
            <View
              style={[
                styles.surfaceThumb,
                {
                  left: thumbLeft,
                  top: thumbTop,
                  backgroundColor: currentHex,
                },
              ]}
            />
          ) : null}
        </View>
      </View>

      <View style={styles.axisRow}>
        <Text style={styles.axisText}>Soft / Neutral</Text>
        <Text style={styles.axisText}>Rich / Vivid</Text>
      </View>

      {/* Wide Horizontal Full-Spectrum Hue Bar */}
      <Text style={styles.subLabel}>2 · SLIDE HUE SPECTRUM</Text>
      <View
        accessibilityRole="adjustable"
        accessibilityLabel="Horizontal full hue spectrum slider"
        onLayout={(e) => {
          const { width } = e.nativeEvent.layout;
          if (width > 0) {
            setHueBarWidth(width);
          }
        }}
        style={styles.hueBar}
        {...huePanResponder.panHandlers}
      >
        <View pointerEvents="none" style={styles.hueBarSegments}>
          {hueSegments.map((seg) => (
            <View
              key={seg.hue}
              style={[styles.hueSegment, { backgroundColor: seg.color }]}
            />
          ))}
          {hueBarWidth > 0 ? (
            <View
              style={[
                styles.hueThumb,
                {
                  left: hueThumbLeft,
                  backgroundColor: hsvToHex(hsv.h, 95, 95),
                },
              ]}
            />
          ) : null}
        </View>
      </View>

      {/* Arbitrary Custom HEX Input */}
      <View style={styles.hexInputSection}>
        <Text style={styles.subLabel}>3 · CUSTOM HEX CODE</Text>
        <View style={styles.hexInputRow}>
          <TextInput
            value={hexDraft}
            onChangeText={handleHexInputChange}
            onSubmitEditing={handleHexSubmit}
            onBlur={handleHexSubmit}
            editable={!disabled}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="#792F3D"
            placeholderTextColor={COLORS.sandBorder}
            maxLength={7}
            returnKeyType="done"
            accessibilityLabel="Custom HEX color input"
            style={styles.hexInput}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Apply custom HEX color"
            onPress={handleHexSubmit}
            disabled={disabled}
            style={({ pressed }) => [
              styles.applyHexBtn,
              pressed && styles.applyHexBtnPressed,
            ]}
          >
            <Text style={styles.applyHexText}>Apply</Text>
          </Pressable>
        </View>
        {hexError ? <Text style={styles.hexErrorText}>{hexError}</Text> : null}
      </View>

      {/* Optional Quick Suggestions */}
      <View style={styles.quickSection}>
        <Text style={styles.subLabel}>OPTIONAL QUICK SUGGESTIONS</Text>
        <View style={styles.quickRow}>
          {OPTIONAL_QUICK_SUGGESTIONS.map((item) => {
            const isSelected = currentHex === item.hex;
            return (
              <Pressable
                key={item.hex}
                accessibilityRole="button"
                accessibilityLabel={`Quick color ${item.name} ${item.hex}`}
                onPress={() => handleSelectQuickSuggestion(item.hex)}
                disabled={disabled}
                style={[
                  styles.quickChip,
                  isSelected && styles.quickChipSelected,
                ]}
              >
                <View
                  style={[styles.quickDot, { backgroundColor: item.hex }]}
                />
                <Text
                  style={[
                    styles.quickLabel,
                    isSelected && styles.quickLabelSelected,
                  ]}
                >
                  {item.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 16,
    marginBottom: 18,
  },
  cardDisabled: {
    opacity: 0.65,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 14,
    marginBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.sand,
  },
  liveSwatch: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.sandBorder,
  },
  previewMeta: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: COLORS.espresso,
  },
  colorName: {
    fontFamily: SERIF_FONT,
    fontSize: 18,
    color: COLORS.charcoal,
    marginTop: 2,
  },
  hexBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
  },
  hexBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: COLORS.burgundy,
  },
  subLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: COLORS.espresso,
    marginBottom: 8,
  },
  surfaceBox: {
    width: '100%',
    height: 164,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.sandBorder,
  },
  surfaceGrid: {
    flex: 1,
  },
  surfaceRow: {
    flex: 1,
    flexDirection: 'row',
  },
  surfaceCell: {
    flex: 1,
  },
  surfaceThumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 4,
  },
  axisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 5,
    marginBottom: 14,
  },
  axisText: {
    fontSize: 10.5,
    color: COLORS.espresso,
  },
  hueBar: {
    width: '100%',
    height: 30,
    borderRadius: 15,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.sandBorder,
    marginBottom: 16,
  },
  hueBarSegments: {
    flex: 1,
    flexDirection: 'row',
  },
  hueSegment: {
    flex: 1,
    height: '100%',
  },
  hueThumb: {
    position: 'absolute',
    top: 2,
    width: HUE_THUMB_WIDTH,
    height: 24,
    borderRadius: 7,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  hexInputSection: {
    marginBottom: 14,
  },
  hexInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  hexInput: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    borderWidth: 1.25,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 1,
    color: COLORS.charcoal,
  },
  applyHexBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyHexBtnPressed: {
    opacity: 0.85,
  },
  applyHexText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ivory,
  },
  hexErrorText: {
    fontSize: 11.5,
    color: COLORS.error,
    marginTop: 5,
  },
  quickSection: {
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
  },
  quickChipSelected: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
  },
  quickDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sandBorder,
  },
  quickLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  quickLabelSelected: {
    color: COLORS.burgundy,
  },
});
