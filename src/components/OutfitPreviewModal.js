import { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  getWardrobeCategoryLabel,
  WARDROBE_SEASONS,
} from '../data/wardrobeTaxonomy';
import {
  extractOutfitColorStory,
  organizeOutfitPreviewSlots,
} from '../utils/outfitPreviewHelper';
import { getGarmentDisplayTitle } from '../utils/wardrobeModel';
import AvatarCanvasView from './AvatarCanvasView';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.62)',
  burgundy: '#792F3D',
  burgundyTint: 'rgba(121, 47, 61, 0.08)',
  charcoal: '#252525',
  cardSurface: '#EFE8DC',
  imageBg: '#E8DFD1',
  disabledBg: 'rgba(213, 197, 178, 0.22)',
  disabledText: 'rgba(96, 70, 56, 0.45)',
  warning: '#7A542E',
  warningTint: 'rgba(122, 84, 46, 0.10)',
  swatchBorder: 'rgba(37, 37, 37, 0.16)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const SEASON_LABEL_MAP = WARDROBE_SEASONS.reduce((acc, s) => {
  acc[s.id] = s.label;
  return acc;
}, {});

function PreviewGarmentTile({ item, prominent = false }) {
  const uri = (item && (item.imageUri || item.thumbnailUri)) || null;
  const title = getGarmentDisplayTitle(item);
  const categoryLabel = getWardrobeCategoryLabel(item.category);
  const swatchHex =
    item.mainColor && item.mainColor.hex ? item.mainColor.hex : COLORS.sand;

  return (
    <View style={[styles.garmentTile, prominent && styles.garmentTileProminent]}>
      <View
        style={[
          styles.garmentImageWrap,
          prominent && styles.garmentImageWrapProminent,
        ]}
      >
        {uri ? (
          <Image
            source={{ uri }}
            style={styles.garmentImage}
            resizeMode="cover"
            accessibilityLabel={`${title} photograph`}
          />
        ) : (
          <View style={styles.imageFallback}>
            <Text style={styles.fallbackEyebrow}>ARCHIVE</Text>
            <Text style={styles.fallbackLabel}>Photo Unavailable</Text>
          </View>
        )}
      </View>

      <View style={styles.garmentCaption}>
        <Text style={styles.garmentTitle} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.garmentMetaRow}>
          <View style={[styles.colorDot, { backgroundColor: swatchHex }]} />
          <Text style={styles.garmentMeta} numberOfLines={1}>
            {item.brand ? `${item.brand} · ${categoryLabel}` : categoryLabel}
          </Text>
        </View>
      </View>
    </View>
  );
}

function PreviewSection({ label, items, prominentSingle = false }) {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  const singleProminent = prominentSingle && items.length === 1;

  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>{label}</Text>
      <View
        style={singleProminent ? styles.singleColumnWrap : styles.twoColumnGrid}
      >
        {items.map((item) => (
          <PreviewGarmentTile
            key={item.id}
            item={item}
            prominent={singleProminent}
          />
        ))}
      </View>
    </View>
  );
}

export default function OutfitPreviewModal({
  visible,
  outfit,
  wardrobeItems = [],
  avatarProfile = null,
  initialMode = 'editorial',
  onCustomizeAvatar,
  onClose,
}) {
  const { height: screenHeight } = useWindowDimensions();
  const avatarHeight = screenHeight < 740 ? 310 : 376;

  const [activeMode, setActiveMode] = useState(
    initialMode === 'avatar' ? 'avatar' : 'editorial'
  );
  const [isRotatingAvatar, setIsRotatingAvatar] = useState(false);

  useEffect(() => {
    if (visible) {
      setActiveMode(initialMode === 'avatar' ? 'avatar' : 'editorial');
    }
  }, [visible, initialMode]);

  const slots = useMemo(
    () => organizeOutfitPreviewSlots(outfit, wardrobeItems),
    [outfit, wardrobeItems]
  );

  const colorStory = useMemo(
    () => extractOutfitColorStory(slots.resolvedItems),
    [slots.resolvedItems]
  );

  if (!outfit) {
    return null;
  }

  const seasonLabel =
    outfit.season && SEASON_LABEL_MAP[outfit.season]
      ? SEASON_LABEL_MAP[outfit.season]
      : null;

  const eyebrowParts = [
    outfit.styleName ? outfit.styleName.toUpperCase() : 'EDITORIAL LOOKBOOK',
    seasonLabel ? seasonLabel.toUpperCase() : null,
  ].filter(Boolean);

  const topPad = Platform.OS === 'ios' ? 54 : 18;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        {/* Top Bar */}
        <View style={[styles.topBar, { paddingTop: topPad }]}>
          <View style={styles.topBarInner}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close outfit preview"
              onPress={onClose}
              hitSlop={10}
              style={({ pressed }) => [
                styles.backBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.backText}>← Back</Text>
            </Pressable>

            <View style={styles.headerCenter}>
              <Text style={styles.headerEyebrow}>OUTFIT STUDIO</Text>
              <Text style={styles.headerTitle}>Outfit Preview</Text>
            </View>

            <View style={styles.headerSpacer} />
          </View>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          scrollEnabled={!isRotatingAvatar}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.container}>
            {/* Honest Mode Bar: Editorial Look, My Avatar (2D), My Photo (Coming Later) */}
            <View style={styles.modeSection}>
              <View style={styles.modeBar}>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: activeMode === 'editorial' }}
                  accessibilityLabel="Editorial Look mode"
                  onPress={() => setActiveMode('editorial')}
                  style={({ pressed }) => [
                    styles.modeTab,
                    activeMode === 'editorial'
                      ? styles.modeTabActive
                      : styles.modeTabInactive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={
                      activeMode === 'editorial'
                        ? styles.modeTabTitleActive
                        : styles.modeTabTitleInactive
                    }
                  >
                    Editorial Look
                  </Text>
                  <Text
                    style={
                      activeMode === 'editorial'
                        ? styles.modeTabSubActive
                        : styles.modeTabSubInactive
                    }
                  >
                    LOOKBOOK
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: activeMode === 'avatar' }}
                  accessibilityLabel="My Avatar 2D preview mode"
                  onPress={() => setActiveMode('avatar')}
                  style={({ pressed }) => [
                    styles.modeTab,
                    activeMode === 'avatar'
                      ? styles.modeTabActive
                      : styles.modeTabInactive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={
                      activeMode === 'avatar'
                        ? styles.modeTabTitleActive
                        : styles.modeTabTitleInactive
                    }
                  >
                    My Avatar
                  </Text>
                  <Text
                    style={
                      activeMode === 'avatar'
                        ? styles.modeTabSubActive
                        : styles.modeTabSubInactive
                    }
                  >
                    2D AVATAR
                  </Text>
                </Pressable>

                <View
                  accessibilityRole="tab"
                  accessibilityState={{ disabled: true, selected: false }}
                  accessibilityLabel="My Photo AI Try-On coming later"
                  style={[styles.modeTab, styles.modeTabDisabled]}
                >
                  <Text style={styles.modeTabTitleDisabled}>My Photo</Text>
                  <Text style={styles.modeTabSubDisabled}>COMING LATER</Text>
                </View>
              </View>

              <Text style={styles.modeCaption}>
                {activeMode === 'avatar'
                  ? "A stylized 2D illustration using your outfit's colors and silhouettes. Not AI photo fitting."
                  : 'Editorial Look arranges your real wardrobe photos into a structured lookbook. Switch to My Avatar for a 2D illustration preview.'}
              </Text>
            </View>

            {/* Outfit Name & Style */}
            <View style={styles.titleBlock}>
              <Text style={styles.eyebrow}>{eyebrowParts.join(' · ')}</Text>
              <Text style={styles.title}>{outfit.name}</Text>
              {outfit.occasion ? (
                <Text style={styles.subtitle}>{outfit.occasion}</Text>
              ) : null}
            </View>

            <View style={styles.divider} />

            {/* Missing Garment Notice */}
            {slots.missingCount > 0 ? (
              <View style={styles.warningBanner}>
                <Text style={styles.warningText}>
                  {slots.missingCount === 1
                    ? '1 garment from this outfit was removed from My Wardrobe and is not shown in this preview.'
                    : `${slots.missingCount} garments from this outfit were removed from My Wardrobe and are not shown in this preview.`}
                </Text>
              </View>
            ) : null}

            {/* Empty State when no garments resolve (Editorial mode) */}
            {activeMode === 'avatar' ? (
              <>
                <View style={styles.avatarStageCard}>
                  <View style={styles.avatarStageHeader}>
                    <Text style={styles.avatarStageTag}>
                      2D EDITORIAL AVATAR PREVIEW
                    </Text>
                    {onCustomizeAvatar ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Customize Avatar"
                        onPress={onCustomizeAvatar}
                        hitSlop={8}
                        style={({ pressed }) => [
                          styles.customizeAvatarBtn,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.customizeAvatarText}>
                          Customize Avatar
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>

                  <AvatarCanvasView
                    avatarProfile={avatarProfile}
                    outfitSlots={slots}
                    height={avatarHeight}
                    isVisible={visible}
                    onRotateStart={() => setIsRotatingAvatar(true)}
                    onRotateEnd={() => setIsRotatingAvatar(false)}
                  />

                  <Text style={styles.avatarHonestNote}>
                    3D HumanForge avatar preview with 2D editorial fallback when
                    offline. Wardrobe garment fitting arrives in Phase 2.
                  </Text>
                </View>

                {slots.isEmpty ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyHeading}>
                      No Garments Available to Style
                    </Text>
                    <Text style={styles.emptyBody}>
                      Showing your base avatar. Edit this outfit to select
                      current pieces from My Wardrobe.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>
                      PAIRED WARDROBE PIECES ({slots.resolvedItems.length})
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.wornStrip}
                    >
                      {slots.resolvedItems.map((item) => {
                        const uri = item.thumbnailUri || item.imageUri;
                        const title = getGarmentDisplayTitle(item);
                        return (
                          <View key={item.id} style={styles.wornChipCard}>
                            <View style={styles.wornThumbWrap}>
                              {uri ? (
                                <Image
                                  source={{ uri }}
                                  style={styles.wornThumb}
                                  resizeMode="cover"
                                />
                              ) : (
                                <View style={styles.wornThumbFallback} />
                              )}
                            </View>
                            <Text style={styles.wornTitle} numberOfLines={1}>
                              {title}
                            </Text>
                          </View>
                        );
                      })}
                    </ScrollView>
                  </View>
                )}

                {colorStory.length > 0 ? (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>COLOR STORY</Text>
                    <View style={styles.colorStoryCard}>
                      <View style={styles.paletteStrip}>
                        {colorStory.map((swatch) => (
                          <View
                            key={`av-bar-${swatch.hex}`}
                            style={[
                              styles.paletteSegment,
                              {
                                backgroundColor: swatch.hex,
                                flex: swatch.count,
                              },
                            ]}
                          />
                        ))}
                      </View>
                      <View style={styles.swatchChipsRow}>
                        {colorStory.map((swatch) => (
                          <View
                            key={`av-chip-${swatch.hex}`}
                            style={styles.swatchChip}
                          >
                            <View
                              style={[
                                styles.swatchChipDot,
                                { backgroundColor: swatch.hex },
                              ]}
                            />
                            <Text style={styles.swatchChipName}>
                              {swatch.name}
                            </Text>
                            <Text style={styles.swatchChipHex}>
                              {swatch.hex}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>
                ) : null}
              </>
            ) : slots.isEmpty ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyHeading}>
                  No Garments Available to Preview
                </Text>
                <Text style={styles.emptyBody}>
                  The pieces in this outfit are no longer in My Wardrobe. Edit
                  the outfit to add current wardrobe pieces.
                </Text>
              </View>
            ) : (
              <>
                {/* Main Look (Dress or Tops + Bottoms) */}
                <PreviewSection
                  label={slots.hasDress ? 'MAIN LOOK · FULL PIECE' : 'MAIN LOOK'}
                  items={slots.mainLook}
                  prominentSingle
                />

                {/* Outerwear */}
                <PreviewSection
                  label="OUTERWEAR"
                  items={slots.outerwear}
                  prominentSingle
                />

                {/* Footwear */}
                <PreviewSection label="FOOTWEAR" items={slots.shoes} />

                {/* Finishing Touches (Bags & Accessories) */}
                <PreviewSection
                  label="FINISHING TOUCHES"
                  items={slots.finishingTouches}
                />

                {/* Color Story */}
                {colorStory.length > 0 ? (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>COLOR STORY</Text>
                    <View style={styles.colorStoryCard}>
                      <View style={styles.paletteStrip}>
                        {colorStory.map((swatch) => (
                          <View
                            key={`bar-${swatch.hex}`}
                            style={[
                              styles.paletteSegment,
                              {
                                backgroundColor: swatch.hex,
                                flex: swatch.count,
                              },
                            ]}
                          />
                        ))}
                      </View>

                      <View style={styles.swatchChipsRow}>
                        {colorStory.map((swatch) => (
                          <View
                            key={`chip-${swatch.hex}`}
                            style={styles.swatchChip}
                          >
                            <View
                              style={[
                                styles.swatchChipDot,
                                { backgroundColor: swatch.hex },
                              ]}
                            />
                            <Text style={styles.swatchChipName}>
                              {swatch.name}
                            </Text>
                            <Text style={styles.swatchChipHex}>
                              {swatch.hex}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.sand,
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: COLORS.ivory,
  },
  topBarInner: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 68,
    paddingVertical: 6,
  },
  headerSpacer: {
    width: 68,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  headerCenter: {
    alignItems: 'center',
  },
  headerEyebrow: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 2.0,
    color: COLORS.espressoMuted,
  },
  headerTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    lineHeight: 25,
    color: COLORS.charcoal,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 38,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: 18,
  },
  modeSection: {
    gap: 8,
  },
  modeBar: {
    flexDirection: 'row',
    gap: 8,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  modeTabActive: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  modeTabInactive: {
    backgroundColor: COLORS.cardSurface,
    borderColor: COLORS.sand,
  },
  modeTabDisabled: {
    backgroundColor: COLORS.disabledBg,
    borderColor: COLORS.sand,
  },
  modeTabTitleActive: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ivory,
  },
  modeTabSubActive: {
    fontSize: 8.5,
    fontWeight: '600',
    letterSpacing: 1.2,
    color: 'rgba(245, 240, 232, 0.85)',
  },
  modeTabTitleInactive: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  modeTabSubInactive: {
    fontSize: 8.5,
    fontWeight: '600',
    letterSpacing: 1.0,
    color: COLORS.espressoMuted,
  },
  modeTabTitleDisabled: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.disabledText,
  },
  modeTabSubDisabled: {
    fontSize: 8.5,
    fontWeight: '600',
    letterSpacing: 1.0,
    color: COLORS.disabledText,
  },
  avatarStageCard: {
    paddingVertical: 16,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
    gap: 12,
  },
  avatarStageHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  avatarStageTag: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.7,
    color: COLORS.burgundy,
  },
  customizeAvatarBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.espresso,
    backgroundColor: COLORS.ivory,
  },
  customizeAvatarText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  avatarHonestNote: {
    fontSize: 11.5,
    lineHeight: 17,
    color: COLORS.espressoMuted,
    textAlign: 'center',
  },
  wornStrip: {
    gap: 10,
    paddingVertical: 2,
  },
  wornChipCard: {
    width: 84,
    gap: 5,
  },
  wornThumbWrap: {
    width: 84,
    height: 108,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.imageBg,
  },
  wornThumb: {
    width: '100%',
    height: '100%',
  },
  wornThumbFallback: {
    flex: 1,
    backgroundColor: COLORS.imageBg,
  },
  wornTitle: {
    fontSize: 11,
    color: COLORS.espresso,
    textAlign: 'center',
  },
  modeCaption: {
    fontSize: 11.5,
    lineHeight: 17,
    color: COLORS.espressoMuted,
  },
  titleBlock: {
    gap: 4,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2.0,
    color: COLORS.burgundy,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 27,
    lineHeight: 33,
    color: COLORS.charcoal,
  },
  subtitle: {
    fontSize: 13.5,
    color: COLORS.espresso,
  },
  divider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
  },
  warningBanner: {
    padding: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.warning,
    backgroundColor: COLORS.warningTint,
  },
  warningText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.warning,
  },
  section: {
    gap: 10,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2.0,
    color: COLORS.espresso,
  },
  singleColumnWrap: {
    width: '100%',
  },
  twoColumnGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  garmentTile: {
    width: '48%',
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  garmentTileProminent: {
    width: '100%',
  },
  garmentImageWrap: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: COLORS.imageBg,
  },
  garmentImageWrapProminent: {
    maxHeight: 340,
  },
  garmentImage: {
    width: '100%',
    height: '100%',
  },
  imageFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  fallbackEyebrow: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.espresso,
  },
  fallbackLabel: {
    fontFamily: SERIF_FONT,
    fontSize: 13,
    color: COLORS.charcoal,
  },
  garmentCaption: {
    paddingHorizontal: 11,
    paddingVertical: 10,
    gap: 4,
  },
  garmentTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 14.5,
    color: COLORS.charcoal,
  },
  garmentMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  colorDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  garmentMeta: {
    flex: 1,
    fontSize: 11.5,
    color: COLORS.espresso,
  },
  colorStoryCard: {
    padding: 14,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    gap: 12,
  },
  paletteStrip: {
    flexDirection: 'row',
    height: 22,
    borderRadius: 5,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  paletteSegment: {
    height: '100%',
  },
  swatchChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  swatchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  swatchChipDot: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  swatchChipName: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  swatchChipHex: {
    fontSize: 11,
    color: COLORS.espressoMuted,
  },
  emptyCard: {
    padding: 20,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    gap: 6,
  },
  emptyHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 18,
    color: COLORS.charcoal,
  },
  emptyBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.espresso,
  },
  pressed: {
    opacity: 0.78,
  },
});
