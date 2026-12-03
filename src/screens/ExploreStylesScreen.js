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
import { DISCOVER_STYLES } from '../data/discoverStyles';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  charcoal: '#252525',
  cardSurface: '#EFE8DC',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const CONTAIN_STYLE_IDS = new Set([
  'old-money',
  'classic',
  'sporty',
]);

const COVER_POSITION_OVERRIDES = {
  casual: { height: '137.4%', top: '-13%' },
  bohemian: { height: '127.9%', top: '-7%' },
};

export default function ExploreStylesScreen({ onBack, onSelectStyle }) {
  const { width, height } = useWindowDimensions();
  const isCompactScreen = width < 360 || height < 720;

  const rows = [];
  for (let i = 0; i < DISCOVER_STYLES.length; i += 2) {
    rows.push(DISCOVER_STYLES.slice(i, i + 2));
  }

  const renderStyleCard = (styleItem) => {
    const useContain = CONTAIN_STYLE_IDS.has(styleItem.id);
    const coverOverride = COVER_POSITION_OVERRIDES[styleItem.id];
    return (
      <Pressable
        key={styleItem.id}
        accessibilityRole="button"
        accessibilityLabel={`Explore ${styleItem.name} style`}
        onPress={() => onSelectStyle && onSelectStyle(styleItem)}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      >
        <View
          style={[
            styles.imageFrame,
            useContain && styles.imageFrameContain,
          ]}
        >
          <Image
            source={styleItem.coverImage}
            style={
              coverOverride
                ? [styles.cardImagePositioned, coverOverride]
                : styles.cardImage
            }
            resizeMode={useContain ? 'contain' : 'cover'}
            accessibilityLabel={`${styleItem.name} fashion inspiration`}
          />
        </View>

        <View style={styles.cardFooter}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {styleItem.name}
          </Text>
          {styleItem.subtitle ? (
            <Text style={styles.cardSubtitle} numberOfLines={1}>
              {styleItem.subtitle}
            </Text>
          ) : null}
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

        <View style={styles.header}>
          <Text style={styles.eyebrow}>EXPLORE STYLES</Text>
          <Text
            style={[styles.title, isCompactScreen && styles.titleCompact]}
          >
            Style Directory
          </Text>
          <Text style={styles.subtitle}>
            Explore all 8 aesthetics and find your personal style.
          </Text>
        </View>

        <View style={styles.grid}>
          {rows.map((pair, rowIndex) => (
            <View key={rowIndex} style={styles.row}>
              {pair.map(renderStyleCard)}
              {pair.length === 1 ? <View style={styles.cardSpacer} /> : null}
            </View>
          ))}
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
    paddingBottom: 40,
  },
  container: {
    width: '100%',
    maxWidth: 480,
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
  header: {
    paddingHorizontal: 2,
    marginBottom: 22,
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
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '400',
    letterSpacing: -0.3,
    color: COLORS.charcoal,
  },
  titleCompact: {
    fontSize: 28,
    lineHeight: 34,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.espresso,
    marginTop: 8,
  },
  grid: {
    gap: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 14,
  },
  card: {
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
  imageFrameContain: {
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardImagePositioned: {
    position: 'absolute',
    left: 0,
    right: 0,
    width: '100%',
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
  cardSubtitle: {
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.espresso,
    marginTop: 2,
  },
});
