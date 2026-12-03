import { useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  charcoal: '#252525',
  placeholderSurface: 'rgba(213, 197, 178, 0.18)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

function resolveGalleryAspectRatio(item, source) {
  if (
    item &&
    typeof item === 'object' &&
    typeof item.aspectRatio === 'number' &&
    item.aspectRatio > 0
  ) {
    return item.aspectRatio;
  }

  const resolved = Image.resolveAssetSource(source);
  if (resolved && resolved.width > 0 && resolved.height > 0) {
    return resolved.width / resolved.height;
  }

  return 0.67;
}

function buildGalleryLayout(items) {
  const normalized = [];
  const left = [];
  const right = [];
  let leftHeight = 0;
  let rightHeight = 0;

  items.forEach((item, index) => {
    const isObject = item && typeof item === 'object' && 'source' in item;
    const source = isObject ? item.source : item;
    const aspectRatio = resolveGalleryAspectRatio(item, source);

    const entry = { key: `${index}`, source, aspectRatio, index };
    normalized.push(entry);
    const relativeHeight = 1 / aspectRatio;

    if (leftHeight <= rightHeight) {
      left.push(entry);
      leftHeight += relativeHeight;
    } else {
      right.push(entry);
      rightHeight += relativeHeight;
    }
  });

  return { normalized, left, right };
}

export default function StyleDetailScreen({
  styleItem,
  onBack,
  backLabel = 'Discover',
  onCreateStyleWithWardrobe,
}) {
  const { width, height } = useWindowDimensions();
  const isCompactScreen = width < 360 || height < 720;
  const [activeImageIndex, setActiveImageIndex] = useState(null);

  if (!styleItem) {
    return null;
  }

  const hasGalleryImages =
    Array.isArray(styleItem.gallery) && styleItem.gallery.length > 0;
  const galleryLayout = hasGalleryImages
    ? buildGalleryLayout(styleItem.gallery)
    : null;

  const coverFrameHeight = isCompactScreen ? 300 : 360;
  const coverContainerWidth = Math.min(width - 44, 460);
  const coverResizeMode = styleItem.detailCoverResizeMode || 'cover';
  const hasCustomCoverCrop =
    coverResizeMode === 'cover' &&
    typeof styleItem.detailCoverCropTop === 'number' &&
    typeof styleItem.detailCoverNaturalRatio === 'number' &&
    styleItem.detailCoverNaturalRatio > 0;
  const croppedCoverHeight = hasCustomCoverCrop
    ? Math.max(
        coverFrameHeight,
        coverContainerWidth / styleItem.detailCoverNaturalRatio
      )
    : coverFrameHeight;
  const croppedCoverOffsetTop = hasCustomCoverCrop
    ? -Math.min(
        Math.max(0, croppedCoverHeight - coverFrameHeight),
        Math.round(croppedCoverHeight * styleItem.detailCoverCropTop)
      )
    : 0;
  const totalGalleryCount = galleryLayout ? galleryLayout.normalized.length : 0;
  const activeViewerEntry =
    galleryLayout &&
    activeImageIndex !== null &&
    activeImageIndex >= 0 &&
    activeImageIndex < totalGalleryCount
      ? galleryLayout.normalized[activeImageIndex]
      : null;

  const viewerTopInset =
    Platform.OS === 'android'
      ? (RNStatusBar.currentHeight || 24) + 12
      : isCompactScreen
        ? 44
        : 54;
  const viewerBottomInset = Platform.OS === 'ios' ? 32 : 20;

  const handleCloseViewer = () => setActiveImageIndex(null);
  const handlePrevImage = () => {
    setActiveImageIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : prev));
  };
  const handleNextImage = () => {
    setActiveImageIndex((prev) =>
      prev !== null && prev < totalGalleryCount - 1 ? prev + 1 : prev
    );
  };

  const renderGalleryCard = (entry) => (
    <Pressable
      key={entry.key}
      accessibilityRole="button"
      accessibilityLabel={`View ${styleItem.name} inspiration look ${entry.index + 1} full screen`}
      onPress={() => setActiveImageIndex(entry.index)}
      style={({ pressed }) => [
        styles.galleryCard,
        { aspectRatio: entry.aspectRatio },
        pressed && styles.galleryCardPressed,
      ]}
    >
      <Image
        source={entry.source}
        style={styles.galleryImage}
        resizeMode="contain"
        accessibilityLabel={`${styleItem.name} inspiration look ${entry.index + 1}`}
      />
    </Pressable>
  );

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
      <View style={styles.container}>
        {/* Back Navigation */}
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

        {/* Cover Image */}
        <View
          style={[
            styles.coverFrame,
            { height: coverFrameHeight },
            coverResizeMode === 'contain' && styles.coverFrameContain,
          ]}
        >
          <Image
            source={styleItem.coverImage}
            style={
              hasCustomCoverCrop
                ? [
                    styles.coverImageCropped,
                    {
                      height: croppedCoverHeight,
                      top: croppedCoverOffsetTop,
                    },
                  ]
                : [
                    styles.coverImage,
                    isCompactScreen && styles.coverImageCompact,
                  ]
            }
            resizeMode={coverResizeMode}
            accessibilityLabel={`${styleItem.name} cover inspiration`}
          />
        </View>

        {/* Style Name & Description */}
        <View style={styles.infoBlock}>
          <Text style={styles.eyebrow}>STYLE EDIT</Text>
          <Text
            style={[
              styles.title,
              isCompactScreen && styles.titleCompact,
            ]}
          >
            {styleItem.name}
          </Text>
          {styleItem.subtitle ? (
            <Text style={styles.subtitle}>{styleItem.subtitle}</Text>
          ) : null}
          <Text style={styles.description}>{styleItem.description}</Text>
        </View>

        <View style={styles.divider} />

        {/* Color Palette */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>COLOR PALETTE</Text>
          <View style={styles.paletteRow}>
            {styleItem.palette.map((swatch) => (
              <View key={swatch.name} style={styles.swatchItem}>
                <View
                  style={[
                    styles.swatchCircle,
                    { backgroundColor: swatch.hex },
                  ]}
                />
                <Text style={styles.swatchName} numberOfLines={1}>
                  {swatch.name}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.divider} />

        {/* Inspiration Gallery */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>INSPIRATION GALLERY</Text>

          {hasGalleryImages && galleryLayout ? (
            <View style={styles.masonryRow}>
              <View style={styles.masonryColumn}>
                {galleryLayout.left.map(renderGalleryCard)}
              </View>
              <View style={styles.masonryColumn}>
                {galleryLayout.right.map(renderGalleryCard)}
              </View>
            </View>
          ) : (
            <View style={styles.galleryPlaceholderWrap}>
              <View style={styles.galleryPlaceholderRow}>
                <View style={styles.galleryPlaceholderTile}>
                  <Text style={styles.galleryTileLabel}>Look 01</Text>
                </View>
                <View style={styles.galleryPlaceholderTile}>
                  <Text style={styles.galleryTileLabel}>Look 02</Text>
                </View>
              </View>
              <Text style={styles.galleryNote}>
                Additional curated {styleItem.name} inspiration photos will
                appear here once selected.
              </Text>
            </View>
          )}
        </View>

        {/* Primary CTA */}
        <View style={styles.ctaSection}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create this style with my wardrobe"
            onPress={() =>
              onCreateStyleWithWardrobe && onCreateStyleWithWardrobe(styleItem)
            }
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.primaryButtonPressed,
            ]}
          >
            <Text style={styles.primaryButtonText}>
              Create this style with my wardrobe
            </Text>
          </Pressable>
        </View>
      </View>
      </ScrollView>

      {/* Full-Screen Gallery Viewer */}
      <Modal
        visible={activeViewerEntry !== null}
        animationType="fade"
        transparent={false}
        statusBarTranslucent
        onRequestClose={handleCloseViewer}
      >
        <View style={styles.viewerRoot}>
          {/* Top Bar */}
          <View style={[styles.viewerTopBar, { paddingTop: viewerTopInset }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Back to ${styleItem.name}`}
              onPress={handleCloseViewer}
              hitSlop={12}
              style={({ pressed }) => [
                styles.viewerBackBtn,
                pressed && styles.viewerBtnPressed,
              ]}
            >
              <Text style={styles.viewerBackArrow}>←</Text>
              <Text style={styles.viewerBackText}>Back</Text>
            </Pressable>

            {activeViewerEntry ? (
              <Text style={styles.viewerCounter}>
                {activeViewerEntry.index + 1} / {totalGalleryCount}
              </Text>
            ) : null}
          </View>

          {/* Uncropped Full-Screen Image */}
          <View style={styles.viewerStage}>
            {activeViewerEntry ? (
              <Image
                source={activeViewerEntry.source}
                style={styles.viewerImage}
                resizeMode="contain"
                accessibilityLabel={`${styleItem.name} look ${activeViewerEntry.index + 1} full screen`}
              />
            ) : null}
          </View>

          {/* Bottom Prev / Next Controls */}
          {totalGalleryCount > 1 && activeViewerEntry ? (
            <View
              style={[
                styles.viewerBottomBar,
                { paddingBottom: viewerBottomInset },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous photo"
                disabled={activeViewerEntry.index === 0}
                onPress={handlePrevImage}
                style={({ pressed }) => [
                  styles.viewerNavBtn,
                  activeViewerEntry.index === 0 && styles.viewerNavBtnDisabled,
                  pressed &&
                    activeViewerEntry.index > 0 &&
                    styles.viewerBtnPressed,
                ]}
              >
                <Text style={styles.viewerNavText}>‹ Previous</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next photo"
                disabled={activeViewerEntry.index === totalGalleryCount - 1}
                onPress={handleNextImage}
                style={({ pressed }) => [
                  styles.viewerNavBtn,
                  activeViewerEntry.index === totalGalleryCount - 1 &&
                    styles.viewerNavBtnDisabled,
                  pressed &&
                    activeViewerEntry.index < totalGalleryCount - 1 &&
                    styles.viewerBtnPressed,
                ]}
              >
                <Text style={styles.viewerNavText}>Next ›</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 40,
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
  coverFrame: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.sand,
  },
  coverFrameContain: {
    backgroundColor: COLORS.ivory,
  },
  coverImage: {
    width: '100%',
    height: 360,
  },
  coverImageCropped: {
    position: 'absolute',
    left: 0,
    right: 0,
    width: '100%',
  },
  coverImageCompact: {
    height: 300,
  },
  infoBlock: {
    marginTop: 22,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: COLORS.burgundy,
    marginBottom: 6,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '400',
    color: COLORS.charcoal,
  },
  titleCompact: {
    fontSize: 28,
    lineHeight: 34,
  },
  subtitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.espresso,
    marginTop: 6,
    letterSpacing: 0.2,
  },
  description: {
    fontSize: 14.5,
    lineHeight: 22,
    color: COLORS.charcoal,
    opacity: 0.88,
    marginTop: 10,
  },
  divider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
    marginVertical: 24,
  },
  section: {
    width: '100%',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: COLORS.espresso,
    marginBottom: 14,
  },
  paletteRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  swatchItem: {
    alignItems: 'center',
    minWidth: 52,
  },
  swatchCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: COLORS.sand,
    marginBottom: 6,
  },
  swatchName: {
    fontSize: 11.5,
    color: COLORS.espresso,
  },
  masonryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  masonryColumn: {
    flex: 1,
    gap: 12,
  },
  galleryCard: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  galleryCardPressed: {
    opacity: 0.88,
  },
  galleryImage: {
    width: '100%',
    height: '100%',
  },
  viewerRoot: {
    flex: 1,
    backgroundColor: '#161514',
  },
  viewerTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  viewerBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(213, 197, 178, 0.35)',
    backgroundColor: 'rgba(37, 37, 37, 0.72)',
  },
  viewerBackArrow: {
    fontSize: 17,
    color: COLORS.ivory,
    marginRight: 6,
  },
  viewerBackText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ivory,
    letterSpacing: 0.3,
  },
  viewerCounter: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 1,
    color: COLORS.sand,
  },
  viewerStage: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  viewerImage: {
    width: '100%',
    height: '100%',
  },
  viewerBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    gap: 12,
  },
  viewerNavBtn: {
    flex: 1,
    height: 44,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(213, 197, 178, 0.35)',
    backgroundColor: 'rgba(37, 37, 37, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerNavBtnDisabled: {
    opacity: 0.35,
  },
  viewerBtnPressed: {
    backgroundColor: 'rgba(213, 197, 178, 0.22)',
  },
  viewerNavText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ivory,
    letterSpacing: 0.4,
  },
  galleryPlaceholderWrap: {
    width: '100%',
  },
  galleryPlaceholderRow: {
    flexDirection: 'row',
    gap: 12,
  },
  galleryPlaceholderTile: {
    flex: 1,
    aspectRatio: 0.82,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.sand,
    backgroundColor: COLORS.placeholderSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryTileLabel: {
    fontFamily: SERIF_FONT,
    fontSize: 14,
    color: COLORS.espresso,
  },
  galleryNote: {
    fontSize: 12.5,
    lineHeight: 19,
    color: COLORS.espresso,
    marginTop: 12,
  },
  ctaSection: {
    marginTop: 28,
  },
  primaryButton: {
    width: '100%',
    height: 52,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  primaryButtonPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  primaryButtonText: {
    color: COLORS.ivory,
    fontSize: 14.5,
    fontWeight: '600',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
});
