import { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  createDeleteConfirmationConfig,
  formatWardrobeDetailViewModel,
} from '../utils/wardrobeDetailHelper';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.62)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.08)',
  charcoal: '#252525',
  cardSurface: '#EFE8DC',
  imageBg: '#E8DFD1',
  danger: '#9E2A2B',
  dangerTint: 'rgba(158, 42, 43, 0.07)',
  swatchBorder: 'rgba(37, 37, 37, 0.16)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function WardrobeDetailModal({
  visible,
  item,
  onClose,
  onEdit,
  onDelete,
  onToggleFavorite,
  onTryDifferentColors,
}) {
  const viewModel = formatWardrobeDetailViewModel(item);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [viewModel && viewModel.fullImageUri]);

  if (!viewModel) {
    return null;
  }

  const handleToggleFavorite = () => {
    if (onToggleFavorite) {
      onToggleFavorite(viewModel.id);
    }
  };

  const handleEditPress = () => {
    if (onEdit && item) {
      onEdit(item);
    }
  };

  const handleTryDifferentColorsPress = () => {
    if (onTryDifferentColors && item) {
      onTryDifferentColors(item);
    }
  };

  const handleDeletePress = () => {
    const config = createDeleteConfirmationConfig(item, {
      onConfirm: (itemId) => {
        if (onDelete) {
          onDelete(itemId);
        }
      },
    });
    Alert.alert(config.title, config.message, config.buttons);
  };

  const topPad = Platform.OS === 'ios' ? 54 : 18;
  const bottomPad = Platform.OS === 'ios' ? 30 : 16;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        {/* Editorial Top Bar */}
        <View style={[styles.topBar, { paddingTop: topPad }]}>
          <View style={styles.topBarInner}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close garment details"
              onPress={onClose}
              hitSlop={10}
              style={({ pressed }) => [
                styles.headerAction,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.backText}>← Wardrobe</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: viewModel.isFavorite }}
              accessibilityLabel={
                viewModel.isFavorite
                  ? `Remove ${viewModel.displayTitle} from favorites`
                  : `Mark ${viewModel.displayTitle} as favorite`
              }
              onPress={handleToggleFavorite}
              hitSlop={10}
              style={({ pressed }) => [
                styles.favoritePill,
                viewModel.isFavorite && styles.favoritePillActive,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.favoritePillText,
                  viewModel.isFavorite && styles.favoritePillTextActive,
                ]}
              >
                {viewModel.isFavorite ? '♥ Favorited' : '♡ Favorite'}
              </Text>
            </Pressable>
          </View>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.container}>
            {/* Full-Resolution Garment Photo */}
            <View style={styles.imageFrame}>
              {viewModel.fullImageUri && !imageFailed ? (
                <Image
                  source={{ uri: viewModel.fullImageUri }}
                  style={styles.fullImage}
                  resizeMode="cover"
                  onError={() => setImageFailed(true)}
                  accessibilityLabel={`${viewModel.displayTitle} full photograph`}
                />
              ) : (
                <View style={styles.fallbackFrame}>
                  <View style={styles.fallbackRule} />
                  <Text style={styles.fallbackEyebrow}>DIGITAL ARCHIVE</Text>
                  <Text style={styles.fallbackLabel}>Photo Unavailable</Text>
                  <View style={styles.fallbackRule} />
                </View>
              )}
            </View>

            {/* Primary Editorial Title Block */}
            <View style={styles.titleBlock}>
              <Text style={styles.categoryEyebrow}>
                {viewModel.categoryLabel.toUpperCase()}
                {viewModel.subcategory
                  ? ` · ${viewModel.subcategory.toUpperCase()}`
                  : ''}
              </Text>
              <Text style={styles.title}>{viewModel.displayTitle}</Text>
              {viewModel.garmentType || viewModel.brand ? (
                <Text style={styles.subtitle}>
                  {[viewModel.brand, viewModel.garmentType]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : null}
            </View>

            <View style={styles.divider} />

            {/* Color Palette Section */}
            {viewModel.mainColor ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>COLOR PALETTE</Text>
                <View style={styles.colorCard}>
                  <View
                    style={[
                      styles.mainSwatch,
                      { backgroundColor: viewModel.mainColor.hex },
                    ]}
                  />
                  <View style={styles.colorCopy}>
                    <Text style={styles.colorName}>
                      {viewModel.mainColor.name}
                    </Text>
                    <Text style={styles.colorMeta}>
                      {viewModel.mainColor.hex} ·{' '}
                      {viewModel.mainColor.temperature}
                      {viewModel.mainColor.isNeutral ? ' · neutral' : ''}
                    </Text>
                  </View>
                </View>

                {viewModel.secondaryColors.length > 0 ? (
                  <View style={styles.secondaryRow}>
                    {viewModel.secondaryColors.map((col) => (
                      <View key={col.hex} style={styles.secondaryChip}>
                        <View
                          style={[
                            styles.secondaryDot,
                            { backgroundColor: col.hex },
                          ]}
                        />
                        <Text style={styles.secondaryChipText}>
                          {col.name || col.hex}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Fit & Cut Section (only if present) */}
            {viewModel.fitLabel ||
            viewModel.sleeveLengthLabel ||
            viewModel.garmentLengthLabel ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>FIT &amp; CUT</Text>
                <View style={styles.chipRow}>
                  {viewModel.fitLabel ? (
                    <View style={styles.metaChip}>
                      <Text style={styles.metaChipText}>
                        {viewModel.fitLabel} Fit
                      </Text>
                    </View>
                  ) : null}
                  {viewModel.sleeveLengthLabel ? (
                    <View style={styles.metaChip}>
                      <Text style={styles.metaChipText}>
                        {viewModel.sleeveLengthLabel} Sleeve
                      </Text>
                    </View>
                  ) : null}
                  {viewModel.garmentLengthLabel ? (
                    <View style={styles.metaChip}>
                      <Text style={styles.metaChipText}>
                        {viewModel.garmentLengthLabel} Length
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}

            {/* Style Vibe Section (only if present) */}
            {viewModel.styleTagLabels.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>STYLE VIBE</Text>
                <View style={styles.chipRow}>
                  {viewModel.styleTagLabels.map((label) => (
                    <View key={label} style={styles.metaChip}>
                      <Text style={styles.metaChipText}>{label}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Seasons Section (only if present) */}
            {viewModel.seasons.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>SEASONS</Text>
                <View style={styles.chipRow}>
                  {viewModel.seasons.map((season) => (
                    <View key={season} style={styles.metaChip}>
                      <Text style={styles.metaChipText}>{season}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Tags Section (only if present) */}
            {viewModel.tags.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>TAGS</Text>
                <View style={styles.chipRow}>
                  {viewModel.tags.map((tag) => (
                    <View key={tag} style={styles.tagChip}>
                      <Text style={styles.tagChipText}>#{tag}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Notes Section (only if present) */}
            {viewModel.notes ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>NOTES</Text>
                <View style={styles.notesCard}>
                  <Text style={styles.notesText}>{viewModel.notes}</Text>
                </View>
              </View>
            ) : null}

            {/* Archive Timestamp */}
            {viewModel.addedDateLabel ? (
              <Text style={styles.archiveDate}>
                Added to My Wardrobe on {viewModel.addedDateLabel}
              </Text>
            ) : null}
          </View>
        </ScrollView>

        {/* Bottom Action Footer */}
        <View style={[styles.footerBar, { paddingBottom: bottomPad }]}>
          {onTryDifferentColors && viewModel.fullImageUri && !imageFailed ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Try different colors on ${viewModel.displayTitle}`}
              onPress={handleTryDifferentColorsPress}
              style={({ pressed }) => [
                styles.recolorButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.recolorButtonText}>Try Different Colors</Text>
            </Pressable>
          ) : null}

          <View style={styles.footerInner}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${viewModel.displayTitle}`}
              onPress={handleDeletePress}
              style={({ pressed }) => [
                styles.deleteButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.deleteButtonText}>Delete Piece</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit ${viewModel.displayTitle}`}
              onPress={handleEditPress}
              style={({ pressed }) => [
                styles.editButton,
                pressed && styles.editButtonPressed,
              ]}
            >
              <Text style={styles.editButtonText}>Edit Piece</Text>
            </Pressable>
          </View>
        </View>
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
  headerAction: {
    paddingVertical: 6,
    paddingRight: 10,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.2,
  },
  favoritePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  favoritePillActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
  },
  favoritePillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  favoritePillTextActive: {
    color: COLORS.burgundy,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 32,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: 18,
  },
  imageFrame: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.imageBg,
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  fallbackFrame: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 24,
  },
  fallbackRule: {
    width: 32,
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
  },
  fallbackEyebrow: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 2.0,
    color: COLORS.espresso,
  },
  fallbackLabel: {
    fontFamily: SERIF_FONT,
    fontSize: 16,
    color: COLORS.charcoal,
  },
  titleBlock: {
    gap: 5,
  },
  categoryEyebrow: {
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
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.espresso,
  },
  divider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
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
  colorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  mainSwatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  colorCopy: {
    flex: 1,
  },
  colorName: {
    fontFamily: SERIF_FONT,
    fontSize: 16,
    color: COLORS.charcoal,
  },
  colorMeta: {
    fontSize: 12,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  secondaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  secondaryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  secondaryDot: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  secondaryChipText: {
    fontSize: 12,
    color: COLORS.charcoal,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  metaChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  tagChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  tagChipText: {
    fontSize: 12,
    color: COLORS.espresso,
  },
  notesCard: {
    padding: 14,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  notesText: {
    fontSize: 13.5,
    lineHeight: 21,
    color: COLORS.charcoal,
  },
  archiveDate: {
    fontSize: 12,
    color: COLORS.espressoMuted,
    marginTop: 4,
  },
  footerBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 10,
  },
  recolorButton: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    height: 44,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recolorButtonText: {
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: COLORS.burgundy,
  },
  footerInner: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  deleteButton: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.danger,
    backgroundColor: COLORS.dangerTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.danger,
  },
  editButton: {
    flex: 1,
    height: 48,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editButtonPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  editButtonText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.ivory,
  },
  pressed: {
    opacity: 0.78,
  },
});
