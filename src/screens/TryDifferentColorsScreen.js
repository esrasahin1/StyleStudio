// Phase 1 Photo-Based Try Different Colors screen.
// Supports Gallery & Camera input (with future My Wardrobe interface ready),
// local tap-seeded CIELAB segmentation + manual Brush/Eraser/Undo/Reset,
// dedicated RectangularColorPicker (touch, drag, custom HEX),
// OKLAB luminance-preserving recoloring from immutable original,
// Before/After split-slider comparison, and local FileSystem + AsyncStorage persistence.

import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import BeforeAfterComparison from '../components/BeforeAfterComparison';
import InteractiveMaskCanvas from '../components/InteractiveMaskCanvas';
import RectangularColorPicker from '../components/RectangularColorPicker';
import {
  createExperimentRecord,
  normalizeStrictHex,
} from '../services/imageProcessing/contracts';
import {
  captureGarmentWithCamera,
  pickGarmentFromGallery,
  prepareWardrobeGarmentRef,
} from '../services/imageProcessing/imageInputService';
import { preprocessGarmentImage } from '../services/imageProcessing/imagePreprocessor';
import {
  cleanupTempFiles,
  fileExists,
  planUnsavedRecolorSessionCleanup,
  readFileAsDataUri,
  saveBase64ImageFile,
} from '../services/imageProcessing/localMediaStore';
import { SEGMENTATION_CONFIG } from '../services/imageProcessing/segmentation/singleRegionEngine';
import { describeHexColor } from '../utils/colorHarmonyGenerator';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandBorder: '#B8A38E',
  espresso: '#604638',
  burgundy: '#792F3D',
  burgundyTint: 'rgba(121, 47, 61, 0.08)',
  charcoal: '#252525',
  surface: '#EFE8DC',
  surfaceMuted: 'rgba(213, 197, 178, 0.24)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
  error: '#9E2A2B',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const BRUSH_SIZES = [
  { label: 'Small', value: 14 },
  { label: 'Medium', value: 26 },
  { label: 'Large', value: 42 },
];

const TOLERANCE_LEVELS = SEGMENTATION_CONFIG.tolerancePresets;

export default function TryDifferentColorsScreen({
  onBack,
  backLabel = 'Discover',
  initialWardrobeItem = null,
  savedExperiments = [],
  wardrobeItems = [],
  onSaveExperiment,
  onDeleteExperiment,
}) {
  const canvasRef = useRef(null);
  const pendingLoadRef = useRef(null);
  const exportResolverRef = useRef(null);
  const unsavedSessionAssetRef = useRef(null);
  const isMountedRef = useRef(true);
  const sessionTokenRef = useRef(0);
  const isBusyOpRef = useRef(false);
  const isSaveCommittingRef = useRef(false);
  const savedExperimentsRef = useRef(savedExperiments);
  const wardrobeItemsRef = useRef(wardrobeItems);
  const initialWardrobeItemRef = useRef(initialWardrobeItem);
  const recolorReqIdRef = useRef(0);
  const pendingRecolorRef = useRef(null);
  const recolorThrottleTimerRef = useRef(null);
  const lastRecolorDispatchRef = useRef(0);

  savedExperimentsRef.current = savedExperiments;
  wardrobeItemsRef.current = wardrobeItems;
  initialWardrobeItemRef.current = initialWardrobeItem;

  const [scrollEnabled, setScrollEnabled] = useState(true);
  const [stage, setStage] = useState('select'); // 'select' | 'recolor' | 'compare'
  const [busyMessage, setBusyMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const [activeAsset, setActiveAsset] = useState(null);
  const [originalCompareUri, setOriginalCompareUri] = useState(null);
  const [canvasReady, setCanvasReady] = useState(false);
  const [tool, setTool] = useState('tap'); // 'tap' | 'brush' | 'erase'
  const [brushSize, setBrushSize] = useState(26);
  const [tolerance, setTolerance] = useState(SEGMENTATION_CONFIG.defaultTolerance);
  const [maskCoverage, setMaskCoverage] = useState(0);
  const [canUndo, setCanUndo] = useState(false);

  const [targetHex, setTargetHex] = useState('#792F3D');
  const [hasAppliedColor, setHasAppliedColor] = useState(false);
  const [previewDataUri, setPreviewDataUri] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const cleanupUnsavedAsset = (asset) => {
    if (!asset) return;
    const plan = planUnsavedRecolorSessionCleanup(
      asset,
      savedExperimentsRef.current,
      wardrobeItemsRef.current
    );
    if (plan.urisToDelete.length > 0) {
      cleanupTempFiles(plan.urisToDelete);
    }
  };

  const settleCanvasExport = (reqId, { ok, info, error }) => {
    const pending = exportResolverRef.current;
    if (!pending) return;
    if (reqId && pending.reqId !== reqId) return;
    if (pending.timeoutId) {
      clearTimeout(pending.timeoutId);
    }
    exportResolverRef.current = null;
    if (ok) {
      pending.resolve(info);
    } else {
      pending.reject(error || new Error('Could not export image.'));
    }
  };

  // Clean up any unsaved session files, pending export timers, and throttle timers on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      sessionTokenRef.current += 1;
      if (recolorThrottleTimerRef.current) {
        clearTimeout(recolorThrottleTimerRef.current);
        recolorThrottleTimerRef.current = null;
      }
      if (exportResolverRef.current) {
        const pending = exportResolverRef.current;
        if (pending.timeoutId) {
          clearTimeout(pending.timeoutId);
        }
        exportResolverRef.current = null;
        pending.reject(new Error('Screen closed before export completed.'));
      }
      if (unsavedSessionAssetRef.current && !isSaveCommittingRef.current) {
        cleanupUnsavedAsset(unsavedSessionAssetRef.current);
        unsavedSessionAssetRef.current = null;
      }
    };
  }, []);

  // Auto-prepare and load an initial My Wardrobe garment when launched from WardrobeDetailModal
  const initialWardrobeItemId =
    initialWardrobeItem && initialWardrobeItem.id
      ? initialWardrobeItem.id
      : null;

  useEffect(() => {
    const item = initialWardrobeItemRef.current;
    if (!initialWardrobeItemId || !item) {
      return;
    }

    let cancelled = false;
    const loadInitialWardrobeGarment = async () => {
      if (isBusyOpRef.current) {
        return;
      }
      isBusyOpRef.current = true;
      const token = ++sessionTokenRef.current;

      setErrorMessage('');
      setStatusMessage('');
      setBusyMessage('Preparing wardrobe garment...');
      try {
        const res = await prepareWardrobeGarmentRef(item);
        if (cancelled || !isMountedRef.current || sessionTokenRef.current !== token) {
          if (res && res.status === 'ok' && res.asset) {
            cleanupUnsavedAsset(res.asset);
          }
          return;
        }
        if (res.status !== 'ok' || !res.asset) {
          setErrorMessage(
            res.error ||
              'Could not prepare this wardrobe photo. You can return to Wardrobe or choose another photo.'
          );
          return;
        }

        const previousUnsaved = unsavedSessionAssetRef.current;
        unsavedSessionAssetRef.current = res.asset;
        if (previousUnsaved && previousUnsaved.id !== res.asset.id) {
          cleanupUnsavedAsset(previousUnsaved);
        }

        setActiveAsset(res.asset);
        setOriginalCompareUri(null);
        setStage('select');
        setTool('tap');
        setMaskCoverage(0);
        setCanUndo(false);
        setHasAppliedColor(false);
        setPreviewDataUri(null);

        await loadAssetIntoCanvas(res.asset, {
          showMaskOverlay: true,
          sessionToken: token,
        });
        if (cancelled || !isMountedRef.current || sessionTokenRef.current !== token) {
          return;
        }
        setStatusMessage(
          'Tap the garment to select it, then refine with Brush or Eraser if needed.'
        );
      } catch (err) {
        if (!cancelled && isMountedRef.current && sessionTokenRef.current === token) {
          setErrorMessage(
            err && err.message
              ? err.message
              : 'Unable to prepare this wardrobe photo. You can return to Wardrobe or choose another photo.'
          );
        }
      } finally {
        isBusyOpRef.current = false;
        if (!cancelled && isMountedRef.current && sessionTokenRef.current === token) {
          setBusyMessage('');
        }
      }
    };

    loadInitialWardrobeGarment();

    return () => {
      cancelled = true;
    };
  }, [initialWardrobeItemId]);

  const dispatchRecolorNow = (hex, options = {}) => {
    if (!canvasRef.current) return;
    if (recolorThrottleTimerRef.current) {
      clearTimeout(recolorThrottleTimerRef.current);
      recolorThrottleTimerRef.current = null;
    }
    pendingRecolorRef.current = null;
    lastRecolorDispatchRef.current = Date.now();
    const requestId = ++recolorReqIdRef.current;
    canvasRef.current.recolor(hex, {
      ...options,
      requestId,
    });
  };

  const scheduleCoalescedRecolor = (hex, options = {}) => {
    const now = Date.now();
    const elapsed = now - lastRecolorDispatchRef.current;
    if (elapsed >= 40 && !recolorThrottleTimerRef.current) {
      dispatchRecolorNow(hex, options);
      return;
    }
    pendingRecolorRef.current = { hex, options };
    if (!recolorThrottleTimerRef.current) {
      const waitMs = Math.max(16, 40 - elapsed);
      recolorThrottleTimerRef.current = setTimeout(() => {
        recolorThrottleTimerRef.current = null;
        const latest = pendingRecolorRef.current;
        if (latest) {
          dispatchRecolorNow(latest.hex, latest.options);
        }
      }, waitMs);
    }
  };

  const loadAssetIntoCanvas = async (asset, options = {}) => {
    const workingDataUri =
      options.workingDataUri ||
      (await readFileAsDataUri(asset.workingUri, 'image/jpeg'));
    let maskDataUri = null;
    if (options.maskUri && fileExists(options.maskUri)) {
      maskDataUri = await readFileAsDataUri(options.maskUri, 'image/png');
    }

    if (
      !isMountedRef.current ||
      (typeof options.sessionToken === 'number' &&
        sessionTokenRef.current !== options.sessionToken)
    ) {
      return null;
    }

    const payload = {
      imageDataUri: workingDataUri,
      maskDataUri,
      initialTargetHex: options.initialTargetHex || null,
      showMaskOverlay: options.showMaskOverlay !== false,
      editingEnabled: options.editingEnabled !== false,
      tolerance,
      brushSize,
    };

    if (canvasReady && canvasRef.current) {
      canvasRef.current.loadImage(payload.imageDataUri, payload);
    } else {
      pendingLoadRef.current = payload;
    }
    return workingDataUri;
  };

  const handleCanvasReady = () => {
    setCanvasReady(true);
    if (pendingLoadRef.current && canvasRef.current) {
      const p = pendingLoadRef.current;
      pendingLoadRef.current = null;
      canvasRef.current.loadImage(p.imageDataUri, p);
    }
  };

  const handleImportPhoto = async (mode) => {
    if (isBusyOpRef.current || isSaving) {
      return;
    }
    isBusyOpRef.current = true;
    const token = ++sessionTokenRef.current;

    setErrorMessage('');
    setStatusMessage('');
    setBusyMessage(mode === 'camera' ? 'Opening camera...' : 'Preparing photo...');
    try {
      const res =
        mode === 'camera'
          ? await captureGarmentWithCamera()
          : await pickGarmentFromGallery();

      // If screen unmounted or a newer session superseded this import, safely clean up its new files
      if (!isMountedRef.current || sessionTokenRef.current !== token) {
        if (res && res.status === 'ok' && res.asset) {
          cleanupUnsavedAsset(res.asset);
        }
        return;
      }

      if (res.status === 'canceled') {
        return;
      }
      if (res.status !== 'ok' || !res.asset) {
        setErrorMessage(res.error || 'Could not load selected photo.');
        return;
      }

      // Safely reclaim previous unsaved session files before switching to the new photo
      const previousUnsaved = unsavedSessionAssetRef.current;
      unsavedSessionAssetRef.current = res.asset;
      if (previousUnsaved && previousUnsaved.id !== res.asset.id) {
        cleanupUnsavedAsset(previousUnsaved);
      }

      setActiveAsset(res.asset);
      setOriginalCompareUri(null);
      setStage('select');
      setTool('tap');
      setMaskCoverage(0);
      setCanUndo(false);
      setHasAppliedColor(false);
      setPreviewDataUri(null);

      await loadAssetIntoCanvas(res.asset, {
        showMaskOverlay: true,
        sessionToken: token,
      });
      if (!isMountedRef.current || sessionTokenRef.current !== token) {
        return;
      }
      setStatusMessage(
        'Tap the garment to select it, then refine with Brush or Eraser if needed.'
      );
    } catch (err) {
      if (isMountedRef.current && sessionTokenRef.current === token) {
        setErrorMessage(
          err && err.message
            ? err.message
            : 'Unable to prepare this photo. Please try another image.'
        );
      }
    } finally {
      isBusyOpRef.current = false;
      if (isMountedRef.current && sessionTokenRef.current === token) {
        setBusyMessage('');
      }
    }
  };

  const handleToolChange = (nextTool) => {
    setTool(nextTool);
    if (canvasRef.current) {
      canvasRef.current.setTool(nextTool);
    }
  };

  const handleBrushSizeChange = (size) => {
    setBrushSize(size);
    if (canvasRef.current) {
      canvasRef.current.setBrushSize(size);
    }
  };

  const handleToleranceChange = (val) => {
    setTolerance(val);
    if (canvasRef.current) {
      canvasRef.current.setTolerance(val);
    }
  };

  const handleProceedToRecolor = () => {
    if (maskCoverage <= 0.001) {
      setErrorMessage(
        'Please tap the garment or paint with the Brush to select the garment area first.'
      );
      return;
    }
    setErrorMessage('');
    setStage('recolor');
    setHasAppliedColor(true);
    dispatchRecolorNow(targetHex, {
      showOverlay: false,
      emitPreview: false,
      editingEnabled: false,
    });
  };

  const handleBackToMaskEdit = () => {
    setStage('select');
    dispatchRecolorNow(null, {
      showOverlay: true,
      emitPreview: false,
      editingEnabled: true,
    });
  };

  const handleColorChange = (nextHex) => {
    const normalized = normalizeStrictHex(nextHex);
    if (!normalized) return;
    setTargetHex(normalized);
    setHasAppliedColor(true);
    setStatusMessage('');
    if (canvasRef.current && stage !== 'select') {
      scheduleCoalescedRecolor(normalized, {
        showOverlay: false,
        emitPreview: stage === 'compare',
        editingEnabled: false,
      });
    }
  };

  const handleResetToOriginalAppearance = () => {
    setHasAppliedColor(false);
    setPreviewDataUri(null);
    dispatchRecolorNow(null, {
      showOverlay: stage === 'select',
      emitPreview: false,
    });
    setStatusMessage('Returned to original garment appearance.');
  };

  const requestCanvasExport = () =>
    new Promise((resolve, reject) => {
      if (!canvasRef.current) {
        reject(new Error('Canvas is not ready.'));
        return;
      }
      if (exportResolverRef.current) {
        settleCanvasExport(exportResolverRef.current.reqId, {
          ok: false,
          error: new Error('Previous export was superseded.'),
        });
      }
      const reqId = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const timeoutId = setTimeout(() => {
        settleCanvasExport(reqId, {
          ok: false,
          error: new Error('Export timed out. Please try again.'),
        });
      }, 10000);
      exportResolverRef.current = { reqId, resolve, reject, timeoutId };
      canvasRef.current.exportAssets(reqId);
    });

  const handleSaveCurrentExperiment = async () => {
    if (isBusyOpRef.current || isSaving) {
      return;
    }
    if (!activeAsset || !hasAppliedColor || maskCoverage <= 0.001) {
      setErrorMessage('Select a garment and apply a new color before saving.');
      return;
    }
    isBusyOpRef.current = true;
    const token = sessionTokenRef.current;
    const createdFiles = [];

    setErrorMessage('');
    setStatusMessage('');
    setIsSaving(true);
    try {
      const exported = await requestCanvasExport();
      if (!isMountedRef.current || sessionTokenRef.current !== token) {
        return;
      }

      isSaveCommittingRef.current = true;
      const expId = `recolor-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const resultUri = await saveBase64ImageFile(
        exported.resultDataUri,
        'experiments',
        `${expId}.jpg`
      );
      createdFiles.push(resultUri);

      const maskUri = await saveBase64ImageFile(
        exported.maskDataUri,
        'masks',
        `${expId}-mask.png`
      );
      createdFiles.push(maskUri);

      const colorInfo = describeHexColor(targetHex);
      const record = createExperimentRecord({
        id: expId,
        sourceAssetId: activeAsset.id,
        sourceType: activeAsset.source,
        wardrobeItemId: activeAsset.wardrobeItemId,
        originalUri: activeAsset.originalUri,
        workingUri: activeAsset.workingUri,
        maskUri,
        resultUri,
        targetHex,
        targetColorName: colorInfo.name,
        width: activeAsset.width,
        height: activeAsset.height,
      });

      if (!onSaveExperiment) {
        throw new Error('Could not save experiment locally.');
      }

      const saveResult = await onSaveExperiment(record);
      if (!saveResult || !saveResult.ok) {
        throw new Error(
          (saveResult && saveResult.error) || 'Could not save experiment locally.'
        );
      }

      // Ownership of originalUri + workingUri has transferred to savedExperiments
      if (
        unsavedSessionAssetRef.current &&
        unsavedSessionAssetRef.current.id === activeAsset.id
      ) {
        unsavedSessionAssetRef.current = null;
      }

      if (isMountedRef.current && sessionTokenRef.current === token) {
        setStatusMessage(
          `Saved "${colorInfo.name}" (${record.targetHex}) experiment locally.`
        );
      }
    } catch (err) {
      // Roll back newly created result/mask files while preserving unsavedSessionAssetRef for retry
      if (createdFiles.length > 0) {
        cleanupTempFiles(createdFiles);
      }
      // If screen unmounted while save was committing and persistence failed, reclaim unreferenced session files
      if (!isMountedRef.current && unsavedSessionAssetRef.current) {
        cleanupUnsavedAsset(unsavedSessionAssetRef.current);
        unsavedSessionAssetRef.current = null;
      }
      if (isMountedRef.current && sessionTokenRef.current === token) {
        setErrorMessage(
          err && err.message ? err.message : 'Could not save experiment locally.'
        );
      }
    } finally {
      isSaveCommittingRef.current = false;
      isBusyOpRef.current = false;
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  const handleReopenExperiment = async (exp) => {
    if (isBusyOpRef.current || isSaving) {
      return;
    }
    const hasWorking = fileExists(exp.workingUri);
    const hasOriginal = fileExists(exp.originalUri);

    if (!hasWorking && !hasOriginal) {
      setErrorMessage(
        'The local image file for this experiment is no longer available on this device.'
      );
      return;
    }

    isBusyOpRef.current = true;
    const token = ++sessionTokenRef.current;
    let tempRecoveredWorkingUri = null;

    setErrorMessage('');
    setStatusMessage('');
    setBusyMessage('Reopening saved experiment...');
    try {
      let loadUri = exp.workingUri;
      let resolvedWidth = exp.width || 750;
      let resolvedHeight = exp.height || 1000;

      // Backward compatibility: if a legacy saved experiment's cached workingUri was evicted,
      // safely reprocess its persistent originalUri into a temporary normalized JPEG and clean up afterward.
      if (!hasWorking && hasOriginal) {
        const recovered = await preprocessGarmentImage({
          uri: exp.originalUri,
          width: exp.width || undefined,
          height: exp.height || undefined,
        });
        if (!recovered || !recovered.workingUri) {
          throw new Error('Could not recover saved image for editing.');
        }
        loadUri = recovered.workingUri;
        if (recovered.workingUri !== exp.originalUri) {
          tempRecoveredWorkingUri = recovered.workingUri;
        }
        if (recovered.width > 0) resolvedWidth = recovered.width;
        if (recovered.height > 0) resolvedHeight = recovered.height;
      }

      const workingDataUri = await readFileAsDataUri(loadUri, 'image/jpeg');
      if (!isMountedRef.current || sessionTokenRef.current !== token) {
        return;
      }

      // Safely reclaim any prior unsaved import before switching to the reopened saved experiment
      if (unsavedSessionAssetRef.current && !isSaveCommittingRef.current) {
        cleanupUnsavedAsset(unsavedSessionAssetRef.current);
        unsavedSessionAssetRef.current = null;
      }

      const reopenedAsset = {
        id: exp.sourceAssetId,
        originalUri: exp.originalUri,
        workingUri: hasWorking ? exp.workingUri : exp.originalUri,
        width: resolvedWidth,
        height: resolvedHeight,
        source: exp.sourceType,
        wardrobeItemId: exp.wardrobeItemId || null,
        immutable: true,
        createdAt: exp.createdAt,
      };
      setActiveAsset(reopenedAsset);
      setOriginalCompareUri(hasWorking ? null : workingDataUri);
      setTargetHex(exp.targetHex);
      setHasAppliedColor(true);
      setStage('recolor');
      if (exp.resultUri && fileExists(exp.resultUri)) {
        setPreviewDataUri(exp.resultUri);
      } else {
        setPreviewDataUri(null);
      }

      await loadAssetIntoCanvas(reopenedAsset, {
        workingDataUri,
        maskUri: exp.maskUri,
        initialTargetHex: exp.targetHex,
        showMaskOverlay: false,
        editingEnabled: false,
        sessionToken: token,
      });
      if (!isMountedRef.current || sessionTokenRef.current !== token) {
        return;
      }
      setStatusMessage(
        `Reopened ${exp.targetColorName} (${exp.targetHex}). Change the color or edit the mask anytime.`
      );
    } catch {
      if (isMountedRef.current && sessionTokenRef.current === token) {
        setErrorMessage('Could not reopen this saved experiment.');
      }
    } finally {
      if (tempRecoveredWorkingUri) {
        cleanupTempFiles([tempRecoveredWorkingUri]);
      }
      isBusyOpRef.current = false;
      if (isMountedRef.current && sessionTokenRef.current === token) {
        setBusyMessage('');
      }
    }
  };

  const handleDeleteSaved = async (exp) => {
    if (isBusyOpRef.current || isSaving) {
      return;
    }
    if (!onDeleteExperiment) {
      return;
    }
    isBusyOpRef.current = true;
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await onDeleteExperiment(exp.id);
      if (!isMountedRef.current) {
        return;
      }
      if (!res || !res.ok) {
        setErrorMessage(
          (res && res.error) ||
            'Could not remove experiment from device storage. Please try again.'
        );
        return;
      }
      setStatusMessage('Experiment removed from this device.');
    } catch (err) {
      if (isMountedRef.current) {
        setErrorMessage(
          err && err.message
            ? err.message
            : 'Could not remove experiment from device storage. Please try again.'
        );
      }
    } finally {
      isBusyOpRef.current = false;
    }
  };

  const aspectRatio =
    activeAsset && activeAsset.width && activeAsset.height
      ? activeAsset.width / activeAsset.height
      : 3 / 4;

  const coveragePercent = Math.round(maskCoverage * 100);

  return (
    <ScrollView
      scrollEnabled={scrollEnabled}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={styles.container}>
        {/* Back navigation */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Back to ${backLabel}`}
          onPress={onBack}
          hitSlop={10}
          style={({ pressed }) => [
            styles.backRow,
            pressed && styles.backRowPressed,
          ]}
        >
          <Text style={styles.backArrow}>←</Text>
          <Text style={styles.backText}>{backLabel}</Text>
        </Pressable>

        {/* Header */}
        <Text style={styles.eyebrow}>COLOR STUDIO · PHOTO RECOLORING LAB</Text>
        <Text style={styles.title}>Try Different Colors</Text>
        <Text style={styles.description}>
          Upload or photograph a real garment, select only the clothing area,
          and preview alternative colors locally while keeping your original
          photo untouched.
        </Text>

        {/* Photo Source Actions (Gallery & Camera + Future My Wardrobe slot) */}
        <View style={styles.sourceRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Upload garment photo from gallery"
            disabled={Boolean(busyMessage) || isSaving}
            onPress={() => handleImportPhoto('gallery')}
            style={({ pressed }) => [
              styles.sourceBtn,
              styles.sourceBtnPrimary,
              (Boolean(busyMessage) || isSaving) && styles.secondaryBtnDisabled,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.sourceBtnPrimaryText}>Gallery Photo</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Take garment photo with camera"
            disabled={Boolean(busyMessage) || isSaving}
            onPress={() => handleImportPhoto('camera')}
            style={({ pressed }) => [
              styles.sourceBtn,
              styles.sourceBtnSecondary,
              (Boolean(busyMessage) || isSaving) && styles.secondaryBtnDisabled,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.sourceBtnSecondaryText}>Take Photo</Text>
          </Pressable>
        </View>

        {busyMessage ? (
          <View style={styles.busyBanner}>
            <ActivityIndicator size="small" color={COLORS.burgundy} />
            <Text style={styles.busyText}>{busyMessage}</Text>
          </View>
        ) : null}

        {errorMessage ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {statusMessage ? (
          <View style={styles.statusBanner}>
            <Text style={styles.statusText}>{statusMessage}</Text>
          </View>
        ) : null}

        {/* Empty State before photo import */}
        {!activeAsset ? (
          <View style={styles.emptyCard}>
            <Text style={styles.cardEyebrow}>LOCAL ON-DEVICE WORKFLOW</Text>
            <Text style={styles.cardHeading}>Start With a Garment Photo</Text>
            <Text style={styles.cardBody}>
              1. Choose a clothing photo from your Gallery or take a new one.{'\n'}
              2. Tap the garment to isolate it, then refine edges with Brush or
              Eraser.{'\n'}
              3. Pick any color on the rectangular color picker and compare
              Before vs. After.
            </Text>
            <View style={styles.futureTag}>
              <Text style={styles.futureTagText}>
                You can also launch Try Different Colors directly from any
                garment in My Wardrobe.
              </Text>
            </View>
          </View>
        ) : (
          <View>
            {/* Stage Switcher: 1. Mask · 2. Recolor · 3. Compare */}
            <View style={styles.stageTabs}>
              {[
                { key: 'select', label: '1 · Select Garment' },
                { key: 'recolor', label: '2 · Recolor' },
                { key: 'compare', label: '3 · Compare' },
              ].map((tab) => {
                const active = stage === tab.key;
                const locked = tab.key !== 'select' && maskCoverage <= 0.001;
                return (
                  <Pressable
                    key={tab.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active, disabled: locked }}
                    onPress={() => {
                      if (tab.key === 'select') handleBackToMaskEdit();
                      else if (!locked) {
                        setStage(tab.key);
                        setHasAppliedColor(true);
                        dispatchRecolorNow(targetHex, {
                          showOverlay: false,
                          emitPreview: tab.key === 'compare',
                          editingEnabled: false,
                        });
                      }
                    }}
                    style={[
                      styles.stageTab,
                      active && styles.stageTabActive,
                      locked && styles.stageTabDisabled,
                    ]}
                  >
                    <Text
                      style={[
                        styles.stageTabText,
                        active && styles.stageTabTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Stage 3: Before / After Split Slider Comparison */}
            {stage === 'compare' ? (
              <BeforeAfterComparison
                originalUri={originalCompareUri || activeAsset.workingUri}
                recoloredUri={
                  previewDataUri || originalCompareUri || activeAsset.workingUri
                }
                aspectRatio={aspectRatio}
                onGestureStart={() => setScrollEnabled(false)}
                onGestureEnd={() => setScrollEnabled(true)}
              />
            ) : null}

            {/* Interactive WebView Canvas (always mounted when activeAsset exists so mask persists across tabs) */}
            <View
              style={stage === 'compare' ? styles.hiddenCanvas : styles.canvasWrap}
            >
              <InteractiveMaskCanvas
                ref={canvasRef}
                aspectRatio={aspectRatio}
                editingEnabled={stage === 'select'}
                onReady={handleCanvasReady}
                onImageLoaded={(info) => {
                  setMaskCoverage(info.coverage || 0);
                  setCanUndo(Boolean(info.canUndo));
                  if (stage !== 'select' && hasAppliedColor) {
                    dispatchRecolorNow(targetHex, {
                      showOverlay: false,
                      emitPreview: stage === 'compare',
                      editingEnabled: false,
                    });
                  }
                }}
                onMaskUpdated={(info) => {
                  setMaskCoverage(info.coverage || 0);
                  setCanUndo(Boolean(info.canUndo));
                  if (info.addRejected) {
                    if (info.rejectReason === 'already_selected') {
                      setErrorMessage('');
                      setStatusMessage(
                        'That area is already included in your current selection.'
                      );
                    } else {
                      setErrorMessage(
                        'Could not safely add that region because it spilled into the background. Your existing selection was kept unchanged—try Precise tolerance or Brush +.'
                      );
                      setStatusMessage('');
                    }
                  } else if (info.colorDifferenceWarning) {
                    setErrorMessage('');
                    setStatusMessage(
                      'Added region has a noticeably different color from your current selection. Tap Undo if you tapped a different garment.'
                    );
                  } else if (info.addedRegion) {
                    setErrorMessage('');
                    setStatusMessage(
                      info.autoTightened
                        ? 'Region added (automatically tightened to avoid spill). Tap Undo to revert only this step.'
                        : 'Region added to your garment selection. Tap Undo to revert only this step.'
                    );
                  } else if (info.borderLeakDetected) {
                    setErrorMessage(
                      'Selection may have spilled into the background. Try Precise tolerance or refine the edges with Brush + and Eraser −.'
                    );
                    setStatusMessage('');
                  } else if (info.autoTightened) {
                    setErrorMessage('');
                    setStatusMessage(
                      'Selection was automatically tightened to avoid background spill. Use Add Area + for missing parts or Brush + / Eraser − to fine-tune.'
                    );
                  } else {
                    setErrorMessage('');
                  }
                }}
                onPreviewUpdated={(info) => {
                  if (
                    typeof info.requestId === 'number' &&
                    info.requestId > 0 &&
                    info.requestId < recolorReqIdRef.current
                  ) {
                    return;
                  }
                  if (info.resultDataUri) {
                    setPreviewDataUri(info.resultDataUri);
                  }
                }}
                onExportDone={(info) => {
                  settleCanvasExport(info && info.requestId, {
                    ok: true,
                    info,
                  });
                }}
                onExportError={(info) => {
                  const message =
                    (info && info.error) || 'Could not export image.';
                  settleCanvasExport(info && info.requestId, {
                    ok: false,
                    error: new Error(message),
                  });
                }}
                onGestureStart={() => setScrollEnabled(false)}
                onGestureEnd={() => setScrollEnabled(true)}
                onError={(msg) => setErrorMessage(msg)}
              />
            </View>

            {/* Stage 1 Controls: Tap Selection + Brush/Eraser + Size + Tolerance + Undo/Reset */}
            {stage === 'select' ? (
              <View style={styles.toolsCard}>
                <View style={styles.toolsHeaderRow}>
                  <Text style={styles.cardEyebrow}>GARMENT MASK TOOLS</Text>
                  <Text style={styles.coverageText}>
                    Selected: {coveragePercent}%
                  </Text>
                </View>

                <View style={styles.toolPillGrid}>
                  {[
                    { key: 'tap', label: 'Tap Select' },
                    { key: 'add_tap', label: 'Add Area +' },
                    { key: 'brush', label: 'Brush +' },
                    { key: 'erase', label: 'Eraser −' },
                  ].map((item) => {
                    const active = tool === item.key;
                    return (
                      <Pressable
                        key={item.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => handleToolChange(item.key)}
                        style={[
                          styles.toolPill,
                          active && styles.toolPillActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.toolPillText,
                            active && styles.toolPillTextActive,
                          ]}
                          numberOfLines={1}
                        >
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {tool === 'tap' || tool === 'add_tap' ? (
                  <View style={styles.subControlRow}>
                    <Text style={styles.subControlLabel}>MATCH TOLERANCE</Text>
                    <View style={styles.smallPillRow}>
                      {TOLERANCE_LEVELS.map((lvl) => (
                        <Pressable
                          key={lvl.value}
                          onPress={() => handleToleranceChange(lvl.value)}
                          style={[
                            styles.smallPill,
                            tolerance === lvl.value && styles.smallPillActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.smallPillText,
                              tolerance === lvl.value &&
                                styles.smallPillTextActive,
                            ]}
                          >
                            {lvl.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : (
                  <View style={styles.subControlRow}>
                    <Text style={styles.subControlLabel}>BRUSH / ERASER SIZE</Text>
                    <View style={styles.smallPillRow}>
                      {BRUSH_SIZES.map((sz) => (
                        <Pressable
                          key={sz.value}
                          onPress={() => handleBrushSizeChange(sz.value)}
                          style={[
                            styles.smallPill,
                            brushSize === sz.value && styles.smallPillActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.smallPillText,
                              brushSize === sz.value &&
                                styles.smallPillTextActive,
                            ]}
                          >
                            {sz.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}

                <View style={styles.undoRow}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={!canUndo}
                    onPress={() => canvasRef.current && canvasRef.current.undo()}
                    style={[
                      styles.secondaryBtn,
                      !canUndo && styles.secondaryBtnDisabled,
                    ]}
                  >
                    <Text style={styles.secondaryBtnText}>Undo</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      canvasRef.current && canvasRef.current.resetMask()
                    }
                    style={styles.secondaryBtn}
                  >
                    <Text style={styles.secondaryBtnText}>Reset Mask</Text>
                  </Pressable>
                </View>

                <Text style={styles.helperNote}>
                  {tool === 'brush' || tool === 'erase'
                    ? 'Drag with one finger to refine edges (one drag = one Undo step). Pinch with two fingers on the photo to zoom (1×–4×) and pan; brush size stays steady while zoomed in.'
                    : tool === 'add_tap'
                      ? 'Add Area + adds missing sleeves, collars, or shaded parts of the same garment. Pinch with two fingers on the photo to zoom and pan for precise taps.'
                      : 'Tap Select starts a clean selection. Pinch with two fingers on the photo to zoom (1×–4×) and pan in any tool, or switch to Brush + / Eraser − for fine edge edits.'}
                </Text>

                <Pressable
                  accessibilityRole="button"
                  onPress={handleProceedToRecolor}
                  style={({ pressed }) => [
                    styles.primaryActionBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.primaryActionText}>
                    Continue to Color Picker →
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {/* Stage 2 & 3: Dedicated RectangularColorPicker + Save / Reset Controls */}
            {stage === 'recolor' || stage === 'compare' ? (
              <View>
                <RectangularColorPicker
                  valueHex={targetHex}
                  onChangeHex={handleColorChange}
                  onGestureStart={() => setScrollEnabled(false)}
                  onGestureEnd={() => setScrollEnabled(true)}
                />

                <View style={styles.actionRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={handleResetToOriginalAppearance}
                    style={styles.secondaryBtn}
                  >
                    <Text style={styles.secondaryBtnText}>Original Look</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={isSaving || !hasAppliedColor}
                    onPress={handleSaveCurrentExperiment}
                    style={[
                      styles.saveBtn,
                      (isSaving || !hasAppliedColor) && styles.saveBtnDisabled,
                    ]}
                  >
                    <Text style={styles.saveBtnText}>
                      {isSaving ? 'Saving...' : 'Save Experiment'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        )}

        {/* Saved Local Experiments List */}
        <View style={styles.savedSection}>
          <Text style={styles.cardEyebrow}>SAVED ON THIS DEVICE</Text>
          <Text style={styles.sectionTitle}>Saved Color Experiments</Text>

          {savedExperiments.length === 0 ? (
            <View style={styles.emptySavedBox}>
              <Text style={styles.emptySavedText}>
                No saved experiments yet. Recolor a garment and tap Save
                Experiment to reopen or compare it later.
              </Text>
            </View>
          ) : (
            <View style={styles.savedList}>
              {savedExperiments.map((exp) => (
                <View key={exp.id} style={styles.savedCard}>
                  <Image
                    source={{ uri: exp.resultUri || exp.originalUri }}
                    style={styles.savedThumb}
                    resizeMode="cover"
                  />
                  <View style={styles.savedInfo}>
                    <View style={styles.savedColorRow}>
                      <View
                        style={[
                          styles.savedColorDot,
                          { backgroundColor: exp.targetHex },
                        ]}
                      />
                      <Text style={styles.savedName} numberOfLines={1}>
                        {exp.targetColorName}
                      </Text>
                    </View>
                    <Text style={styles.savedHex}>{exp.targetHex}</Text>
                    <View style={styles.savedActions}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleReopenExperiment(exp)}
                        style={styles.reopenBtn}
                      >
                        <Text style={styles.reopenBtnText}>Reopen</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleDeleteSaved(exp)}
                        style={styles.deleteBtn}
                      >
                        <Text style={styles.deleteBtnText}>Delete</Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 46,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingRight: 12,
    marginBottom: 14,
    borderRadius: 6,
  },
  backRowPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  backArrow: {
    fontSize: 18,
    color: COLORS.charcoal,
    marginRight: 7,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.3,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2,
    color: COLORS.burgundy,
    marginBottom: 6,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 31,
    lineHeight: 37,
    color: COLORS.charcoal,
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.espresso,
    marginTop: 8,
    marginBottom: 18,
  },
  sourceRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  sourceBtn: {
    flex: 1,
    height: 46,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceBtnPrimary: {
    backgroundColor: COLORS.burgundy,
  },
  sourceBtnSecondary: {
    backgroundColor: COLORS.ivory,
    borderWidth: 1.25,
    borderColor: COLORS.espresso,
  },
  sourceBtnPrimaryText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.ivory,
  },
  sourceBtnSecondaryText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  btnPressed: {
    opacity: 0.86,
  },
  busyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    marginBottom: 12,
  },
  busyText: {
    fontSize: 13,
    color: COLORS.espresso,
  },
  errorBanner: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(158, 42, 43, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(158, 42, 43, 0.35)',
    marginBottom: 12,
  },
  errorText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.error,
  },
  statusBanner: {
    padding: 11,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    marginBottom: 12,
  },
  statusText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.espresso,
  },
  emptyCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 18,
    marginBottom: 20,
  },
  cardEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.7,
    color: COLORS.burgundy,
    marginBottom: 5,
  },
  cardHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 21,
    lineHeight: 26,
    color: COLORS.charcoal,
    marginBottom: 8,
  },
  cardBody: {
    fontSize: 13.5,
    lineHeight: 21,
    color: COLORS.espresso,
  },
  futureTag: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  futureTagText: {
    fontSize: 12,
    lineHeight: 17.5,
    color: COLORS.espresso,
    fontStyle: 'italic',
  },
  stageTabs: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  stageTab: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
  },
  stageTabActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundy,
  },
  stageTabDisabled: {
    opacity: 0.45,
  },
  stageTabText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  stageTabTextActive: {
    color: COLORS.ivory,
  },
  canvasWrap: {
    marginBottom: 14,
  },
  hiddenCanvas: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
    overflow: 'hidden',
  },
  toolsCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 16,
    marginBottom: 18,
  },
  toolsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  coverageText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  toolPillGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
    marginBottom: 12,
  },
  toolPill: {
    width: '48.5%',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1.25,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolPillActive: {
    borderWidth: 2,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
    paddingVertical: 9.25,
  },
  toolPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  toolPillTextActive: {
    color: COLORS.burgundy,
  },
  subControlRow: {
    marginBottom: 12,
  },
  subControlLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.espresso,
    marginBottom: 6,
  },
  smallPillRow: {
    flexDirection: 'row',
    gap: 8,
  },
  smallPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
  },
  smallPillActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundy,
  },
  smallPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  smallPillTextActive: {
    color: COLORS.ivory,
  },
  undoRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  secondaryBtn: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    borderWidth: 1.25,
    borderColor: COLORS.espresso,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnDisabled: {
    opacity: 0.4,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  helperNote: {
    fontSize: 12,
    lineHeight: 17.5,
    color: COLORS.espresso,
    marginBottom: 14,
  },
  primaryActionBtn: {
    height: 46,
    borderRadius: 8,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ivory,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  saveBtn: {
    flex: 1.3,
    height: 42,
    borderRadius: 8,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.45,
  },
  saveBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.ivory,
  },
  savedSection: {
    marginTop: 4,
    paddingTop: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  sectionTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 22,
    color: COLORS.charcoal,
    marginBottom: 12,
  },
  emptySavedBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.surfaceMuted,
    padding: 16,
  },
  emptySavedText: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espresso,
  },
  savedList: {
    gap: 10,
  },
  savedCard: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.surface,
    padding: 10,
    gap: 12,
  },
  savedThumb: {
    width: 68,
    height: 90,
    borderRadius: 8,
    backgroundColor: COLORS.ivory,
  },
  savedInfo: {
    flex: 1,
    justifyContent: 'space-between',
  },
  savedColorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  savedColorDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sandBorder,
  },
  savedName: {
    flex: 1,
    fontFamily: SERIF_FONT,
    fontSize: 16,
    color: COLORS.charcoal,
  },
  savedHex: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.6,
  },
  savedActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  reopenBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 6,
    backgroundColor: COLORS.burgundy,
  },
  reopenBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ivory,
  },
  deleteBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
  },
  deleteBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
});
