/**
 * Pure Undo/Reset snapshot history helpers for HumanForge 3D avatar editing.
 * Ported from HumanForgeSpike (verified unit tests + physical iPhone Expo Go).
 */

export const MAX_UNDO_STEPS = 40;

export function cloneConfig(cfg) {
  return cfg ? JSON.parse(JSON.stringify(cfg)) : null;
}

export function configsEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function pushUndoSnapshot(stack, snapshotConfig, maxSteps = MAX_UNDO_STEPS) {
  if (!snapshotConfig) {
    return Array.isArray(stack) ? stack : [];
  }
  const entry = cloneConfig(snapshotConfig);
  const next = [...(Array.isArray(stack) ? stack : []), entry];
  return next.length > maxSteps ? next.slice(next.length - maxSteps) : next;
}

export function popUndoSnapshot(stack) {
  if (!Array.isArray(stack) || stack.length === 0) {
    return { snapshot: null, nextStack: [] };
  }
  const raw = stack[stack.length - 1];
  return {
    snapshot: cloneConfig(raw),
    nextStack: stack.slice(0, -1),
  };
}

export function commitDiscreteConfigTransition(state, nextConfig, maxSteps = MAX_UNDO_STEPS) {
  const normalizedNext = cloneConfig(nextConfig);
  if (!normalizedNext) {
    return { changed: false, state };
  }
  if (state.config && configsEqual(state.config, normalizedNext)) {
    return { changed: false, state };
  }
  const nextUndoStack = state.config
    ? pushUndoSnapshot(state.undoStack, state.config, maxSteps)
    : state.undoStack;
  return {
    changed: true,
    state: {
      config: normalizedNext,
      undoStack: nextUndoStack,
    },
  };
}

export function commitSliderDragEndTransition(
  state,
  dragStartConfig,
  maxSteps = MAX_UNDO_STEPS
) {
  if (!dragStartConfig || !state.config) {
    return { changed: false, state };
  }
  if (configsEqual(dragStartConfig, state.config)) {
    return { changed: false, state };
  }
  const nextUndoStack = pushUndoSnapshot(state.undoStack, dragStartConfig, maxSteps);
  return {
    changed: true,
    state: {
      config: cloneConfig(state.config),
      undoStack: nextUndoStack,
    },
  };
}

export function applyUndoTransition(state) {
  const { snapshot, nextStack } = popUndoSnapshot(state.undoStack);
  if (!snapshot) {
    return { changed: false, state };
  }
  return {
    changed: true,
    state: {
      config: snapshot,
      undoStack: nextStack,
    },
  };
}

export function applyResetTransition(state, initialConfig, maxSteps = MAX_UNDO_STEPS) {
  const target = cloneConfig(initialConfig);
  if (!target) {
    return { changed: false, state };
  }
  if (state.config && configsEqual(state.config, target)) {
    return { changed: false, state };
  }
  const nextUndoStack = state.config
    ? pushUndoSnapshot(state.undoStack, state.config, maxSteps)
    : state.undoStack;
  return {
    changed: true,
    state: {
      config: target,
      undoStack: nextUndoStack,
    },
  };
}
