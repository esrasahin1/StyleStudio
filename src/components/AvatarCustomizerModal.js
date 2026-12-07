import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import {
  applyResetTransition,
  applyUndoTransition,
  cloneConfig,
  commitDiscreteConfigTransition,
  commitSliderDragEndTransition,
} from '../utils/avatarUndoHistory';
import {
  applyFaceShapePreset,
  FACE_SHAPE_IDS,
  FACE_SHAPE_PRESETS,
  getActiveFaceShapeId,
  resolveHumanForgeConfig,
} from '../utils/humanForgeConfigBridge';
import { useSharedHumanForgePackage } from '../utils/humanForgePackageStore';
import AvatarCanvasView from './AvatarCanvasView';
import EditorialSlider from './EditorialSlider';
import HumanForgeAvatarView from './HumanForgeAvatarView';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.62)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.11)',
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

function FaceShapePresetStrip({ config, onSelectPreset }) {
  const activeId = getActiveFaceShapeId(config);
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>FACE SHAPE</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.facePresetRow}
      >
        {FACE_SHAPE_PRESETS.map((preset) => {
          const active = preset.id === activeId;
          return (
            <Pressable
              key={preset.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Face shape ${preset.label}`}
              onPress={() =>
                onSelectPreset((latestCfg) =>
                  applyFaceShapePreset(latestCfg, preset.targetId)
                )
              }
              style={({ pressed }) => [
                styles.facePresetCard,
                active && styles.facePresetCardActive,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.facePresetTitle,
                  active && styles.facePresetTitleActive,
                ]}
              >
                {preset.label}
              </Text>
              <Text
                style={[
                  styles.facePresetSub,
                  active && styles.facePresetSubActive,
                ]}
              >
                {preset.subtitle}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function HumanForgeControlView({
  ctl,
  config,
  onDiscreteChange,
  onSliderLiveChange,
  onSliderDragStart,
  onSliderDragEnd,
}) {
  if (ctl.kind === 'slider') {
    return (
      <EditorialSlider
        label={ctl.label}
        value={ctl.value(config)}
        min={ctl.min}
        max={ctl.max}
        step={ctl.step || 0.02}
        onLiveChange={(v) =>
          onSliderLiveChange((latestCfg) => ctl.apply(latestCfg, v))
        }
        onStepCommit={(v) =>
          onDiscreteChange((latestCfg) => ctl.apply(latestCfg, v))
        }
        onDragStart={onSliderDragStart}
        onDragEnd={onSliderDragEnd}
      />
    );
  }

  if (ctl.kind === 'color') {
    const activeColor = String(ctl.value(config) || '').toLowerCase();
    return (
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>{ctl.label.toUpperCase()}</Text>
        <View style={styles.colorRow}>
          {ctl.colors.map((hex) => {
            const active = hex.toLowerCase() === activeColor;
            return (
              <Pressable
                key={hex}
                accessibilityRole="button"
                accessibilityLabel={`${ctl.label} ${hex}`}
                accessibilityState={{ selected: active }}
                onPress={() =>
                  onDiscreteChange((latestCfg) => ctl.apply(latestCfg, hex))
                }
                style={({ pressed }) => [
                  styles.colorSwatch,
                  { backgroundColor: hex },
                  active && styles.colorSwatchActive,
                  pressed && styles.pressed,
                ]}
              />
            );
          })}
        </View>
      </View>
    );
  }

  const currentVal = ctl.value(config);

  if (ctl.display === 'swatch') {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>{ctl.label.toUpperCase()}</Text>
        <View style={styles.chipWrap}>
          {ctl.options.map((opt) => {
            const active = opt.id === currentVal;
            return (
              <Pressable
                key={String(opt.id ?? 'none')}
                accessibilityRole="button"
                accessibilityLabel={`${ctl.label} ${opt.label}`}
                accessibilityState={{ selected: active }}
                onPress={() =>
                  onDiscreteChange((latestCfg) => ctl.apply(latestCfg, opt.id))
                }
                style={({ pressed }) => [
                  styles.swatchChip,
                  active && styles.swatchChipActive,
                  pressed && styles.pressed,
                ]}
              >
                {opt.swatch ? (
                  <View
                    style={[styles.swatchDot, { backgroundColor: opt.swatch }]}
                  />
                ) : null}
                <Text
                  style={[
                    styles.swatchLabel,
                    active && styles.swatchLabelActive,
                  ]}
                  numberOfLines={1}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>{ctl.label.toUpperCase()}</Text>
      <View style={styles.tileWrap}>
        {ctl.options.map((opt) => {
          const active = opt.id === currentVal;
          return (
            <Pressable
              key={String(opt.id ?? 'none')}
              accessibilityRole="button"
              accessibilityLabel={`${ctl.label} ${opt.label}`}
              accessibilityState={{ selected: active }}
              onPress={() =>
                onDiscreteChange((latestCfg) => ctl.apply(latestCfg, opt.id))
              }
              style={({ pressed }) => [
                styles.choiceTile,
                active && styles.choiceTileActive,
                pressed && styles.pressed,
              ]}
            >
              {opt.preview ? (
                <Image
                  source={{ uri: opt.preview }}
                  style={styles.tilePreview}
                  resizeMode="contain"
                />
              ) : null}
              <Text
                style={[
                  styles.choiceTileText,
                  active && styles.choiceTileTextActive,
                ]}
                numberOfLines={2}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function AvatarCustomizerModal({
  visible,
  avatarProfile = null,
  outfitSlots = null,
  onClose,
  onSaveAvatarProfile,
}) {
  const { height: screenHeight } = useWindowDimensions();
  const isCompactScreen = screenHeight < 740;
  const stageHeight = isCompactScreen ? 250 : 304;

  // Legacy 2D preset draft (always preserved & saved for backward compatibility)
  const [draft, setDraft] = useState(() =>
    createInitialAvatarDraft(avatarProfile)
  );
  const [editorMode, setEditorMode] = useState('3d');
  const [fallbackTo2D, setFallbackTo2D] = useState(false);
  const [fallbackReason, setFallbackReason] = useState('');

  // Shared in-memory HumanForge package (loads once, reused across modals)
  const {
    editor,
    ready: hfReady,
    progress: hfProgress,
    error: hfError,
    retry: retryHfLoad,
  } = useSharedHumanForgePackage(visible && editorMode === '3d' && !fallbackTo2D);

  // HumanForge 3D config + synchronous Undo/Reset refs
  const [hfConfig, setHfConfig] = useState(null);
  const [undoStack, setUndoStack] = useState([]);
  const [activeTab, setActiveTab] = useState(0);
  const [framing, setFraming] = useState('body');
  const [isSliding, setIsSliding] = useState(false);

  const hfConfigRef = useRef(null);
  const undoStackRef = useRef([]);
  const dragStartConfigRef = useRef(null);
  const avatarViewRef = useRef(null);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const show3DEditor = editorMode === '3d' && !fallbackTo2D;

  // Reset modal draft state whenever opened
  useEffect(() => {
    if (!visible) {
      return;
    }
    setDraft(createInitialAvatarDraft(avatarProfile));
    setIsSaving(false);
    setSaveError('');
    setActiveTab(0);
    setFraming('body');
    setIsSliding(false);
    undoStackRef.current = [];
    setUndoStack([]);
    dragStartConfigRef.current = null;
  }, [visible, avatarProfile]);

  // Initialize HumanForge config when editor becomes ready while modal is open
  useEffect(() => {
    if (!visible || !editor) {
      return;
    }
    const resolved = editor.normalize(
      resolveHumanForgeConfig(avatarProfile, editor.initial)
    );
    const cloned = cloneConfig(resolved);
    hfConfigRef.current = cloned;
    setHfConfig(cloned);
    undoStackRef.current = [];
    setUndoStack([]);
  }, [visible, editor, avatarProfile]);

  // Automatically fall back to 2D customizer if CDN / offline load fails
  useEffect(() => {
    if (visible && show3DEditor && hfError) {
      setFallbackTo2D(true);
      setFallbackReason(hfError);
    }
  }, [visible, show3DEditor, hfError]);

  const handle3DFallback = useCallback((reason) => {
    setFallbackTo2D(true);
    setFallbackReason(reason || '3D avatar unavailable offline.');
  }, []);

  const handleRetry3D = useCallback(() => {
    setFallbackTo2D(false);
    setFallbackReason('');
    setEditorMode('3d');
    retryHfLoad();
  }, [retryHfLoad]);

  const getHistoryState = useCallback(
    () => ({
      config: hfConfigRef.current,
      undoStack: undoStackRef.current,
    }),
    []
  );

  const commitHistoryState = useCallback((nextState) => {
    hfConfigRef.current = nextState.config;
    undoStackRef.current = nextState.undoStack;
    setHfConfig(nextState.config);
    setUndoStack(nextState.undoStack);
  }, []);

  const handleHfDiscreteChange = useCallback(
    (nextOrUpdater) => {
      if (!editor) return;
      const baseCfg = hfConfigRef.current || editor.initial;
      const rawNext =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(baseCfg)
          : nextOrUpdater;
      if (!rawNext) return;
      const normalized = cloneConfig(editor.normalize(rawNext));
      const { changed, state } = commitDiscreteConfigTransition(
        getHistoryState(),
        normalized
      );
      if (changed) {
        commitHistoryState(state);
      }
    },
    [editor, getHistoryState, commitHistoryState]
  );

  const handleHfSliderDragStart = useCallback(() => {
    setIsSliding(true);
    dragStartConfigRef.current = cloneConfig(hfConfigRef.current);
  }, []);

  const handleHfSliderLiveChange = useCallback(
    (nextOrUpdater) => {
      if (!editor) return;
      const baseCfg = hfConfigRef.current || editor.initial;
      const rawNext =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(baseCfg)
          : nextOrUpdater;
      if (!rawNext) return;
      const normalized = cloneConfig(editor.normalize(rawNext));
      hfConfigRef.current = normalized;
      // Imperatively push straight to HumanForgeAvatarView WebGL queue without
      // triggering a full-modal React re-render on every slider tick.
      if (avatarViewRef.current) {
        avatarViewRef.current.applyConfig(normalized);
      } else {
        setHfConfig(normalized);
      }
    },
    [editor]
  );

  const handleHfSliderDragEnd = useCallback(() => {
    setIsSliding(false);
    const startCfg = dragStartConfigRef.current;
    dragStartConfigRef.current = null;
    const { changed, state } = commitSliderDragEndTransition(
      getHistoryState(),
      startCfg
    );
    if (changed) {
      commitHistoryState(state);
    } else if (hfConfigRef.current) {
      setHfConfig(hfConfigRef.current);
    }
  }, [getHistoryState, commitHistoryState]);

  const handleUndo = useCallback(() => {
    const { changed, state } = applyUndoTransition(getHistoryState());
    if (changed) {
      dragStartConfigRef.current = null;
      commitHistoryState(state);
    }
  }, [getHistoryState, commitHistoryState]);

  const handleReset = useCallback(() => {
    if (!editor) return;
    const { changed, state } = applyResetTransition(
      getHistoryState(),
      editor.initial
    );
    if (changed) {
      dragStartConfigRef.current = null;
      commitHistoryState(state);
    }
  }, [editor, getHistoryState, commitHistoryState]);

  const handleSelect2DOption = (key, value) => {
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

    const nextProfile = buildAvatarProfileToSave(
      draft,
      avatarProfile,
      hfConfigRef.current || undefined
    );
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

  const activeSection =
    editor && editor.sections.length > 0
      ? editor.sections[Math.min(activeTab, editor.sections.length - 1)]
      : null;

  const visibleControls = useMemo(() => {
    if (!activeSection) return [];
    if (activeSection.id !== 'face') {
      return activeSection.controls;
    }
    return activeSection.controls.filter(
      (ctl) => !FACE_SHAPE_IDS.includes(ctl.id)
    );
  }, [activeSection]);

  const canUndo = undoStack.length > 0;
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
              <Text style={styles.headerEyebrow}>
                {show3DEditor ? '3D HUMANFORGE AVATAR' : '2D EDITORIAL AVATAR'}
              </Text>
              <Text style={styles.headerTitle}>My Avatar</Text>
            </View>

            <View style={styles.headerRight}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  show3DEditor
                    ? 'Switch to 2D avatar editor'
                    : 'Switch to 3D avatar editor'
                }
                onPress={() => {
                  if (show3DEditor) {
                    setEditorMode('2d');
                  } else {
                    handleRetry3D();
                  }
                }}
                style={({ pressed }) => [
                  styles.modeChip,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.modeChipText}>
                  {show3DEditor ? '2D' : '3D'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>

        {show3DEditor ? (
          <View style={styles.flex}>
            {/* Single-GLView 3D Stage (mounted ONLY when modal is visible) */}
            <View style={styles.stageContainer}>
              {visible ? (
                <HumanForgeAvatarView
                  ref={avatarViewRef}
                  avatarProfile={avatarProfile}
                  humanForgeConfig={hfConfig}
                  height={stageHeight}
                  width="100%"
                  framing={framing}
                  showFramingToggle
                  onFramingChange={setFraming}
                  onFallbackTo2D={handle3DFallback}
                />
              ) : null}

              {/* Undo / Reset Action Strip */}
              <View style={styles.actionStrip}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Undo last avatar edit"
                  disabled={!canUndo}
                  onPress={handleUndo}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    !canUndo && styles.actionBtnDisabled,
                    pressed && canUndo && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.actionBtnText,
                      !canUndo && styles.actionBtnTextDisabled,
                    ]}
                  >
                    Undo{canUndo ? ` (${undoStack.length})` : ''}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reset 3D avatar to default"
                  disabled={!editor}
                  onPress={handleReset}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    !editor && styles.actionBtnDisabled,
                    pressed && editor && styles.pressed,
                  ]}
                >
                  <Text style={styles.actionBtnText}>Reset</Text>
                </Pressable>
              </View>
            </View>

            {/* Section Tabs & Controls */}
            {editor && hfConfig ? (
              <>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.tabsScroll}
                  contentContainerStyle={styles.tabsContent}
                >
                  {editor.sections.map((sec, idx) => {
                    const selected = idx === activeTab;
                    return (
                      <Pressable
                        key={sec.id}
                        accessibilityRole="tab"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          setActiveTab(idx);
                          setFraming(sec.framing || 'body');
                        }}
                        style={[styles.tabBtn, selected && styles.tabBtnActive]}
                      >
                        <Text
                          style={[
                            styles.tabText,
                            selected && styles.tabTextActive,
                          ]}
                        >
                          {sec.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <ScrollView
                  style={styles.flex}
                  contentContainerStyle={styles.controlsScrollContent}
                  scrollEnabled={!isSliding}
                  showsVerticalScrollIndicator={false}
                >
                  <View style={styles.container}>
                    {activeSection && activeSection.id === 'face' ? (
                      <FaceShapePresetStrip
                        config={hfConfig}
                        onSelectPreset={handleHfDiscreteChange}
                      />
                    ) : null}

                    {visibleControls.map((ctl) => (
                      <HumanForgeControlView
                        key={`${activeSection.id}.${ctl.id}`}
                        ctl={ctl}
                        config={hfConfig}
                        onDiscreteChange={handleHfDiscreteChange}
                        onSliderLiveChange={handleHfSliderLiveChange}
                        onSliderDragStart={handleHfSliderDragStart}
                        onSliderDragEnd={handleHfSliderDragEnd}
                      />
                    ))}
                  </View>
                </ScrollView>
              </>
            ) : (
              <View style={styles.loadingPanel}>
                <ActivityIndicator size="small" color={COLORS.burgundy} />
                <Text style={styles.loadingPanelText}>
                  {hfReady
                    ? 'Preparing customization controls…'
                    : `Loading 3D avatar controls (${Math.round((hfProgress || 0) * 100)}%)…`}
                </Text>
              </View>
            )}
          </View>
        ) : (
          /* Preserved 2D Editorial Avatar Customizer (Offline Fallback + Manual 2D Mode) */
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.container}>
              {fallbackTo2D ? (
                <View style={styles.fallbackBanner}>
                  <Text style={styles.fallbackBannerText}>
                    3D avatar is currently unavailable ({fallbackReason || 'offline'}).
                    Continuing with 2D Editorial Avatar.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Retry 3D avatar"
                    onPress={handleRetry3D}
                    style={styles.retryBtn}
                  >
                    <Text style={styles.retryBtnText}>Retry 3D</Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={styles.previewCard}>
                <AvatarCanvasView
                  avatarProfile={draft}
                  outfitSlots={outfitSlots}
                  height={stageHeight}
                  initialRenderMode="2d"
                  allowModeToggle={false}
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
                        onPress={() => handleSelect2DOption('skinTone', option.id)}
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
                        onPress={() => handleSelect2DOption('hairStyle', option.id)}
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
                        onPress={() => handleSelect2DOption('hairColor', option.id)}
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
                          handleSelect2DOption('bodySilhouette', option.id)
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

              {/* 5. Height Preset (3 options) */}
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>HEIGHT PRESET</Text>
                <View style={styles.chipWrap}>
                  {AVATAR_HEIGHT_PRESETS.map((option) => {
                    const active = draft.heightPreset === option.id;
                    return (
                      <Pressable
                        key={option.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`Height preset ${option.label}`}
                        onPress={() =>
                          handleSelect2DOption('heightPreset', option.id)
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
            </View>
          </ScrollView>
        )}

        {/* Footer Save Bar */}
        <View style={[styles.footer, { paddingBottom: bottomPad }]}>
          {saveError ? (
            <Text style={styles.saveErrorText}>{saveError}</Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save Avatar"
            disabled={isSaving}
            onPress={handleSave}
            style={({ pressed }) => [
              styles.saveBtn,
              pressed && styles.saveBtnPressed,
              isSaving && styles.saveBtnDisabled,
            ]}
          >
            <Text style={styles.saveBtnText}>
              {isSaving ? 'Saving…' : 'Save Avatar'}
            </Text>
          </Pressable>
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
    paddingHorizontal: 18,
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
    width: 68,
    alignItems: 'flex-start',
  },
  headerRight: {
    width: 68,
    alignItems: 'flex-end',
  },
  cancelText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  headerCenter: {
    alignItems: 'center',
  },
  headerEyebrow: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.espressoMuted,
  },
  headerTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    color: COLORS.charcoal,
    marginTop: 1,
  },
  modeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  modeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.espresso,
  },
  stageContainer: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  actionStrip: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 8,
  },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  actionBtnDisabled: {
    opacity: 0.45,
  },
  actionBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  actionBtnTextDisabled: {
    color: COLORS.espressoMuted,
  },
  tabsScroll: {
    flexGrow: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.sand,
    marginTop: 8,
  },
  tabsContent: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    gap: 8,
  },
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  tabBtnActive: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  tabTextActive: {
    color: COLORS.ivory,
  },
  controlsScrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 24,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 28,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  loadingPanel: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 24,
  },
  loadingPanelText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  fallbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    marginBottom: 14,
  },
  fallbackBannerText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.espresso,
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: COLORS.burgundy,
  },
  retryBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.ivory,
  },
  previewCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    marginBottom: 18,
    alignItems: 'center',
  },
  previewCaption: {
    fontSize: 11,
    lineHeight: 16,
    color: COLORS.espressoMuted,
    textAlign: 'center',
    marginTop: 8,
  },
  section: {
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.espresso,
    marginBottom: 8,
  },
  facePresetRow: {
    gap: 8,
    paddingBottom: 2,
  },
  facePresetCard: {
    minWidth: 102,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  facePresetCardActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
  },
  facePresetTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.charcoal,
  },
  facePresetTitleActive: {
    color: COLORS.burgundy,
  },
  facePresetSub: {
    fontSize: 10.5,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  facePresetSubActive: {
    color: COLORS.burgundy,
  },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorSwatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.swatchBorder,
  },
  colorSwatchActive: {
    borderWidth: 2.5,
    borderColor: COLORS.burgundy,
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  swatchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  swatchChipActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
  },
  swatchDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  swatchLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  swatchLabelActive: {
    color: COLORS.burgundy,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  choiceChipActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundy,
  },
  choiceChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  choiceChipTextActive: {
    color: COLORS.ivory,
  },
  tileWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choiceTile: {
    width: '31%',
    minHeight: 74,
    padding: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  choiceTileActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
  },
  tilePreview: {
    width: 44,
    height: 44,
  },
  choiceTileText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.espresso,
    textAlign: 'center',
  },
  choiceTileTextActive: {
    color: COLORS.burgundy,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
    paddingHorizontal: 18,
    paddingTop: 12,
    backgroundColor: COLORS.ivory,
  },
  saveErrorText: {
    fontSize: 12,
    color: COLORS.error,
    textAlign: 'center',
    marginBottom: 8,
  },
  saveBtn: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    height: 46,
    borderRadius: 6,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: COLORS.ivory,
  },
  pressed: {
    opacity: 0.72,
  },
});
