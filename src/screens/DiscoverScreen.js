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
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function DiscoverScreen({ onSelectStyle }) {
  const { width, height } = useWindowDimensions();
  const isCompactScreen = width < 360 || height < 720;

  const rows = [];
  for (let i = 0; i < DISCOVER_STYLES.length; i += 2) {
    rows.push(DISCOVER_STYLES.slice(i, i + 2));
  }

  const renderStyleCard = (styleItem) => (
    <Pressable
      key={styleItem.id}
      accessibilityRole="button"
      accessibilityLabel={`Explore ${styleItem.name} style`}
      onPress={() => onSelectStyle && onSelectStyle(styleItem)}
      style={({ pressed }) => [
        styles.card,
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

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text
            style={[
              styles.title,
              isCompactScreen && styles.titleCompact,
            ]}
          >
            Discover
          </Text>
          <Text style={styles.subtitle}>
            Discover new ways to express your personal style.
          </Text>
        </View>

        {/* Aligned Two-Column Style Grid */}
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
    paddingTop: 18,
    paddingBottom: 38,
  },
  container: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  header: {
    paddingHorizontal: 4,
    marginBottom: 22,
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
});
