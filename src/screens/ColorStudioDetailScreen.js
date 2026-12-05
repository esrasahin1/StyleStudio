import { useRef, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  COLOR_HARMONY_GUIDES,
  GARMENT_COLOR_SWATCHES,
  PERSONAL_COLOR_DIMENSIONS,
  SEASONAL_PALETTES,
  WINTER_SUB_PALETTES,
} from '../data/colorStudio';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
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

function SeasonalPalettesBody({ onScrollToTop }) {
  const [selectedSeasonId, setSelectedSeasonId] = useState('autumn');
  const [selectedWinterSubId, setSelectedWinterSubId] = useState(null);
  const activeSeason =
    SEASONAL_PALETTES.find((item) => item.id === selectedSeasonId) ||
    SEASONAL_PALETTES[0];
  const activeWinterSub = selectedWinterSubId
    ? WINTER_SUB_PALETTES.find((sub) => sub.id === selectedWinterSubId) || null
    : null;

  const handleSelectSeason = (seasonId) => {
    setSelectedSeasonId(seasonId);
    setSelectedWinterSubId(null);
  };

  const handleOpenWinterSub = (subId) => {
    setSelectedWinterSubId(subId);
    if (onScrollToTop) {
      onScrollToTop();
    }
  };

  const handleBackToWinterSubs = () => {
    setSelectedWinterSubId(null);
    if (onScrollToTop) {
      onScrollToTop();
    }
  };

  if (selectedSeasonId === 'winter' && activeWinterSub) {
    return (
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Winter Sub-Palettes"
          onPress={handleBackToWinterSubs}
          hitSlop={10}
          style={({ pressed }) => [
            styles.subBackButton,
            pressed && styles.backRowPressed,
          ]}
        >
          <Text style={styles.subBackArrow}>←</Text>
          <Text style={styles.subBackText}>Winter Sub-Palettes</Text>
        </Pressable>

        <Text style={styles.eyebrow}>WINTER PALETTE · OUTFIT RECOMMENDATIONS</Text>
        <Text style={styles.title}>{activeWinterSub.name}</Text>
        <Text style={styles.description}>{activeWinterSub.description}</Text>

        <View style={styles.subPaletteStripCard}>
          <View style={styles.winterSwatchRow}>
            {activeWinterSub.swatches.map((swatch) => (
              <View key={swatch.name} style={styles.winterSwatchItem}>
                <View
                  style={[
                    styles.winterSwatchDot,
                    { backgroundColor: swatch.hex },
                  ]}
                />
                <Text style={styles.winterSwatchLabel} numberOfLines={1}>
                  {swatch.name}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.outfitStack}>
          {activeWinterSub.outfits.map((outfit) => (
            <View key={outfit.id} style={styles.outfitCard}>
              <View style={styles.outfitImageFrame}>
                <Image
                  source={outfit.image}
                  style={styles.outfitImage}
                  resizeMode="contain"
                  accessibilityLabel={`${activeWinterSub.name} ${outfit.title} outfit`}
                />
              </View>
              <View style={styles.outfitCardBody}>
                <Text style={styles.cardEyebrow}>
                  {activeWinterSub.name.toUpperCase()}
                </Text>
                <Text style={styles.outfitTitle}>{outfit.title}</Text>
                <Text style={styles.cardBody}>{outfit.caption}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View>
      <Text style={styles.eyebrow}>COLOR STUDIO · CURATED GUIDE</Text>
      <Text style={styles.title}>Seasonal Palettes</Text>
      <Text style={styles.description}>
        Explore the four seasonal color families to see how undertone, depth,
        and softness shape a cohesive wardrobe.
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
                style={[styles.pillText, isActive && styles.pillTextActive]}
              >
                {season.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {activeSeason.id === 'winter' ? (
        <View style={styles.stack}>
          {WINTER_SUB_PALETTES.map((sub) => (
            <View key={sub.id} style={styles.editorialCard}>
              <Text style={styles.cardEyebrow}>WINTER SUB-PALETTE</Text>
              <Text style={styles.cardHeading}>{sub.name}</Text>
              <Text style={styles.cardBody}>{sub.description}</Text>

              <View style={styles.winterPreviewBar}>
                {sub.swatches.map((swatch) => (
                  <View
                    key={`${sub.id}-${swatch.name}`}
                    style={[
                      styles.winterPreviewSegment,
                      { backgroundColor: swatch.hex },
                    ]}
                  />
                ))}
              </View>

              <View style={styles.winterSwatchRow}>
                {sub.swatches.map((swatch) => (
                  <View key={swatch.name} style={styles.winterSwatchItem}>
                    <View
                      style={[
                        styles.winterSwatchDot,
                        { backgroundColor: swatch.hex },
                      ]}
                    />
                    <Text style={styles.winterSwatchLabel} numberOfLines={1}>
                      {swatch.name}
                    </Text>
                  </View>
                ))}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${sub.name} — View Character Details`}
                onPress={() => handleOpenWinterSub(sub.id)}
                style={({ pressed }) => [
                  styles.winterCtaButton,
                  pressed && styles.winterCtaButtonPressed,
                ]}
              >
                <Text style={styles.winterCtaText}>View Character Details</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.editorialCard}>
          <Text style={styles.cardEyebrow}>
            {activeSeason.undertone.toUpperCase()}
          </Text>
          <Text style={styles.cardHeading}>{activeSeason.name} Palette</Text>
          <Text style={styles.cardBody}>{activeSeason.summary}</Text>

          <View style={styles.swatchGrid}>
            {activeSeason.swatches.map((swatch) => (
              <View key={swatch.name} style={styles.swatchItem}>
                <View
                  style={[styles.swatchSquare, { backgroundColor: swatch.hex }]}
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
  );
}

function PersonalColorAnalysisBody() {
  return (
    <View>
      <Text style={styles.eyebrow}>COLOR STUDIO · PREVIEW</Text>
      <Text style={styles.title}>Personal Color Analysis</Text>
      <Text style={styles.description}>
        Understand the three visual dimensions stylists look at when matching
        wardrobe colors to natural undertones and contrast.
      </Text>

      <View style={styles.stack}>
        {PERSONAL_COLOR_DIMENSIONS.map((dim) => (
          <View key={dim.title} style={styles.editorialCard}>
            <Text style={styles.cardHeading}>{dim.title}</Text>
            <Text style={styles.cardBody}>{dim.detail}</Text>
          </View>
        ))}
      </View>

      <View style={styles.honestNotice}>
        <Text style={styles.honestNoticeTag}>NOT YET INTEGRATED</Text>
        <Text style={styles.honestNoticeTitle}>
          Photo-Based Personal Color Analysis Coming Soon
        </Text>
        <Text style={styles.honestNoticeBody}>
          Automated undertone detection from selfies requires a dedicated
          analysis service and is not connected yet. For now, use Seasonal
          Palettes and Color Match Challenge to explore shades manually.
        </Text>
      </View>
    </View>
  );
}

function ColorHarmonyBody() {
  return (
    <View>
      <Text style={styles.eyebrow}>COLOR STUDIO · THEORY</Text>
      <Text style={styles.title}>Color Harmony</Text>
      <Text style={styles.description}>
        Four dependable color pairing principles used in editorial styling to
        keep outfits intentional and balanced.
      </Text>

      <View style={styles.stack}>
        {COLOR_HARMONY_GUIDES.map((guide) => (
          <View key={guide.id} style={styles.editorialCard}>
            <View style={styles.harmonyBar}>
              {guide.swatches.map((hex, index) => (
                <View
                  key={`${guide.id}-${index}`}
                  style={[styles.harmonyBarSegment, { backgroundColor: hex }]}
                />
              ))}
            </View>
            <Text style={styles.cardEyebrow}>
              {guide.formula.toUpperCase()}
            </Text>
            <Text style={styles.cardHeading}>{guide.title}</Text>
            <Text style={styles.cardBody}>{guide.description}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function TryDifferentColorsBody() {
  const [activeSlot, setActiveSlot] = useState('outer');
  const [garmentColors, setGarmentColors] = useState({
    outer: GARMENT_COLOR_SWATCHES[2], // Camel
    top: GARMENT_COLOR_SWATCHES[0], // Ivory
    bottom: GARMENT_COLOR_SWATCHES[8], // Espresso
  });

  const handleSelectColor = (swatch) => {
    setGarmentColors((prev) => ({
      ...prev,
      [activeSlot]: swatch,
    }));
  };

  return (
    <View>
      <Text style={styles.eyebrow}>COLOR STUDIO · LOCAL SWATCH PREVIEW</Text>
      <Text style={styles.title}>Try Different Colors</Text>
      <Text style={styles.description}>
        Test how an outer layer, top, and bottom interact across different
        editorial shades before building a look.
      </Text>

      {/* Simple local silhouette color-block preview */}
      <View style={styles.silhouetteCard}>
        <View style={styles.silhouettePreview}>
          <View style={styles.silhouetteTopRow}>
            <View
              style={[
                styles.outerBlock,
                { backgroundColor: garmentColors.outer.hex },
              ]}
            >
              <View
                style={[
                  styles.innerTopBlock,
                  { backgroundColor: garmentColors.top.hex },
                ]}
              />
            </View>
          </View>
          <View
            style={[
              styles.bottomBlock,
              { backgroundColor: garmentColors.bottom.hex },
            ]}
          />
        </View>

        <View style={styles.slotLegend}>
          <Text style={styles.slotLegendText}>
            Outer: {garmentColors.outer.name} · Top: {garmentColors.top.name} ·
            Bottom: {garmentColors.bottom.name}
          </Text>
        </View>
      </View>

      {/* Garment Slot Selector */}
      <View style={styles.pillRow}>
        {[
          { key: 'outer', label: 'Outer Layer' },
          { key: 'top', label: 'Top' },
          { key: 'bottom', label: 'Bottom' },
        ].map((slot) => {
          const isActive = activeSlot === slot.key;
          return (
            <Pressable
              key={slot.key}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              onPress={() => setActiveSlot(slot.key)}
              style={[styles.pill, isActive && styles.pillActive]}
            >
              <Text
                style={[styles.pillText, isActive && styles.pillTextActive]}
              >
                {slot.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Color Swatch Choices */}
      <View style={styles.colorPickerRow}>
        {GARMENT_COLOR_SWATCHES.map((swatch) => {
          const isSelected = garmentColors[activeSlot].id === swatch.id;
          return (
            <Pressable
              key={swatch.id}
              accessibilityRole="button"
              accessibilityLabel={`Set ${activeSlot} to ${swatch.name}`}
              onPress={() => handleSelectColor(swatch)}
              style={[
                styles.miniSwatchWrap,
                isSelected && styles.miniSwatchWrapSelected,
              ]}
            >
              <View
                style={[
                  styles.miniSwatchCircle,
                  { backgroundColor: swatch.hex },
                ]}
              />
              <Text style={styles.miniSwatchLabel} numberOfLines={1}>
                {swatch.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.honestNotice}>
        <Text style={styles.honestNoticeTag}>LOCAL PREVIEW ONLY</Text>
        <Text style={styles.honestNoticeTitle}>
          Wardrobe Photo Recoloring Coming Soon
        </Text>
        <Text style={styles.honestNoticeBody}>
          This interactive swatch board lets you compare color combinations
          locally. Real AI recoloring on your own garment photos is not enabled
          yet.
        </Text>
      </View>
    </View>
  );
}

export default function ColorStudioDetailScreen({ featureId, onBack }) {
  const scrollRef = useRef(null);
  const handleScrollToTop = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ y: 0, animated: false });
    }
  };

  const renderBody = () => {
    switch (featureId) {
      case 'seasonal-palettes':
        return <SeasonalPalettesBody onScrollToTop={handleScrollToTop} />;
      case 'personal-color-analysis':
        return <PersonalColorAnalysisBody />;
      case 'color-harmony':
        return <ColorHarmonyBody />;
      case 'try-different-colors':
        return <TryDifferentColorsBody />;
      default:
        return <SeasonalPalettesBody onScrollToTop={handleScrollToTop} />;
    }
  };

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

        {renderBody()}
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
  harmonyBar: {
    flexDirection: 'row',
    height: 36,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    marginBottom: 14,
  },
  harmonyBarSegment: {
    flex: 1,
    height: '100%',
  },
  silhouetteCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 18,
    alignItems: 'center',
    marginBottom: 18,
  },
  silhouettePreview: {
    width: 150,
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
  },
  silhouetteTopRow: {
    width: '100%',
    alignItems: 'center',
  },
  outerBlock: {
    width: 136,
    height: 112,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerTopBlock: {
    width: 58,
    height: 92,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  bottomBlock: {
    width: 108,
    height: 118,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  slotLegend: {
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
    width: '100%',
  },
  slotLegendText: {
    fontSize: 12,
    color: COLORS.espresso,
    textAlign: 'center',
  },
  colorPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  miniSwatchWrap: {
    width: '18%',
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  miniSwatchWrapSelected: {
    borderWidth: 1.5,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.surface,
  },
  miniSwatchCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    marginBottom: 4,
  },
  miniSwatchLabel: {
    fontSize: 10,
    color: COLORS.espresso,
  },
  honestNotice: {
    marginTop: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.sand,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    padding: 18,
  },
  honestNoticeTag: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
    marginBottom: 6,
  },
  honestNoticeTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 19,
    lineHeight: 25,
    color: COLORS.charcoal,
    marginBottom: 6,
  },
  honestNoticeBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.espresso,
  },
  subBackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
  },
  subBackArrow: {
    fontSize: 15,
    color: COLORS.burgundy,
    marginRight: 6,
  },
  subBackText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.burgundy,
    letterSpacing: 0.2,
  },
  winterPreviewBar: {
    flexDirection: 'row',
    height: 22,
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    marginTop: 14,
    marginBottom: 12,
  },
  winterPreviewSegment: {
    flex: 1,
    height: '100%',
  },
  winterSwatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  winterSwatchItem: {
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
  winterSwatchDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  winterSwatchLabel: {
    fontSize: 11,
    color: COLORS.charcoal,
  },
  winterCtaButton: {
    marginTop: 16,
    height: 44,
    borderRadius: 6,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  winterCtaButtonPressed: {
    opacity: 0.88,
  },
  winterCtaText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.ivory,
    letterSpacing: 0.3,
  },
  subPaletteStripCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 12,
    marginBottom: 18,
  },
  outfitStack: {
    gap: 18,
  },
  outfitCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
  },
  outfitImageFrame: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: COLORS.ivory,
  },
  outfitImage: {
    width: '100%',
    height: '100%',
  },
  outfitCardBody: {
    padding: 16,
  },
  outfitTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    lineHeight: 26,
    color: COLORS.charcoal,
    marginBottom: 5,
  },
});
