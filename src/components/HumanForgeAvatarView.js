// Reusable Single-GLView HumanForge 3D Avatar stage component for StyleStudio.
// - Uses the shared in-memory HumanForge package store (no re-download per modal).
// - Applies verified Expo Go iOS WebGL2 compatibility fix (webgl2Compat.js).
// - Supports fluid 360-degree horizontal touch rotation (capture + native block + GLView pointerEvents="none").
// - Uses single-flight latest-wins config coalescing for near-instant live Body/Face slider updates.
// - Disposes Three.js renderer and HumanAvatar cleanly on unmount to guarantee a single GL context.
// - Calls onFallbackTo2D(reason) on CDN timeout, offline error, or WebGL initialization failure.

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GLView } from 'expo-gl';
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { HumanAvatar } from 'humanforge/human';
import { ensureExpoWebGL2Compat } from '../utils/webgl2Compat';
import { useSharedHumanForgePackage } from '../utils/humanForgePackageStore';
import { resolveHumanForgeConfig } from '../utils/humanForgeConfigBridge';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.66)',
  burgundy: '#792F3D',
  cardSurface: '#EFE8DC',
  pillBg: 'rgba(245, 240, 232, 0.90)',
};

function formatErr(err) {
  if (!err) return 'Unknown 3D avatar error';
  if (err instanceof Error) return err.message || err.name;
  return String(err);
}

const HumanForgeAvatarView = forwardRef(function HumanForgeAvatarView(
  {
    avatarProfile = null,
    humanForgeConfig = null,
    height = 340,
    width = '100%',
    framing = 'body',
    showFramingToggle = false,
    onFramingChange,
    onRotateStart,
    onRotateEnd,
    onFallbackTo2D,
    onReady,
    style,
  },
  ref
) {
  const { pkg, editor, ready, progress, error: pkgError } =
    useSharedHumanForgePackage(true);

  const [internalFraming, setInternalFraming] = useState(framing);
  const effectiveFraming = onFramingChange ? framing : internalFraming;

  const [avatarReady, setAvatarReady] = useState(false);

  const glRef = useRef(null);
  const rendererRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const avatarRef = useRef(null);
  const initStartedRef = useRef(false);
  const isMountedRef = useRef(true);
  const fallbackSentRef = useRef(false);
  const pendingRenderRef = useRef(false);
  const yawRef = useRef(0);
  const framingRef = useRef(effectiveFraming);
  const latestConfigRef = useRef(null);
  const applyingRef = useRef(false);
  const queuedConfigRef = useRef(null);
  const onRotateStartRef = useRef(onRotateStart);
  const onRotateEndRef = useRef(onRotateEnd);

  framingRef.current = effectiveFraming;
  onRotateStartRef.current = onRotateStart;
  onRotateEndRef.current = onRotateEnd;

  const effectiveConfig = useMemo(() => {
    if (!editor) return null;
    if (humanForgeConfig) {
      return humanForgeConfig;
    }
    const resolved = resolveHumanForgeConfig(avatarProfile, editor.initial);
    return editor.normalize(resolved);
  }, [editor, humanForgeConfig, avatarProfile]);

  latestConfigRef.current = effectiveConfig;

  const triggerFallback = useCallback(
    (reason) => {
      if (!isMountedRef.current || fallbackSentRef.current) {
        return;
      }
      fallbackSentRef.current = true;
      if (onFallbackTo2D) {
        onFallbackTo2D(reason || 'humanforge_unavailable');
      }
    },
    [onFallbackTo2D]
  );

  // Trigger automatic 2D fallback if CDN / offline package load fails
  useEffect(() => {
    if (pkgError) {
      triggerFallback(pkgError);
    }
  }, [pkgError, triggerFallback]);

  const drawFrame = useCallback(() => {
    const ctx = glRef.current;
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const avatar = avatarRef.current;
    if (!ctx || !renderer || !scene || !camera || !avatar || !isMountedRef.current) {
      return;
    }

    try {
      const w = ctx.drawingBufferWidth;
      const h = ctx.drawingBufferHeight;
      if (renderer.domElement.width !== w || renderer.domElement.height !== h) {
        renderer.domElement.width = w;
        renderer.domElement.height = h;
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
      }

      const m = avatar.metrics();
      const isFace = framingRef.current === 'face';
      const target = isFace
        ? new Vector3(0, m.headY - 0.08, 0)
        : new Vector3(0, m.height * 0.52, 0);
      const vh = isFace ? 0.42 : m.height * 1.12;
      const dist =
        vh /
        2 /
        Math.tan((camera.fov * Math.PI) / 360) /
        Math.min(1, camera.aspect * 1.1);

      const yaw = yawRef.current;
      camera.position.set(
        Math.sin(yaw) * dist,
        target.y + dist * 0.03,
        Math.cos(yaw) * dist
      );
      camera.lookAt(target);

      renderer.render(scene, camera);
      ctx.endFrameEXP();
    } catch (err) {
      triggerFallback(`Render error: ${formatErr(err)}`);
    }
  }, [triggerFallback]);

  const requestRender = useCallback(() => {
    if (pendingRenderRef.current || !isMountedRef.current) {
      return;
    }
    pendingRenderRef.current = true;
    requestAnimationFrame(() => {
      pendingRenderRef.current = false;
      drawFrame();
    });
  }, [drawFrame]);

  // Single-flight latest-wins coalescing loop:
  // Applies the first update with 0ms delay and coalesces rapid slider drags
  // into the newest config without piling up overlapping setConfig() calls.
  const flushConfigQueue = useCallback(async () => {
    if (applyingRef.current || !avatarRef.current || !isMountedRef.current) {
      return;
    }
    applyingRef.current = true;
    try {
      while (queuedConfigRef.current && avatarRef.current && isMountedRef.current) {
        const nextCfg = queuedConfigRef.current;
        queuedConfigRef.current = null;
        await avatarRef.current.setConfig(nextCfg);
        if (!isMountedRef.current) return;
        setAvatarReady(true);
        drawFrame();
        if (onReady) {
          onReady(avatarRef.current);
        }
      }
    } catch (err) {
      triggerFallback(`Avatar update error: ${formatErr(err)}`);
    } finally {
      applyingRef.current = false;
      if (queuedConfigRef.current && avatarRef.current && isMountedRef.current) {
        flushConfigQueue();
      }
    }
  }, [drawFrame, onReady, triggerFallback]);

  const enqueueConfigUpdate = useCallback(
    (cfg) => {
      if (!cfg) return;
      latestConfigRef.current = cfg;
      queuedConfigRef.current = cfg;
      if (avatarRef.current) {
        flushConfigQueue();
      }
    },
    [flushConfigQueue]
  );

  // Expose imperative applyConfig & resetYaw so slider drags bypass full modal re-renders
  useImperativeHandle(
    ref,
    () => ({
      applyConfig: (cfg) => {
        enqueueConfigUpdate(cfg);
      },
      resetYaw: () => {
        yawRef.current = 0;
        requestRender();
      },
    }),
    [enqueueConfigUpdate, requestRender]
  );

  const initializeScene = useCallback(
    async (ctx) => {
      if (initStartedRef.current || !pkg || !editor || !isMountedRef.current) {
        return;
      }
      initStartedRef.current = true;

      try {
        const compat = ensureExpoWebGL2Compat(ctx);
        if (!compat.ok) {
          triggerFallback(`WebGL2 compatibility error: ${compat.reason}`);
          return;
        }

        const w = ctx.drawingBufferWidth;
        const h = ctx.drawingBufferHeight;
        const canvas = {
          width: w,
          height: h,
          style: {},
          clientWidth: w,
          clientHeight: h,
          addEventListener: () => {},
          removeEventListener: () => {},
          getContext: () => ctx,
        };

        const renderer = new WebGLRenderer({
          canvas,
          context: ctx,
          antialias: true,
        });
        renderer.setPixelRatio(1);
        renderer.setSize(w, h, false);
        renderer.outputColorSpace = SRGBColorSpace;
        renderer.toneMapping = ACESFilmicToneMapping;

        const scene = new Scene();
        scene.background = new Color(COLORS.ivory);
        const key = new DirectionalLight('#fff4e8', 2.2);
        key.position.set(1.2, 2.2, 2.5);
        const rim = new DirectionalLight('#dfe8ff', 1.0);
        rim.position.set(-2, 2, -2);
        scene.add(key, rim, new HemisphereLight('#ffffff', '#b9a99a', 1.1));

        const camera = new PerspectiveCamera(24, w / Math.max(1, h), 0.05, 50);

        const avatar = new HumanAvatar(pkg);
        avatar.textureSize = '1k';
        avatar.anisotropy = 2;
        avatar.normalMaps = true;
        scene.add(avatar.group);

        if (!isMountedRef.current) {
          avatar.dispose();
          renderer.dispose();
          return;
        }

        rendererRef.current = renderer;
        sceneRef.current = scene;
        cameraRef.current = camera;
        avatarRef.current = avatar;

        const initialCfg = latestConfigRef.current || editor.initial;
        enqueueConfigUpdate(initialCfg);
      } catch (err) {
        triggerFallback(`3D initialization error: ${formatErr(err)}`);
      }
    },
    [pkg, editor, enqueueConfigUpdate, triggerFallback]
  );

  const handleContextCreate = useCallback(
    (ctx) => {
      glRef.current = ctx;
      if (pkg && ready && editor) {
        initializeScene(ctx);
      }
    },
    [pkg, ready, editor, initializeScene]
  );

  // Initialize once both GL context and shared package are ready
  useEffect(() => {
    if (pkg && ready && editor && glRef.current && !initStartedRef.current) {
      initializeScene(glRef.current);
    }
  }, [pkg, ready, editor, initializeScene]);

  // Immediately enqueue every config change into single-flight latest-wins queue
  useEffect(() => {
    if (!avatarRef.current || !effectiveConfig) {
      return;
    }
    enqueueConfigUpdate(effectiveConfig);
  }, [effectiveConfig, enqueueConfigUpdate]);

  // Re-render when framing changes
  useEffect(() => {
    if (avatarRef.current) {
      requestRender();
    }
  }, [effectiveFraming, requestRender]);

  // Dispose Three.js & HumanAvatar cleanly on unmount (strict single-GLView discipline)
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      queuedConfigRef.current = null;
      if (avatarRef.current) {
        try {
          avatarRef.current.dispose();
        } catch {
          // Ignore dispose error on teardown
        }
        avatarRef.current = null;
      }
      if (rendererRef.current) {
        try {
          rendererRef.current.dispose();
        } catch {
          // Ignore dispose error on teardown
        }
        rendererRef.current = null;
      }
      glRef.current = null;
      initStartedRef.current = false;
    };
  }, []);

  // Dedicated 360-degree touch rotation responder on an explicit overlay above GLView.
  // Claims touch start immediately so iOS Modal / ScrollView / native GLView never swallow drags;
  // topHud buttons sit AFTER this overlay in z-order so Body/Face/Front taps still hit cleanly.
  const rotatePanResponder = useMemo(() => {
    let startYaw = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onShouldBlockNativeResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        startYaw = yawRef.current;
        if (onRotateStartRef.current) {
          onRotateStartRef.current();
        }
      },
      onPanResponderMove: (_evt, g) => {
        yawRef.current = startYaw - g.dx * 0.015;
        requestRender();
      },
      onPanResponderRelease: () => {
        if (onRotateEndRef.current) {
          onRotateEndRef.current();
        }
      },
      onPanResponderTerminate: () => {
        if (onRotateEndRef.current) {
          onRotateEndRef.current();
        }
      },
    });
  }, [requestRender]);

  const handleSetFraming = (next) => {
    if (onFramingChange) {
      onFramingChange(next);
    } else {
      setInternalFraming(next);
    }
  };

  const progressPct = Math.round((progress || 0) * 100);

  return (
    <View style={[styles.stage, { height, width }, style]} collapsable={false}>
      <GLView
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        msaaSamples={0}
        onContextCreate={handleContextCreate}
      />

      {/* Explicit touch capture layer for 360-degree rotation (above GLView, below topHud) */}
      <View
        style={StyleSheet.absoluteFill}
        collapsable={false}
        {...rotatePanResponder.panHandlers}
      />

      {!avatarReady ? (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color={COLORS.burgundy} />
          <Text style={styles.loadingText}>
            {ready
              ? 'Preparing 3D avatar…'
              : `Loading 3D avatar (${progressPct}%)…`}
          </Text>
        </View>
      ) : null}

      {showFramingToggle && avatarReady ? (
        <View style={styles.topHud} pointerEvents="box-none">
          <View style={styles.hudGroup} pointerEvents="box-none">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Full body view"
              onPress={() => handleSetFraming('body')}
              style={[
                styles.hudPill,
                effectiveFraming === 'body' && styles.hudPillActive,
              ]}
            >
              <Text
                style={[
                  styles.hudPillText,
                  effectiveFraming === 'body' && styles.hudPillTextActive,
                ]}
              >
                Body
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Face close-up view"
              onPress={() => handleSetFraming('face')}
              style={[
                styles.hudPill,
                effectiveFraming === 'face' && styles.hudPillActive,
              ]}
            >
              <Text
                style={[
                  styles.hudPillText,
                  effectiveFraming === 'face' && styles.hudPillTextActive,
                ]}
              >
                Face
              </Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset avatar angle to front"
            onPress={() => {
              yawRef.current = 0;
              requestRender();
            }}
            style={styles.hudPill}
          >
            <Text style={styles.hudPillText}>Front</Text>
          </Pressable>
        </View>
      ) : null}

      {avatarReady ? (
        <View style={styles.bottomHud} pointerEvents="none">
          <Text style={styles.hintText}>Drag horizontally to rotate 360°</Text>
        </View>
      ) : null}
    </View>
  );
});

export default HumanForgeAvatarView;

const styles = StyleSheet.create({
  stage: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    overflow: 'hidden',
    position: 'relative',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 18,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
    textAlign: 'center',
  },
  topHud: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  hudGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  hudPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: COLORS.pillBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  hudPillActive: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  hudPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  hudPillTextActive: {
    color: COLORS.ivory,
  },
  bottomHud: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: COLORS.pillBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  hintText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.espressoMuted,
  },
});
