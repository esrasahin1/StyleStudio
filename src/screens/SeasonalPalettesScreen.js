import { useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  findSubPalette,
  getSubPalettesForSeason,
  SEASONAL_PALETTES,
} from '../data/seasonalPalettesData';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  charcoal: '#252525',
  surface: '#EFE8DC',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function SeasonalPalettesScreen({ onBack }) {
  const scrollRef = useRef(null);
  const [selectedSeasonId, setSelectedSeasonId] = useState('autumn');
  const [selectedSubPaletteId, setSelectedSubPaletteId] = useState(null);

  const activeSeason =
    SEASONAL_PALETTES.find((item) => item.id === selectedSeasonId) ||
    SEASONAL_PALETTES[0];
  const seasonSubPalettes = getSubPalettesForSeason(activeSeason.id);
  const activeSubPalette = findSubPalette(activeSeason.id, selectedSubPaletteId);

  const scrollToTop = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ y: 0, animated: false });
    }
  };

  const handleSelectSeason = (seasonId) => {
    setSelectedSeasonId(seasonId);
    setSelectedSubPaletteId(null);
  };

  const handleOpenSubPalette = (subId) => {
    setSelectedSubPaletteId(subId);
    scrollToTop();
  };

  const handleBackToSeasonSubs = () => {
    setSelectedSubPaletteId(null);
    scrollToTop();
  };

  const isViewingSubPalette = Boolean(activeSubPalette);
  const backLabel = isViewingSubPalette
    ? `${activeSeason.name} Characters`
    : 'Discover';
  const backAccessibilityLabel = isViewingSubPalette
    ? `Back to ${activeSeason.name} Characters`
    : 'Back to Discover';
  const handleBackPress = isViewingSubPalette ? handleBackToSeasonSubs : onBack;

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={styles.container}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backAccessibilityLabel}
          onPress={handleBackPress}
          hitSlop={10}
          style={({ pressed }) => [
            styles.backRow,
            pressed && styles.backRowPressed,
          ]}
        >
          <Text style={styles.backArrow}>←</Text>
          <Text style={styles.backText}>{backLabel}</Text>
        </Pressable>

        {isViewingSubPalette ? (
          <View>
            <Text style={styles.eyebrow}>
              {activeSeason.name.toUpperCase()} CHARACTER ·{' '}
              {activeSubPalette.undertone.toUpperCase()}
            </Text>
            <Text style={styles.title}>{activeSubPalette.name}</Text>
            <Text style={styles.description}>{activeSubPalette.description}</Text>

            <View style={styles.editorialCard}>
              <Text style={styles.cardEyebrow}>SIGNATURE PALETTE (5 SHADES)</Text>

              <View style={styles.subPreviewBar}>
                {activeSubPalette.swatches.map((swatch) => (
                  <View
                    key={`bar-${activeSubPalette.id}-${swatch.name}`}
                    style={[
                      styles.subPreviewSegment,
                      { backgroundColor: swatch.hex },
                    ]}
                  />
                ))}
              </View>

              <View style={styles.detailSwatchList}>
                {activeSubPalette.swatches.map((swatch) => (
                  <View key={swatch.name} style={styles.detailSwatchRow}>
                    <View
                      style={[
                        styles.detailSwatchTile,
                        { backgroundColor: swatch.hex },
                      ]}
                    />
                    <View style={styles.detailSwatchMeta}>
                      <Text style={styles.detailSwatchName}>{swatch.name}</Text>
                      <Text style={styles.detailSwatchHex}>
                        {swatch.hex.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>

              {activeSubPalette.stylingTip ? (
                <View style={styles.noteBox}>
                  <Text style={styles.noteLabel}>STYLING TIP</Text>
                  <Text style={styles.noteText}>
                    {activeSubPalette.stylingTip}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : (
          <View>
            <Text style={styles.eyebrow}>COLOR STUDIO · CURATED GUIDE</Text>
            <Text style={styles.title}>Seasonal Palettes</Text>
            <Text style={styles.description}>
              Explore the four seasonal color families to see how undertone,
              depth, and softness shape a cohesive wardrobe.
            </Text>

            <View style={styles.pillRow}>
              {SEASONAL_PALETTES.map((season) => {
                const isActive = season.id === activeSeason.id;
                return (
                  <Pressable
                    key={season.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    onPress={() => handleSelectSeason(season.id)}
                    style={[styles.pill, isActive && styles.pillActive]}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        isActive && styles.pillTextActive,
                      ]}
                    >
                      {season.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {seasonSubPalettes.length > 0 ? (
              <View style={styles.stack}>
                {seasonSubPalettes.map((sub) => (
                  <View key={sub.id} style={styles.editorialCard}>
                    <Text style={styles.cardEyebrow}>
                      {activeSeason.name.toUpperCase()} ·{' '}
                      {sub.undertone.toUpperCase()}
                    </Text>
                    <Text style={styles.cardHeading}>{sub.name}</Text>
                    <Text style={styles.cardBody}>{sub.description}</Text>

                    <View style={styles.subPreviewBar}>
                      {sub.swatches.map((swatch) => (
                        <View
                          key={`${sub.id}-${swatch.name}`}
                          style={[
                            styles.subPreviewSegment,
                            { backgroundColor: swatch.hex },
                          ]}
                        />
                      ))}
                    </View>

                    <View style={styles.subSwatchRow}>
                      {sub.swatches.map((swatch) => (
                        <View key={swatch.name} style={styles.subSwatchItem}>
                          <View
                            style={[
                              styles.subSwatchDot,
                              { backgroundColor: swatch.hex },
                            ]}
                          />
                          <Text style={styles.subSwatchLabel} numberOfLines={1}>
                            {swatch.name}
                          </Text>
                        </View>
                      ))}
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${sub.name} — View Character Details`}
                      onPress={() => handleOpenSubPalette(sub.id)}
                      style={({ pressed }) => [
                        styles.subCtaButton,
                        pressed && styles.subCtaButtonPressed,
                      ]}
                    >
                      <Text style={styles.subCtaText}>
                        View Character Details
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.editorialCard}>
                <Text style={styles.cardEyebrow}>
                  {activeSeason.undertone.toUpperCase()}
                </Text>
                <Text style={styles.cardHeading}>
                  {activeSeason.name} Palette
                </Text>
                <Text style={styles.cardBody}>{activeSeason.summary}</Text>

                <View style={styles.swatchGrid}>
                  {activeSeason.swatches.map((swatch) => (
                    <View key={swatch.name} style={styles.swatchItem}>
                      <View
                        style={[
                          styles.swatchSquare,
                          { backgroundColor: swatch.hex },
                        ]}
                      />
                      <Text style={styles.swatchName} numberOfLines={1}>
                        {swatch.name}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.noteBox}>
                  <Text style={styles.noteLabel}>STYLING NOTE</Text>
                  <Text style={styles.noteText}>{activeSeason.stylingNote}</Text>
                </View>
              </View>
            )}
          </View>
        )}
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
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  pillActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundy,
  },
  pillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  pillTextActive: {
    color: COLORS.ivory,
  },
  stack: {
    gap: 14,
  },
  editorialCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 18,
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
    lineHeight: 27,
    color: COLORS.charcoal,
    marginBottom: 6,
  },
  cardBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.espresso,
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 18,
  },
  swatchItem: {
    width: '30%',
    alignItems: 'center',
  },
  swatchSquare: {
    width: '100%',
    height: 46,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    marginBottom: 6,
  },
  swatchName: {
    fontSize: 11.5,
    color: COLORS.charcoal,
  },
  noteBox: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  noteLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.espresso,
    marginBottom: 4,
  },
  noteText: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.charcoal,
  },
  subPreviewBar: {
    flexDirection: 'row',
    height: 22,
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    marginTop: 14,
    marginBottom: 12,
  },
  subPreviewSegment: {
    flex: 1,
    height: '100%',
  },
  subSwatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  subSwatchItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  subSwatchDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  subSwatchLabel: {
    fontSize: 11,
    color: COLORS.charcoal,
  },
  subCtaButton: {
    marginTop: 16,
    height: 44,
    borderRadius: 6,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subCtaButtonPressed: {
    opacity: 0.88,
  },
  subCtaText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.ivory,
    letterSpacing: 0.3,
  },
  detailSwatchList: {
    gap: 10,
    marginTop: 4,
  },
  detailSwatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  detailSwatchTile: {
    width: 34,
    height: 34,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  detailSwatchMeta: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailSwatchName: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  detailSwatchHex: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.8,
    color: COLORS.espresso,
  },
});
