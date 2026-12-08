import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { DISCOVER_VISUAL_ASSETS } from '../data/colorStudio';
import { getWardrobeCategoryLabel } from '../data/wardrobeTaxonomy';
import {
  generateOutfitRecommendations,
  STYLIST_ENGINE_LABEL,
  STYLIST_INSTRUCTIONS,
} from '../utils/aiStylistEngine';
import {
  applyRecommendationPieceSwap,
  buildOutfitPayloadFromRecommendation,
  getSwapAlternativesForGarment,
  isRecommendationAlreadySaved,
  resolveInitialStylistState,
} from '../utils/aiStylistScreenHelper';
import {
  FAVORITE_COLOR_OPTIONS,
  getFavoriteColorItems,
  OCCASION_PREFERENCE_OPTIONS,
  SEASON_PREFERENCE_OPTIONS,
  STYLE_PREFERENCE_OPTIONS,
} from '../utils/userStyleProfileModel';
import { getGarmentDisplayTitle } from '../utils/wardrobeModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandSoft: 'rgba(213, 197, 178, 0.24)',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.66)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.10)',
  charcoal: '#252525',
  surface: '#EFE8DC',
  imageBg: '#E8DFD1',
  swatchBorder: 'rgba(37, 37, 37, 0.18)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const STYLE_NAME_MAP = Object.fromEntries(
  STYLE_PREFERENCE_OPTIONS.map((s) => [s.id, s.name])
);

const QUICK_INSTRUCTION_FLAGS = [
  { id: STYLIST_INSTRUCTIONS.MORE_CASUAL, label: 'More Casual' },
  { id: STYLIST_INSTRUCTIONS.MORE_FORMAL, label: 'More Formal' },
  { id: STYLIST_INSTRUCTIONS.MORE_MINIMAL, label: 'More Minimal' },
  { id: STYLIST_INSTRUCTIONS.MORE_COLORFUL, label: 'More Colorful' },
];

export default function AiStylistScreen({
  onBack,
  backLabel = 'Discover',
  initialStyleId = null,
  wardrobeItems = [],
  savedOutfits = [],
  userStyleProfile = null,
  personalColorProfile = null,
  onCreateOutfit,
  onOpenOutfitStudio,
  onOpenWardrobe,
}) {
  const initialState = useMemo(
    () =>
      resolveInitialStylistState({
        initialStyleId,
        userStyleProfile,
      }),
    [initialStyleId, userStyleProfile]
  );

  const [selectedStyle, setSelectedStyle] = useState(
    initialState.selectedStyle
  );
  const [selectedOccasion, setSelectedOccasion] = useState(
    initialState.selectedOccasion
  );
  const [selectedSeason, setSelectedSeason] = useState(
    initialState.selectedSeason
  );
  const [instructionFlags, setInstructionFlags] = useState([]);
  const [preferColorHex, setPreferColorHex] = useState(null);
  const [avoidColorHex, setAvoidColorHex] = useState(null);
  const [colorInstructionMode, setColorInstructionMode] = useState(null); // 'prefer' | 'avoid' | null

  // Sync style selection when navigating from a Discover style card
  useEffect(() => {
    if (initialState.fromDiscoverStyle && initialState.selectedStyle) {
      setSelectedStyle(initialState.selectedStyle);
    }
  }, [initialState.fromDiscoverStyle, initialState.selectedStyle]);

  const wardrobeById = useMemo(
    () =>
      new Map(
        wardrobeItems
          .filter((item) => item && typeof item.id === 'string')
          .map((item) => [item.id, item])
      ),
    [wardrobeItems]
  );

  // Color choices for "Prefer a Color" / "Avoid a Color" (user's saved favorites + editorial presets)
  const colorInstructionChoices = useMemo(() => {
    const seen = new Set();
    const list = [];
    const userFavs = getFavoriteColorItems(userStyleProfile);
    for (const item of [...userFavs, ...FAVORITE_COLOR_OPTIONS]) {
      const hex = item.hex.toUpperCase();
      if (!seen.has(hex)) {
        seen.add(hex);
        list.push({ hex, label: item.label });
      }
    }
    return list;
  }, [userStyleProfile]);

  const structuredInstructions = useMemo(() => {
    const list = [...instructionFlags];
    if (preferColorHex) {
      list.push({
        type: STYLIST_INSTRUCTIONS.PREFER_COLOR,
        value: preferColorHex,
      });
    }
    if (avoidColorHex) {
      list.push({
        type: STYLIST_INSTRUCTIONS.AVOID_COLOR,
        value: avoidColorHex,
      });
    }
    return list;
  }, [instructionFlags, preferColorHex, avoidColorHex]);

  const [engineResult, setEngineResult] = useState(null);
  const [activeSwap, setActiveSwap] = useState(null); // { recIndex, garmentId }
  const [swapFeedback, setSwapFeedback] = useState(null); // { recIndex, message }
  const [rejectedMap, setRejectedMap] = useState({}); // { [recIndex:category]: string[] }

  const runStylist = useCallback(() => {
    const next = generateOutfitRecommendations({
      wardrobeItems,
      userStyleProfile,
      personalColorProfile,
      requestedStyle: selectedStyle,
      occasion: selectedOccasion,
      season: selectedSeason,
      instructions: structuredInstructions,
      maxRecommendations: 3,
    });
    setEngineResult(next);
    setActiveSwap(null);
    setSwapFeedback(null);
    setRejectedMap({});
  }, [
    wardrobeItems,
    userStyleProfile,
    personalColorProfile,
    selectedStyle,
    selectedOccasion,
    selectedSeason,
    structuredInstructions,
  ]);

  // Run deterministically on initial load and whenever inputs change
  useEffect(() => {
    runStylist();
  }, [runStylist]);

  const handleToggleInstructionFlag = (flagId) => {
    setInstructionFlags((prev) => {
      if (prev.includes(flagId)) {
        return prev.filter((id) => id !== flagId);
      }
      // Keep opposing toggles mutually exclusive for clean intent
      const filtered = prev.filter((id) => {
        if (
          flagId === STYLIST_INSTRUCTIONS.MORE_CASUAL &&
          id === STYLIST_INSTRUCTIONS.MORE_FORMAL
        ) {
          return false;
        }
        if (
          flagId === STYLIST_INSTRUCTIONS.MORE_FORMAL &&
          id === STYLIST_INSTRUCTIONS.MORE_CASUAL
        ) {
          return false;
        }
        if (
          flagId === STYLIST_INSTRUCTIONS.MORE_MINIMAL &&
          id === STYLIST_INSTRUCTIONS.MORE_COLORFUL
        ) {
          return false;
        }
        if (
          flagId === STYLIST_INSTRUCTIONS.MORE_COLORFUL &&
          id === STYLIST_INSTRUCTIONS.MORE_MINIMAL
        ) {
          return false;
        }
        return true;
      });
      return [...filtered, flagId];
    });
  };

  const handleSelectColorInstruction = (mode, hex) => {
    if (mode === 'prefer') {
      setPreferColorHex((prev) => (prev === hex ? null : hex));
      if (avoidColorHex === hex) {
        setAvoidColorHex(null);
      }
    } else if (mode === 'avoid') {
      setAvoidColorHex((prev) => (prev === hex ? null : hex));
      if (preferColorHex === hex) {
        setPreferColorHex(null);
      }
    }
  };

  const handleSelectGarmentForSwap = (recIndex, garmentId) => {
    setSwapFeedback(null);
    setActiveSwap((prev) =>
      prev && prev.recIndex === recIndex && prev.garmentId === garmentId
        ? null
        : { recIndex, garmentId }
    );
  };

  const handleExecuteSwap = (recIndex, targetGarmentId, preferredReplacementId = null) => {
    if (!engineResult || !engineResult.recommendations[recIndex]) {
      return;
    }
    const targetRec = engineResult.recommendations[recIndex];
    const targetItem = wardrobeById.get(targetGarmentId);
    const categoryKey = `${recIndex}:${targetItem?.category || 'unknown'}`;
    const priorRejected = preferredReplacementId
      ? []
      : rejectedMap[categoryKey] || [];

    const swapRes = applyRecommendationPieceSwap({
      recommendation: targetRec,
      targetGarmentId,
      preferredReplacementId,
      wardrobeItems,
      userStyleProfile,
      personalColorProfile,
      requestedStyle: selectedStyle,
      occasion: selectedOccasion,
      season: selectedSeason,
      instructions: structuredInstructions,
      rejectedGarmentIds: priorRejected,
    });

    if (!swapRes.success || !swapRes.recommendation) {
      setSwapFeedback({
        recIndex,
        message: swapRes.reason || 'No suitable replacement found in your wardrobe.',
      });
      return;
    }

    setEngineResult((prev) => {
      if (!prev) {
        return prev;
      }
      const nextRecs = [...prev.recommendations];
      nextRecs[recIndex] = swapRes.recommendation;
      return { ...prev, recommendations: nextRecs };
    });

    setRejectedMap((prev) => ({
      ...prev,
      [categoryKey]: [...(prev[categoryKey] || []), targetGarmentId],
    }));

    setActiveSwap({ recIndex, garmentId: swapRes.newGarmentId });
    setSwapFeedback({
      recIndex,
      message: swapRes.reason,
    });
  };

  const handleSaveRecommendation = (rec, recIndex) => {
    if (!onCreateOutfit || isRecommendationAlreadySaved(rec, savedOutfits)) {
      return;
    }
    const payload = buildOutfitPayloadFromRecommendation(rec, recIndex);
    if (payload) {
      onCreateOutfit(payload);
    }
  };

  const recommendations = engineResult?.recommendations || [];

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.container}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Back to ${backLabel}`}
          onPress={onBack}
          hitSlop={10}
          style={({ pressed }) => [
            styles.backRow,
            pressed && styles.backRowPressed,
          ]}
        >
          <Text style={styles.backArrow}>←</Text>
          <Text style={styles.backText}>{backLabel}</Text>
        </Pressable>

        {/* Compact Editorial Header */}
        <View style={styles.heroFrame}>
          <Image
            source={DISCOVER_VISUAL_ASSETS.aiStylistCover}
            style={styles.heroImage}
            resizeMode="cover"
            accessibilityLabel="Local Rule-Based Stylist header"
          />
          <View style={styles.heroScrim} />
          <View style={styles.heroContent}>
            <View style={styles.engineBadge}>
              <Text style={styles.engineBadgeText}>
                {STYLIST_ENGINE_LABEL.toUpperCase()}
              </Text>
            </View>
            <Text style={styles.heroTitle}>Personal Stylist</Text>
            <Text style={styles.heroSubtitle}>
              Deterministic outfit pairings assembled exclusively from your
              real wardrobe ({wardrobeItems.length}{' '}
              {wardrobeItems.length === 1 ? 'piece' : 'pieces'}).
            </Text>
          </View>
        </View>

        {initialState.fromDiscoverStyle && selectedStyle ? (
          <View style={styles.discoverHandoffBanner}>
            <Text style={styles.discoverHandoffText}>
              Styled from Discover · Preselected{' '}
              {STYLE_NAME_MAP[selectedStyle] || selectedStyle} while keeping
              your saved preferences.
            </Text>
          </View>
        ) : null}

        {/* Filter Controls: Style, Occasion, Season */}
        <View style={styles.controlsCard}>
          <Text style={styles.controlLabel}>STYLE DIRECTION</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalChips}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: selectedStyle === null }}
              onPress={() => setSelectedStyle(null)}
              style={[
                styles.chip,
                selectedStyle === null && styles.chipSelected,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  selectedStyle === null && styles.chipTextSelected,
                ]}
              >
                Any Style
              </Text>
            </Pressable>
            {STYLE_PREFERENCE_OPTIONS.map((styleItem) => {
              const active = selectedStyle === styleItem.id;
              return (
                <Pressable
                  key={styleItem.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() =>
                    setSelectedStyle((prev) =>
                      prev === styleItem.id ? null : styleItem.id
                    )
                  }
                  style={[styles.chip, active && styles.chipSelected]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      active && styles.chipTextSelected,
                    ]}
                  >
                    {styleItem.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={[styles.controlLabel, styles.controlSpacer]}>OCCASION</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalChips}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: selectedOccasion === null }}
              onPress={() => setSelectedOccasion(null)}
              style={[
                styles.chip,
                selectedOccasion === null && styles.chipSelected,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  selectedOccasion === null && styles.chipTextSelected,
                ]}
              >
                Any Occasion
              </Text>
            </Pressable>
            {OCCASION_PREFERENCE_OPTIONS.map((occ) => {
              const active = selectedOccasion === occ.id;
              return (
                <Pressable
                  key={occ.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() =>
                    setSelectedOccasion((prev) =>
                      prev === occ.id ? null : occ.id
                    )
                  }
                  style={[styles.chip, active && styles.chipSelected]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      active && styles.chipTextSelected,
                    ]}
                  >
                    {occ.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={[styles.controlLabel, styles.controlSpacer]}>SEASON</Text>
          <View style={styles.seasonRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: selectedSeason === null }}
              onPress={() => setSelectedSeason(null)}
              style={[
                styles.seasonChip,
                selectedSeason === null && styles.chipSelected,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  selectedSeason === null && styles.chipTextSelected,
                ]}
              >
                Any
              </Text>
            </Pressable>
            {SEASON_PREFERENCE_OPTIONS.map((season) => {
              const active = selectedSeason === season.id;
              return (
                <Pressable
                  key={season.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() =>
                    setSelectedSeason((prev) =>
                      prev === season.id ? null : season.id
                    )
                  }
                  style={[styles.seasonChip, active && styles.chipSelected]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      active && styles.chipTextSelected,
                    ]}
                  >
                    {season.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Structured Styling Instructions */}
          <Text style={[styles.controlLabel, styles.controlSpacer]}>
            STYLING ADJUSTMENTS
          </Text>
          <View style={styles.wrapChips}>
            {QUICK_INSTRUCTION_FLAGS.map((flag) => {
              const active = instructionFlags.includes(flag.id);
              return (
                <Pressable
                  key={flag.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => handleToggleInstructionFlag(flag.id)}
                  style={[styles.chip, active && styles.chipSelected]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      active && styles.chipTextSelected,
                    ]}
                  >
                    {flag.label}
                  </Text>
                </Pressable>
              );
            })}

            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                selected: colorInstructionMode === 'prefer' || Boolean(preferColorHex),
              }}
              onPress={() =>
                setColorInstructionMode((prev) =>
                  prev === 'prefer' ? null : 'prefer'
                )
              }
              style={[
                styles.chip,
                (colorInstructionMode === 'prefer' || Boolean(preferColorHex)) &&
                  styles.chipSelected,
              ]}
            >
              {preferColorHex ? (
                <View
                  style={[styles.miniDot, { backgroundColor: preferColorHex }]}
                />
              ) : null}
              <Text
                style={[
                  styles.chipText,
                  (colorInstructionMode === 'prefer' ||
                    Boolean(preferColorHex)) &&
                    styles.chipTextSelected,
                ]}
              >
                {preferColorHex ? `Prefer ${preferColorHex}` : 'Prefer a Color'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                selected: colorInstructionMode === 'avoid' || Boolean(avoidColorHex),
              }}
              onPress={() =>
                setColorInstructionMode((prev) =>
                  prev === 'avoid' ? null : 'avoid'
                )
              }
              style={[
                styles.chip,
                (colorInstructionMode === 'avoid' || Boolean(avoidColorHex)) &&
                  styles.chipSelected,
              ]}
            >
              {avoidColorHex ? (
                <View
                  style={[styles.miniDot, { backgroundColor: avoidColorHex }]}
                />
              ) : null}
              <Text
                style={[
                  styles.chipText,
                  (colorInstructionMode === 'avoid' ||
                    Boolean(avoidColorHex)) &&
                    styles.chipTextSelected,
                ]}
              >
                {avoidColorHex ? `Avoid ${avoidColorHex}` : 'Avoid a Color'}
              </Text>
            </Pressable>
          </View>

          {colorInstructionMode ? (
            <View style={styles.colorInstructionTray}>
              <Text style={styles.colorTrayHeading}>
                {colorInstructionMode === 'prefer'
                  ? 'Select a color to prioritize (tap again to clear):'
                  : 'Select a color to avoid (tap again to clear):'}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalChips}
              >
                {colorInstructionChoices.map((choice) => {
                  const active =
                    colorInstructionMode === 'prefer'
                      ? preferColorHex === choice.hex
                      : avoidColorHex === choice.hex;
                  return (
                    <Pressable
                      key={`${colorInstructionMode}-${choice.hex}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() =>
                        handleSelectColorInstruction(
                          colorInstructionMode,
                          choice.hex
                        )
                      }
                      style={[
                        styles.colorChoicePill,
                        active && styles.chipSelected,
                      ]}
                    >
                      <View
                        style={[
                          styles.miniDot,
                          { backgroundColor: choice.hex },
                        ]}
                      />
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextSelected,
                        ]}
                      >
                        {choice.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh Outfit Recommendations"
            onPress={runStylist}
            style={({ pressed }) => [
              styles.generateButton,
              pressed && styles.generateButtonPressed,
            ]}
          >
            <Text style={styles.generateButtonText}>Generate Outfits</Text>
          </Pressable>
        </View>

        {/* Results or Empty State */}
        {engineResult && engineResult.status !== 'ok' ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyEyebrow}>WARDROBE REQUIRED</Text>
            <Text style={styles.emptyTitle}>
              Unable to Assemble a Complete Look Yet
            </Text>
            <Text style={styles.emptyBody}>{engineResult.emptyReason}</Text>
            {onOpenWardrobe ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open My Wardrobe"
                onPress={onOpenWardrobe}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.secondaryButtonText}>
                  Open My Wardrobe
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.resultsSection}>
            <View style={styles.resultsHeader}>
              <Text style={styles.sectionLabel}>
                RECOMMENDED LOOKS ({recommendations.length})
              </Text>
              <Text style={styles.tapHint}>Tap any piece to replace</Text>
            </View>

            {recommendations.map((rec, recIndex) => {
              const alreadySaved = isRecommendationAlreadySaved(
                rec,
                savedOutfits
              );
              const swapOpenForRec =
                activeSwap && activeSwap.recIndex === recIndex
                  ? activeSwap.garmentId
                  : null;
              const swapInfo = swapOpenForRec
                ? getSwapAlternativesForGarment(
                    rec,
                    swapOpenForRec,
                    wardrobeItems
                  )
                : null;
              const styleLabel =
                (rec.requestedStyle && STYLE_NAME_MAP[rec.requestedStyle]) ||
                (rec.appliedPreferences?.effectiveStyles?.[0] &&
                  STYLE_NAME_MAP[rec.appliedPreferences.effectiveStyles[0]]) ||
                'Balanced Edit';

              return (
                <View key={`${rec.id}-${recIndex}`} style={styles.recCard}>
                  <View style={styles.recHeader}>
                    <View style={styles.recTitleGroup}>
                      <Text style={styles.recEyebrow}>
                        LOOK 0{recIndex + 1} · {styleLabel.toUpperCase()}
                      </Text>
                      <Text style={styles.recTitle}>
                        {rec.baseType === 'dress'
                          ? 'Dress-Led Look'
                          : 'Layered Separates Look'}
                      </Text>
                    </View>
                    <View style={styles.scoreBadge}>
                      <Text style={styles.scoreValue}>{rec.overallScore}</Text>
                      <Text style={styles.scoreUnit}>/ 100</Text>
                    </View>
                  </View>

                  {/* Real Wardrobe Garment Tiles */}
                  <View style={styles.garmentGrid}>
                    {rec.garmentIds.map((garmentId) => {
                      const garment = wardrobeById.get(garmentId);
                      if (!garment) {
                        return null;
                      }
                      const imageSourceUri =
                        garment.thumbnailUri || garment.imageUri || null;
                      const isSelectedForSwap = swapOpenForRec === garmentId;
                      const colorHex =
                        (garment.mainColor && garment.mainColor.hex) ||
                        (typeof garment.mainColor === 'string'
                          ? garment.mainColor
                          : null);

                      return (
                        <Pressable
                          key={garmentId}
                          accessibilityRole="button"
                          accessibilityLabel={`Select ${getGarmentDisplayTitle(garment)} to replace`}
                          accessibilityState={{ selected: isSelectedForSwap }}
                          onPress={() =>
                            handleSelectGarmentForSwap(recIndex, garmentId)
                          }
                          style={({ pressed }) => [
                            styles.garmentTile,
                            isSelectedForSwap && styles.garmentTileSelected,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View style={styles.garmentImageBox}>
                            {imageSourceUri ? (
                              <Image
                                source={{ uri: imageSourceUri }}
                                style={styles.garmentImage}
                                resizeMode="cover"
                              />
                            ) : (
                              <View style={styles.garmentFallback}>
                                <Text style={styles.garmentFallbackText}>
                                  {getWardrobeCategoryLabel(garment.category)}
                                </Text>
                              </View>
                            )}
                            {colorHex ? (
                              <View
                                style={[
                                  styles.garmentColorDot,
                                  { backgroundColor: colorHex },
                                ]}
                              />
                            ) : null}
                          </View>
                          <Text style={styles.garmentCat} numberOfLines={1}>
                            {getWardrobeCategoryLabel(garment.category)}
                          </Text>
                          <Text style={styles.garmentTitle} numberOfLines={1}>
                            {getGarmentDisplayTitle(garment)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Inline Piece Replacement Tray */}
                  {swapOpenForRec && swapInfo && swapInfo.targetItem ? (
                    <View style={styles.swapTray}>
                      <View style={styles.swapTrayHeader}>
                        <Text style={styles.swapTrayTitle} numberOfLines={1}>
                          Replace{' '}
                          {getWardrobeCategoryLabel(
                            swapInfo.targetItem.category
                          )}
                          : {getGarmentDisplayTitle(swapInfo.targetItem)}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Close piece replacement"
                          onPress={() => setActiveSwap(null)}
                          hitSlop={8}
                        >
                          <Text style={styles.swapCloseText}>Done</Text>
                        </Pressable>
                      </View>

                      {swapInfo.alternatives.length > 0 ? (
                        <>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Smart replace with best matching alternative"
                            onPress={() =>
                              handleExecuteSwap(recIndex, swapOpenForRec, null)
                            }
                            style={({ pressed }) => [
                              styles.smartSwapBtn,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Text style={styles.smartSwapBtnText}>
                              Replace with Best Match
                            </Text>
                          </Pressable>

                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.altRow}
                          >
                            {swapInfo.alternatives.map((alt) => {
                              const altUri =
                                alt.thumbnailUri || alt.imageUri || null;
                              return (
                                <Pressable
                                  key={alt.id}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Replace with ${getGarmentDisplayTitle(alt)}`}
                                  onPress={() =>
                                    handleExecuteSwap(
                                      recIndex,
                                      swapOpenForRec,
                                      alt.id
                                    )
                                  }
                                  style={({ pressed }) => [
                                    styles.altCard,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <View style={styles.altThumbWrap}>
                                    {altUri ? (
                                      <Image
                                        source={{ uri: altUri }}
                                        style={styles.altThumb}
                                        resizeMode="cover"
                                      />
                                    ) : (
                                      <View style={styles.garmentFallback}>
                                        <Text style={styles.altFallbackText}>
                                          Alt
                                        </Text>
                                      </View>
                                    )}
                                  </View>
                                  <Text
                                    style={styles.altTitle}
                                    numberOfLines={1}
                                  >
                                    {getGarmentDisplayTitle(alt)}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </ScrollView>
                        </>
                      ) : (
                        <Text style={styles.swapEmptyText}>
                          No other{' '}
                          {getWardrobeCategoryLabel(
                            swapInfo.targetItem.category
                          )}{' '}
                          items are available in your wardrobe to replace this
                          piece.
                        </Text>
                      )}
                    </View>
                  ) : null}

                  {swapFeedback && swapFeedback.recIndex === recIndex ? (
                    <Text style={styles.swapFeedbackText}>
                      {swapFeedback.message}
                    </Text>
                  ) : null}

                  {/* Color Story */}
                  {Array.isArray(rec.colorStory) &&
                  rec.colorStory.length > 0 ? (
                    <View style={styles.colorStoryRow}>
                      <Text style={styles.miniSectionLabel}>COLOR STORY</Text>
                      <View style={styles.colorStorySwatches}>
                        {rec.colorStory.map((swatch) => (
                          <View
                            key={`${rec.id}-${swatch.hex}`}
                            style={styles.colorStoryItem}
                          >
                            <View
                              style={[
                                styles.colorStoryDot,
                                { backgroundColor: swatch.hex },
                              ]}
                            />
                            <Text style={styles.colorStoryName}>
                              {swatch.name}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : null}

                  {/* Styling Explanations */}
                  <View style={styles.explanationsBox}>
                    <Text style={styles.miniSectionLabel}>WHY THIS WORKS</Text>
                    {rec.explanations.map((line, lineIdx) => (
                      <Text
                        key={`${rec.id}-exp-${lineIdx}`}
                        style={styles.explanationLine}
                      >
                        • {line}
                      </Text>
                    ))}
                  </View>

                  {/* Save to Outfit Studio Action */}
                  <View style={styles.recFooter}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ disabled: alreadySaved }}
                      accessibilityLabel={
                        alreadySaved
                          ? 'Already saved in Outfit Studio'
                          : 'Save look to Outfit Studio'
                      }
                      disabled={alreadySaved}
                      onPress={() => handleSaveRecommendation(rec, recIndex)}
                      style={({ pressed }) => [
                        styles.saveButton,
                        alreadySaved && styles.saveButtonSaved,
                        pressed &&
                          !alreadySaved &&
                          styles.generateButtonPressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.saveButtonText,
                          alreadySaved && styles.saveButtonTextSaved,
                        ]}
                      >
                        {alreadySaved
                          ? 'Saved in Outfit Studio ✓'
                          : 'Save to Outfit Studio'}
                      </Text>
                    </Pressable>

                    {alreadySaved && onOpenOutfitStudio ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="View saved look in Outfit Studio"
                        onPress={onOpenOutfitStudio}
                        style={({ pressed }) => [
                          styles.viewStudioBtn,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.viewStudioBtnText}>
                          View Studio →
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}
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
    marginBottom: 12,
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
  heroFrame: {
    width: '100%',
    height: 186,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.charcoal,
    justifyContent: 'flex-end',
    marginBottom: 16,
  },
  heroImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  heroScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(37, 37, 37, 0.68)',
  },
  heroContent: {
    padding: 18,
  },
  engineBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(245, 240, 232, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    marginBottom: 8,
  },
  engineBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.ivory,
  },
  heroTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 26,
    lineHeight: 31,
    color: COLORS.ivory,
  },
  heroSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(245, 240, 232, 0.90)',
    marginTop: 5,
  },
  discoverHandoffBanner: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: COLORS.burgundyTint,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.burgundy,
    marginBottom: 14,
  },
  discoverHandoffText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  controlsCard: {
    padding: 16,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    marginBottom: 20,
  },
  controlLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.7,
    color: COLORS.espresso,
    marginBottom: 8,
  },
  controlSpacer: {
    marginTop: 14,
  },
  horizontalChips: {
    gap: 8,
    paddingRight: 8,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  chipSelected: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundy,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.charcoal,
  },
  chipTextSelected: {
    color: COLORS.ivory,
    fontWeight: '600',
  },
  seasonRow: {
    flexDirection: 'row',
    gap: 6,
  },
  seasonChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  miniDot: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  colorInstructionTray: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  colorTrayHeading: {
    fontSize: 11.5,
    color: COLORS.espressoMuted,
    marginBottom: 8,
  },
  colorChoicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  generateButton: {
    marginTop: 16,
    height: 46,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  generateButtonPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  generateButtonText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.7,
    color: COLORS.ivory,
  },
  emptyBox: {
    padding: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.sand,
    backgroundColor: COLORS.sandSoft,
  },
  emptyEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.7,
    color: COLORS.burgundy,
    marginBottom: 6,
  },
  emptyTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    color: COLORS.charcoal,
    marginBottom: 6,
  },
  emptyBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.espresso,
    marginBottom: 14,
  },
  secondaryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 4,
    borderWidth: 1.2,
    borderColor: COLORS.espresso,
  },
  secondaryButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  resultsSection: {
    gap: 16,
  },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: COLORS.espresso,
  },
  tapHint: {
    fontSize: 11.5,
    color: COLORS.espressoMuted,
  },
  recCard: {
    padding: 16,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
  },
  recHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  recTitleGroup: {
    flex: 1,
  },
  recEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.burgundy,
    marginBottom: 3,
  },
  recTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    color: COLORS.charcoal,
  },
  scoreBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  scoreValue: {
    fontFamily: SERIF_FONT,
    fontSize: 18,
    color: COLORS.burgundy,
  },
  scoreUnit: {
    fontSize: 10.5,
    color: COLORS.espressoMuted,
  },
  garmentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  garmentTile: {
    width: '31%',
    padding: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  garmentTileSelected: {
    borderColor: COLORS.burgundy,
    borderWidth: 1.5,
  },
  garmentImageBox: {
    width: '100%',
    aspectRatio: 0.85,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: COLORS.imageBg,
    marginBottom: 6,
    position: 'relative',
  },
  garmentImage: {
    width: '100%',
    height: '100%',
  },
  garmentFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  garmentFallbackText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.espressoMuted,
    textAlign: 'center',
  },
  garmentColorDot: {
    position: 'absolute',
    right: 5,
    bottom: 5,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.ivory,
  },
  garmentCat: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 0.6,
    color: COLORS.espressoMuted,
    textTransform: 'uppercase',
  },
  garmentTitle: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.charcoal,
    marginTop: 1,
  },
  swapTray: {
    marginBottom: 12,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.ivory,
  },
  swapTrayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  swapTrayTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.charcoal,
  },
  swapCloseText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  smartSwapBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    marginBottom: 10,
  },
  smartSwapBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ivory,
  },
  altRow: {
    gap: 8,
  },
  altCard: {
    width: 82,
    padding: 5,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
  },
  altThumbWrap: {
    width: '100%',
    height: 70,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: COLORS.imageBg,
    marginBottom: 4,
  },
  altThumb: {
    width: '100%',
    height: '100%',
  },
  altFallbackText: {
    fontSize: 10,
    color: COLORS.espressoMuted,
  },
  altTitle: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  swapEmptyText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.espressoMuted,
  },
  swapFeedbackText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.burgundy,
    marginBottom: 10,
  },
  colorStoryRow: {
    marginBottom: 12,
  },
  miniSectionLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.espressoMuted,
    marginBottom: 6,
  },
  colorStorySwatches: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  colorStoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: COLORS.ivory,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  colorStoryDot: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  colorStoryName: {
    fontSize: 11,
    color: COLORS.charcoal,
  },
  explanationsBox: {
    marginBottom: 14,
  },
  explanationLine: {
    fontSize: 12.5,
    lineHeight: 19,
    color: COLORS.espresso,
    marginBottom: 3,
  },
  recFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  saveButton: {
    flex: 1,
    height: 44,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  saveButtonSaved: {
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.sand,
  },
  saveButtonText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.ivory,
  },
  saveButtonTextSaved: {
    color: COLORS.espresso,
  },
  viewStudioBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.espresso,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewStudioBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  pressed: {
    opacity: 0.8,
  },
});
