import { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import ColorPickerWheel from '../components/ColorPickerWheel';
import { CHALLENGE_COLORS } from '../data/colorStudio';
import {
  canonicalHex,
  evaluateThreeLayerHarmony,
  hexToHsv,
  hsvToHex,
} from '../utils/colorHarmony';
import { normalizeColorSignature } from '../utils/localStorage';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  charcoal: '#252525',
  surface: '#EFE8DC',
  surfaceMuted: 'rgba(213, 197, 178, 0.22)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const MIN_COLORS = 2;
const MAX_COLORS = 5;

function findPresetByHex(hex) {
  const target = canonicalHex(hex);
  return CHALLENGE_COLORS.find((c) => canonicalHex(c.hex) === target) || null;
}

function createColorEntryFromHex(hex) {
  const normalized = canonicalHex(hex);
  const preset = findPresetByHex(normalized);
  if (preset) {
    return {
      ...preset,
      hex: normalized,
    };
  }
  return {
    id: normalized,
    name: normalized,
    hex: normalized,
  };
}

const INITIAL_COLORS = [
  createColorEntryFromHex('#F5F0E8'),
  createColorEntryFromHex('#C8A986'),
  createColorEntryFromHex('#792F3D'),
];

function formatRelationshipLabel(relationship) {
  if (!relationship || typeof relationship !== 'string') return '';
  return relationship
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export default function ColorMatchChallengeScreen({
  onBack,
  savedCombinations = [],
  onSaveCombination,
  onDeleteCombination,
  personalColorProfile = null,
  onOpenPersonalColorAnalysis,
}) {
  const [selectedColors, setSelectedColors] = useState(INITIAL_COLORS);
  const [editingIndex, setEditingIndex] = useState(2);
  const [pickerHsv, setPickerHsv] = useState(() =>
    hexToHsv(INITIAL_COLORS[2].hex)
  );
  const [result, setResult] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [scrollEnabled, setScrollEnabled] = useState(true);

  useEffect(() => {
    setResult((prev) => {
      if (!prev) return prev;
      return evaluateThreeLayerHarmony(selectedColors, personalColorProfile);
    });
  }, [personalColorProfile]);

  const canCheck =
    selectedColors.length >= MIN_COLORS && selectedColors.length <= MAX_COLORS;

  const hasHexDuplicate = (hex, ignoreIndex = -1) => {
    const target = canonicalHex(hex);
    return selectedColors.some(
      (item, idx) => idx !== ignoreIndex && canonicalHex(item.hex) === target
    );
  };

  const syncPickerToColor = (colorObj) => {
    if (colorObj && colorObj.hex) {
      setPickerHsv(hexToHsv(colorObj.hex));
    }
  };

  const applyHexToActiveSlot = (nextHsv) => {
    setPickerHsv(nextHsv);
    const nextHex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
    setResult(null);

    if (selectedColors.length === 0) {
      const created = createColorEntryFromHex(nextHex);
      setSelectedColors([created]);
      setEditingIndex(0);
      setStatusMessage('');
      return;
    }

    const targetIndex =
      editingIndex >= 0 && editingIndex < selectedColors.length
        ? editingIndex
        : 0;

    if (hasHexDuplicate(nextHex, targetIndex)) {
      setStatusMessage(
        `${nextHex} is already in your palette. Pick a distinct shade.`
      );
      return;
    }

    const updated = createColorEntryFromHex(nextHex);
    setSelectedColors((prev) =>
      prev.map((item, idx) => (idx === targetIndex ? updated : item))
    );
    setStatusMessage('');
  };

  const handleHueChange = (nextHue) => {
    applyHexToActiveSlot({ ...pickerHsv, h: nextHue });
  };

  const handleShadeChange = (nextSat, nextVal) => {
    applyHexToActiveSlot({ ...pickerHsv, s: nextSat, v: nextVal });
  };

  const handleSelectSlot = (index) => {
    setEditingIndex(index);
    syncPickerToColor(selectedColors[index]);
    setStatusMessage('');
  };

  const handleAddColorSlot = () => {
    setResult(null);
    if (selectedColors.length >= MAX_COLORS) {
      setStatusMessage(
        `You can select up to ${MAX_COLORS} colors. Tap a color slot to edit or remove it.`
      );
      return;
    }

    // Choose a distinct starting color based on the current hue shifted by 50°
    let candidateHue = (pickerHsv.h + 50) % 360;
    let candidateHex = hsvToHex(candidateHue, 48, 72);
    let attempts = 0;
    while (hasHexDuplicate(candidateHex) && attempts < 12) {
      candidateHue = (candidateHue + 30) % 360;
      candidateHex = hsvToHex(candidateHue, 48, 72);
      attempts += 1;
    }

    const newColor = createColorEntryFromHex(candidateHex);
    const nextIndex = selectedColors.length;
    setSelectedColors((prev) => [...prev, newColor]);
    setEditingIndex(nextIndex);
    setPickerHsv(hexToHsv(newColor.hex));
    setStatusMessage('');
  };

  const handleRemoveSlot = (indexToRemove) => {
    setResult(null);
    setStatusMessage('');
    const nextColors = selectedColors.filter((_, idx) => idx !== indexToRemove);
    setSelectedColors(nextColors);

    if (nextColors.length === 0) {
      setEditingIndex(0);
      return;
    }

    const nextIndex = Math.min(
      editingIndex === indexToRemove
        ? Math.max(0, indexToRemove - 1)
        : editingIndex > indexToRemove
          ? editingIndex - 1
          : editingIndex,
      nextColors.length - 1
    );
    setEditingIndex(nextIndex);
    syncPickerToColor(nextColors[nextIndex]);
  };

  const handleQuickPresetPress = (preset) => {
    setResult(null);
    const presetHex = canonicalHex(preset.hex);
    const existingIdx = selectedColors.findIndex(
      (item) => canonicalHex(item.hex) === presetHex
    );

    if (existingIdx !== -1) {
      setEditingIndex(existingIdx);
      syncPickerToColor(selectedColors[existingIdx]);
      setStatusMessage(
        `${preset.name} (${presetHex}) is already in slot ${existingIdx + 1}.`
      );
      return;
    }

    const entry = createColorEntryFromHex(presetHex);
    if (selectedColors.length < MAX_COLORS) {
      const nextIdx = selectedColors.length;
      setSelectedColors((prev) => [...prev, entry]);
      setEditingIndex(nextIdx);
      syncPickerToColor(entry);
      setStatusMessage('');
      return;
    }

    const targetIdx =
      editingIndex >= 0 && editingIndex < selectedColors.length
        ? editingIndex
        : selectedColors.length - 1;
    setSelectedColors((prev) =>
      prev.map((item, idx) => (idx === targetIdx ? entry : item))
    );
    syncPickerToColor(entry);
    setStatusMessage(`Replaced Color ${targetIdx + 1} with ${preset.name}.`);
  };

  const handleClearSelection = () => {
    setSelectedColors([]);
    setEditingIndex(0);
    setResult(null);
    setStatusMessage('');
  };

  const handleCheckHarmony = () => {
    if (!canCheck) {
      setStatusMessage(
        `Select between ${MIN_COLORS} and ${MAX_COLORS} colors to check harmony.`
      );
      return;
    }
    const evaluation = evaluateThreeLayerHarmony(
      selectedColors,
      personalColorProfile
    );
    if (!evaluation) {
      setStatusMessage(
        `Select between ${MIN_COLORS} and ${MAX_COLORS} distinct valid colors to check harmony.`
      );
      return;
    }
    setResult(evaluation);
    setStatusMessage('');
  };

  const handleSave = () => {
    if (!canCheck) {
      setStatusMessage(
        `Select between ${MIN_COLORS} and ${MAX_COLORS} colors before saving.`
      );
      return;
    }

    const evaluation =
      result || evaluateThreeLayerHarmony(selectedColors, personalColorProfile);
    if (!evaluation) {
      setStatusMessage(
        `Select between ${MIN_COLORS} and ${MAX_COLORS} distinct valid colors before saving.`
      );
      return;
    }
    if (!result) {
      setResult(evaluation);
    }

    const signature = normalizeColorSignature(selectedColors);
    const alreadySaved = savedCombinations.some(
      (entry) => normalizeColorSignature(entry.colors) === signature
    );

    if (alreadySaved) {
      setStatusMessage('This color combination is already saved below.');
      return;
    }

    if (onSaveCombination) {
      const personalAvail = Boolean(
        evaluation.personalCompatibility &&
          evaluation.personalCompatibility.available &&
          typeof evaluation.personalCompatibility.score === 'number'
      );
      onSaveCombination({
        id: `${Date.now()}`,
        signature,
        colors: selectedColors,
        score: evaluation.overallSummary.score,
        label: evaluation.overallSummary.label,
        layers: {
          colorTheory: evaluation.colorTheory.score,
          fashionHarmony: evaluation.fashionHarmony.score,
          personalCompatibility: personalAvail
            ? evaluation.personalCompatibility.score
            : null,
          personalCompatibilityIncluded:
            evaluation.overallSummary.personalCompatibilityIncluded,
        },
      });
      setStatusMessage('Saved locally on this device.');
    }
  };

  const handleLoadSaved = (entry) => {
    const restoredColors = entry.colors.map((c) =>
      createColorEntryFromHex(c.hex)
    );
    setSelectedColors(restoredColors);
    setEditingIndex(0);
    if (restoredColors.length > 0) {
      syncPickerToColor(restoredColors[0]);
    }
    setResult(evaluateThreeLayerHarmony(restoredColors, personalColorProfile));
    setStatusMessage('Loaded saved palette into the preview.');
  };

  const activeSlotLabel =
    selectedColors.length > 0
      ? `Editing Color ${Math.min(editingIndex, selectedColors.length - 1) + 1} of ${selectedColors.length}`
      : 'Tap wheel or shade to start Color 1';

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
      scrollEnabled={scrollEnabled}
    >
      <View style={styles.container}>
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
        <Text style={styles.eyebrow}>COLOR STUDIO · INTERACTIVE</Text>
        <Text style={styles.title}>Color Match Challenge</Text>
        <Text style={styles.description}>
          Compose 2 to 5 custom shades using the color wheel and shade pad,
          check how they harmonize, and save favorite palettes locally.
        </Text>

        {/* Live Selected Palette Slots */}
        <View style={styles.previewCard}>
          <View style={styles.previewHeader}>
            <Text style={styles.sectionLabel}>
              YOUR PALETTE ({selectedColors.length}/{MAX_COLORS})
            </Text>
            <View style={styles.previewHeaderActions}>
              {selectedColors.length < MAX_COLORS ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add new color slot"
                  onPress={handleAddColorSlot}
                  hitSlop={8}
                  style={styles.addSlotBtn}
                >
                  <Text style={styles.addSlotText}>+ Add Color</Text>
                </Pressable>
              ) : null}
              {selectedColors.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear selected colors"
                  onPress={handleClearSelection}
                  hitSlop={8}
                >
                  <Text style={styles.clearLink}>Clear</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          {selectedColors.length > 0 ? (
            <View style={styles.slotList}>
              {selectedColors.map((color, index) => {
                const isEditing = index === editingIndex;
                const hexCode = canonicalHex(color.hex);
                return (
                  <View
                    key={`${hexCode}-${index}`}
                    style={[
                      styles.slotItem,
                      isEditing && styles.slotItemActive,
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: isEditing }}
                      accessibilityLabel={`Edit color ${index + 1}, ${hexCode}`}
                      onPress={() => handleSelectSlot(index)}
                      style={styles.slotSelectArea}
                    >
                      <View
                        style={[
                          styles.slotSwatch,
                          { backgroundColor: hexCode },
                        ]}
                      />
                      <View style={styles.slotMeta}>
                        <Text style={styles.slotHex} numberOfLines={1}>
                          {hexCode}
                        </Text>
                        <Text style={styles.slotCaption} numberOfLines={1}>
                          {isEditing
                            ? 'Editing'
                            : color.name !== hexCode
                              ? color.name
                              : `Color ${index + 1}`}
                        </Text>
                      </View>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove color ${hexCode}`}
                      onPress={() => handleRemoveSlot(index)}
                      hitSlop={8}
                      style={styles.slotRemoveBtn}
                    >
                      <Text style={styles.slotRemoveText}>×</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyStrip}>
              <Text style={styles.emptyStripText}>
                Tap the color wheel or "+ Add Color" to build a 2–5 color
                palette.
              </Text>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Check Color Harmony"
            onPress={handleCheckHarmony}
            style={({ pressed }) => [
              styles.primaryButton,
              !canCheck && styles.primaryButtonDisabled,
              pressed && canCheck && styles.primaryButtonPressed,
            ]}
          >
            <Text style={styles.primaryButtonText}>Check Color Harmony</Text>
          </Pressable>

          {statusMessage ? (
            <Text style={styles.statusMessage}>{statusMessage}</Text>
          ) : null}
        </View>

        {/* Three-Layer Harmony Result */}
        {result ? (
          <View style={styles.resultCard}>
            <View style={styles.resultHeader}>
              <View style={styles.resultHeaderText}>
                <Text style={styles.resultEyebrow}>OVERALL STYLING SCORE</Text>
                <Text style={styles.resultLabel}>
                  {result.overallSummary.label}
                </Text>
                <Text style={styles.resultSubnote}>
                  {result.overallSummary.personalCompatibilityIncluded
                    ? 'Includes Personal Style Fit'
                    : 'Based on Color Theory & Fashion Harmony'}
                </Text>
              </View>
              <View style={styles.scoreBadge}>
                <Text style={styles.scoreValue}>
                  {result.overallSummary.score}
                </Text>
                <Text style={styles.scoreOutOf}>/100</Text>
              </View>
            </View>

            <View style={styles.scoreBarTrack}>
              <View
                style={[
                  styles.scoreBarFill,
                  { width: `${result.overallSummary.score}%` },
                ]}
              />
            </View>

            {/* Layer 1: Color Theory */}
            <View style={styles.layerBox}>
              <View style={styles.layerHeader}>
                <View style={styles.layerTitleGroup}>
                  <Text style={styles.layerTitle}>COLOR THEORY</Text>
                  <Text style={styles.layerTag}>
                    {formatRelationshipLabel(result.colorTheory.relationship)}
                  </Text>
                </View>
                <Text style={styles.layerScore}>
                  {result.colorTheory.score}/100
                </Text>
              </View>
              <View style={styles.layerBarTrack}>
                <View
                  style={[
                    styles.layerBarFill,
                    { width: `${result.colorTheory.score}%` },
                  ]}
                />
              </View>
              {result.colorTheory.reasons[0] ? (
                <Text style={styles.layerReason}>
                  {result.colorTheory.reasons[0]}
                </Text>
              ) : null}
            </View>

            {/* Layer 2: Fashion Harmony */}
            <View style={styles.layerBox}>
              <View style={styles.layerHeader}>
                <View style={styles.layerTitleGroup}>
                  <Text style={styles.layerTitle}>FASHION HARMONY</Text>
                  <Text style={styles.layerTag}>
                    {result.fashionHarmony.label}
                  </Text>
                </View>
                <Text style={styles.layerScore}>
                  {result.fashionHarmony.score}/100
                </Text>
              </View>
              <View style={styles.layerBarTrack}>
                <View
                  style={[
                    styles.layerBarFillEspresso,
                    { width: `${result.fashionHarmony.score}%` },
                  ]}
                />
              </View>
              {result.fashionHarmony.reasons[0] ? (
                <Text style={styles.layerReason}>
                  {result.fashionHarmony.reasons[0]}
                </Text>
              ) : null}
            </View>

            {/* Layer 3: Personal Style Compatibility */}
            <View style={[styles.layerBox, styles.layerBoxLast]}>
              <View style={styles.layerHeader}>
                <View style={styles.layerTitleGroup}>
                  <Text style={styles.layerTitle}>
                    PERSONAL STYLE COMPATIBILITY
                  </Text>
                  {result.personalCompatibility.available ? (
                    <Text style={styles.layerTag}>
                      {result.personalCompatibility.label}
                    </Text>
                  ) : null}
                </View>
                {result.personalCompatibility.available ? (
                  <Text style={styles.layerScore}>
                    {result.personalCompatibility.score}/100
                  </Text>
                ) : null}
              </View>

              {result.personalCompatibility.available ? (
                <>
                  <View style={styles.layerBarTrack}>
                    <View
                      style={[
                        styles.layerBarFill,
                        { width: `${result.personalCompatibility.score}%` },
                      ]}
                    />
                  </View>
                  {result.personalCompatibility.reasons[0] ? (
                    <Text style={styles.layerReason}>
                      {result.personalCompatibility.reasons[0]}
                    </Text>
                  ) : null}
                  {result.personalCompatibility.confidence &&
                  result.personalCompatibility.confidence.level !== 'high' &&
                  result.personalCompatibility.confidence.note ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        result.personalCompatibility.confidence.note
                      }
                      onPress={onOpenPersonalColorAnalysis}
                      disabled={!onOpenPersonalColorAnalysis}
                      hitSlop={6}
                      style={({ pressed }) => [
                        styles.confidenceNoteBtn,
                        pressed && styles.confidenceNoteBtnPressed,
                      ]}
                    >
                      <Text style={styles.confidenceNoteText}>
                        {result.personalCompatibility.confidence.note}
                      </Text>
                    </Pressable>
                  ) : null}
                </>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Not Set — Take Personal Color Analysis"
                  onPress={onOpenPersonalColorAnalysis}
                  disabled={!onOpenPersonalColorAnalysis}
                  style={({ pressed }) => [
                    styles.personalCtaBox,
                    pressed && styles.personalCtaBoxPressed,
                  ]}
                >
                  <Text style={styles.personalCtaText}>
                    Not Set — Take Personal Color Analysis
                  </Text>
                  {onOpenPersonalColorAnalysis ? (
                    <Text style={styles.personalCtaArrow}>→</Text>
                  ) : null}
                </Pressable>
              )}
            </View>

            <View style={styles.tipBox}>
              <Text style={styles.tipHeading}>STYLING TIP</Text>
              <Text style={styles.tipText}>
                {result.fashionHarmony.styleTip}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save Combination"
              onPress={handleSave}
              style={({ pressed }) => [
                styles.secondaryButton,
                pressed && styles.secondaryButtonPressed,
              ]}
            >
              <Text style={styles.secondaryButtonText}>Save Combination</Text>
            </Pressable>

            <Text style={styles.disclaimerText}>
              {result.overallSummary.disclaimer}
            </Text>
          </View>
        ) : null}

        {/* Primary Selection Method: Interactive Hue Wheel + Shade Selector */}
        <ColorPickerWheel
          hue={pickerHsv.h}
          saturation={pickerHsv.s}
          brightness={pickerHsv.v}
          onChangeHue={handleHueChange}
          onChangeShade={handleShadeChange}
          onGestureStart={() => setScrollEnabled(false)}
          onGestureEnd={() => setScrollEnabled(true)}
          activeSlotLabel={activeSlotLabel}
        />

        {/* Secondary Quick Presets */}
        <View style={styles.pickerSection}>
          <View style={styles.presetHeaderRow}>
            <Text style={styles.sectionLabel}>QUICK PRESETS</Text>
            <Text style={styles.presetHint}>Tap to add or replace</Text>
          </View>
          <View style={styles.swatchGrid}>
            {CHALLENGE_COLORS.map((preset) => {
              const presetHex = canonicalHex(preset.hex);
              const isSelected = selectedColors.some(
                (item) => canonicalHex(item.hex) === presetHex
              );
              return (
                <Pressable
                  key={preset.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${preset.name} preset (${presetHex})`}
                  onPress={() => handleQuickPresetPress(preset)}
                  style={({ pressed }) => [
                    styles.swatchCell,
                    isSelected && styles.swatchCellSelected,
                    pressed && styles.swatchCellPressed,
                  ]}
                >
                  <View
                    style={[
                      styles.swatchDot,
                      { backgroundColor: presetHex },
                      isSelected && styles.swatchDotSelected,
                    ]}
                  />
                  <Text
                    style={[
                      styles.swatchLabel,
                      isSelected && styles.swatchLabelSelected,
                    ]}
                    numberOfLines={1}
                  >
                    {preset.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Saved Combinations */}
        <View style={styles.savedSection}>
          <View style={styles.savedHeaderRow}>
            <Text style={styles.sectionLabel}>
              SAVED COMBINATIONS ({savedCombinations.length})
            </Text>
            <Text style={styles.savedDeviceNote}>
              Saved locally on this device
            </Text>
          </View>
          {savedCombinations.length === 0 ? (
            <View style={styles.savedEmptyBox}>
              <Text style={styles.savedEmptyText}>
                No saved palettes yet. Check a combination and tap "Save
                Combination" to keep it saved on this device.
              </Text>
            </View>
          ) : (
            <View style={styles.savedList}>
              {savedCombinations.map((entry) => (
                <View key={entry.id} style={styles.savedCard}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Load saved combination ${entry.label}`}
                    onPress={() => handleLoadSaved(entry)}
                    style={styles.savedCardMain}
                  >
                    <View style={styles.savedSwatches}>
                      {entry.colors.map((c, idx) => (
                        <View
                          key={`${c.id || c.hex}-${idx}`}
                          style={[
                            styles.savedSwatchBar,
                            { backgroundColor: canonicalHex(c.hex) },
                          ]}
                        />
                      ))}
                    </View>
                    <View style={styles.savedMeta}>
                      <Text style={styles.savedTitle}>
                        {entry.label} · {entry.score}/100
                      </Text>
                      <Text style={styles.savedNames} numberOfLines={1}>
                        {entry.colors
                          .map((c) => canonicalHex(c.hex))
                          .join(' · ')}
                      </Text>
                    </View>
                  </Pressable>
                  {onDeleteCombination ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Remove saved combination"
                      onPress={() => onDeleteCombination(entry.id)}
                      hitSlop={8}
                      style={styles.removeSavedBtn}
                    >
                      <Text style={styles.removeSavedText}>Remove</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 42,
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
    marginBottom: 20,
  },
  previewCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 16,
    marginBottom: 18,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  previewHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  addSlotBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.ivory,
  },
  addSlotText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2,
    color: COLORS.espresso,
  },
  clearLink: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  slotList: {
    gap: 8,
    marginBottom: 16,
  },
  slotItem: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    padding: 8,
  },
  slotItemActive: {
    borderWidth: 1.5,
    borderColor: COLORS.burgundy,
  },
  slotSelectArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  slotSwatch: {
    width: 42,
    height: 42,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  slotMeta: {
    flex: 1,
  },
  slotHex: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: COLORS.charcoal,
  },
  slotCaption: {
    fontSize: 11.5,
    color: COLORS.espresso,
    marginTop: 1,
  },
  slotRemoveBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotRemoveText: {
    fontSize: 20,
    lineHeight: 22,
    color: COLORS.espresso,
  },
  emptyStrip: {
    height: 76,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginBottom: 16,
    backgroundColor: COLORS.ivory,
  },
  emptyStripText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.espresso,
    textAlign: 'center',
  },
  primaryButton: {
    width: '100%',
    height: 48,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  primaryButtonDisabled: {
    opacity: 0.45,
  },
  primaryButtonPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  primaryButtonText: {
    color: COLORS.ivory,
    fontSize: 14.5,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  statusMessage: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.burgundy,
    marginTop: 10,
  },
  resultCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    padding: 18,
    marginBottom: 22,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  resultHeaderText: {
    flex: 1,
  },
  resultEyebrow: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
    marginBottom: 4,
  },
  resultLabel: {
    fontFamily: SERIF_FONT,
    fontSize: 23,
    lineHeight: 28,
    color: COLORS.charcoal,
  },
  resultSubnote: {
    fontSize: 11.5,
    color: COLORS.espresso,
    marginTop: 2,
  },
  scoreBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  scoreValue: {
    fontFamily: SERIF_FONT,
    fontSize: 26,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  scoreOutOf: {
    fontSize: 12,
    color: COLORS.espresso,
    marginLeft: 2,
  },
  scoreBarTrack: {
    width: '100%',
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
    marginBottom: 16,
  },
  scoreBarFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: COLORS.burgundy,
  },
  layerBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    padding: 12,
    marginBottom: 10,
  },
  layerBoxLast: {
    marginBottom: 14,
  },
  layerHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  layerTitleGroup: {
    flex: 1,
  },
  layerTitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.espresso,
  },
  layerTag: {
    fontFamily: SERIF_FONT,
    fontSize: 14.5,
    color: COLORS.charcoal,
    marginTop: 2,
  },
  layerScore: {
    fontFamily: SERIF_FONT,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  layerBarTrack: {
    width: '100%',
    height: 5,
    borderRadius: 2.5,
    backgroundColor: COLORS.ivory,
    overflow: 'hidden',
    marginBottom: 6,
  },
  layerBarFill: {
    height: '100%',
    borderRadius: 2.5,
    backgroundColor: COLORS.burgundy,
  },
  layerBarFillEspresso: {
    height: '100%',
    borderRadius: 2.5,
    backgroundColor: COLORS.espresso,
  },
  layerReason: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.charcoal,
  },
  confidenceNoteBtn: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingVertical: 2,
  },
  confidenceNoteBtnPressed: {
    opacity: 0.7,
  },
  confidenceNoteText: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  personalCtaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 2,
  },
  personalCtaBoxPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  personalCtaText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  personalCtaArrow: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  tipBox: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 8,
    padding: 12,
    marginBottom: 14,
  },
  tipHeading: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.6,
    color: COLORS.espresso,
    marginBottom: 4,
  },
  tipText: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.charcoal,
  },
  secondaryButton: {
    width: '100%',
    height: 44,
    borderRadius: 4,
    borderWidth: 1.2,
    borderColor: COLORS.espresso,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  secondaryButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  secondaryButtonText: {
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: COLORS.espresso,
  },
  disclaimerText: {
    fontSize: 11.5,
    lineHeight: 17,
    color: COLORS.espresso,
    fontStyle: 'italic',
  },
  pickerSection: {
    marginBottom: 24,
  },
  presetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  presetHint: {
    fontSize: 11.5,
    color: COLORS.espresso,
    opacity: 0.78,
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
  },
  swatchCell: {
    width: '30.8%',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  swatchCellSelected: {
    borderWidth: 1.5,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.surface,
  },
  swatchCellPressed: {
    opacity: 0.85,
  },
  swatchDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.sand,
    marginBottom: 5,
  },
  swatchDotSelected: {
    borderWidth: 2,
    borderColor: COLORS.burgundy,
  },
  swatchLabel: {
    fontSize: 11,
    color: COLORS.espresso,
  },
  swatchLabelSelected: {
    color: COLORS.charcoal,
    fontWeight: '600',
  },
  savedSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
    paddingTop: 20,
  },
  savedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  savedDeviceNote: {
    fontSize: 11.5,
    color: COLORS.espresso,
    opacity: 0.78,
  },
  savedEmptyBox: {
    marginTop: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surfaceMuted,
    padding: 14,
  },
  savedEmptyText: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espresso,
  },
  savedList: {
    marginTop: 12,
    gap: 10,
  },
  savedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 12,
    gap: 10,
  },
  savedCardMain: {
    flex: 1,
  },
  savedSwatches: {
    flexDirection: 'row',
    height: 16,
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    marginBottom: 8,
  },
  savedSwatchBar: {
    flex: 1,
    height: '100%',
  },
  savedMeta: {
    gap: 2,
  },
  savedTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 15,
    color: COLORS.charcoal,
  },
  savedNames: {
    fontSize: 12,
    color: COLORS.espresso,
  },
  removeSavedBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  removeSavedText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
});
