import { useEffect, useMemo, useRef, useState } from 'react';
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
  MAX_WARDROBE_STYLE_TAGS,
  WARDROBE_CATEGORIES,
  WARDROBE_CATEGORY_MAP,
  WARDROBE_FITS,
  WARDROBE_SEASONS,
  WARDROBE_SLEEVE_LENGTHS,
  WARDROBE_STYLE_TAGS,
  WARDROBE_TOP_LENGTHS,
} from '../data/wardrobeTaxonomy';
import {
  captureWardrobePhotoWithCamera,
  importWardrobePhotoFromGallery,
} from '../services/imageProcessing/imageInputService';
import { cleanupTempFiles } from '../services/imageProcessing/localMediaStore';
import { describeHexColor } from '../utils/colorHarmonyGenerator';
import {
  buildWardrobeSubmitPayload,
  createInitialWardrobeFormState,
  getActiveFormAsset,
  hasPopulatedOptionalFields,
  MAX_SECONDARY_COLORS,
  planPendingAssetCleanup,
  validateWardrobeFormState,
} from '../utils/wardrobeFormHelper';
import {
  canonicalizeWardrobeHex,
  getWardrobeImageCandidates,
} from '../utils/wardrobeModel';
import RectangularColorPicker from './RectangularColorPicker';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandSoft: 'rgba(213, 197, 178, 0.30)',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.62)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.08)',
  charcoal: '#252525',
  cardSurface: '#EFE8DC',
  imageBg: '#E8DFD1',
  error: '#9E2A2B',
  errorTint: 'rgba(158, 42, 43, 0.08)',
  warning: '#7A542E',
  warningTint: 'rgba(122, 84, 46, 0.10)',
  swatchBorder: 'rgba(37, 37, 37, 0.18)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const EDITORIAL_QUICK_COLORS = [
  { name: 'Ivory', hex: '#F5F0E8' },
  { name: 'Sand', hex: '#D5C5B2' },
  { name: 'Camel', hex: '#C8A986' },
  { name: 'Espresso', hex: '#604638' },
  { name: 'Charcoal', hex: '#252525' },
  { name: 'Burgundy', hex: '#792F3D' },
  { name: 'Navy', hex: '#233044' },
  { name: 'Olive', hex: '#666E4C' },
  { name: 'Sage', hex: '#8C9685' },
  { name: 'Terracotta', hex: '#B66E52' },
];

export default function WardrobeItemFormModal({
  visible,
  initialItem = null,
  onClose,
  onSubmit,
}) {
  const isEditMode = Boolean(initialItem);

  const [formState, setFormState] = useState(() =>
    createInitialWardrobeFormState(initialItem)
  );
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showSecondaryColorPicker, setShowSecondaryColorPicker] =
    useState(false);
  const [secondaryPickerHex, setSecondaryPickerHex] = useState('#D5C5B2');
  const [showOptional, setShowOptional] = useState(false);
  const [secondaryHexDraft, setSecondaryHexDraft] = useState('');
  const [secondaryHexError, setSecondaryHexError] = useState('');

  const [isImporting, setIsImporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [importError, setImportError] = useState('');
  const [importWarning, setImportWarning] = useState('');
  const [validationErrors, setValidationErrors] = useState({});
  const [submitError, setSubmitError] = useState('');

  const pendingAssetRef = useRef(null);
  const initialItemRef = useRef(initialItem);
  initialItemRef.current = initialItem;

  useEffect(() => {
    if (visible) {
      const nextInitial = createInitialWardrobeFormState(initialItem);
      setFormState(nextInitial);
      pendingAssetRef.current = null;
      setScrollEnabled(true);
      setShowColorPicker(false);
      setShowSecondaryColorPicker(false);
      setSecondaryPickerHex('#D5C5B2');
      setShowOptional(hasPopulatedOptionalFields(nextInitial));
      setSecondaryHexDraft('');
      setSecondaryHexError('');
      setIsImporting(false);
      setIsSaving(false);
      setImportError('');
      setImportWarning('');
      setValidationErrors({});
      setSubmitError('');
    }
  }, [visible, initialItem]);

  // Safety net: if modal unmounts with an unsaved pending asset, clean only the pending files
  useEffect(() => {
    return () => {
      if (pendingAssetRef.current) {
        const uris = planPendingAssetCleanup(
          pendingAssetRef.current,
          initialItemRef.current
        );
        if (uris.length > 0) {
          cleanupTempFiles(uris);
        }
        pendingAssetRef.current = null;
      }
    };
  }, []);

  const activeAsset = getActiveFormAsset(formState);
  const previewCandidates = getWardrobeImageCandidates(activeAsset, {
    preferThumbnail: false,
  });
  const previewCandidateKey = previewCandidates.join('|');
  const [previewCandidateIndex, setPreviewCandidateIndex] = useState(0);

  useEffect(() => {
    setPreviewCandidateIndex(0);
  }, [previewCandidateKey]);

  const activePreviewUri = previewCandidates[previewCandidateIndex] || null;

  const mainColorInfo = useMemo(() => {
    const normalized =
      canonicalizeWardrobeHex(formState.mainColorHex) || '#604638';
    const described = describeHexColor(normalized);
    return {
      hex: normalized,
      name: described.name,
      temperature: described.temperature,
    };
  }, [formState.mainColorHex]);

  const suggestedGarmentTypes = useMemo(() => {
    const cat = formState.category
      ? WARDROBE_CATEGORY_MAP[formState.category]
      : null;
    return cat ? cat.suggestedTypes : [];
  }, [formState.category]);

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

  const handleImportPhoto = async (mode) => {
    if (isImporting || isSaving) {
      return;
    }
    setImportError('');
    setImportWarning('');
    setSubmitError('');
    setIsImporting(true);

    try {
      const res =
        mode === 'camera'
          ? await captureWardrobePhotoWithCamera()
          : await importWardrobePhotoFromGallery();

      if (res.status === 'canceled') {
        return;
      }

      if (res.status !== 'ok' || !res.asset) {
        setImportError(
          res.error || 'Unable to import this photo. Please try another image.'
        );
        return;
      }

      // Clean up any previous unsaved pending asset before replacing it
      if (pendingAssetRef.current) {
        const urisToClean = planPendingAssetCleanup(
          pendingAssetRef.current,
          initialItemRef.current
        );
        if (urisToClean.length > 0) {
          cleanupTempFiles(urisToClean);
        }
      }

      pendingAssetRef.current = res.asset;
      setFormState((prev) => ({
        ...prev,
        pendingAsset: res.asset,
      }));
      if (validationErrors.photo) {
        setValidationErrors((prev) => {
          const next = { ...prev };
          delete next.photo;
          return next;
        });
      }
      if (res.warning) {
        setImportWarning(res.warning);
      }
    } catch (err) {
      setImportError(
        err && err.message
          ? err.message
          : 'Could not import garment photo. Please try again.'
      );
    } finally {
      setIsImporting(false);
    }
  };

  const handleToggleSeason = (seasonId) => {
    setFormState((prev) => {
      const exists = prev.seasons.includes(seasonId);
      return {
        ...prev,
        seasons: exists
          ? prev.seasons.filter((s) => s !== seasonId)
          : [...prev.seasons, seasonId],
      };
    });
  };

  const handleToggleStyleTag = (tagId) => {
    setFormState((prev) => {
      const current = Array.isArray(prev.styleTags) ? prev.styleTags : [];
      const exists = current.includes(tagId);
      if (exists) {
        return {
          ...prev,
          styleTags: current.filter((id) => id !== tagId),
        };
      }
      if (current.length >= MAX_WARDROBE_STYLE_TAGS) {
        return prev;
      }
      return {
        ...prev,
        styleTags: [...current, tagId],
      };
    });
  };

  const secondaryPickerInfo = useMemo(() => {
    const normalized =
      canonicalizeWardrobeHex(secondaryPickerHex) || '#D5C5B2';
    const described = describeHexColor(normalized);
    const isDuplicateMain = normalized === mainColorInfo.hex;
    const isDuplicateSecondary = formState.secondaryColors.some(
      (c) => c.hex === normalized
    );
    return {
      hex: normalized,
      name: described.name,
      isDuplicate: isDuplicateMain || isDuplicateSecondary,
      isDuplicateMain,
    };
  }, [secondaryPickerHex, mainColorInfo.hex, formState.secondaryColors]);

  const handleAddSecondaryColor = (rawHex) => {
    setSecondaryHexError('');
    const normalized = canonicalizeWardrobeHex(rawHex);
    if (!normalized) {
      setSecondaryHexError('Enter a valid HEX code (e.g. #D5C5B2).');
      return;
    }
    if (formState.secondaryColors.length >= MAX_SECONDARY_COLORS) {
      setSecondaryHexError(
        `You can add up to ${MAX_SECONDARY_COLORS} additional colors.`
      );
      return;
    }
    if (normalized === mainColorInfo.hex) {
      setSecondaryHexError(
        'This color is already selected as the Main Color.'
      );
      return;
    }
    if (formState.secondaryColors.some((c) => c.hex === normalized)) {
      setSecondaryHexError('This additional color is already added.');
      setSecondaryHexDraft('');
      return;
    }
    const described = describeHexColor(normalized);
    setFormState((prev) => ({
      ...prev,
      secondaryColors: [
        ...prev.secondaryColors,
        { hex: normalized, name: described.name },
      ],
    }));
    setSecondaryHexDraft('');
  };

  const handleRemoveSecondaryColor = (hex) => {
    setSecondaryHexError('');
    setFormState((prev) => ({
      ...prev,
      secondaryColors: prev.secondaryColors.filter((c) => c.hex !== hex),
    }));
  };

  const handleCancel = () => {
    if (isSaving) {
      return;
    }
    if (pendingAssetRef.current) {
      const urisToClean = planPendingAssetCleanup(
        pendingAssetRef.current,
        initialItemRef.current
      );
      if (urisToClean.length > 0) {
        cleanupTempFiles(urisToClean);
      }
      pendingAssetRef.current = null;
    }
    if (onClose) {
      onClose();
    }
  };

  const handleSave = async () => {
    if (isSaving || isImporting) {
      return;
    }
    setSubmitError('');

    const validation = validateWardrobeFormState(formState);
    if (!validation.valid) {
      setValidationErrors(validation.errors);
      setSubmitError('Please complete the required fields highlighted above.');
      return;
    }

    const payload = buildWardrobeSubmitPayload(formState, initialItem);
    if (!payload) {
      setSubmitError('Could not prepare garment details. Please check your entries.');
      return;
    }

    setIsSaving(true);
    try {
      const outcome = onSubmit ? await onSubmit(payload, initialItem) : null;
      if (outcome) {
        // Ownership transferred to the saved wardrobe item; do NOT delete pendingAsset
        pendingAssetRef.current = null;
        if (onClose) {
          onClose();
        }
      } else {
        // Retain pendingAsset so user can retry without losing their photo
        setSubmitError(
          isEditMode
            ? 'Could not save changes. Please verify your details and try again.'
            : 'Could not add this piece to your wardrobe. Please try again.'
        );
      }
    } catch {
      setSubmitError(
        'An unexpected error occurred while saving. Your photo was kept so you can retry.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const topPad = Platform.OS === 'ios' ? 54 : 18;
  const bottomPad = Platform.OS === 'ios' ? 30 : 16;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleCancel}
    >
      <View style={styles.root}>
        {/* Modal Header */}
        <View style={[styles.topBar, { paddingTop: topPad }]}>
          <View style={styles.topBarInner}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={handleCancel}
              disabled={isSaving}
              hitSlop={10}
              style={({ pressed }) => [
                styles.headerAction,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>

            <View style={styles.headerCenter}>
              <Text style={styles.headerEyebrow}>MY WARDROBE</Text>
              <Text style={styles.headerTitle}>
                {isEditMode ? 'Edit Piece' : 'Add Piece'}
              </Text>
            </View>

            <View style={styles.headerSpacer} />
          </View>
        </View>

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.flex}
            scrollEnabled={scrollEnabled}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.container}>
              {/* 1. Photo Section (Required) */}
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionLabel}>GARMENT PHOTO</Text>
                  <Text style={styles.requiredTag}>REQUIRED</Text>
                </View>

                <View style={styles.photoCard}>
                  {activePreviewUri ? (
                    <Image
                      source={{ uri: activePreviewUri }}
                      style={styles.photoPreview}
                      resizeMode="cover"
                      onError={() =>
                        setPreviewCandidateIndex((idx) => idx + 1)
                      }
                      accessibilityLabel="Selected garment photo preview"
                    />
                  ) : previewCandidates.length > 0 ? (
                    <View style={styles.photoEmpty}>
                      <Text style={styles.photoEmptyEyebrow}>ARCHIVE IMAGE</Text>
                      <Text style={styles.photoEmptyHeading}>
                        Photo Unavailable
                      </Text>
                      <Text style={styles.photoEmptyBody}>
                        The saved photo file could not be loaded on this device.
                        Choose a replacement photo below.
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.photoEmpty}>
                      <Text style={styles.photoEmptyEyebrow}>ARCHIVE IMAGE</Text>
                      <Text style={styles.photoEmptyHeading}>
                        Add a Clear Garment Photo
                      </Text>
                      <Text style={styles.photoEmptyBody}>
                        Choose from your photo library or photograph the garment
                        directly. Stored locally on your device.
                      </Text>
                    </View>
                  )}
                </View>

                <View style={styles.photoActionsRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Choose garment photo from gallery"
                    onPress={() => handleImportPhoto('gallery')}
                    disabled={isImporting || isSaving}
                    style={({ pressed }) => [
                      styles.photoBtn,
                      styles.photoBtnPrimary,
                      (isImporting || isSaving) && styles.btnDisabled,
                      pressed && styles.primaryPressed,
                    ]}
                  >
                    <Text style={styles.photoBtnPrimaryText}>
                      {previewCandidates.length > 0
                        ? 'Replace from Gallery'
                        : 'Choose from Gallery'}
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Take garment photo with camera"
                    onPress={() => handleImportPhoto('camera')}
                    disabled={isImporting || isSaving}
                    style={({ pressed }) => [
                      styles.photoBtn,
                      styles.photoBtnSecondary,
                      (isImporting || isSaving) && styles.btnDisabled,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.photoBtnSecondaryText}>Take Photo</Text>
                  </Pressable>
                </View>

                {isImporting ? (
                  <View style={styles.busyBanner}>
                    <ActivityIndicator size="small" color={COLORS.burgundy} />
                    <Text style={styles.busyText}>
                      Normalizing and saving garment photo…
                    </Text>
                  </View>
                ) : null}

                {importError ? (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorBannerText}>{importError}</Text>
                  </View>
                ) : null}

                {importWarning ? (
                  <View style={styles.warningBanner}>
                    <Text style={styles.warningBannerText}>{importWarning}</Text>
                  </View>
                ) : null}

                {validationErrors.photo ? (
                  <Text style={styles.fieldError}>{validationErrors.photo}</Text>
                ) : null}
              </View>

              {/* 2. Category (Required) */}
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionLabel}>CATEGORY</Text>
                  <Text style={styles.requiredTag}>REQUIRED</Text>
                </View>

                <View style={styles.chipWrap}>
                  {WARDROBE_CATEGORIES.map((cat) => {
                    const active = formState.category === cat.id;
                    return (
                      <Pressable
                        key={cat.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => updateField('category', cat.id)}
                        style={({ pressed }) => [
                          styles.choiceChip,
                          active && styles.choiceChipActive,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.choiceChipText,
                            active && styles.choiceChipTextActive,
                          ]}
                        >
                          {cat.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {validationErrors.category ? (
                  <Text style={styles.fieldError}>
                    {validationErrors.category}
                  </Text>
                ) : null}
              </View>

              {/* 3. Garment Type (Required, suggested + custom) */}
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionLabel}>GARMENT TYPE</Text>
                  <Text style={styles.requiredTag}>REQUIRED</Text>
                </View>

                <TextInput
                  value={formState.garmentType}
                  onChangeText={(val) => updateField('garmentType', val)}
                  placeholder="e.g. Tailored Blazer, Silk Blouse, Loafers"
                  placeholderTextColor={COLORS.espressoMuted}
                  maxLength={80}
                  accessibilityLabel="Garment type"
                  style={styles.textInput}
                />

                {suggestedGarmentTypes.length > 0 ? (
                  <View style={styles.suggestionsBlock}>
                    <Text style={styles.helperText}>SUGGESTED TYPES</Text>
                    <View style={styles.chipWrap}>
                      {suggestedGarmentTypes.map((typeName) => {
                        const active =
                          formState.garmentType.trim().toLowerCase() ===
                          typeName.toLowerCase();
                        return (
                          <Pressable
                            key={typeName}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => updateField('garmentType', typeName)}
                            style={({ pressed }) => [
                              styles.suggestionChip,
                              active && styles.suggestionChipActive,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Text
                              style={[
                                styles.suggestionChipText,
                                active && styles.suggestionChipTextActive,
                              ]}
                            >
                              {typeName}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ) : null}

                {validationErrors.garmentType ? (
                  <Text style={styles.fieldError}>
                    {validationErrors.garmentType}
                  </Text>
                ) : null}
              </View>

              {/* 3b. Top Construction Details (Tops only, Optional) */}
              {formState.category === 'tops' ? (
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionLabel}>SLEEVE STYLE</Text>
                    <Text style={styles.optionalTag}>OPTIONAL</Text>
                  </View>
                  <View style={styles.chipWrap}>
                    {WARDROBE_SLEEVE_LENGTHS.map((option) => {
                      const active = formState.sleeveLength === option.id;
                      return (
                        <Pressable
                          key={option.id}
                          accessibilityRole="button"
                          accessibilityLabel={`Sleeve style ${option.label}`}
                          accessibilityState={{ selected: active }}
                          onPress={() =>
                            updateField(
                              'sleeveLength',
                              active ? null : option.id
                            )
                          }
                          style={({ pressed }) => [
                            styles.suggestionChip,
                            active && styles.suggestionChipActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.suggestionChipText,
                              active && styles.suggestionChipTextActive,
                            ]}
                          >
                            {option.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View
                    style={[styles.sectionHeader, styles.subSectionHeader]}
                  >
                    <Text style={styles.sectionLabel}>TOP LENGTH</Text>
                    <Text style={styles.optionalTag}>OPTIONAL</Text>
                  </View>
                  <View style={styles.chipWrap}>
                    {WARDROBE_TOP_LENGTHS.map((option) => {
                      const active = formState.garmentLength === option.id;
                      return (
                        <Pressable
                          key={option.id}
                          accessibilityRole="button"
                          accessibilityLabel={`Top length ${option.label}`}
                          accessibilityState={{ selected: active }}
                          onPress={() =>
                            updateField(
                              'garmentLength',
                              active ? null : option.id
                            )
                          }
                          style={({ pressed }) => [
                            styles.suggestionChip,
                            active && styles.suggestionChipActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.suggestionChipText,
                              active && styles.suggestionChipTextActive,
                            ]}
                          >
                            {option.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* 4. Main Color (Required) */}
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionLabel}>MAIN COLOR</Text>
                  <Text style={styles.requiredTag}>REQUIRED</Text>
                </View>

                <View style={styles.colorSummaryCard}>
                  <View
                    style={[
                      styles.colorSummarySwatch,
                      { backgroundColor: mainColorInfo.hex },
                    ]}
                  />
                  <View style={styles.colorSummaryCopy}>
                    <Text style={styles.colorSummaryName}>
                      {mainColorInfo.name}
                    </Text>
                    <Text style={styles.colorSummaryMeta}>
                      {mainColorInfo.hex} · {mainColorInfo.temperature}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      showColorPicker
                        ? 'Hide custom color picker'
                        : 'Open custom color picker'
                    }
                    onPress={() => setShowColorPicker((prev) => !prev)}
                    style={({ pressed }) => [
                      styles.pickerToggleBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.pickerToggleText}>
                      {showColorPicker ? 'Hide Picker' : 'Custom HEX'}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.quickSwatchRow}>
                  {EDITORIAL_QUICK_COLORS.map((swatch) => {
                    const active = mainColorInfo.hex === swatch.hex;
                    return (
                      <Pressable
                        key={swatch.hex}
                        accessibilityRole="button"
                        accessibilityLabel={`Select ${swatch.name}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => updateField('mainColorHex', swatch.hex)}
                        style={[
                          styles.quickSwatchBtn,
                          active && styles.quickSwatchBtnActive,
                        ]}
                      >
                        <View
                          style={[
                            styles.quickSwatchDot,
                            { backgroundColor: swatch.hex },
                          ]}
                        />
                      </Pressable>
                    );
                  })}
                </View>

                {showColorPicker ? (
                  <View style={styles.pickerWrap}>
                    <RectangularColorPicker
                      valueHex={mainColorInfo.hex}
                      onChangeHex={(hex) => updateField('mainColorHex', hex)}
                      onGestureStart={() => setScrollEnabled(false)}
                      onGestureEnd={() => setScrollEnabled(true)}
                    />
                  </View>
                ) : null}

                {validationErrors.mainColor ? (
                  <Text style={styles.fieldError}>
                    {validationErrors.mainColor}
                  </Text>
                ) : null}
              </View>

              {/* 5. Collapsible Optional Details */}
              <View style={styles.optionalCard}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showOptional }}
                  onPress={() => setShowOptional((prev) => !prev)}
                  style={({ pressed }) => [
                    styles.optionalToggleRow,
                    pressed && styles.pressed,
                  ]}
                >
                  <View>
                    <Text style={styles.sectionLabel}>OPTIONAL DETAILS</Text>
                    <Text style={styles.optionalSub}>
                      Fit, style vibe, title, brand, additional colors, seasons,
                      tags, notes
                    </Text>
                  </View>
                  <Text style={styles.optionalChevron}>
                    {showOptional ? '−' : '+'}
                  </Text>
                </Pressable>

                {showOptional ? (
                  <View style={styles.optionalBody}>
                    {/* Favorite Toggle */}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: formState.isFavorite }}
                      onPress={() =>
                        updateField('isFavorite', !formState.isFavorite)
                      }
                      style={({ pressed }) => [
                        styles.favoriteToggleRow,
                        formState.isFavorite && styles.favoriteToggleRowActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.favoriteToggleText,
                          formState.isFavorite &&
                            styles.favoriteToggleTextActive,
                        ]}
                      >
                        {formState.isFavorite
                          ? '♥ Marked as Favorite'
                          : '♡ Mark as Favorite'}
                      </Text>
                    </Pressable>

                    {/* Optional Fit (1-tap single select) */}
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Fit (Optional)</Text>
                      <View style={styles.chipWrap}>
                        {WARDROBE_FITS.map((option) => {
                          const active = formState.fit === option.id;
                          return (
                            <Pressable
                              key={option.id}
                              accessibilityRole="button"
                              accessibilityLabel={`Fit ${option.label}`}
                              accessibilityState={{ selected: active }}
                              onPress={() =>
                                updateField('fit', active ? null : option.id)
                              }
                              style={({ pressed }) => [
                                styles.suggestionChip,
                                active && styles.suggestionChipActive,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.suggestionChipText,
                                  active && styles.suggestionChipTextActive,
                                ]}
                              >
                                {option.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    {/* Optional Style Vibe (1-tap multi select, up to 3) */}
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>
                        Style Vibe (Optional ·{' '}
                        {Array.isArray(formState.styleTags)
                          ? formState.styleTags.length
                          : 0}
                        /{MAX_WARDROBE_STYLE_TAGS})
                      </Text>
                      <View style={styles.chipWrap}>
                        {WARDROBE_STYLE_TAGS.map((option) => {
                          const active =
                            Array.isArray(formState.styleTags) &&
                            formState.styleTags.includes(option.id);
                          return (
                            <Pressable
                              key={option.id}
                              accessibilityRole="button"
                              accessibilityLabel={`Style vibe ${option.label}`}
                              accessibilityState={{ selected: active }}
                              onPress={() => handleToggleStyleTag(option.id)}
                              style={({ pressed }) => [
                                styles.suggestionChip,
                                active && styles.suggestionChipActive,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.suggestionChipText,
                                  active && styles.suggestionChipTextActive,
                                ]}
                              >
                                {option.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    {/* Custom Title */}
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Custom Title</Text>
                      <TextInput
                        value={formState.title}
                        onChangeText={(val) => updateField('title', val)}
                        placeholder="Optional (defaults to Color + Garment Type)"
                        placeholderTextColor={COLORS.espressoMuted}
                        maxLength={100}
                        style={styles.textInput}
                      />
                    </View>

                    {/* Brand */}
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Brand</Text>
                      <TextInput
                        value={formState.brand}
                        onChangeText={(val) => updateField('brand', val)}
                        placeholder="e.g. Toteme, Max Mara, Celine"
                        placeholderTextColor={COLORS.espressoMuted}
                        maxLength={80}
                        style={styles.textInput}
                      />
                    </View>

                    {/* Subcategory */}
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Subcategory</Text>
                      <TextInput
                        value={formState.subcategory}
                        onChangeText={(val) => updateField('subcategory', val)}
                        placeholder="e.g. Tailoring, Knitwear, Evening"
                        placeholderTextColor={COLORS.espressoMuted}
                        maxLength={60}
                        style={styles.textInput}
                      />
                    </View>

                    {/* Additional Colors (Max 3, persisted as secondaryColors) */}
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>
                        Additional Colors ({formState.secondaryColors.length}/
                        {MAX_SECONDARY_COLORS})
                      </Text>

                      {formState.secondaryColors.length > 0 ? (
                        <View style={styles.chipWrap}>
                          {formState.secondaryColors.map((col) => (
                            <Pressable
                              key={col.hex}
                              accessibilityRole="button"
                              accessibilityLabel={`Remove additional color ${col.name}`}
                              onPress={() =>
                                handleRemoveSecondaryColor(col.hex)
                              }
                              style={styles.secondaryColorChip}
                            >
                              <View
                                style={[
                                  styles.secondaryColorDot,
                                  { backgroundColor: col.hex },
                                ]}
                              />
                              <Text style={styles.secondaryColorText}>
                                {col.name} ×
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : null}

                      {formState.secondaryColors.length <
                      MAX_SECONDARY_COLORS ? (
                        <View style={styles.secondaryAddBlock}>
                          <View style={styles.quickSwatchRow}>
                            {EDITORIAL_QUICK_COLORS.slice(0, 8).map(
                              (swatch) => (
                                <Pressable
                                  key={`sec-${swatch.hex}`}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Add ${swatch.name} as additional color`}
                                  onPress={() =>
                                    handleAddSecondaryColor(swatch.hex)
                                  }
                                  style={styles.quickSwatchBtn}
                                >
                                  <View
                                    style={[
                                      styles.quickSwatchDot,
                                      { backgroundColor: swatch.hex },
                                    ]}
                                  />
                                </Pressable>
                              )
                            )}
                          </View>

                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{
                              expanded: showSecondaryColorPicker,
                            }}
                            accessibilityLabel={
                              showSecondaryColorPicker
                                ? 'Hide Additional Color Picker'
                                : 'Open Additional Color Picker'
                            }
                            onPress={() =>
                              setShowSecondaryColorPicker((prev) => !prev)
                            }
                            style={({ pressed }) => [
                              styles.secondaryPickerToggle,
                              pressed && styles.pressed,
                            ]}
                          >
                            <View style={styles.secondaryPickerToggleLeft}>
                              <View
                                style={[
                                  styles.secondaryColorDot,
                                  { backgroundColor: secondaryPickerInfo.hex },
                                ]}
                              />
                              <Text style={styles.secondaryPickerToggleText}>
                                {showSecondaryColorPicker
                                  ? 'Hide Color Picker'
                                  : 'Pick Custom Color'}
                              </Text>
                            </View>
                            <Text style={styles.secondaryPickerToggleHex}>
                              {secondaryPickerInfo.hex}
                            </Text>
                          </Pressable>

                          {showSecondaryColorPicker ? (
                            <View style={styles.secondaryPickerBox}>
                              <RectangularColorPicker
                                valueHex={secondaryPickerInfo.hex}
                                onChangeHex={(hex) => {
                                  setSecondaryPickerHex(hex);
                                  setSecondaryHexError('');
                                }}
                                onGestureStart={() => setScrollEnabled(false)}
                                onGestureEnd={() => setScrollEnabled(true)}
                              />

                              <View style={styles.secondaryPickerFooter}>
                                <View style={styles.secondaryPickerPreview}>
                                  <View
                                    style={[
                                      styles.secondaryPickerSwatch,
                                      {
                                        backgroundColor:
                                          secondaryPickerInfo.hex,
                                      },
                                    ]}
                                  />
                                  <View>
                                    <Text style={styles.secondaryPickerName}>
                                      {secondaryPickerInfo.name}
                                    </Text>
                                    <Text style={styles.secondaryPickerHex}>
                                      {secondaryPickerInfo.hex}
                                    </Text>
                                  </View>
                                </View>

                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityState={{
                                    disabled: secondaryPickerInfo.isDuplicate,
                                  }}
                                  accessibilityLabel={
                                    secondaryPickerInfo.isDuplicate
                                      ? 'Color already selected'
                                      : `Add ${secondaryPickerInfo.hex} to additional colors`
                                  }
                                  disabled={secondaryPickerInfo.isDuplicate}
                                  onPress={() =>
                                    handleAddSecondaryColor(
                                      secondaryPickerInfo.hex
                                    )
                                  }
                                  style={({ pressed }) => [
                                    styles.secondaryPickerAddBtn,
                                    secondaryPickerInfo.isDuplicate &&
                                      styles.btnDisabled,
                                    pressed &&
                                      !secondaryPickerInfo.isDuplicate &&
                                      styles.primaryPressed,
                                  ]}
                                >
                                  <Text
                                    style={styles.secondaryPickerAddBtnText}
                                  >
                                    {secondaryPickerInfo.isDuplicateMain
                                      ? 'Main Color'
                                      : secondaryPickerInfo.isDuplicate
                                        ? 'Added'
                                        : 'Add Color'}
                                  </Text>
                                </Pressable>
                              </View>
                            </View>
                          ) : null}

                          <View style={styles.hexAddRow}>
                            <TextInput
                              value={secondaryHexDraft}
                              onChangeText={(val) => {
                                setSecondaryHexDraft(val);
                                setSecondaryHexError('');
                              }}
                              placeholder="#D5C5B2"
                              placeholderTextColor={COLORS.espressoMuted}
                              autoCapitalize="characters"
                              maxLength={7}
                              style={[styles.textInput, styles.hexInput]}
                            />
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Add custom additional color HEX"
                              onPress={() =>
                                handleAddSecondaryColor(secondaryHexDraft)
                              }
                              style={({ pressed }) => [
                                styles.hexAddBtn,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text style={styles.hexAddBtnText}>Add</Text>
                            </Pressable>
                          </View>
                        </View>
                      ) : null}

                      {secondaryHexError ? (
                        <Text style={styles.fieldError}>
                          {secondaryHexError}
                        </Text>
                      ) : null}
                    </View>

                    {/* Seasons */}
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Seasons</Text>
                      <View style={styles.chipWrap}>
                        {WARDROBE_SEASONS.map((season) => {
                          const active = formState.seasons.includes(season.id);
                          return (
                            <Pressable
                              key={season.id}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              onPress={() => handleToggleSeason(season.id)}
                              style={({ pressed }) => [
                                styles.choiceChip,
                                active && styles.choiceChipActive,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.choiceChipText,
                                  active && styles.choiceChipTextActive,
                                ]}
                              >
                                {season.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    {/* Tags */}
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>
                        Tags (comma separated)
                      </Text>
                      <TextInput
                        value={formState.tagsText}
                        onChangeText={(val) => updateField('tagsText', val)}
                        placeholder="e.g. capsule, office, wool, travel"
                        placeholderTextColor={COLORS.espressoMuted}
                        style={styles.textInput}
                      />
                    </View>

                    {/* Notes */}
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Notes</Text>
                      <TextInput
                        value={formState.notes}
                        onChangeText={(val) => updateField('notes', val)}
                        placeholder="Fit, fabric care, or styling reminders"
                        placeholderTextColor={COLORS.espressoMuted}
                        multiline
                        numberOfLines={3}
                        maxLength={500}
                        textAlignVertical="top"
                        style={[styles.textInput, styles.notesInput]}
                      />
                    </View>
                  </View>
                ) : null}
              </View>
            </View>
          </ScrollView>

          {/* Sticky Bottom Action Bar */}
          <View style={[styles.footerBar, { paddingBottom: bottomPad }]}>
            <View style={styles.footerInner}>
              {submitError ? (
                <Text style={styles.submitErrorText}>{submitError}</Text>
              ) : null}

              <View style={styles.footerButtons}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancel"
                  onPress={handleCancel}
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
                    isEditMode ? 'Save Changes' : 'Save to Wardrobe'
                  }
                  onPress={handleSave}
                  disabled={isSaving || isImporting}
                  style={({ pressed }) => [
                    styles.footerSaveBtn,
                    (isSaving || isImporting) && styles.btnDisabled,
                    pressed && styles.primaryPressed,
                  ]}
                >
                  <Text style={styles.footerSaveText}>
                    {isSaving
                      ? 'Saving…'
                      : isEditMode
                        ? 'Save Changes'
                        : 'Save to Wardrobe'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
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
    width: 64,
    paddingVertical: 6,
  },
  headerSpacer: {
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
    gap: 22,
  },
  section: {
    gap: 10,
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
  optionalTag: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.4,
    color: COLORS.espressoMuted,
  },
  subSectionHeader: {
    marginTop: 8,
  },
  photoCard: {
    width: '100%',
    aspectRatio: 3 / 4,
    maxHeight: 340,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.imageBg,
  },
  photoPreview: {
    width: '100%',
    height: '100%',
  },
  photoEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 26,
    gap: 8,
  },
  photoEmptyEyebrow: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 2.0,
    color: COLORS.burgundy,
  },
  photoEmptyHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 19,
    lineHeight: 25,
    color: COLORS.charcoal,
    textAlign: 'center',
  },
  photoEmptyBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espresso,
    textAlign: 'center',
  },
  photoActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  photoBtn: {
    flex: 1,
    height: 44,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  photoBtnPrimary: {
    backgroundColor: COLORS.burgundy,
  },
  photoBtnPrimaryText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ivory,
    letterSpacing: 0.3,
  },
  photoBtnSecondary: {
    borderWidth: 1,
    borderColor: COLORS.espresso,
    backgroundColor: COLORS.ivory,
  },
  photoBtnSecondaryText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.3,
  },
  busyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 6,
    backgroundColor: COLORS.cardSurface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  busyText: {
    fontSize: 12.5,
    color: COLORS.espresso,
  },
  errorBanner: {
    padding: 11,
    borderRadius: 6,
    backgroundColor: COLORS.errorTint,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.error,
  },
  errorBannerText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.error,
  },
  warningBanner: {
    padding: 11,
    borderRadius: 6,
    backgroundColor: COLORS.warningTint,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.warning,
  },
  warningBannerText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.warning,
  },
  fieldError: {
    fontSize: 12,
    color: COLORS.error,
    marginTop: 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choiceChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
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
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  choiceChipTextActive: {
    color: COLORS.ivory,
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
  suggestionsBlock: {
    gap: 8,
    marginTop: 2,
  },
  helperText: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.6,
    color: COLORS.espressoMuted,
  },
  suggestionChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  suggestionChipActive: {
    backgroundColor: COLORS.burgundyTint,
    borderColor: COLORS.burgundy,
  },
  suggestionChipText: {
    fontSize: 12,
    color: COLORS.espresso,
  },
  suggestionChipTextActive: {
    color: COLORS.burgundy,
    fontWeight: '600',
  },
  colorSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  colorSummarySwatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  colorSummaryCopy: {
    flex: 1,
  },
  colorSummaryName: {
    fontFamily: SERIF_FONT,
    fontSize: 16,
    color: COLORS.charcoal,
  },
  colorSummaryMeta: {
    fontSize: 12,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  pickerToggleBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.espresso,
    backgroundColor: COLORS.ivory,
  },
  pickerToggleText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  quickSwatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickSwatchBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  quickSwatchBtnActive: {
    borderColor: COLORS.burgundy,
  },
  quickSwatchDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  pickerWrap: {
    marginTop: 4,
  },
  optionalCard: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    overflow: 'hidden',
  },
  optionalToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    gap: 12,
  },
  optionalSub: {
    fontSize: 12,
    color: COLORS.espressoMuted,
    marginTop: 3,
  },
  optionalChevron: {
    fontSize: 22,
    lineHeight: 24,
    color: COLORS.espresso,
    fontWeight: '400',
  },
  optionalBody: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
    padding: 14,
    gap: 14,
    backgroundColor: COLORS.ivory,
  },
  favoriteToggleRow: {
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
  },
  favoriteToggleRowActive: {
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
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  secondaryColorChip: {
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
  secondaryColorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  secondaryColorText: {
    fontSize: 12,
    color: COLORS.charcoal,
  },
  secondaryAddBlock: {
    gap: 10,
    marginTop: 4,
  },
  secondaryPickerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.espresso,
    backgroundColor: COLORS.ivory,
  },
  secondaryPickerToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  secondaryPickerToggleText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  secondaryPickerToggleHex: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.6,
    color: COLORS.espressoMuted,
  },
  secondaryPickerBox: {
    padding: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    gap: 10,
  },
  secondaryPickerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  secondaryPickerPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  secondaryPickerSwatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.swatchBorder,
  },
  secondaryPickerName: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  secondaryPickerHex: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: COLORS.espressoMuted,
  },
  secondaryPickerAddBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryPickerAddBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ivory,
  },
  hexAddRow: {
    flexDirection: 'row',
    gap: 8,
  },
  hexInput: {
    flex: 1,
  },
  hexAddBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.espresso,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.ivory,
  },
  hexAddBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  notesInput: {
    height: 86,
    paddingTop: 10,
    paddingBottom: 10,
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
