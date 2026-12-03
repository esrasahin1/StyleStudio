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
import {
  COLOR_STUDIO_FEATURES,
  DISCOVER_VISUAL_ASSETS,
  FEATURED_DISCOVER_STYLE_IDS,
} from '../data/colorStudio';
import { DISCOVER_STYLES } from '../data/discoverStyles';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  charcoal: '#252525',
  cardSurface: '#EFE8DC',
  colorStudioBg: '#ECE3D5',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function DiscoverScreen({
  onSelectStyle,
  onOpenExploreStyles,
  onOpenColorStudioFeature,
  onOpenAiStylist,
}) {
  const { width, height } = useWindowDimensions();
  const isCompactScreen = width < 360 || height < 720;

  const featuredStyles = FEATURED_DISCOVER_STYLE_IDS.map((id) =>
    DISCOVER_STYLES.find((item) => item.id === id)
  ).filter(Boolean);

  const styleRows = [];
  for (let i = 0; i < featuredStyles.length; i += 2) {
    styleRows.push(featuredStyles.slice(i, i + 2));
  }

  const renderStyleCard = (styleItem) => (
    <Pressable
      key={styleItem.id}
      accessibilityRole="button"
      accessibilityLabel={`Explore ${styleItem.name} style`}
      onPress={() => onSelectStyle && onSelectStyle(styleItem)}
      style={({ pressed }) => [
        styles.styleCard,
        pressed && styles.cardPressed,
      ]}
    >
      <View style={styles.imageFrame}>
        <Image
          source={styleItem.coverImage}
          style={styles.cardImage}
          resizeMode="cover"
          accessibilityLabel={`${styleItem.name} fashion inspiration`}
        />
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {styleItem.name}
        </Text>
      </View>
    </Pressable>
  );

  const renderColorStudioCard = (feature) => {
    const isChallenge = feature.id === 'color-match-challenge';
    const isTryColors = feature.id === 'try-different-colors';

    return (
      <Pressable
        key={feature.id}
        accessibilityRole="button"
        accessibilityLabel={`Open ${feature.title}`}
        onPress={() =>
          onOpenColorStudioFeature && onOpenColorStudioFeature(feature.id)
        }
        style={({ pressed }) => [
          styles.colorCard,
          isChallenge && styles.colorCardChallenge,
          pressed && styles.cardPressed,
        ]}
      >
        {feature.coverImage ? (
          <View style={styles.colorCardImageFrame}>
            <Image
              source={feature.coverImage}
              style={styles.colorCardImage}
              resizeMode="cover"
              accessibilityLabel={`${feature.title} preview`}
            />
          </View>
        ) : null}

        <View style={styles.colorCardBody}>
          <View style={styles.colorCardHeader}>
            <Text style={styles.colorCardBadge}>
              {isChallenge
                ? feature.eyebrow
                : feature.badge.toUpperCase()}
            </Text>
            {isChallenge ? (
              <View style={styles.challengePill}>
                <Text style={styles.challengePillText}>{feature.badge}</Text>
              </View>
            ) : (
              <Text style={styles.colorCardLink}>
                {isTryColors ? 'Try →' : 'Explore →'}
              </Text>
            )}
          </View>

          <Text style={styles.colorCardTitle}>{feature.title}</Text>
          <Text style={styles.colorCardSubtitle}>{feature.subtitle}</Text>

          {isTryColors ? (
            <View style={styles.dotSwatchRow}>
              {feature.swatches.map((hex, index) => (
                <View
                  key={`${feature.id}-${index}`}
                  style={[styles.dotSwatch, { backgroundColor: hex }]}
                />
              ))}
            </View>
          ) : isChallenge ? (
            <View style={styles.challengeSwatchRow}>
              {feature.swatches.map((hex, index) => (
                <View
                  key={`${feature.id}-${index}`}
                  style={[styles.challengeSwatchTile, { backgroundColor: hex }]}
                />
              ))}
            </View>
          ) : (
            <View style={styles.paletteBar}>
              {feature.swatches.map((hex, index) => (
                <View
                  key={`${feature.id}-${index}`}
                  style={[styles.paletteBarSegment, { backgroundColor: hex }]}
                />
              ))}
            </View>
          )}
        </View>
      </Pressable>
    );
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={styles.container}>
        {/* Main Discover Header */}
        <View style={styles.header}>
          <Text
            style={[styles.title, isCompactScreen && styles.titleCompact]}
          >
            Discover
          </Text>
          <Text style={styles.subtitle}>
            Discover new ways to express your personal style.
          </Text>
        </View>

        {/* SECTION A: EXPLORE STYLES */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionEyebrow}>01 · STYLE DIRECTION</Text>
            <Text style={styles.sectionTitle}>Explore Styles</Text>
          </View>

          <View style={styles.grid}>
            {styleRows.map((pair, rowIndex) => (
              <View key={rowIndex} style={styles.row}>
                {pair.map(renderStyleCard)}
                {pair.length === 1 ? <View style={styles.cardSpacer} /> : null}
              </View>
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Explore All Styles"
            onPress={() => onOpenExploreStyles && onOpenExploreStyles()}
            style={({ pressed }) => [
              styles.exploreAllButton,
              pressed && styles.exploreAllButtonPressed,
            ]}
          >
            <Text style={styles.exploreAllButtonText}>Explore All Styles</Text>
            <Text style={styles.exploreAllButtonArrow}>→</Text>
          </Pressable>
        </View>

        <View style={styles.sectionDivider} />

        {/* SECTION B: COLOR STUDIO */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionEyebrow}>02 · PALETTE LAB</Text>
            <Text style={styles.sectionTitle}>Color Studio</Text>
            <Text style={styles.sectionDescription}>
              Palettes, color theory, and interactive pairing tools crafted to
              refine your wardrobe tones.
            </Text>
          </View>

          <View style={styles.colorStudioContainer}>
            {COLOR_STUDIO_FEATURES.map(renderColorStudioCard)}
          </View>
        </View>

        <View style={styles.sectionDivider} />

        {/* SECTION C: AI STYLIST */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionEyebrow}>03 · PERSONAL COMPANION</Text>
            <Text style={styles.sectionTitle}>AI Stylist</Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Meet Your AI Stylist"
            onPress={() => onOpenAiStylist && onOpenAiStylist()}
            style={({ pressed }) => [
              styles.aiCard,
              pressed && styles.cardPressed,
            ]}
          >
            <View style={styles.aiImageFrame}>
              <Image
                source={DISCOVER_VISUAL_ASSETS.aiStylistCover}
                style={styles.aiCardImage}
                resizeMode="cover"
                accessibilityLabel="Your Personal AI Stylist editorial moodboard"
              />
            </View>

            <View style={styles.aiCardContent}>
              <Text style={styles.aiCardEyebrow}>STYLE STUDIO COMPANION</Text>
              <Text style={styles.aiCardTitle}>Your Personal AI Stylist</Text>
              <Text style={styles.aiCardDescription}>
                Get inspired, explore outfit ideas and find your own style with
                your personal AI fashion companion.
              </Text>

              <View style={styles.aiCtaButton}>
                <Text style={styles.aiCtaText}>Meet Your AI Stylist</Text>
                <Text style={styles.aiCtaArrow}>→</Text>
              </View>
            </View>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 44,
  },
  container: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  header: {
    paddingHorizontal: 4,
    marginBottom: 26,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '400',
    letterSpacing: -0.4,
    color: COLORS.charcoal,
  },
  titleCompact: {
    fontSize: 29,
    lineHeight: 35,
  },
  subtitle: {
    fontSize: 14.5,
    lineHeight: 22,
    color: COLORS.espresso,
    marginTop: 8,
    maxWidth: 320,
  },
  section: {
    width: '100%',
  },
  sectionHeader: {
    paddingHorizontal: 4,
    marginBottom: 16,
  },
  sectionEyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: COLORS.burgundy,
    marginBottom: 5,
  },
  sectionTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 25,
    lineHeight: 31,
    fontWeight: '400',
    color: COLORS.charcoal,
  },
  sectionDescription: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.espresso,
    marginTop: 6,
  },
  sectionDivider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
    marginVertical: 32,
  },
  grid: {
    gap: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 14,
  },
  styleCard: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  cardSpacer: {
    flex: 1,
  },
  cardPressed: {
    opacity: 0.9,
  },
  imageFrame: {
    width: '100%',
    aspectRatio: 0.72,
    overflow: 'hidden',
    backgroundColor: COLORS.sand,
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardFooter: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: COLORS.ivory,
  },
  cardTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '400',
    color: COLORS.charcoal,
    letterSpacing: 0.1,
  },
  exploreAllButton: {
    marginTop: 18,
    height: 48,
    borderRadius: 4,
    borderWidth: 1.2,
    borderColor: COLORS.espresso,
    backgroundColor: COLORS.ivory,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    gap: 8,
  },
  exploreAllButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  exploreAllButtonText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.6,
    color: COLORS.espresso,
  },
  exploreAllButtonArrow: {
    fontSize: 15,
    color: COLORS.espresso,
  },
  colorStudioContainer: {
    backgroundColor: COLORS.colorStudioBg,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    padding: 14,
    gap: 14,
  },
  colorCard: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  colorCardChallenge: {
    borderWidth: 1,
    borderColor: COLORS.burgundy,
  },
  colorCardImageFrame: {
    width: '100%',
    aspectRatio: 16 / 9,
    overflow: 'hidden',
    backgroundColor: COLORS.sand,
  },
  colorCardImage: {
    width: '100%',
    height: '100%',
  },
  colorCardBody: {
    padding: 16,
  },
  colorCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 6,
  },
  colorCardBadge: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.7,
    color: COLORS.burgundy,
  },
  colorCardLink: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.3,
  },
  colorCardTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    lineHeight: 25,
    color: COLORS.charcoal,
    marginBottom: 4,
  },
  colorCardSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espresso,
  },
  paletteBar: {
    flexDirection: 'row',
    height: 22,
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    marginTop: 14,
  },
  paletteBarSegment: {
    flex: 1,
    height: '100%',
  },
  dotSwatchRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  dotSwatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
  },
  challengePill: {
    backgroundColor: COLORS.burgundy,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  challengePillText: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.ivory,
  },
  challengeSwatchRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  challengeSwatchTile: {
    flex: 1,
    height: 28,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  aiCard: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.charcoal,
  },
  aiImageFrame: {
    width: '100%',
    aspectRatio: 16 / 9,
    overflow: 'hidden',
    backgroundColor: COLORS.sand,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(213, 197, 178, 0.35)',
  },
  aiCardImage: {
    width: '100%',
    height: '100%',
  },
  aiCardContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 22,
    backgroundColor: COLORS.charcoal,
  },
  aiCardEyebrow: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: COLORS.sand,
    marginBottom: 7,
  },
  aiCardTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '400',
    color: COLORS.ivory,
  },
  aiCardDescription: {
    fontSize: 14,
    lineHeight: 21,
    color: 'rgba(245, 240, 232, 0.88)',
    marginTop: 8,
    marginBottom: 18,
  },
  aiCtaButton: {
    width: '100%',
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.burgundy,
    paddingHorizontal: 18,
    borderRadius: 4,
  },
  aiCtaText: {
    color: COLORS.ivory,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  aiCtaArrow: {
    color: COLORS.ivory,
    fontSize: 15,
  },
});
