import { useMemo } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { resolveOutfitGarments } from '../utils/outfitModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.62)',
  burgundy: '#792F3D',
  charcoal: '#252525',
  cardSurface: '#EFE8DC',
  collageBg: '#E8DFD1',
  favoriteBg: 'rgba(245, 240, 232, 0.92)',
  favoriteBorder: 'rgba(213, 197, 178, 0.95)',
  badgeBg: 'rgba(37, 37, 37, 0.72)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function OutfitCard({
  outfit,
  wardrobeItems = [],
  onPress,
  onToggleFavorite,
}) {
  const { resolvedItems, missingCount } = useMemo(
    () => resolveOutfitGarments(outfit, wardrobeItems),
    [outfit, wardrobeItems]
  );

  if (!outfit) {
    return null;
  }

  const previewItems = resolvedItems.slice(0, 4);
  const extraCount = Math.max(0, resolvedItems.length - 4);
  const pieceCount = Array.isArray(outfit.garmentIds)
    ? outfit.garmentIds.length
    : 0;
  const metaParts = [
    `${pieceCount} ${pieceCount === 1 ? 'piece' : 'pieces'}`,
    outfit.styleName || outfit.occasion || null,
  ].filter(Boolean);

  const handleFavoritePress = (event) => {
    if (event && typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
    if (onToggleFavorite) {
      onToggleFavorite(outfit.id);
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View outfit ${outfit.name}`}
      onPress={() => onPress && onPress(outfit)}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.collageFrame}>
        {previewItems.length === 0 ? (
          <View style={styles.emptyCollage}>
            <View style={styles.fallbackRule} />
            <Text style={styles.fallbackEyebrow}>OUTFIT ARCHIVE</Text>
            <Text style={styles.fallbackLabel}>Pieces Unavailable</Text>
            <View style={styles.fallbackRule} />
          </View>
        ) : previewItems.length === 1 ? (
          <Image
            source={{
              uri: previewItems[0].thumbnailUri || previewItems[0].imageUri,
            }}
            style={styles.singleImage}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.collageGrid}>
            {previewItems.map((garment) => {
              const uri = garment.thumbnailUri || garment.imageUri;
              return (
                <View
                  key={garment.id}
                  style={[
                    styles.collageCell,
                    previewItems.length === 2 && styles.collageCellHalf,
                  ]}
                >
                  {uri ? (
                    <Image
                      source={{ uri }}
                      style={styles.cellImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.cellFallback} />
                  )}
                </View>
              );
            })}
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: Boolean(outfit.isFavorite) }}
          accessibilityLabel={
            outfit.isFavorite
              ? `Remove ${outfit.name} from favorite outfits`
              : `Mark ${outfit.name} as favorite outfit`
          }
          onPress={handleFavoritePress}
          hitSlop={8}
          style={({ pressed }) => [
            styles.favoriteBtn,
            pressed && styles.favoriteBtnPressed,
          ]}
        >
          <Text
            style={[
              styles.favoriteGlyph,
              outfit.isFavorite && styles.favoriteGlyphActive,
            ]}
          >
            {outfit.isFavorite ? '♥' : '♡'}
          </Text>
        </Pressable>

        {extraCount > 0 ? (
          <View style={styles.extraBadge}>
            <Text style={styles.extraBadgeText}>+{extraCount}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {outfit.name}
        </Text>
        <Text style={styles.cardMeta} numberOfLines={1}>
          {metaParts.join(' · ')}
        </Text>
        {missingCount > 0 ? (
          <Text style={styles.missingHint} numberOfLines={1}>
            {missingCount === 1
              ? '1 piece removed'
              : `${missingCount} pieces removed`}
          </Text>
        ) : null}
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
  collageFrame: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: COLORS.collageBg,
    position: 'relative',
  },
  singleImage: {
    width: '100%',
    height: '100%',
  },
  collageGrid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
    backgroundColor: COLORS.ivory,
  },
  collageCell: {
    width: '49%',
    height: '49.5%',
    backgroundColor: COLORS.collageBg,
  },
  collageCellHalf: {
    width: '49%',
    height: '100%',
  },
  cellImage: {
    width: '100%',
    height: '100%',
  },
  cellFallback: {
    flex: 1,
    backgroundColor: COLORS.collageBg,
  },
  emptyCollage: {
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
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 1.7,
    color: COLORS.espresso,
  },
  fallbackLabel: {
    fontFamily: SERIF_FONT,
    fontSize: 12.5,
    color: COLORS.charcoal,
    textAlign: 'center',
  },
  favoriteBtn: {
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
  favoriteBtnPressed: {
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
  extraBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: COLORS.badgeBg,
  },
  extraBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.ivory,
  },
  cardBody: {
    paddingHorizontal: 11,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 3,
  },
  cardTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 14.5,
    lineHeight: 19,
    color: COLORS.charcoal,
  },
  cardMeta: {
    fontSize: 11.5,
    lineHeight: 15,
    color: COLORS.espresso,
  },
  missingHint: {
    fontSize: 10.5,
    color: COLORS.burgundy,
    marginTop: 1,
  },
});
