import { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  AVATAR_BODY_SILHOUETTES,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_HEIGHT_PRESETS,
  AVATAR_SKIN_TONES,
} from '../utils/avatarProfileModel';
import {
  applyAvatarDraftChange,
  buildAvatarProfileToSave,
  createInitialAvatarDraft,
} from '../utils/avatarCustomizerHelper';
import AvatarCanvasView from './AvatarCanvasView';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.62)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  charcoal: '#252525',
  cardSurface: '#EFE8DC',
  error: '#9E2A2B',
  swatchBorder: 'rgba(37, 37, 37, 0.18)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function AvatarCustomizerModal({
  visible,
  avatarProfile = null,
  outfitSlots = null,
  onClose,
  onSaveAvatarProfile,
}) {
  const { height: screenHeight } = useWindowDimensions();
  const isCompactScreen = screenHeight < 740;
  const previewHeight = isCompactScreen ? 248 : 300;

  const [draft, setDraft] = useState(() =>
    createInitialAvatarDraft(avatarProfile)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (visible) {
      setDraft(createInitialAvatarDraft(avatarProfile));
      setIsSaving(false);
      setSaveError('');
    }
  }, [visible, avatarProfile]);

  const handleSelectOption = (key, value) => {
    setSaveError('');
    setDraft((prev) => applyAvatarDraftChange(prev, key, value));
  };

  const handleCancel = () => {
    if (isSaving) {
      return;
    }
    setSaveError('');
    setDraft(createInitialAvatarDraft(avatarProfile));
    if (onClose) {
      onClose();
    }
  };

  const handleSave = async () => {
    if (isSaving) {
      return;
    }
    setSaveError('');

    const nextProfile = buildAvatarProfileToSave(draft, avatarProfile);
    if (!nextProfile) {
      setSaveError(
        'Please select valid options for each avatar preference before saving.'
      );
      return;
    }

    setIsSaving(true);
    try {
      const result = onSaveAvatarProfile
        ? await onSaveAvatarProfile(nextProfile)
        : null;
      if (result) {
        if (onClose) {
          onClose();
        }
      } else {
        setSaveError('Could not save your avatar preferences. Please try again.');
      }
    } catch {
      setSaveError(
        'An unexpected error occurred while saving your avatar. Please try again.'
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
        {/* Top Bar */}
        <View style={[styles.topBar, { paddingTop: topPad }]}>
          <View style={styles.topBarInner}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel avatar customization"
              onPress={handleCancel}
              disabled={isSaving}
              hitSlop={10}
              style={styles.headerSide}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>

            <View style={styles.headerCenter}>
              <Text style={styles.headerEyebrow}>2D EDITORIAL AVATAR</Text>
              <Text style={styles.headerTitle}>My Avatar</Text>
            </View>

            <View style={styles.headerSide} />
          </View>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.container}>
            {/* Live Full-Body 2D Avatar Preview */}
            <View style={styles.previewCard}>
              <AvatarCanvasView
                avatarProfile={draft}
                outfitSlots={outfitSlots}
                height={previewHeight}
              />
              <Text style={styles.previewCaption}>
                Stylized 2D editorial avatar preview. Preferences are saved
                locally on your device.
              </Text>
            </View>

            {/* 1. Skin Tone (6 options) */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>SKIN TONE</Text>
              <View style={styles.swatchGrid}>
                {AVATAR_SKIN_TONES.map((option) => {
                  const active = draft.skinTone === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`Skin tone ${option.label}`}
                      onPress={() => handleSelectOption('skinTone', option.id)}
                      style={({ pressed }) => [
                        styles.swatchChip,
                        active && styles.swatchChipActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.swatchDot,
                          { backgroundColor: option.hex },
                        ]}
                      />
                      <Text
                        style={[
                          styles.swatchLabel,
                          active && styles.swatchLabelActive,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 2. Hairstyle (6 options) */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>HAIRSTYLE</Text>
              <View style={styles.chipWrap}>
                {AVATAR_HAIR_STYLES.map((option) => {
                  const active = draft.hairStyle === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`Hairstyle ${option.label}`}
                      onPress={() => handleSelectOption('hairStyle', option.id)}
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
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 3. Hair Color (6 options) */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>HAIR COLOR</Text>
              <View style={styles.swatchGrid}>
                {AVATAR_HAIR_COLORS.map((option) => {
                  const active = draft.hairColor === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`Hair color ${option.label}`}
                      onPress={() => handleSelectOption('hairColor', option.id)}
                      style={({ pressed }) => [
                        styles.swatchChip,
                        active && styles.swatchChipActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.swatchDot,
                          { backgroundColor: option.hex },
                        ]}
                      />
                      <Text
                        style={[
                          styles.swatchLabel,
                          active && styles.swatchLabelActive,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 4. Body Silhouette (5 options) */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>BODY SILHOUETTE</Text>
              <View style={styles.chipWrap}>
                {AVATAR_BODY_SILHOUETTES.map((option) => {
                  const active = draft.bodySilhouette === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`Body silhouette ${option.label}`}
                      onPress={() =>
                        handleSelectOption('bodySilhouette', option.id)
                      }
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
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 5. Height (3 options) */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>HEIGHT PROPORTION</Text>
              <View style={styles.heightRow}>
                {AVATAR_HEIGHT_PRESETS.map((option) => {
                  const active = draft.heightPreset === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`Height ${option.label}`}
                      onPress={() =>
                        handleSelectOption('heightPreset', option.id)
                      }
                      style={({ pressed }) => [
                        styles.heightOption,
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
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        </ScrollView>

        {/* Sticky Footer */}
        <View style={[styles.footerBar, { paddingBottom: bottomPad }]}>
          <View style={styles.footerInner}>
            {saveError ? (
              <Text style={styles.errorText}>{saveError}</Text>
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
                accessibilityLabel="Save Avatar"
                onPress={handleSave}
                disabled={isSaving}
                style={({ pressed }) => [
                  styles.footerSaveBtn,
                  isSaving && styles.btnDisabled,
                  pressed && styles.primaryPressed,
                ]}
              >
                <Text style={styles.footerSaveText}>
                  {isSaving ? 'Saving…' : 'Save Avatar'}
                </Text>
              </Pressable>
            </View>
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
  headerSide: {
    width: 64,
    paddingVertical: 6,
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
    paddingTop: 16,
    paddingBottom: 30,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: 20,
  },
  previewCard: {
    paddingVertical: 16,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
    gap: 10,
  },
  previewCaption: {
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.espressoMuted,
    textAlign: 'center',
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
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  swatchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 8,
    minHeight: 38,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  swatchChipActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundy,
  },
  swatchDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  swatchLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  swatchLabelActive: {
    color: COLORS.ivory,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choiceChip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    minHeight: 38,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    justifyContent: 'center',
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
  heightRow: {
    flexDirection: 'row',
    gap: 8,
  },
  heightOption: {
    flex: 1,
    minHeight: 40,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
    justifyContent: 'center',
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
  errorText: {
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
