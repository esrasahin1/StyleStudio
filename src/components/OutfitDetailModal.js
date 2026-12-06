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
import { getWardrobeCategoryLabel } from '../data/wardrobeTaxonomy';
import {
  createOutfitDeleteConfirmationConfig,
  formatOutfitDetailViewModel,
} from '../utils/outfitDetailHelper';
import { getGarmentDisplayTitle } from '../utils/wardrobeModel';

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
  warning: '#7A542E',
  warningTint: 'rgba(122, 84, 46, 0.10)',
  danger: '#9E2A2B',
  dangerTint: 'rgba(158, 42, 43, 0.07)',
  swatchBorder: 'rgba(37, 37, 37, 0.16)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function OutfitDetailModal({
  visible,
  outfit,
  wardrobeItems = [],
  onClose,
  onPreview,
  onEdit,
  onDelete,
  onToggleFavorite,
}) {
  const vm = formatOutfitDetailViewModel(outfit, wardrobeItems);
  if (!vm) {
    return null;
  }

  const handleDeletePress = () => {
    const config = createOutfitDeleteConfirmationConfig(outfit, {
      onConfirm: (outfitId) => {
        if (onDelete) {
          onDelete(outfitId);
        }
      },
    });
    Alert.alert(config.title, config.message, config.buttons);
  };

  const eyebrowParts = [
    vm.styleName ? vm.styleName.toUpperCase() : 'SAVED OUTFIT',
    vm.seasonLabel ? vm.seasonLabel.toUpperCase() : null,
  ].filter(Boolean);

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
        {/* Top Bar */}
        <View style={[styles.topBar, { paddingTop: topPad }]}>
          <View style={styles.topBarInner}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to Outfit Studio"
              onPress={onClose}
              hitSlop={10}
              style={({ pressed }) => [
                styles.headerAction,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.backText}>← Studio</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: vm.isFavorite }}
              accessibilityLabel={
                vm.isFavorite
                  ? `Remove ${vm.name} from favorite outfits`
                  : `Mark ${vm.name} as favorite outfit`
              }
              onPress={() => onToggleFavorite && onToggleFavorite(vm.id)}
              hitSlop={10}
              style={({ pressed }) => [
                styles.favoritePill,
                vm.isFavorite && styles.favoritePillActive,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.favoritePillText,
                  vm.isFavorite && styles.favoritePillTextActive,
                ]}
              >
                {vm.isFavorite ? '♥ Favorited' : '♡ Favorite'}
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
            {/* Title & Metadata Block */}
            <View style={styles.titleBlock}>
              <Text style={styles.eyebrow}>{eyebrowParts.join(' · ')}</Text>
              <Text style={styles.title}>{vm.name}</Text>

              {vm.occasion || vm.addedDateLabel ? (
                <Text style={styles.subtitle}>
                  {[
                    vm.occasion,
                    vm.addedDateLabel ? `Saved ${vm.addedDateLabel}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : null}
            </View>

            <View style={styles.divider} />

            {/* Preview Complete Look Entry Point */}
            {onPreview ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Preview look ${vm.name}`}
                onPress={() => onPreview(outfit)}
                style={({ pressed }) => [
                  styles.previewActionCard,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.previewActionCopy}>
                  <Text style={styles.previewActionEyebrow}>
                    EDITORIAL PREVIEW
                  </Text>
                  <Text style={styles.previewActionTitle}>Preview Look</Text>
                  <Text style={styles.previewActionSub}>
                    View this outfit arranged by styling layer and color story.
                  </Text>
                </View>
                <Text style={styles.previewActionArrow}>→</Text>
              </Pressable>
            ) : null}

            {/* Missing Garment Warning */}
            {vm.missingCount > 0 ? (
              <View style={styles.warningBanner}>
                <Text style={styles.warningText}>
                  {vm.missingCount === 1
                    ? '1 garment from this outfit was removed from My Wardrobe. Tap Edit Outfit to update your pieces.'
                    : `${vm.missingCount} garments from this outfit were removed from My Wardrobe. Tap Edit Outfit to update your pieces.`}
                </Text>
              </View>
            ) : null}

            {/* Garments List */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>
                WARDROBE PIECES ({vm.resolvedItems.length})
              </Text>

              {vm.resolvedItems.length > 0 ? (
                <View style={styles.piecesGrid}>
                  {vm.resolvedItems.map((garment) => {
                    const uri = garment.thumbnailUri || garment.imageUri;
                    const title = getGarmentDisplayTitle(garment);
                    const catLabel = getWardrobeCategoryLabel(garment.category);
                    const swatchHex =
                      garment.mainColor && garment.mainColor.hex
                        ? garment.mainColor.hex
                        : COLORS.sand;

                    return (
                      <View key={garment.id} style={styles.pieceCard}>
                        <View style={styles.pieceImageWrap}>
                          {uri ? (
                            <Image
                              source={{ uri }}
                              style={styles.pieceImage}
                              resizeMode="cover"
                              accessibilityLabel={`${title} photograph`}
                            />
                          ) : (
                            <View style={styles.pieceImageFallback} />
                          )}
                        </View>

                        <View style={styles.pieceBody}>
                          <Text style={styles.pieceTitle} numberOfLines={1}>
                            {title}
                          </Text>
                          <View style={styles.pieceMetaRow}>
                            <View
                              style={[
                                styles.colorDot,
                                { backgroundColor: swatchHex },
                              ]}
                            />
                            <Text style={styles.pieceMeta} numberOfLines={1}>
                              {garment.brand
                                ? `${garment.brand} · ${catLabel}`
                                : catLabel}
                            </Text>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.emptyPiecesCard}>
                  <Text style={styles.emptyPiecesHeading}>
                    No Available Wardrobe Pieces
                  </Text>
                  <Text style={styles.emptyPiecesBody}>
                    The garments originally paired in this look are no longer in
                    My Wardrobe. Edit this outfit to select new pieces or remove
                    the saved look.
                  </Text>
                </View>
              )}
            </View>

            {/* Optional Metadata Chips */}
            {vm.styleName || vm.occasion || vm.seasonLabel ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>OUTFIT DETAILS</Text>
                <View style={styles.chipRow}>
                  {vm.styleName ? (
                    <View style={styles.metaChip}>
                      <Text style={styles.metaChipText}>
                        Style: {vm.styleName}
                      </Text>
                    </View>
                  ) : null}
                  {vm.occasion ? (
                    <View style={styles.metaChip}>
                      <Text style={styles.metaChipText}>
                        Occasion: {vm.occasion}
                      </Text>
                    </View>
                  ) : null}
                  {vm.seasonLabel ? (
                    <View style={styles.metaChip}>
                      <Text style={styles.metaChipText}>
                        Season: {vm.seasonLabel}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}

            {/* Optional Notes */}
            {vm.notes ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>STYLING NOTES</Text>
                <View style={styles.notesCard}>
                  <Text style={styles.notesText}>{vm.notes}</Text>
                </View>
              </View>
            ) : null}
          </View>
        </ScrollView>

        {/* Bottom Footer */}
        <View style={[styles.footerBar, { paddingBottom: bottomPad }]}>
          <View style={styles.footerInner}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete outfit ${vm.name}`}
              onPress={handleDeletePress}
              style={({ pressed }) => [
                styles.deleteButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.deleteButtonText}>Delete Outfit</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit outfit ${vm.name}`}
              onPress={() => onEdit && onEdit(outfit)}
              style={({ pressed }) => [
                styles.editButton,
                pressed && styles.editButtonPressed,
              ]}
            >
              <Text style={styles.editButtonText}>Edit Outfit</Text>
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
  titleBlock: {
    gap: 5,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2.0,
    color: COLORS.burgundy,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 28,
    lineHeight: 34,
    color: COLORS.charcoal,
  },
  subtitle: {
    fontSize: 13.5,
    color: COLORS.espressoMuted,
  },
  divider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
  },
  previewActionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 15,
    paddingVertical: 13,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.espresso,
    backgroundColor: COLORS.cardSurface,
  },
  previewActionCopy: {
    flex: 1,
    gap: 2,
  },
  previewActionEyebrow: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
  },
  previewActionTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 17,
    color: COLORS.charcoal,
  },
  previewActionSub: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.espressoMuted,
  },
  previewActionArrow: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.espresso,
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
  piecesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  pieceCard: {
    width: '48%',
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  pieceImageWrap: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: COLORS.imageBg,
  },
  pieceImage: {
    width: '100%',
    height: '100%',
  },
  pieceImageFallback: {
    flex: 1,
    backgroundColor: COLORS.imageBg,
  },
  pieceBody: {
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 4,
  },
  pieceTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 14,
    color: COLORS.charcoal,
  },
  pieceMetaRow: {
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
  pieceMeta: {
    flex: 1,
    fontSize: 11.5,
    color: COLORS.espresso,
  },
  emptyPiecesCard: {
    padding: 18,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    gap: 6,
  },
  emptyPiecesHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 17,
    color: COLORS.charcoal,
  },
  emptyPiecesBody: {
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.espresso,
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
    fontSize: 12,
    fontWeight: '600',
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
  footerBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    paddingHorizontal: 20,
    paddingTop: 12,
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
