import { useEffect, useMemo, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  getWardrobeCategoryLabel,
  WARDROBE_SEASONS,
} from '../data/wardrobeTaxonomy';
import {
  buildOutfitSubmitPayload,
  createInitialOutfitComposerState,
  reconcileGarmentSelection,
  removeGarmentFromSelection,
  validateOutfitComposerState,
} from '../utils/outfitComposerHelper';
import { getGarmentDisplayTitle } from '../utils/wardrobeModel';
import WardrobePickerModal from './WardrobePickerModal';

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
  error: '#9E2A2B',
  warning: '#7A542E',
  warningTint: 'rgba(122, 84, 46, 0.10)',
  swatchBorder: 'rgba(37, 37, 37, 0.16)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const OCCASION_SUGGESTIONS = [
  'Everyday',
  'Office',
  'Evening',
  'Weekend',
  'Travel',
];

export default function OutfitComposerModal({
  visible,
  initialOutfit = null,
  selectedStyle = null,
  wardrobeItems = [],
  onClose,
  onSubmit,
}) {
  const isEditMode = Boolean(initialOutfit);

  const [formState, setFormState] = useState(() =>
    createInitialOutfitComposerState({
      initialOutfit,
      selectedStyle,
      wardrobeItems,
    })
  );
  const [pickerVisible, setPickerVisible] = useState(false);
  const [validationErrors, setValidationErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setFormState(
        createInitialOutfitComposerState({
          initialOutfit,
          selectedStyle,
          wardrobeItems,
        })
      );
      setPickerVisible(false);
      setValidationErrors({});
      setSubmitError('');
      setIsSaving(false);
    }
  }, [visible, initialOutfit, selectedStyle]);

  const reconciledSelection = useMemo(
    () => reconcileGarmentSelection(formState.garmentIds, wardrobeItems),
    [formState.garmentIds, wardrobeItems]
  );

  const totalMissingCount =
    formState.missingGarmentCount + reconciledSelection.removedCount;

  const updateField = (key, value) => {
    setFormState((prev) => ({ ...prev, [key]: value }));
    setSubmitError('');
    if (validationErrors[key]) {
      setValidationErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleConfirmPicker = (nextIds) => {
    setFormState((prev) => ({
      ...prev,
      garmentIds: nextIds,
      missingGarmentCount: 0,
    }));
    setPickerVisible(false);
    setSubmitError('');
    if (validationErrors.garments) {
      setValidationErrors((prev) => {
        const next = { ...prev };
        delete next.garments;
        return next;
      });
    }
  };

  const handleRemoveGarment = (garmentId) => {
    setFormState((prev) => ({
      ...prev,
      garmentIds: removeGarmentFromSelection(prev.garmentIds, garmentId),
    }));
    setSubmitError('');
  };

  const handleSave = async () => {
    if (isSaving) {
      return;
    }
    setSubmitError('');

    const validation = validateOutfitComposerState(formState, wardrobeItems);
    if (!validation.valid) {
      setValidationErrors(validation.errors);
      if (validation.removedCount > 0) {
        // Sync formState to remaining valid IDs so user can review and retry cleanly
        setFormState((prev) => ({
          ...prev,
          garmentIds: validation.validGarmentIds,
          missingGarmentCount: validation.removedCount,
        }));
      }
      setSubmitError('Please review the highlighted fields before saving.');
      return;
    }

    const payload = buildOutfitSubmitPayload(formState, wardrobeItems);
    if (!payload) {
      setSubmitError('Could not prepare outfit details. Please check your entries.');
      return;
    }

    setIsSaving(true);
    try {
      const outcome = onSubmit ? await onSubmit(payload, initialOutfit) : null;
      if (outcome) {
        if (onClose) {
          onClose();
        }
      } else {
        setSubmitError(
          isEditMode
            ? 'Could not save outfit changes. Please try again.'
            : 'Could not save this outfit. Please try again.'
        );
      }
    } catch {
      setSubmitError('An unexpected error occurred while saving this outfit.');
    } finally {
      setIsSaving(false);
    }
  };

  const topPad = Platform.OS === 'ios' ? 54 : 18;
  const bottomPad = Platform.OS === 'ios' ? 30 : 16;

  return (
    <>
      <Modal
        visible={visible && !pickerVisible}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={onClose}
      >
        <View style={styles.root}>
          {/* Header */}
          <View style={[styles.topBar, { paddingTop: topPad }]}>
            <View style={styles.topBarInner}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                onPress={onClose}
                disabled={isSaving}
                hitSlop={10}
                style={styles.headerSide}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>

              <View style={styles.headerCenter}>
                <Text style={styles.headerEyebrow}>OUTFIT STUDIO</Text>
                <Text style={styles.headerTitle}>
                  {isEditMode ? 'Edit Outfit' : 'Compose Outfit'}
                </Text>
              </View>

              <View style={styles.headerSide} />
            </View>
          </View>

          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              style={styles.flex}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
            >
              <View style={styles.container}>
                {/* Optional Style Inspiration Link */}
                {formState.styleName ? (
                  <View style={styles.styleBanner}>
                    <View style={styles.styleBannerCopy}>
                      <Text style={styles.styleTag}>STYLE INSPIRATION</Text>
                      <Text style={styles.styleName}>{formState.styleName}</Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Remove style inspiration"
                      onPress={() =>
                        setFormState((prev) => ({
                          ...prev,
                          styleId: null,
                          styleName: null,
                        }))
                      }
                      hitSlop={8}
                    >
                      <Text style={styles.clearStyleText}>Clear</Text>
                    </Pressable>
                  </View>
                ) : null}

                {/* Selected Garments Section */}
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionLabel}>
                      WARDROBE PIECES ({reconciledSelection.resolvedItems.length})
                    </Text>
                    <Text style={styles.requiredTag}>REQUIRED</Text>
                  </View>

                  {totalMissingCount > 0 ? (
                    <View style={styles.warningBanner}>
                      <Text style={styles.warningText}>
                        {totalMissingCount === 1
                          ? '1 piece previously in this outfit was removed from My Wardrobe.'
                          : `${totalMissingCount} pieces previously in this outfit were removed from My Wardrobe.`}
                      </Text>
                    </View>
                  ) : null}

                  {reconciledSelection.resolvedItems.length > 0 ? (
                    <View style={styles.piecesList}>
                      {reconciledSelection.resolvedItems.map((item) => {
                        const uri = item.thumbnailUri || item.imageUri;
                        const title = getGarmentDisplayTitle(item);
                        const catLabel = getWardrobeCategoryLabel(item.category);
                        return (
                          <View key={item.id} style={styles.pieceRow}>
                            <View style={styles.pieceThumbWrap}>
                              {uri ? (
                                <Image
                                  source={{ uri }}
                                  style={styles.pieceThumb}
                                  resizeMode="cover"
                                />
                              ) : (
                                <View style={styles.pieceThumbFallback} />
                              )}
                            </View>

                            <View style={styles.pieceCopy}>
                              <Text style={styles.pieceTitle} numberOfLines={1}>
                                {title}
                              </Text>
                              <Text style={styles.pieceMeta} numberOfLines={1}>
                                {item.brand
                                  ? `${item.brand} · ${catLabel}`
                                  : catLabel}
                              </Text>
                            </View>

                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Remove ${title} from outfit`}
                              onPress={() => handleRemoveGarment(item.id)}
                              hitSlop={8}
                              style={styles.removePieceBtn}
                            >
                              <Text style={styles.removePieceText}>×</Text>
                            </Pressable>
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <View style={styles.emptyPiecesBox}>
                      <Text style={styles.emptyPiecesText}>
                        No pieces selected yet. Choose garments from My Wardrobe
                        to compose this look.
                      </Text>
                    </View>
                  )}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Select pieces from My Wardrobe"
                    onPress={() => setPickerVisible(true)}
                    disabled={isSaving}
                    style={({ pressed }) => [
                      styles.selectPiecesBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.selectPiecesBtnText}>
                      {reconciledSelection.resolvedItems.length > 0
                        ? 'Add or Change Pieces'
                        : '+ Select from My Wardrobe'}
                    </Text>
                  </Pressable>

                  {validationErrors.garments ? (
                    <Text style={styles.fieldError}>
                      {validationErrors.garments}
                    </Text>
                  ) : null}
                </View>

                {/* Outfit Name (Required) */}
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionLabel}>OUTFIT NAME</Text>
                    <Text style={styles.requiredTag}>REQUIRED</Text>
                  </View>
                  <TextInput
                    value={formState.name}
                    onChangeText={(val) => updateField('name', val)}
                    placeholder="e.g. Autumn Gallery Look, Monochromatic Workday"
                    placeholderTextColor={COLORS.espressoMuted}
                    maxLength={100}
                    accessibilityLabel="Outfit name"
                    style={styles.textInput}
                  />
                  {validationErrors.name ? (
                    <Text style={styles.fieldError}>{validationErrors.name}</Text>
                  ) : null}
                </View>

                {/* Optional Occasion */}
                <View style={styles.section}>
                  <Text style={styles.sectionLabel}>OCCASION (OPTIONAL)</Text>
                  <TextInput
                    value={formState.occasion}
                    onChangeText={(val) => updateField('occasion', val)}
                    placeholder="e.g. Office, Dinner, Travel"
                    placeholderTextColor={COLORS.espressoMuted}
                    maxLength={60}
                    style={styles.textInput}
                  />
                  <View style={styles.chipWrap}>
                    {OCCASION_SUGGESTIONS.map((occ) => {
                      const active =
                        formState.occasion.trim().toLowerCase() ===
                        occ.toLowerCase();
                      return (
                        <Pressable
                          key={occ}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() =>
                            updateField('occasion', active ? '' : occ)
                          }
                          style={[
                            styles.choiceChip,
                            active && styles.choiceChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.choiceChipText,
                              active && styles.choiceChipTextActive,
                            ]}
                          >
                            {occ}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Optional Season */}
                <View style={styles.section}>
                  <Text style={styles.sectionLabel}>SEASON (OPTIONAL)</Text>
                  <View style={styles.chipWrap}>
                    {WARDROBE_SEASONS.map((s) => {
                      const active = formState.season === s.id;
                      return (
                        <Pressable
                          key={s.id}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() =>
                            updateField('season', active ? null : s.id)
                          }
                          style={[
                            styles.choiceChip,
                            active && styles.choiceChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.choiceChipText,
                              active && styles.choiceChipTextActive,
                            ]}
                          >
                            {s.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Optional Notes */}
                <View style={styles.section}>
                  <Text style={styles.sectionLabel}>STYLING NOTES (OPTIONAL)</Text>
                  <TextInput
                    value={formState.notes}
                    onChangeText={(val) => updateField('notes', val)}
                    placeholder="Layering ideas, footwear swaps, or accessory notes"
                    placeholderTextColor={COLORS.espressoMuted}
                    multiline
                    numberOfLines={3}
                    maxLength={500}
                    textAlignVertical="top"
                    style={[styles.textInput, styles.notesInput]}
                  />
                </View>

                {/* Favorite Toggle */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: formState.isFavorite }}
                  onPress={() =>
                    updateField('isFavorite', !formState.isFavorite)
                  }
                  style={[
                    styles.favoriteToggle,
                    formState.isFavorite && styles.favoriteToggleActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.favoriteToggleText,
                      formState.isFavorite && styles.favoriteToggleTextActive,
                    ]}
                  >
                    {formState.isFavorite
                      ? '♥ Marked as Favorite Look'
                      : '♡ Mark as Favorite Look'}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>

            {/* Footer */}
            <View style={[styles.footerBar, { paddingBottom: bottomPad }]}>
              <View style={styles.footerInner}>
                {submitError ? (
                  <Text style={styles.submitErrorText}>{submitError}</Text>
                ) : null}

                <View style={styles.footerButtons}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Cancel"
                    onPress={onClose}
                    disabled={isSaving}
                    style={({ pressed }) => [
                      styles.footerCancelBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.footerCancelText}>Cancel</Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      isEditMode ? 'Save Outfit Changes' : 'Save Outfit'
                    }
                    onPress={handleSave}
                    disabled={isSaving}
                    style={({ pressed }) => [
                      styles.footerSaveBtn,
                      isSaving && styles.btnDisabled,
                      pressed && styles.primaryPressed,
                    ]}
                  >
                    <Text style={styles.footerSaveText}>
                      {isSaving
                        ? 'Saving…'
                        : isEditMode
                          ? 'Save Changes'
                          : 'Save Outfit'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      <WardrobePickerModal
        visible={visible && pickerVisible}
        wardrobeItems={wardrobeItems}
        initialSelectedIds={reconciledSelection.validIds}
        onClose={() => setPickerVisible(false)}
        onConfirm={handleConfirmPicker}
      />
    </>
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
  headerSide: {
    width: 64,
  },
  cancelText: {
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
    paddingTop: 18,
    paddingBottom: 32,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: 20,
  },
  styleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  styleBannerCopy: {
    flex: 1,
  },
  styleTag: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
  },
  styleName: {
    fontFamily: SERIF_FONT,
    fontSize: 17,
    color: COLORS.charcoal,
    marginTop: 2,
  },
  clearStyleText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  section: {
    gap: 9,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2.0,
    color: COLORS.espresso,
  },
  requiredTag: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.4,
    color: COLORS.burgundy,
  },
  warningBanner: {
    padding: 11,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.warning,
    backgroundColor: COLORS.warningTint,
  },
  warningText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.warning,
  },
  piecesList: {
    gap: 8,
  },
  pieceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 9,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  pieceThumbWrap: {
    width: 44,
    height: 58,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: COLORS.imageBg,
  },
  pieceThumb: {
    width: '100%',
    height: '100%',
  },
  pieceThumbFallback: {
    flex: 1,
    backgroundColor: COLORS.imageBg,
  },
  pieceCopy: {
    flex: 1,
  },
  pieceTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 15,
    color: COLORS.charcoal,
  },
  pieceMeta: {
    fontSize: 12,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  removePieceBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removePieceText: {
    fontSize: 20,
    lineHeight: 20,
    color: COLORS.espresso,
  },
  emptyPiecesBox: {
    padding: 16,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  emptyPiecesText: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espresso,
  },
  selectPiecesBtn: {
    height: 44,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.espresso,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectPiecesBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.3,
  },
  textInput: {
    height: 44,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    paddingHorizontal: 13,
    fontSize: 14,
    color: COLORS.charcoal,
  },
  notesInput: {
    height: 86,
    paddingTop: 10,
    paddingBottom: 10,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  choiceChipActive: {
    backgroundColor: COLORS.espresso,
    borderColor: COLORS.espresso,
  },
  choiceChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  choiceChipTextActive: {
    color: COLORS.ivory,
  },
  favoriteToggle: {
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
  },
  favoriteToggleActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
  },
  favoriteToggleText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  favoriteToggleTextActive: {
    color: COLORS.burgundy,
  },
  fieldError: {
    fontSize: 12,
    color: COLORS.error,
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
    gap: 10,
  },
  submitErrorText: {
    fontSize: 12.5,
    color: COLORS.error,
    textAlign: 'center',
  },
  footerButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  footerCancelBtn: {
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.espresso,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  footerSaveBtn: {
    flex: 1,
    height: 48,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerSaveText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.ivory,
  },
  primaryPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  pressed: {
    opacity: 0.78,
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
