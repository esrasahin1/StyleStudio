import { useEffect, useMemo, useState } from 'react';
import {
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
import { TRAVEL_LOOK_GARMENT_STATUSES } from '../utils/suitcaseModel';
import {
  buildReplacedTravelLookGarmentIds,
  getTravelLookReplacementCandidates,
} from '../utils/suitcaseTravelLookHelper';
import { getGarmentDisplayTitle } from '../utils/wardrobeModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  surface: '#EFE8DC',
  imageBg: '#E8DFD1',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.64)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.10)',
  charcoal: '#252525',
  white: '#FFFFFF',
  warning: '#7A542E',
  warningTint: 'rgba(122, 84, 46, 0.12)',
  error: '#8E2A32',
  errorTint: 'rgba(142, 42, 50, 0.10)',
  overlay: 'rgba(37, 37, 37, 0.45)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

function formatStatusLabel(status) {
  if (status === TRAVEL_LOOK_GARMENT_STATUSES.DELETED_FROM_WARDROBE) {
    return 'No Longer in Wardrobe';
  }
  if (status === TRAVEL_LOOK_GARMENT_STATUSES.NOT_IN_SUITCASE) {
    return 'Not in Packing List';
  }
  return 'In Suitcase';
}

/**
 * Luxury Editorial Replace Piece modal for Travel Looks.
 * Strictly scopes alternatives to real wardrobe garments in the trip's
 * shared Packing List via getTravelLookReplacementCandidates and validates
 * replacements via buildReplacedTravelLookGarmentIds.
 */
export default function SuitcaseReplacePieceModal({
  visible = false,
  trip = null,
  look = null,
  targetGarmentId = null,
  targetStatus = TRAVEL_LOOK_GARMENT_STATUSES.IN_SUITCASE,
  wardrobeItems = [],
  onConfirmReplace,
  onClose,
}) {
  const [selectedReplacementId, setSelectedReplacementId] = useState(null);
  const [errorText, setErrorText] = useState('');

  // Reset selection whenever modal opens or trip/look/target changes so stale
  // selections can never be saved against a different look or trip.
  useEffect(() => {
    setSelectedReplacementId(null);
    setErrorText('');
  }, [visible, trip?.id, look?.lookId, targetGarmentId]);

  const candidateData = useMemo(
    () =>
      getTravelLookReplacementCandidates({
        look,
        targetGarmentId,
        trip,
        wardrobeItems,
      }),
    [look, targetGarmentId, trip, wardrobeItems]
  );

  // Clear selection if the chosen garment is no longer among eligible candidates
  useEffect(() => {
    if (
      selectedReplacementId &&
      !candidateData.candidates.some((g) => g.id === selectedReplacementId)
    ) {
      setSelectedReplacementId(null);
    }
  }, [candidateData.candidates, selectedReplacementId]);

  const targetGarment = candidateData.targetGarment;
  const targetThumbUri =
    targetGarment && (targetGarment.thumbnailUri || targetGarment.imageUri);
  const targetTitle = targetGarment
    ? getGarmentDisplayTitle(targetGarment)
    : 'Unavailable Garment';
  const targetCategoryLabel = candidateData.targetCategory
    ? getWardrobeCategoryLabel(candidateData.targetCategory) ||
      candidateData.targetCategory
    : 'Unknown Category';
  const targetStatusLabel = formatStatusLabel(targetStatus);
  const isTargetWarning =
    targetStatus === TRAVEL_LOOK_GARMENT_STATUSES.NOT_IN_SUITCASE ||
    targetStatus === TRAVEL_LOOK_GARMENT_STATUSES.DELETED_FROM_WARDROBE;

  const handleConfirm = () => {
    if (!look || !trip || !targetGarmentId || !selectedReplacementId) {
      return;
    }

    const result = buildReplacedTravelLookGarmentIds(
      look,
      targetGarmentId,
      selectedReplacementId,
      trip,
      wardrobeItems
    );

    if (!result.valid) {
      setErrorText(result.error || 'Unable to replace this garment.');
      return;
    }

    if (typeof onConfirmReplace === 'function') {
      onConfirmReplace(look.lookId, result.garmentIds);
    }
  };

  const renderCandidateCard = (garment) => {
    const isSelected = selectedReplacementId === garment.id;
    const thumbUri = garment.thumbnailUri || garment.imageUri || null;
    const title = getGarmentDisplayTitle(garment);
    const catLabel = getWardrobeCategoryLabel(garment.category) || 'Garment';

    return (
      <Pressable
        key={garment.id}
        accessibilityRole="radio"
        accessibilityState={{ selected: isSelected }}
        accessibilityLabel={`Select ${title} as replacement`}
        onPress={() => {
          setSelectedReplacementId(garment.id);
          setErrorText('');
        }}
        style={({ pressed }) => [
          styles.candidateRow,
          isSelected && styles.candidateRowSelected,
          pressed && styles.candidateRowPressed,
        ]}
      >
        <View style={styles.candidateThumbWrap}>
          {thumbUri ? (
            <Image
              source={{ uri: thumbUri }}
              style={styles.thumbImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.thumbPlaceholder}>
              <Text style={styles.thumbPlaceholderText}>•</Text>
            </View>
          )}
        </View>

        <View style={styles.flexOne}>
          <Text style={styles.candidateTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.candidateCat} numberOfLines={1}>
            {catLabel} · In Suitcase
          </Text>
        </View>

        <View
          style={[
            styles.radioOuter,
            isSelected && styles.radioOuterSelected,
          ]}
        >
          {isSelected ? <View style={styles.radioInner} /> : null}
        </View>
      </Pressable>
    );
  };

  const hasSameCategory = candidateData.sameCategoryCandidates.length > 0;
  const hasOtherPacked = candidateData.otherPackedCandidates.length > 0;
  const hasAnyCandidate = candidateData.candidates.length > 0;

  return (
    <Modal
      visible={Boolean(visible && look && targetGarmentId)}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.flexOne}>
              <Text style={styles.eyebrow}>TRAVEL LOOKBOOK</Text>
              <Text style={styles.title}>Replace Piece</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel replace piece"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>Cancel</Text>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Current Garment Being Replaced */}
            <Text style={styles.sectionLabel}>Current Piece</Text>
            <View style={styles.currentPieceCard}>
              <View style={styles.currentThumbWrap}>
                {targetThumbUri ? (
                  <Image
                    source={{ uri: targetThumbUri }}
                    style={styles.thumbImage}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.thumbPlaceholder}>
                    <Text style={styles.thumbPlaceholderText}>
                      {candidateData.isTargetDeletedFromWardrobe ? '!' : '•'}
                    </Text>
                  </View>
                )}
              </View>
              <View style={styles.flexOne}>
                <Text style={styles.currentTitle} numberOfLines={1}>
                  {targetTitle}
                </Text>
                <Text style={styles.currentMeta} numberOfLines={1}>
                  {targetCategoryLabel}
                </Text>
                <Text
                  style={[
                    styles.currentStatus,
                    isTargetWarning && styles.currentStatusWarning,
                  ]}
                >
                  {targetStatusLabel}
                </Text>
              </View>
            </View>

            {/* Eligible Packed Alternatives */}
            {!hasAnyCandidate ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>
                  No Replacement Items Available
                </Text>
                <Text style={styles.emptySub}>
                  There are no other eligible wardrobe garments in your shared
                  packing list. Add another garment to your packing list first
                  to replace this piece.
                </Text>
              </View>
            ) : (
              <>
                {hasSameCategory ? (
                  <View style={styles.groupWrap}>
                    <Text style={styles.sectionLabel}>
                      Same Category ({targetCategoryLabel})
                    </Text>
                    {candidateData.sameCategoryCandidates.map(
                      renderCandidateCard
                    )}
                  </View>
                ) : !candidateData.isTargetDeletedFromWardrobe ? (
                  <View style={styles.infoNote}>
                    <Text style={styles.infoNoteText}>
                      No other {targetCategoryLabel.toLowerCase()} items are
                      available in your packing list. You can choose another
                      packed garment below or add more items to your suitcase.
                    </Text>
                  </View>
                ) : null}

                {hasOtherPacked ? (
                  <View style={styles.groupWrap}>
                    <Text style={styles.sectionLabel}>
                      {candidateData.isTargetDeletedFromWardrobe
                        ? 'Eligible Packing List Garments'
                        : 'Other Packed Garments'}
                    </Text>
                    {candidateData.otherPackedCandidates.map(
                      renderCandidateCard
                    )}
                  </View>
                ) : null}
              </>
            )}

            {errorText ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorText}</Text>
              </View>
            ) : null}
          </ScrollView>

          {/* Footer Confirm CTA */}
          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              disabled={!selectedReplacementId}
              onPress={handleConfirm}
              style={({ pressed }) => [
                styles.confirmBtn,
                !selectedReplacementId && styles.confirmBtnDisabled,
                pressed && selectedReplacementId && styles.confirmBtnPressed,
              ]}
            >
              <Text style={styles.confirmBtnText}>
                {selectedReplacementId
                  ? 'Confirm Replacement'
                  : 'Select a Replacement'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.ivory,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: COLORS.sand,
    maxHeight: '86%',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: Platform.OS === 'ios' ? 30 : 18,
  },
  flexOne: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: COLORS.burgundy,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    color: COLORS.charcoal,
  },
  closeBtn: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  scrollContent: {
    paddingBottom: 14,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.espresso,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginTop: 10,
    marginBottom: 8,
  },
  currentPieceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 12,
    marginBottom: 6,
  },
  currentThumbWrap: {
    width: 52,
    height: 52,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: COLORS.imageBg,
  },
  currentTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  currentMeta: {
    fontSize: 12,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  currentStatus: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.espresso,
    marginTop: 2,
  },
  currentStatusWarning: {
    color: COLORS.warning,
  },
  groupWrap: {
    marginTop: 4,
  },
  candidateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 10,
    marginBottom: 8,
  },
  candidateRowSelected: {
    borderColor: COLORS.burgundy,
    borderWidth: 2,
    backgroundColor: COLORS.ivory,
  },
  candidateRowPressed: {
    opacity: 0.88,
  },
  candidateThumbWrap: {
    width: 44,
    height: 44,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: COLORS.imageBg,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  thumbPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbPlaceholderText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.espressoMuted,
  },
  candidateTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  candidateCat: {
    fontSize: 11.5,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: COLORS.sand,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioOuterSelected: {
    borderColor: COLORS.burgundy,
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.burgundy,
  },
  infoNote: {
    backgroundColor: COLORS.warningTint,
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
    marginBottom: 4,
  },
  infoNoteText: {
    fontSize: 12,
    color: COLORS.warning,
    lineHeight: 17,
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 18,
    marginTop: 10,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 16,
    color: COLORS.charcoal,
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 12.5,
    color: COLORS.espressoMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  errorBox: {
    marginTop: 10,
    backgroundColor: COLORS.errorTint,
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    fontSize: 12.5,
    color: COLORS.error,
  },
  footer: {
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  confirmBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: COLORS.burgundy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmBtnDisabled: {
    backgroundColor: COLORS.sand,
  },
  confirmBtnPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  confirmBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.white,
  },
});
