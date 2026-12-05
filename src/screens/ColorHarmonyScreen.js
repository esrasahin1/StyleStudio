import { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import ColorPickerWheel from '../components/ColorPickerWheel';
import {
  ANALOGOUS_SPREAD_OPTIONS,
  COMPLEMENTARY_MODE_OPTIONS,
  HARMONY_SEED_PRESETS,
  HARMONY_TYPES,
  TRIADIC_MODE_OPTIONS,
} from '../data/colorHarmonyGuideData';
import { canonicalHex, hexToHsv, hsvToHex } from '../utils/colorHarmony';
import {
  applyManualOverrides,
  generateHarmonyPalette,
} from '../utils/colorHarmonyGenerator';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandBorder: '#B8A38E',
  espresso: '#604638',
  burgundy: '#792F3D',
  burgundyTint: 'rgba(121, 47, 61, 0.07)',
  charcoal: '#252525',
  surface: '#EFE8DC',
  surfaceMuted: 'rgba(213, 197, 178, 0.24)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const INITIAL_BASE_HEX = '#792F3D'; // Signature Burgundy

export default function ColorHarmonyScreen({ onBack }) {
  const [harmonyType, setHarmonyType] = useState('monochromatic');
  const [baseHex, setBaseHex] = useState(INITIAL_BASE_HEX);
  const [analogousSpread, setAnalogousSpread] = useState(30);
  const [complementaryMode, setComplementaryMode] = useState('balanced');
  const [triadicMode, setTriadicMode] = useState('softened');
  const [manualOverrides, setManualOverrides] = useState({});
  const [activeSlotId, setActiveSlotId] = useState(null);
  const [pickerHsv, setPickerHsv] = useState(() => hexToHsv(INITIAL_BASE_HEX));
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const activeGuide =
    HARMONY_TYPES.find((item) => item.id === harmonyType) || HARMONY_TYPES[0];

  const generatedPalette = useMemo(() => {
    const options =
      harmonyType === 'analogous'
        ? { spreadDegrees: analogousSpread }
        : harmonyType === 'complementary'
          ? { mode: complementaryMode }
          : harmonyType === 'triadic'
            ? { mode: triadicMode }
            : {};
    return generateHarmonyPalette(harmonyType, baseHex, options);
  }, [harmonyType, baseHex, analogousSpread, complementaryMode, triadicMode]);

  const activePalette = useMemo(
    () => applyManualOverrides(generatedPalette, manualOverrides),
    [generatedPalette, manualOverrides]
  );

  const baseSlot =
    activePalette.colors.find((c) => c.isBase) || activePalette.colors[0];

  const editingSlot =
    activePalette.colors.find((c) => c.id === activeSlotId) || baseSlot;

  const handleSelectHarmonyType = (nextType) => {
    setHarmonyType(nextType);
    setManualOverrides({});
    setActiveSlotId(null);
    setPickerHsv(hexToHsv(baseHex));
  };

  const handleSelectSlot = (slot) => {
    setActiveSlotId(slot.id);
    setPickerHsv(hexToHsv(slot.hex));
  };

  const handleSelectSeedPreset = (hex) => {
    const normalized = canonicalHex(hex);
    setBaseHex(normalized);
    setManualOverrides({});
    setActiveSlotId(null);
    setPickerHsv(hexToHsv(normalized));
  };

  const applyPickerColor = (nextHsv) => {
    setPickerHsv(nextHsv);
    const nextHex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);

    if (editingSlot.isBase) {
      setBaseHex(nextHex);
      if (Object.keys(manualOverrides).length > 0) {
        setManualOverrides({});
      }
      return;
    }

    setManualOverrides((prev) => ({
      ...prev,
      [editingSlot.id]: nextHex,
    }));
  };

  const handleHueChange = (nextHue) => {
    applyPickerColor({ ...pickerHsv, h: nextHue });
  };

  const handleShadeChange = (nextSat, nextVal) => {
    applyPickerColor({ ...pickerHsv, s: nextSat, v: nextVal });
  };

  const handleResetToHarmony = () => {
    setManualOverrides({});
    const refreshedSlot =
      generatedPalette.colors.find((c) => c.id === editingSlot.id) || baseSlot;
    setPickerHsv(hexToHsv(refreshedSlot.hex));
  };

  const handleAnalogousSpread = (spread) => {
    setAnalogousSpread(spread);
    setManualOverrides({});
    if (!editingSlot.isBase) {
      setActiveSlotId(null);
      setPickerHsv(hexToHsv(baseHex));
    }
  };

  const handleComplementaryMode = (mode) => {
    setComplementaryMode(mode);
    setManualOverrides({});
    setActiveSlotId(null);
    setPickerHsv(hexToHsv(baseHex));
  };

  const handleTriadicMode = (mode) => {
    setTriadicMode(mode);
    setManualOverrides({});
    setActiveSlotId(null);
    setPickerHsv(hexToHsv(baseHex));
  };

  const activeSlotBannerLabel = editingSlot.isBase
    ? `Editing Base Color · ${editingSlot.name}`
    : `Customizing ${editingSlot.slotLabel} · ${editingSlot.name}`;

  return (
    <ScrollView
      scrollEnabled={scrollEnabled}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={styles.container}>
        {/* Back Navigation */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Discover"
          onPress={onBack}
          hitSlop={10}
          style={({ pressed }) => [
            styles.backRow,
            pressed && styles.backRowPressed,
          ]}
        >
          <Text style={styles.backArrow}>←</Text>
          <Text style={styles.backText}>Discover</Text>
        </Pressable>

        {/* Header */}
        <Text style={styles.eyebrow}>COLOR STUDIO · INTERACTIVE THEORY</Text>
        <Text style={styles.title}>Color Harmony</Text>
        <Text style={styles.description}>
          Explore how color relationships work in real outfits. Pick a base
          shade to generate a balanced palette, or tap any color below to refine
          it manually.
        </Text>

        {/* 1. Four Harmony Types Selector (2x2 Grid for clean iPhone layout) */}
        <View style={styles.harmonyGrid}>
          {HARMONY_TYPES.map((item) => {
            const isActive = item.id === harmonyType;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                onPress={() => handleSelectHarmonyType(item.id)}
                style={[
                  styles.harmonyTab,
                  isActive && styles.harmonyTabActive,
                ]}
              >
                <Text
                  style={[
                    styles.harmonyTabText,
                    isActive && styles.harmonyTabTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* 2. Context-Specific Controls (Spread / Contrast / Intensity) */}
        {harmonyType === 'analogous' ? (
          <View style={styles.modeBox}>
            <Text style={styles.modeLabel}>COLOR WHEEL SPREAD</Text>
            <View style={styles.modeRow}>
              {ANALOGOUS_SPREAD_OPTIONS.map((opt) => {
                const selected = analogousSpread === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => handleAnalogousSpread(opt.value)}
                    style={[
                      styles.modePill,
                      selected && styles.modePillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modePillText,
                        selected && styles.modePillTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {harmonyType === 'complementary' ? (
          <View style={styles.modeBox}>
            <Text style={styles.modeLabel}>COMPARE STYLING BALANCE</Text>
            <View style={styles.modeRow}>
              {COMPLEMENTARY_MODE_OPTIONS.map((opt) => {
                const selected = complementaryMode === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => handleComplementaryMode(opt.value)}
                    style={[
                      styles.modePill,
                      selected && styles.modePillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modePillText,
                        selected && styles.modePillTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {activePalette.comparisonNote ? (
              <Text style={styles.modeHint}>{activePalette.comparisonNote}</Text>
            ) : null}
          </View>
        ) : null}

        {harmonyType === 'triadic' ? (
          <View style={styles.modeBox}>
            <Text style={styles.modeLabel}>TRIADIC INTENSITY</Text>
            <View style={styles.modeRow}>
              {TRIADIC_MODE_OPTIONS.map((opt) => {
                const selected = triadicMode === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => handleTriadicMode(opt.value)}
                    style={[
                      styles.modePill,
                      selected && styles.modePillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modePillText,
                        selected && styles.modePillTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* 3. Live Interactive Palette Card */}
        <View style={styles.paletteCard}>
          <View style={styles.paletteHeaderRow}>
            <View style={styles.paletteHeaderText}>
              <Text style={styles.cardEyebrow}>{activeGuide.eyebrow}</Text>
              <Text style={styles.cardHeading}>{activeGuide.label} Palette</Text>
            </View>
            {activePalette.hasCustomOverrides ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reset to Harmony"
                onPress={handleResetToHarmony}
                style={({ pressed }) => [
                  styles.resetButton,
                  pressed && styles.resetButtonPressed,
                ]}
              >
                <Text style={styles.resetButtonText}>Reset to Harmony</Text>
              </Pressable>
            ) : null}
          </View>

          {/* Visual 60 / 30 / 10 Proportion Preview Strip */}
          <View style={styles.proportionBar}>
            {activePalette.outfit.roles.map((item) => (
              <View
                key={item.key}
                style={[
                  styles.proportionSegment,
                  {
                    backgroundColor: item.color.hex,
                    flex:
                      item.key === 'dominant'
                        ? 6
                        : item.key === 'secondary'
                          ? 3
                          : 1,
                  },
                ]}
              />
            ))}
          </View>

          <Text style={styles.tapInstruction}>
            Tap any swatch to edit it on the wheel below. Changing the Base
            Color recalculates the full harmony automatically.
          </Text>

          {/* Touchable Color Slots */}
          <View style={styles.slotStack}>
            {activePalette.colors.map((slot) => {
              const isEditing = slot.id === editingSlot.id;
              return (
                <Pressable
                  key={slot.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isEditing }}
                  accessibilityLabel={`Edit ${slot.slotLabel}: ${slot.name} ${slot.hex}`}
                  onPress={() => handleSelectSlot(slot)}
                  style={[
                    styles.slotRow,
                    isEditing && styles.slotRowActive,
                  ]}
                >
                  <View
                    style={[
                      styles.slotSwatch,
                      { backgroundColor: slot.hex },
                    ]}
                  />
                  <View style={styles.slotInfo}>
                    <View style={styles.slotTitleRow}>
                      <Text style={styles.slotName} numberOfLines={1}>
                        {slot.name}
                      </Text>
                      <Text style={styles.slotHex}>{slot.hex}</Text>
                    </View>
                    <Text style={styles.slotMeta} numberOfLines={1}>
                      {slot.slotLabel} · {slot.role.toUpperCase()}
                    </Text>
                  </View>

                  <View style={styles.slotBadges}>
                    {slot.isBase ? (
                      <View style={styles.baseBadge}>
                        <Text style={styles.baseBadgeText}>BASE</Text>
                      </View>
                    ) : slot.isCustom ? (
                      <View style={styles.customBadge}>
                        <Text style={styles.customBadgeText}>CUSTOM</Text>
                      </View>
                    ) : null}
                    {isEditing ? (
                      <View style={styles.editingDot} />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          {activePalette.neutralHint ? (
            <View style={styles.neutralHintBox}>
              <Text style={styles.neutralHintText}>
                {activePalette.neutralHint}
              </Text>
            </View>
          ) : null}
        </View>

        {/* 4. Quick-Start Fashion Seed Colors */}
        <View style={styles.presetSection}>
          <Text style={styles.sectionMiniLabel}>QUICK START BASE COLORS</Text>
          <View style={styles.presetRow}>
            {HARMONY_SEED_PRESETS.map((preset) => {
              const isCurrentBase =
                canonicalHex(baseHex) === canonicalHex(preset.hex);
              return (
                <Pressable
                  key={preset.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Start with ${preset.name}`}
                  onPress={() => handleSelectSeedPreset(preset.hex)}
                  style={[
                    styles.presetChip,
                    isCurrentBase && styles.presetChipActive,
                  ]}
                >
                  <View
                    style={[
                      styles.presetDot,
                      { backgroundColor: preset.hex },
                    ]}
                  />
                  <Text
                    style={[
                      styles.presetChipText,
                      isCurrentBase && styles.presetChipTextActive,
                    ]}
                  >
                    {preset.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 5. Unmodified Reusable ColorPickerWheel */}
        <ColorPickerWheel
          hue={pickerHsv.h}
          saturation={pickerHsv.s}
          brightness={pickerHsv.v}
          onChangeHue={handleHueChange}
          onChangeShade={handleShadeChange}
          onGestureStart={() => setScrollEnabled(false)}
          onGestureEnd={() => setScrollEnabled(true)}
          activeSlotLabel={activeSlotBannerLabel}
        />

        {/* 6. Real-World Outfit Application Card */}
        <View style={styles.editorialCard}>
          <Text style={styles.cardEyebrow}>REAL-LIFE OUTFIT GUIDE</Text>
          <Text style={styles.cardHeading}>How to Wear This Palette</Text>
          <Text style={styles.cardBody}>{activePalette.whyItWorks}</Text>

          <View style={styles.outfitRoleStack}>
            {activePalette.outfit.roles.map((item) => (
              <View key={item.key} style={styles.outfitRoleCard}>
                <View style={styles.outfitRoleTop}>
                  <View
                    style={[
                      styles.outfitSwatch,
                      { backgroundColor: item.color.hex },
                    ]}
                  />
                  <View style={styles.outfitRoleHeader}>
                    <Text style={styles.outfitRoleTitle}>
                      {item.roleLabel} · {item.suggestedShare}
                    </Text>
                    <Text style={styles.outfitColorName}>
                      {item.color.name} ({item.color.hex})
                    </Text>
                  </View>
                </View>
                <Text style={styles.outfitGarments}>{item.garments}</Text>
              </View>
            ))}
          </View>

          <View style={styles.proportionNoteBox}>
            <Text style={styles.proportionNoteText}>
              {activePalette.outfit.proportionNote}
            </Text>
          </View>
        </View>

        {/* 7. Plain-Language Educational Guide */}
        <View style={styles.editorialCard}>
          <Text style={styles.cardEyebrow}>PLAIN-LANGUAGE THEORY</Text>
          <Text style={styles.cardHeading}>
            Understanding {activeGuide.label}
          </Text>

          <View style={styles.eduStack}>
            <View style={styles.eduItem}>
              <Text style={styles.eduLabel}>WHAT IT MEANS</Text>
              <Text style={styles.eduBody}>
                {activeGuide.education.whatItMeans}
              </Text>
            </View>
            <View style={styles.eduItem}>
              <Text style={styles.eduLabel}>WHY THESE COLORS WORK</Text>
              <Text style={styles.eduBody}>
                {activeGuide.education.whyItWorks}
              </Text>
            </View>
            <View style={styles.eduItem}>
              <Text style={styles.eduLabel}>BEST OUTFIT USES</Text>
              <Text style={styles.eduBody}>
                {activeGuide.education.outfitUses}
              </Text>
            </View>
            <View style={styles.eduItem}>
              <Text style={styles.eduLabel}>HOW TO KEEP IT BALANCED</Text>
              <Text style={styles.eduBody}>
                {activeGuide.education.balanceTip}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 44,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingRight: 12,
    marginBottom: 14,
    borderRadius: 6,
  },
  backRowPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  backArrow: {
    fontSize: 18,
    color: COLORS.charcoal,
    marginRight: 7,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.3,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2.1,
    color: COLORS.burgundy,
    marginBottom: 6,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 31,
    lineHeight: 37,
    fontWeight: '400',
    color: COLORS.charcoal,
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.espresso,
    marginTop: 8,
    marginBottom: 18,
  },
  harmonyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
    marginBottom: 16,
  },
  harmonyTab: {
    width: '48.5%',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1.25,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  harmonyTabActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundy,
  },
  harmonyTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  harmonyTabTextActive: {
    color: COLORS.ivory,
  },
  modeBox: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 14,
    marginBottom: 16,
  },
  modeLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.espresso,
    marginBottom: 10,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modePill: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modePillActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
    borderWidth: 1.5,
  },
  modePillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  modePillTextActive: {
    color: COLORS.burgundy,
  },
  modeHint: {
    fontSize: 12.5,
    lineHeight: 18.5,
    color: COLORS.espresso,
    marginTop: 10,
  },
  paletteCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 16,
    marginBottom: 18,
  },
  paletteHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  paletteHeaderText: {
    flex: 1,
  },
  cardEyebrow: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
    marginBottom: 4,
  },
  cardHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 21,
    lineHeight: 26,
    color: COLORS.charcoal,
  },
  cardBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.espresso,
    marginTop: 6,
  },
  resetButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.ivory,
  },
  resetButtonPressed: {
    backgroundColor: COLORS.burgundyTint,
  },
  resetButtonText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  proportionBar: {
    flexDirection: 'row',
    height: 30,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sandBorder,
    marginBottom: 10,
  },
  proportionSegment: {
    height: '100%',
  },
  tapInstruction: {
    fontSize: 12,
    lineHeight: 17.5,
    color: COLORS.espresso,
    marginBottom: 12,
  },
  slotStack: {
    gap: 8,
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 11,
    borderRadius: 10,
    borderWidth: 1.25,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
    gap: 11,
  },
  slotRowActive: {
    borderWidth: 2,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
    padding: 10.25,
  },
  slotSwatch: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sandBorder,
  },
  slotInfo: {
    flex: 1,
    minWidth: 0,
  },
  slotTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  slotName: {
    flex: 1,
    fontFamily: SERIF_FONT,
    fontSize: 15.5,
    color: COLORS.charcoal,
  },
  slotHex: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.6,
    color: COLORS.espresso,
  },
  slotMeta: {
    fontSize: 11,
    color: COLORS.espresso,
    marginTop: 2,
  },
  slotBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  baseBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: COLORS.espresso,
  },
  baseBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.ivory,
  },
  customBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: COLORS.burgundy,
  },
  customBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.ivory,
  },
  editingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
  },
  neutralHintBox: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceMuted,
  },
  neutralHintText: {
    fontSize: 12,
    lineHeight: 17.5,
    color: COLORS.espresso,
  },
  presetSection: {
    marginBottom: 16,
  },
  sectionMiniLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.espresso,
    marginBottom: 10,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
  },
  presetChipActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
  },
  presetDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sandBorder,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  presetChipTextActive: {
    color: COLORS.burgundy,
  },
  editorialCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 18,
    marginBottom: 16,
  },
  outfitRoleStack: {
    gap: 10,
    marginTop: 14,
  },
  outfitRoleCard: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
    padding: 12,
  },
  outfitRoleTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  outfitSwatch: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sandBorder,
  },
  outfitRoleHeader: {
    flex: 1,
    minWidth: 0,
  },
  outfitRoleTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: COLORS.burgundy,
    textTransform: 'uppercase',
  },
  outfitColorName: {
    fontFamily: SERIF_FONT,
    fontSize: 15,
    color: COLORS.charcoal,
    marginTop: 1,
  },
  outfitGarments: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espresso,
  },
  proportionNoteBox: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  proportionNoteText: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.espresso,
    fontStyle: 'italic',
  },
  eduStack: {
    gap: 14,
    marginTop: 14,
  },
  eduItem: {
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  eduLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: COLORS.burgundy,
    marginBottom: 4,
  },
  eduBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.charcoal,
  },
});
