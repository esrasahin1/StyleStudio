import { useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CHALLENGE_COLORS } from '../data/colorStudio';
import { evaluateColorHarmony } from '../utils/colorHarmony';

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

export default function ColorMatchChallengeScreen({
  onBack,
  savedCombinations = [],
  onSaveCombination,
  onDeleteCombination,
}) {
  const [selectedIds, setSelectedIds] = useState(['ivory', 'camel', 'burgundy']);
  const [result, setResult] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');

  const selectedColors = selectedIds
    .map((id) => CHALLENGE_COLORS.find((item) => item.id === id))
    .filter(Boolean);

  const canCheck =
    selectedColors.length >= MIN_COLORS && selectedColors.length <= MAX_COLORS;

  const handleToggleColor = (colorId) => {
    setResult(null);
    setStatusMessage('');

    if (selectedIds.includes(colorId)) {
      setSelectedIds((prev) => prev.filter((id) => id !== colorId));
      return;
    }

    if (selectedIds.length >= MAX_COLORS) {
      setStatusMessage(
        `You can select up to ${MAX_COLORS} colors. Tap a selected swatch to remove it.`
      );
      return;
    }

    setSelectedIds((prev) => [...prev, colorId]);
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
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
    const evaluation = evaluateColorHarmony(selectedColors);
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

    const evaluation = result || evaluateColorHarmony(selectedColors);
    if (!result) {
      setResult(evaluation);
    }

    const signature = selectedColors.map((c) => c.id).join('|');
    const alreadySaved = savedCombinations.some(
      (entry) => entry.signature === signature
    );

    if (alreadySaved) {
      setStatusMessage('This exact color combination is already saved below.');
      return;
    }

    if (onSaveCombination) {
      onSaveCombination({
        id: `${Date.now()}`,
        signature,
        colors: selectedColors,
        score: evaluation.score,
        label: evaluation.label,
      });
      setStatusMessage('Saved to your Color Match collection for this session.');
    }
  };

  const handleLoadSaved = (entry) => {
    setSelectedIds(entry.colors.map((c) => c.id));
    setResult(evaluateColorHarmony(entry.colors));
    setStatusMessage('Loaded saved palette into the preview.');
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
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
          Choose between 2 and 5 colors to compose your own palette, check how
          they harmonize, and save favorite combinations.
        </Text>

        {/* Live Selected Palette Strip */}
        <View style={styles.previewCard}>
          <View style={styles.previewHeader}>
            <Text style={styles.sectionLabel}>
              YOUR PALETTE ({selectedColors.length}/{MAX_COLORS})
            </Text>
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

          {selectedColors.length > 0 ? (
            <View style={styles.stripContainer}>
              {selectedColors.map((color) => (
                <Pressable
                  key={color.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${color.name}`}
                  onPress={() => handleToggleColor(color.id)}
                  style={styles.stripBlock}
                >
                  <View
                    style={[
                      styles.stripSwatch,
                      { backgroundColor: color.hex },
                    ]}
                  />
                  <Text style={styles.stripName} numberOfLines={1}>
                    {color.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.emptyStrip}>
              <Text style={styles.emptyStripText}>
                Tap 2–5 colors below to build your palette side by side.
              </Text>
            </View>
          )}

          <View style={styles.actionRow}>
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
          </View>

          {statusMessage ? (
            <Text style={styles.statusMessage}>{statusMessage}</Text>
          ) : null}
        </View>

        {/* Harmony Result */}
        {result ? (
          <View style={styles.resultCard}>
            <View style={styles.resultHeader}>
              <View>
                <Text style={styles.resultEyebrow}>STYLING HARMONY SCORE</Text>
                <Text style={styles.resultLabel}>{result.label}</Text>
              </View>
              <View style={styles.scoreBadge}>
                <Text style={styles.scoreValue}>{result.score}</Text>
                <Text style={styles.scoreOutOf}>/100</Text>
              </View>
            </View>

            <View style={styles.scoreBarTrack}>
              <View
                style={[styles.scoreBarFill, { width: `${result.score}%` }]}
              />
            </View>

            <Text style={styles.reasonsHeading}>WHY IT SCORED THIS WAY</Text>
            <View style={styles.reasonsList}>
              {result.reasons.map((reason, index) => (
                <View key={index} style={styles.reasonRow}>
                  <Text style={styles.reasonBullet}>•</Text>
                  <Text style={styles.reasonText}>{reason}</Text>
                </View>
              ))}
            </View>

            <View style={styles.tipBox}>
              <Text style={styles.tipHeading}>STYLING TIP</Text>
              <Text style={styles.tipText}>{result.styleTip}</Text>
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

            <Text style={styles.disclaimerText}>{result.disclaimer}</Text>
          </View>
        ) : null}

        {/* Curated Color Picker Grid */}
        <View style={styles.pickerSection}>
          <Text style={styles.sectionLabel}>SELECT 2–5 COLORS</Text>
          <View style={styles.swatchGrid}>
            {CHALLENGE_COLORS.map((color) => {
              const isSelected = selectedIds.includes(color.id);
              return (
                <Pressable
                  key={color.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${color.name} color`}
                  onPress={() => handleToggleColor(color.id)}
                  style={({ pressed }) => [
                    styles.swatchCell,
                    isSelected && styles.swatchCellSelected,
                    pressed && styles.swatchCellPressed,
                  ]}
                >
                  <View
                    style={[
                      styles.swatchDot,
                      { backgroundColor: color.hex },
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
                    {color.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Saved Combinations */}
        <View style={styles.savedSection}>
          <Text style={styles.sectionLabel}>
            SAVED COMBINATIONS ({savedCombinations.length})
          </Text>
          {savedCombinations.length === 0 ? (
            <View style={styles.savedEmptyBox}>
              <Text style={styles.savedEmptyText}>
                No saved palettes yet. Check a combination and tap "Save
                Combination" to keep it here during your session.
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
                      {entry.colors.map((c) => (
                        <View
                          key={c.id}
                          style={[
                            styles.savedSwatchBar,
                            { backgroundColor: c.hex },
                          ]}
                        />
                      ))}
                    </View>
                    <View style={styles.savedMeta}>
                      <Text style={styles.savedTitle}>
                        {entry.label} · {entry.score}/100
                      </Text>
                      <Text style={styles.savedNames} numberOfLines={1}>
                        {entry.colors.map((c) => c.name).join(' · ')}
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
    paddingHorizontal: 22,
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
    marginBottom: 12,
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
    color: COLORS.burgundy,
  },
  stripContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  stripBlock: {
    flex: 1,
    alignItems: 'center',
  },
  stripSwatch: {
    width: '100%',
    height: 68,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    marginBottom: 6,
  },
  stripName: {
    fontSize: 11,
    color: COLORS.charcoal,
    textAlign: 'center',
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
  actionRow: {
    width: '100%',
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
    marginBottom: 12,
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
  reasonsHeading: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.espresso,
    marginBottom: 8,
  },
  reasonsList: {
    gap: 6,
    marginBottom: 14,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  reasonBullet: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.burgundy,
    marginRight: 8,
  },
  reasonText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.charcoal,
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
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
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
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.sand,
    marginBottom: 6,
  },
  swatchDotSelected: {
    borderWidth: 2,
    borderColor: COLORS.burgundy,
  },
  swatchLabel: {
    fontSize: 11.5,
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
