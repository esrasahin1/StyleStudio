import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
  captureStyleDiaryPhotoWithCamera,
  importStyleDiaryPhotoFromGallery,
} from '../services/imageProcessing/imageInputService';
import {
  executeSafeStyleDiaryDeletion,
  isStyleDiaryMediaUri,
} from '../services/imageProcessing/localMediaStore';
import {
  createStyleDiaryEntry,
  formatStyleDiaryDateLabel,
  isSafeStyleDiaryFileUri,
  normalizeStyleDiaryDate,
  STYLE_DIARY_MAX_NOTE_LENGTH,
  STYLE_DIARY_MAX_TITLE_LENGTH,
  updateStyleDiaryEntry,
  validateAndNormalizeStyleDiaryEntry,
} from '../utils/styleDiaryModel';
import SuitcaseDatePickerModal from './SuitcaseDatePickerModal';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandSoft: 'rgba(213, 197, 178, 0.35)',
  surface: '#EFE8DC',
  cardSurface: '#FBF8F3',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.65)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.1)',
  charcoal: '#252525',
  white: '#FFFFFF',
  overlay: 'rgba(26, 22, 20, 0.56)',
  errorBg: 'rgba(121, 47, 61, 0.1)',
  errorBorder: 'rgba(121, 47, 61, 0.35)',
  warningBg: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

function buildSavedAssetFromEntry(entry) {
  if (!entry || typeof entry !== 'object' || !entry.imageUri) {
    return null;
  }
  return {
    imageUri: entry.imageUri,
    thumbnailUri: entry.thumbnailUri || null,
    width: entry.width || null,
    height: entry.height || null,
    sourceType: entry.sourceType || 'gallery',
  };
}

/**
 * Luxury Editorial modal for creating or editing a My Style Diary outfit entry.
 * Reuses existing SD1 camera/gallery services, isolated safe deletion,
 * Style Diary model validation/CRUD helpers, and SuitcaseDatePickerModal.
 */
export default function StyleDiaryEntryModal({
  visible = false,
  mode,
  initialEntry = null,
  allEntries = [],
  onSave,
  onClose,
}) {
  const isEditing =
    mode === 'edit' || Boolean(initialEntry && initialEntry.id);

  const [title, setTitle] = useState('');
  const [wornDate, setWornDate] = useState(null);
  const [note, setNote] = useState('');
  const [savedAsset, setSavedAsset] = useState(null);
  const [pendingAsset, setPendingAsset] = useState(null);
  const [importingSource, setImportingSource] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [infoMessage, setInfoMessage] = useState(null);
  const [imagePreviewError, setImagePreviewError] = useState(false);
  const [datePickerVisible, setDatePickerVisible] = useState(false);

  const isSavingRef = useRef(false);
  const importingRef = useRef(false);
  const pendingAssetRef = useRef(null);
  const savedSuccessfullyRef = useRef(false);
  const wasVisibleRef = useRef(false);
  const isMountedRef = useRef(true);
  const importSessionIdRef = useRef(0);
  const allEntriesRef = useRef(allEntries);
  allEntriesRef.current = allEntries;

  const cleanupUnsavedPendingAsset = (assetToClean, { protectActivePending = false } = {}) => {
    if (!assetToClean || !assetToClean.imageUri) {
      return;
    }
    const protectedEntries = Array.isArray(allEntriesRef.current)
      ? [...allEntriesRef.current]
      : [];
    if (
      protectActivePending &&
      pendingAssetRef.current &&
      pendingAssetRef.current.imageUri
    ) {
      protectedEntries.push({
        id: '__active_style_diary_pending__',
        imageUri: pendingAssetRef.current.imageUri,
        thumbnailUri: pendingAssetRef.current.thumbnailUri || null,
      });
    }
    executeSafeStyleDiaryDeletion(
      {
        id: '__unsaved_style_diary_pending__',
        imageUri: assetToClean.imageUri,
        thumbnailUri: assetToClean.thumbnailUri || null,
      },
      protectedEntries
    );
  };

  const cleanupPendingRef = () => {
    const pending = pendingAssetRef.current;
    pendingAssetRef.current = null;
    if (!pending || !pending.imageUri || savedSuccessfullyRef.current) {
      return;
    }
    cleanupUnsavedPendingAsset(pending);
  };

  useEffect(() => {
    if (!visible) {
      if (wasVisibleRef.current) {
        wasVisibleRef.current = false;
        importSessionIdRef.current += 1;
        importingRef.current = false;
        cleanupPendingRef();
        setPendingAsset(null);
        setImportingSource(null);
        setDatePickerVisible(false);
      }
      return;
    }

    wasVisibleRef.current = true;
    importSessionIdRef.current += 1;
    savedSuccessfullyRef.current = false;
    isSavingRef.current = false;
    importingRef.current = false;
    pendingAssetRef.current = null;

    if (initialEntry && initialEntry.id) {
      setTitle(typeof initialEntry.title === 'string' ? initialEntry.title : '');
      setWornDate(normalizeStyleDiaryDate(initialEntry.wornDate));
      setNote(typeof initialEntry.note === 'string' ? initialEntry.note : '');
      setSavedAsset(buildSavedAssetFromEntry(initialEntry));
    } else {
      setTitle('');
      setWornDate(null);
      setNote('');
      setSavedAsset(null);
    }
    setPendingAsset(null);
    setImportingSource(null);
    setIsSaving(false);
    setErrorMessage(null);
    setInfoMessage(null);
    setImagePreviewError(false);
    setDatePickerVisible(false);
  }, [visible, initialEntry]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      wasVisibleRef.current = false;
      importSessionIdRef.current += 1;
      importingRef.current = false;
      cleanupPendingRef();
    };
  }, []);

  const activeAsset = pendingAsset || savedAsset;
  const hasValidPhoto = Boolean(
    activeAsset &&
      isSafeStyleDiaryFileUri(activeAsset.imageUri) &&
      isStyleDiaryMediaUri(activeAsset.imageUri)
  );
  const isBusy = Boolean(importingSource) || isSaving;

  const handleImportPhoto = async (source) => {
    if (isSavingRef.current || importingRef.current || isBusy) {
      return;
    }
    const capturedSessionId = importSessionIdRef.current;
    importingRef.current = true;
    setImportingSource(source);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      const result =
        source === 'camera'
          ? await captureStyleDiaryPhotoWithCamera()
          : await importStyleDiaryPhotoFromGallery();

      // Re-check mounted/visible/session state immediately after await.
      // If the modal closed, reopened, or unmounted while the OS picker was active,
      // safely clean up any newly persisted late Style Diary asset without touching
      // saved entries, active pending assets, or the original source photo.
      const isStaleSession =
        !isMountedRef.current ||
        !wasVisibleRef.current ||
        importSessionIdRef.current !== capturedSessionId;

      if (isStaleSession) {
        if (result && result.status === 'ok' && result.asset) {
          cleanupUnsavedPendingAsset(result.asset, {
            protectActivePending: true,
          });
        }
        return;
      }

      if (!result || result.status === 'canceled') {
        setInfoMessage('Photo selection canceled.');
        return;
      }

      if (result.status === 'denied') {
        setErrorMessage(
          result.error ||
            'Permission is required to add an outfit photo. You can enable it in Settings.'
        );
        return;
      }

      if (result.status !== 'ok' || !result.asset) {
        setErrorMessage(
          (result && result.error) ||
            'Could not load the selected photo. Please try again.'
        );
        return;
      }

      const nextAsset = result.asset;
      if (
        !isSafeStyleDiaryFileUri(nextAsset.imageUri) ||
        !isStyleDiaryMediaUri(nextAsset.imageUri)
      ) {
        cleanupUnsavedPendingAsset(nextAsset, { protectActivePending: true });
        setErrorMessage(
          'Photo could not be stored in isolated Style Diary storage. Please try again.'
        );
        return;
      }

      // Final synchronous session re-check right before assigning pendingAssetRef
      if (
        !isMountedRef.current ||
        !wasVisibleRef.current ||
        importSessionIdRef.current !== capturedSessionId
      ) {
        cleanupUnsavedPendingAsset(nextAsset, { protectActivePending: true });
        return;
      }

      // If user picked another unsaved photo earlier in this same session,
      // clean up that previous unsaved file without touching any saved entry photo.
      const previousPending = pendingAssetRef.current;
      if (
        previousPending &&
        previousPending.imageUri &&
        previousPending.imageUri !== nextAsset.imageUri
      ) {
        cleanupUnsavedPendingAsset(previousPending);
      }

      pendingAssetRef.current = nextAsset;
      setPendingAsset(nextAsset);
      setImagePreviewError(false);
      if (result.warning) {
        setInfoMessage(result.warning);
      }
    } catch {
      if (
        isMountedRef.current &&
        wasVisibleRef.current &&
        importSessionIdRef.current === capturedSessionId
      ) {
        setErrorMessage('Could not import outfit photo. Please try again.');
      }
    } finally {
      if (importSessionIdRef.current === capturedSessionId) {
        importingRef.current = false;
        if (isMountedRef.current) {
          setImportingSource(null);
        }
      }
    }
  };

  const handleCancel = () => {
    if (isSavingRef.current || isSaving) {
      return;
    }
    cleanupPendingRef();
    setPendingAsset(null);
    setDatePickerVisible(false);
    if (typeof onClose === 'function') {
      onClose();
    }
  };

  const handleSave = async () => {
    if (isSavingRef.current || importingRef.current || isBusy) {
      return;
    }
    isSavingRef.current = true;
    setErrorMessage(null);

    try {
      const currentPending = pendingAssetRef.current;
      const currentActive = currentPending || savedAsset;

      if (
        !currentActive ||
        !isSafeStyleDiaryFileUri(currentActive.imageUri) ||
        !isStyleDiaryMediaUri(currentActive.imageUri)
      ) {
        setErrorMessage(
          'Please take a photo or choose one from your gallery before saving.'
        );
        return;
      }

      const normalizedDate = wornDate ? normalizeStyleDiaryDate(wornDate) : null;
      if (wornDate && !normalizedDate) {
        setErrorMessage('Please choose a valid worn date.');
        return;
      }

      let preparedEntry = null;
      const replacedOldEntry =
        isEditing &&
        currentPending &&
        initialEntry &&
        initialEntry.imageUri &&
        initialEntry.imageUri !== currentPending.imageUri
          ? initialEntry
          : null;

      if (isEditing && initialEntry && initialEntry.id) {
        const currentAll = Array.isArray(allEntriesRef.current)
          ? allEntriesRef.current
          : [];
        const baseEntries = currentAll.some(
          (item) => item && item.id === initialEntry.id
        )
          ? currentAll
          : [initialEntry, ...currentAll];

        const patch = {
          title,
          wornDate: normalizedDate,
          note,
          ...(currentPending
            ? {
                imageUri: currentPending.imageUri,
                thumbnailUri: currentPending.thumbnailUri || null,
                width: currentPending.width || null,
                height: currentPending.height || null,
                sourceType: currentPending.sourceType || 'gallery',
              }
            : {}),
        };

        const updateResult = updateStyleDiaryEntry(
          { schemaVersion: 1, entries: baseEntries },
          initialEntry.id,
          patch
        );

        if (!updateResult.ok || !updateResult.entry) {
          setErrorMessage(
            updateResult.error || 'Could not update this outfit entry.'
          );
          return;
        }
        preparedEntry = updateResult.entry;
      } else {
        const created = createStyleDiaryEntry({
          imageUri: currentActive.imageUri,
          thumbnailUri: currentActive.thumbnailUri || null,
          width: currentActive.width || null,
          height: currentActive.height || null,
          title,
          wornDate: normalizedDate,
          note,
          sourceType: currentActive.sourceType || 'gallery',
        });

        const validation = validateAndNormalizeStyleDiaryEntry(created);
        if (!validation.valid || !validation.entry) {
          setErrorMessage(
            validation.error || 'Could not validate this outfit entry.'
          );
          return;
        }
        preparedEntry = validation.entry;
      }

      setIsSaving(true);
      let saveOutcome = true;
      if (typeof onSave === 'function') {
        saveOutcome = await onSave(preparedEntry);
      }

      const succeeded =
        saveOutcome === true ||
        saveOutcome === undefined ||
        (saveOutcome &&
          typeof saveOutcome === 'object' &&
          saveOutcome.ok === true);

      if (!succeeded) {
        const failureMsg =
          saveOutcome &&
          typeof saveOutcome === 'object' &&
          typeof saveOutcome.error === 'string' &&
          saveOutcome.error.trim()
            ? saveOutcome.error.trim()
            : 'Could not save your outfit entry. Please try again.';
        setErrorMessage(failureMsg);
        return;
      }

      // Mark save successful and clear pending ref BEFORE closing so neither
      // close nor unmount cleanup can ever delete the newly saved photo.
      savedSuccessfullyRef.current = true;
      pendingAssetRef.current = null;
      setPendingAsset(null);

      // Only delete the previous saved photo AFTER the replacement has been
      // successfully saved. Use a synthetic target id so preparedEntry (which
      // shares initialEntry.id) is NEVER filtered out of remaining entries.
      if (replacedOldEntry) {
        const nextEntriesSnapshot = [
          preparedEntry,
          ...(Array.isArray(allEntriesRef.current)
            ? allEntriesRef.current.filter(
                (item) => item && item.id !== preparedEntry.id
              )
            : []),
        ];
        executeSafeStyleDiaryDeletion(
          {
            ...replacedOldEntry,
            id: '__replaced_style_diary_entry__',
          },
          nextEntriesSnapshot
        );
      }

      if (typeof onClose === 'function') {
        onClose();
      }
    } catch {
      setErrorMessage('Could not save your outfit entry. Please try again.');
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };

  const formattedDate = wornDate ? formatStyleDiaryDateLabel(wornDate) : '';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleCancel}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerTextCol}>
              <Text style={styles.eyebrow}>MY STYLE DIARY</Text>
              <Text style={styles.heading}>
                {isEditing ? 'Edit Outfit Entry' : 'Add Outfit Photo'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={handleCancel}
              disabled={isSaving}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && styles.pressedSoft,
              ]}
            >
              <Text style={styles.closeButtonText}>×</Text>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Photo Preview Frame */}
            <View style={styles.previewFrame}>
              {importingSource ? (
                <View style={styles.previewPlaceholder}>
                  <ActivityIndicator size="small" color={COLORS.burgundy} />
                  <Text style={styles.previewPlaceholderTitle}>
                    {importingSource === 'camera'
                      ? 'Saving Camera Photo...'
                      : 'Importing Gallery Photo...'}
                  </Text>
                  <Text style={styles.previewPlaceholderHint}>
                    Optimizing for private on-device storage
                  </Text>
                </View>
              ) : activeAsset && activeAsset.imageUri && !imagePreviewError ? (
                <Image
                  source={{ uri: activeAsset.imageUri }}
                  style={styles.previewImage}
                  resizeMode="contain"
                  onError={() => setImagePreviewError(true)}
                />
              ) : (
                <View style={styles.previewPlaceholder}>
                  <Text style={styles.previewPlaceholderTitle}>
                    {imagePreviewError
                      ? 'Photo Unavailable'
                      : 'No Outfit Photo Selected'}
                  </Text>
                  <Text style={styles.previewPlaceholderHint}>
                    {imagePreviewError
                      ? 'Choose a new photo from your camera or gallery.'
                      : 'Take a photo of your outfit or choose one from your gallery.'}
                  </Text>
                </View>
              )}
            </View>

            {/* Camera & Gallery Action Buttons */}
            <View style={styles.photoActionRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  activeAsset ? 'Retake photo with camera' : 'Take photo with camera'
                }
                onPress={() => handleImportPhoto('camera')}
                disabled={isBusy}
                style={({ pressed }) => [
                  styles.photoActionBtn,
                  pressed && !isBusy && styles.pressedSoft,
                  isBusy && styles.disabledBtn,
                ]}
              >
                <Text style={styles.photoActionBtnText}>
                  {activeAsset ? 'Replace with Camera' : 'Take Photo'}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  activeAsset
                    ? 'Choose replacement photo from gallery'
                    : 'Choose photo from gallery'
                }
                onPress={() => handleImportPhoto('gallery')}
                disabled={isBusy}
                style={({ pressed }) => [
                  styles.photoActionBtn,
                  pressed && !isBusy && styles.pressedSoft,
                  isBusy && styles.disabledBtn,
                ]}
              >
                <Text style={styles.photoActionBtnText}>
                  {activeAsset ? 'Replace from Gallery' : 'Choose from Gallery'}
                </Text>
              </Pressable>
            </View>

            {errorMessage ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            ) : null}

            {infoMessage && !errorMessage ? (
              <View style={styles.infoBanner}>
                <Text style={styles.infoBannerText}>{infoMessage}</Text>
              </View>
            ) : null}

            {/* Optional Title */}
            <View style={styles.fieldGroup}>
              <View style={styles.fieldLabelRow}>
                <Text style={styles.fieldLabel}>OUTFIT TITLE (OPTIONAL)</Text>
                <Text style={styles.charCounter}>
                  {title.length} / {STYLE_DIARY_MAX_TITLE_LENGTH}
                </Text>
              </View>
              <TextInput
                value={title}
                onChangeText={(text) =>
                  setTitle(text.slice(0, STYLE_DIARY_MAX_TITLE_LENGTH))
                }
                maxLength={STYLE_DIARY_MAX_TITLE_LENGTH}
                placeholder="e.g. Autumn Trench & Loafers"
                placeholderTextColor={COLORS.espressoMuted}
                editable={!isSaving}
                style={styles.textInput}
                returnKeyType="done"
              />
            </View>

            {/* Optional Worn Date */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>WORN DATE (OPTIONAL)</Text>
              <View style={styles.dateRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Select worn date"
                  onPress={() => setDatePickerVisible(true)}
                  disabled={isSaving}
                  style={({ pressed }) => [
                    styles.datePickerButton,
                    pressed && !isSaving && styles.pressedSoft,
                  ]}
                >
                  <Text
                    style={[
                      styles.datePickerText,
                      !formattedDate && styles.datePickerPlaceholder,
                    ]}
                  >
                    {formattedDate || 'Choose date'}
                  </Text>
                </Pressable>

                {wornDate ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear worn date"
                    onPress={() => setWornDate(null)}
                    disabled={isSaving}
                    style={({ pressed }) => [
                      styles.clearDateBtn,
                      pressed && !isSaving && styles.pressedSoft,
                    ]}
                  >
                    <Text style={styles.clearDateBtnText}>Clear</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            {/* Optional Personal Note */}
            <View style={styles.fieldGroup}>
              <View style={styles.fieldLabelRow}>
                <Text style={styles.fieldLabel}>PERSONAL NOTE (OPTIONAL)</Text>
                <Text style={styles.charCounter}>
                  {note.length} / {STYLE_DIARY_MAX_NOTE_LENGTH}
                </Text>
              </View>
              <TextInput
                value={note}
                onChangeText={(text) =>
                  setNote(text.slice(0, STYLE_DIARY_MAX_NOTE_LENGTH))
                }
                maxLength={STYLE_DIARY_MAX_NOTE_LENGTH}
                placeholder="Where you wore it, styling notes, or how it felt..."
                placeholderTextColor={COLORS.espressoMuted}
                editable={!isSaving}
                multiline
                textAlignVertical="top"
                style={[styles.textInput, styles.noteInput]}
              />
            </View>
          </ScrollView>

          {/* Footer Buttons */}
          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={handleCancel}
              disabled={isSaving}
              style={({ pressed }) => [
                styles.secondaryBtn,
                pressed && !isSaving && styles.pressedSoft,
              ]}
            >
              <Text style={styles.secondaryBtnText}>Cancel</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isEditing ? 'Save Changes' : 'Save to Diary'}
              accessibilityState={{ disabled: !hasValidPhoto || isBusy }}
              onPress={handleSave}
              disabled={!hasValidPhoto || isBusy}
              style={({ pressed }) => [
                styles.primaryBtn,
                (!hasValidPhoto || isBusy) && styles.disabledBtn,
                pressed && hasValidPhoto && !isBusy && styles.primaryBtnPressed,
              ]}
            >
              <Text style={styles.primaryBtnText}>
                {isSaving
                  ? 'Saving...'
                  : isEditing
                    ? 'Save Changes'
                    : 'Save to Diary'}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <SuitcaseDatePickerModal
        visible={datePickerVisible}
        title="Worn Date"
        selectedDate={wornDate}
        onSelectDate={(pickedDate) => {
          setWornDate(normalizeStyleDiaryDate(pickedDate));
          setDatePickerVisible(false);
        }}
        onClose={() => setDatePickerVisible(false)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '92%',
    backgroundColor: COLORS.ivory,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.sand,
  },
  headerTextCol: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
    marginBottom: 3,
  },
  heading: {
    fontFamily: SERIF_FONT,
    fontSize: 22,
    color: COLORS.charcoal,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  closeButtonText: {
    fontSize: 22,
    lineHeight: 24,
    color: COLORS.charcoal,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
  },
  previewFrame: {
    width: '100%',
    height: 240,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewPlaceholder: {
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  previewPlaceholderTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 16,
    color: COLORS.charcoal,
    textAlign: 'center',
  },
  previewPlaceholderHint: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.espressoMuted,
    textAlign: 'center',
  },
  photoActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  photoActionBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  photoActionBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.charcoal,
    textAlign: 'center',
  },
  errorBanner: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
  },
  errorBannerText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.burgundy,
    fontWeight: '500',
  },
  infoBanner: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: COLORS.warningBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  infoBannerText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.espresso,
  },
  fieldGroup: {
    marginTop: 16,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  fieldLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.espresso,
    marginBottom: 6,
  },
  charCounter: {
    fontSize: 11,
    color: COLORS.espressoMuted,
    marginBottom: 6,
  },
  textInput: {
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.charcoal,
  },
  noteInput: {
    minHeight: 92,
    paddingTop: 12,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  datePickerButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  datePickerText: {
    fontSize: 14,
    color: COLORS.charcoal,
  },
  datePickerPlaceholder: {
    color: COLORS.espressoMuted,
  },
  clearDateBtn: {
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearDateBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  primaryBtn: {
    flex: 1.4,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.white,
  },
  disabledBtn: {
    opacity: 0.45,
  },
  pressedSoft: {
    opacity: 0.8,
  },
});
