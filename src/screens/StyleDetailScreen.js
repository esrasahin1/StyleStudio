import {
  Image,
  Platform,
  Pressable,
  ScrollView,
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

export default function StyleDetailScreen({
  styleItem,
  onBack,
  onCreateStyleWithWardrobe,
}) {
  const { width, height } = useWindowDimensions();
  const isCompactScreen = width < 360 || height < 720;

  if (!styleItem) {
    return null;
  }

  const hasGalleryImages =
    Array.isArray(styleItem.gallery) && styleItem.gallery.length > 0;

  return (
    <ScrollView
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

        {/* Cover Image */}
        <View style={styles.coverFrame}>
          <Image
            source={styleItem.coverImage}
            style={[
              styles.coverImage,
              isCompactScreen && styles.coverImageCompact,
            ]}
            resizeMode="cover"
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

          {hasGalleryImages ? (
            <View style={styles.galleryGrid}>
              {styleItem.gallery.map((imgSource, index) => (
                <View key={index} style={styles.galleryCard}>
                  <Image
                    source={imgSource}
                    style={styles.galleryImage}
                    resizeMode="cover"
                  />
                </View>
              ))}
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
  coverImage: {
    width: '100%',
    height: 360,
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
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  galleryCard: {
    width: '48%',
    aspectRatio: 0.75,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  galleryImage: {
    width: '100%',
    height: '100%',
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
