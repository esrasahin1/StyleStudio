import { useEffect, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getWardrobeCategoryLabel } from '../data/wardrobeTaxonomy';
import {
  getGarmentDisplayTitle,
  getWardrobeImageCandidates,
} from '../utils/wardrobeModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  charcoal: '#252525',
  cardSurface: '#EFE8DC',
  imageFallbackBg: '#E8DFD1',
  favoriteBg: 'rgba(245, 240, 232, 0.92)',
  favoriteBorder: 'rgba(213, 197, 178, 0.95)',
  swatchBorder: 'rgba(37, 37, 37, 0.16)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function WardrobeItemCard({
  item,
  onPress,
  onToggleFavorite,
}) {
  const imageCandidates = getWardrobeImageCandidates(item, {
    preferThumbnail: true,
  });
  const candidateKey = imageCandidates.join('|');
  const [candidateIndex, setCandidateIndex] = useState(0);

  useEffect(() => {
    setCandidateIndex(0);
  }, [candidateKey]);

  const displayUri = imageCandidates[candidateIndex] || null;

  if (!item) {
    return null;
  }

  const title = getGarmentDisplayTitle(item);
  const categoryLabel = getWardrobeCategoryLabel(item.category);
  const brand =
    typeof item.brand === 'string' && item.brand.trim().length > 0
      ? item.brand.trim()
      : '';
  const subtitle = brand
    ? categoryLabel
      ? `${brand} · ${categoryLabel}`
      : brand
    : categoryLabel || 'Wardrobe Piece';
  const swatchHex =
    item.mainColor && item.mainColor.hex ? item.mainColor.hex : COLORS.sand;
  const swatchName =
    item.mainColor && item.mainColor.name ? item.mainColor.name : '';

  const handleCardPress = () => {
    if (onPress) {
      onPress(item);
    }
  };

  const handleFavoritePress = (event) => {
    if (event && typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
    if (onToggleFavorite) {
      onToggleFavorite(item.id);
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View ${title}`}
      onPress={handleCardPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.imageFrame}>
        {displayUri ? (
          <Image
            source={{ uri: displayUri }}
            style={styles.cardImage}
            resizeMode="cover"
            onError={() => setCandidateIndex((idx) => idx + 1)}
            accessibilityLabel={`${title} photograph`}
          />
        ) : (
          <View style={styles.fallbackFrame}>
            <View style={styles.fallbackRule} />
            <Text style={styles.fallbackEyebrow}>ARCHIVE</Text>
            <Text style={styles.fallbackLabel}>Photo Unavailable</Text>
            <View style={styles.fallbackRule} />
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: Boolean(item.isFavorite) }}
          accessibilityLabel={
            item.isFavorite
              ? `Remove ${title} from favorites`
              : `Mark ${title} as favorite`
          }
          onPress={handleFavoritePress}
          hitSlop={8}
          style={({ pressed }) => [
            styles.favoriteButton,
            pressed && styles.favoriteButtonPressed,
          ]}
        >
          <Text
            style={[
              styles.favoriteGlyph,
              item.isFavorite && styles.favoriteGlyphActive,
            ]}
          >
            {item.isFavorite ? '♥' : '♡'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {title}
        </Text>

        <View style={styles.metaRow}>
          <View
            accessibilityLabel={swatchName ? `Color ${swatchName}` : 'Main color'}
            style={[styles.colorDot, { backgroundColor: swatchHex }]}
          />
          <Text style={styles.cardSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: COLORS.cardSurface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  cardPressed: {
    opacity: 0.9,
  },
  imageFrame: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: COLORS.imageFallbackBg,
    position: 'relative',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  fallbackFrame: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    gap: 6,
  },
  fallbackRule: {
    width: 24,
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
  },
  fallbackEyebrow: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.espresso,
  },
  fallbackLabel: {
    fontFamily: SERIF_FONT,
    fontSize: 12.5,
    color: COLORS.charcoal,
    textAlign: 'center',
  },
  favoriteButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.favoriteBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.favoriteBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  favoriteGlyph: {
    fontSize: 15,
    lineHeight: 18,
    color: COLORS.espresso,
  },
  favoriteGlyphActive: {
    color: COLORS.burgundy,
  },
  cardBody: {
    paddingHorizontal: 11,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 5,
  },
  cardTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 14.5,
    lineHeight: 19,
    color: COLORS.charcoal,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  cardSubtitle: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 15,
    color: COLORS.espresso,
    letterSpacing: 0.2,
  },
});
