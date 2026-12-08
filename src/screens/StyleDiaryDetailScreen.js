import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import StyleDiaryEntryModal from '../components/StyleDiaryEntryModal';
import { executeSafeStyleDiaryDeletion } from '../services/imageProcessing/localMediaStore';
import { formatStyleDiaryDateLabel } from '../utils/styleDiaryModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandSoft: 'rgba(213, 197, 178, 0.28)',
  cardSurface: '#EFE8DC',
  photoCanvas: '#E7DDD0',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.68)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.10)',
  charcoal: '#252525',
  white: '#FFFFFF',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
  errorBorder: 'rgba(121, 47, 61, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

/**
 * Dedicated opaque Luxury Editorial photo detail screen for a My Style Diary entry.
 * - Replaces Profile and Album in MainTabShell's profile stack (zero layered bleed-through).
 * - Resolves the active entry by entryId from the latest entries prop (never a stale snapshot).
 * - Displays the complete original image with resizeMode="contain" (never cropped).
 * - Reuses StyleDiaryEntryModal in edit mode without stacking native modals.
 * - Preserves the hardened SD2 deletion contract: synchronous lock -> explicit confirmation
 *   -> await onDeleteEntry(entry) requiring { ok: true } -> executeSafeStyleDiaryDeletion
 *   against latest remaining entries -> navigate back to Album.
 */
export default function StyleDiaryDetailScreen({
  entryId,
  entries = [],
  onBack,
  onUpdateEntry,
  onDeleteEntry,
}) {
  const diaryEntries = useMemo(
    () => (Array.isArray(entries) ? entries : []),
    [entries]
  );

  const entry = useMemo(
    () =>
      entryId
        ? diaryEntries.find((item) => item && item.id === entryId) || null
        : null,
    [diaryEntries, entryId]
  );

  const [editModalVisible, setEditModalVisible] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const isDeletingRef = useRef(false);
  const allEntriesRef = useRef(diaryEntries);
  allEntriesRef.current = diaryEntries;

  useEffect(() => {
    setImageError(false);
    setDeleteError(null);
    setIsDeleting(false);
    isDeletingRef.current = false;
  }, [entryId, entry && entry.imageUri]);

  const handleSaveEdit = (preparedEntry) => {
    if (typeof onUpdateEntry !== 'function') {
      return { ok: false, error: 'Unable to update outfit right now.' };
    }
    return onUpdateEntry(preparedEntry);
  };

  const executeConfirmedDelete = async () => {
    if (!entry || isDeletingRef.current) {
      return;
    }
    isDeletingRef.current = true;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      if (typeof onDeleteEntry !== 'function') {
        setDeleteError('Unable to delete this outfit right now.');
        return;
      }

      // Hardened SD2 contract: parent persists metadata removal FIRST and must
      // explicitly return { ok: true }. Detail screen owns physical Style Diary
      // media deletion ONLY AFTER metadata persistence succeeds.
      const outcome = await onDeleteEntry(entry);
      const succeeded = Boolean(
        outcome && typeof outcome === 'object' && outcome.ok === true
      );

      if (!succeeded) {
        const msg =
          outcome &&
          typeof outcome === 'object' &&
          typeof outcome.error === 'string' &&
          outcome.error.trim()
            ? outcome.error.trim()
            : 'Could not delete this outfit entry. Please try again.';
        setDeleteError(msg);
        return;
      }

      const latestEntries = Array.isArray(allEntriesRef.current)
        ? allEntriesRef.current
        : [];
      const remainingEntries = latestEntries.filter(
        (item) => item && item.id !== entry.id
      );
      executeSafeStyleDiaryDeletion(entry, remainingEntries);

      if (typeof onBack === 'function') {
        onBack();
      }
    } catch {
      setDeleteError('Could not delete this outfit entry. Please try again.');
    } finally {
      isDeletingRef.current = false;
      setIsDeleting(false);
    }
  };

  const handleDeletePress = () => {
    if (!entry || isDeletingRef.current || isDeleting) {
      return;
    }
    setDeleteError(null);
    Alert.alert(
      'Delete Outfit Photo',
      'Remove this outfit photo from My Style Diary? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            executeConfirmedDelete();
          },
        },
      ]
    );
  };

  if (!entry) {
    return (
      <View style={styles.root}>
        <View style={styles.missingWrap}>
          <Text style={styles.missingTitle}>Outfit Entry Not Found</Text>
          <Text style={styles.missingBody}>
            This Style Diary entry is no longer available.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to My Style Diary"
            onPress={onBack}
            style={({ pressed }) => [
              styles.fallbackBackBtn,
              pressed && styles.primaryBtnPressed,
            ]}
          >
            <Text style={styles.fallbackBackBtnText}>
              ← Back to My Style Diary
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const formattedDate = entry.wornDate
    ? formatStyleDiaryDateLabel(entry.wornDate)
    : '';
  const hasTitle = Boolean(entry.title && entry.title.trim());
  const hasNote = Boolean(entry.note && entry.note.trim());

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          {/* Top Back Bar */}
          <View style={styles.navRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to My Style Diary"
              onPress={() => {
                if (!isDeletingRef.current && typeof onBack === 'function') {
                  onBack();
                }
              }}
              disabled={isDeleting}
              style={({ pressed }) => [
                styles.backButton,
                pressed && !isDeleting && styles.backButtonPressed,
              ]}
            >
              <Text style={styles.backButtonText}>← My Style Diary</Text>
            </Pressable>
          </View>

          {/* Distraction-Free Full Photo Frame (resizeMode="contain", never cropped) */}
          <View style={styles.photoStage}>
            {entry.imageUri && !imageError ? (
              <Image
                source={{ uri: entry.imageUri }}
                style={styles.fullImage}
                resizeMode="contain"
                onError={() => setImageError(true)}
              />
            ) : (
              <View style={styles.missingPhotoBox}>
                <Text style={styles.missingPhotoTitle}>Photo Unavailable</Text>
                <Text style={styles.missingPhotoBody}>
                  This local image file could not be found on your device. You
                  can replace it via Edit or remove this entry.
                </Text>
              </View>
            )}
          </View>

          {/* Editorial Metadata Card */}
          <View style={styles.metaCard}>
            {formattedDate ? (
              <Text style={styles.dateEyebrow}>
                WORN {formattedDate.toUpperCase()}
              </Text>
            ) : null}

            {hasTitle ? (
              <Text style={styles.entryTitle}>{entry.title.trim()}</Text>
            ) : !formattedDate && !hasNote ? (
              <Text style={styles.fallbackCaption}>
                Saved to My Style Diary
              </Text>
            ) : null}

            {hasNote ? (
              <Text style={styles.entryNote}>{entry.note.trim()}</Text>
            ) : null}

            {deleteError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{deleteError}</Text>
              </View>
            ) : null}

            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit outfit entry"
                onPress={() => {
                  if (!isDeletingRef.current) {
                    setEditModalVisible(true);
                  }
                }}
                disabled={isDeleting}
                style={({ pressed }) => [
                  styles.editButton,
                  pressed && !isDeleting && styles.editButtonPressed,
                ]}
              >
                <Text style={styles.editButtonText}>Edit</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete outfit entry"
                onPress={handleDeletePress}
                disabled={isDeleting}
                style={({ pressed }) => [
                  styles.deleteButton,
                  pressed && !isDeleting && styles.primaryBtnPressed,
                ]}
              >
                <Text style={styles.deleteButtonText}>
                  {isDeleting ? 'Deleting...' : 'Delete'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>

      <StyleDiaryEntryModal
        visible={editModalVisible}
        mode="edit"
        initialEntry={entry}
        allEntries={diaryEntries}
        onSave={handleSaveEdit}
        onClose={() => setEditModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 34,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  backButton: {
    minHeight: 40,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    justifyContent: 'center',
  },
  backButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  backButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.2,
  },
  photoStage: {
    width: '100%',
    height: 440,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.photoCanvas,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  missingPhotoBox: {
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingPhotoTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 18,
    color: COLORS.charcoal,
    marginBottom: 8,
  },
  missingPhotoBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espressoMuted,
    textAlign: 'center',
  },
  metaCard: {
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  dateEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: COLORS.burgundy,
    marginBottom: 5,
  },
  entryTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.charcoal,
    marginBottom: 6,
  },
  fallbackCaption: {
    fontFamily: SERIF_FONT,
    fontSize: 16,
    color: COLORS.espressoMuted,
    marginBottom: 4,
  },
  entryNote: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.espresso,
    marginBottom: 4,
  },
  errorBanner: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: COLORS.burgundyTint,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
  },
  errorBannerText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.burgundy,
    fontWeight: '500',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  editButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  editButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  deleteButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  deleteButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.white,
  },
  missingWrap: {
    flex: 1,
    paddingHorizontal: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 22,
    color: COLORS.charcoal,
    marginBottom: 8,
    textAlign: 'center',
  },
  missingBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.espressoMuted,
    textAlign: 'center',
    marginBottom: 20,
  },
  fallbackBackBtn: {
    minHeight: 46,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackBackBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.white,
  },
});
