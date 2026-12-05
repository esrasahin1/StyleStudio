// Pure manual mask refinement utilities (Brush / Eraser / Coverage / Clone / Precision Editing).

export const PRECISION_EDITING_CONFIG = {
  minZoom: 1,
  maxZoom: 4,
  minBrushRadiusPx: 2,
  brushReferenceDimension: 360,
  minInterpolationStepPx: 1.5,
  interpolationStepRatio: 0.25,
  maxUndoSteps: 12,
};

export function createEmptyMask(width, height) {
  return new Uint8ClampedArray(Math.max(0, width * height));
}

export function cloneMask(mask) {
  return mask ? new Uint8ClampedArray(mask) : new Uint8ClampedArray(0);
}

export function clampZoomScale(scale) {
  const s = Number(scale);
  if (!Number.isFinite(s)) return PRECISION_EDITING_CONFIG.minZoom;
  return Math.max(
    PRECISION_EDITING_CONFIG.minZoom,
    Math.min(PRECISION_EDITING_CONFIG.maxZoom, s)
  );
}

/**
 * Computes image-space brush radius so on-screen stroke size stays consistent
 * regardless of current pinch-zoom level.
 */
export function computeEffectiveBrushRadius(brushRadius, imgW, imgH, zoomScale = 1) {
  const safeZoom = clampZoomScale(zoomScale);
  const maxDim = Math.max(1, Number(imgW) || 1, Number(imgH) || 1);
  const baseRadius =
    ((Number(brushRadius) || 14) / PRECISION_EDITING_CONFIG.brushReferenceDimension) *
    maxDim;
  return Math.max(
    PRECISION_EDITING_CONFIG.minBrushRadiusPx,
    Math.round(baseRadius / safeZoom)
  );
}

/**
 * Adaptive step size for stroke interpolation (prevents gaps/scalloping on fast drags).
 */
export function computeStrokeInterpolationStep(radius) {
  const safeR = Math.max(PRECISION_EDITING_CONFIG.minBrushRadiusPx, Number(radius) || 2);
  return Math.max(
    PRECISION_EDITING_CONFIG.minInterpolationStepPx,
    safeR * PRECISION_EDITING_CONFIG.interpolationStepRatio
  );
}

/**
 * Returns evenly spaced points along segment p1 -> p2 using adaptive brush-aware spacing.
 */
export function interpolateStrokePoints(p1, p2, radius) {
  if (!p1 && !p2) return [];
  if (!p1) return [{ x: p2.x, y: p2.y }];
  if (!p2) return [{ x: p1.x, y: p1.y }];

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy);
  const step = computeStrokeInterpolationStep(radius);
  const steps = Math.max(1, Math.ceil(dist / step));
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    points.push({
      x: p1.x + dx * t,
      y: p1.y + dy * t,
    });
  }
  return points;
}

/**
 * Clamps viewport pan offsets so the zoomed canvas cannot be dragged out of bounds.
 */
export function clampViewportPan({
  panX = 0,
  panY = 0,
  zoomScale = 1,
  viewportW = 0,
  viewportH = 0,
  baseW = 0,
  baseH = 0,
}) {
  const safeZoom = clampZoomScale(zoomScale);
  if (safeZoom <= 1) {
    return { panX: 0, panY: 0 };
  }
  const scaledW = (Number(baseW) || 0) * safeZoom;
  const scaledH = (Number(baseH) || 0) * safeZoom;
  const maxPanX = Math.max(0, (scaledW - (Number(viewportW) || 0)) / 2);
  const maxPanY = Math.max(0, (scaledH - (Number(viewportH) || 0)) / 2);
  return {
    panX: Math.max(-maxPanX, Math.min(maxPanX, Number(panX) || 0)),
    panY: Math.max(-maxPanY, Math.min(maxPanY, Number(panY) || 0)),
  };
}

/**
 * Computes updated pan offsets for simultaneous focal pinch-zoom and two-finger pan.
 */
export function computePinchPanUpdate({
  startPanX,
  startPanY,
  startScale,
  nextScale,
  startMidX,
  startMidY,
  currMidX,
  currMidY,
  viewportW,
  viewportH,
  baseW,
  baseH,
}) {
  const s0 = clampZoomScale(startScale);
  const s1 = clampZoomScale(nextScale);
  if (s1 <= 1) {
    return { zoomScale: 1, panX: 0, panY: 0 };
  }
  const cx = (Number(viewportW) || 0) / 2;
  const cy = (Number(viewportH) || 0) / 2;
  const ratio = s1 / s0;
  const rawPanX = currMidX - cx - ratio * (startMidX - cx - startPanX);
  const rawPanY = currMidY - cy - ratio * (startMidY - cy - startPanY);
  const clamped = clampViewportPan({
    panX: rawPanX,
    panY: rawPanY,
    zoomScale: s1,
    viewportW,
    viewportH,
    baseW,
    baseH,
  });
  return {
    zoomScale: s1,
    panX: clamped.panX,
    panY: clamped.panY,
  };
}

/**
 * Maps viewport client coordinates against the transformed canvas bounding rect
 * back into exact original image pixel coordinates.
 * Rejects touches outside the displayed image bounds (returns null instead of clamping).
 */
export function mapClientPointToImage({
  clientX,
  clientY,
  rectLeft,
  rectTop,
  rectWidth,
  rectHeight,
  imgW,
  imgH,
}) {
  if (!rectWidth || !rectHeight || !imgW || !imgH) {
    return null;
  }
  const relX = (clientX - rectLeft) / rectWidth;
  const relY = (clientY - rectTop) / rectHeight;
  if (relX < 0 || relX > 1 || relY < 0 || relY > 1) {
    return null;
  }
  const x = Math.floor(relX * imgW);
  const y = Math.floor(relY * imgH);
  return {
    x: Math.max(0, Math.min(imgW - 1, x)),
    y: Math.max(0, Math.min(imgH - 1, y)),
  };
}

function applyBrushDabInPlace(target, width, height, x, y, radius, mode) {
  const r = Math.max(PRECISION_EDITING_CONFIG.minBrushRadiusPx, Math.round(radius));
  const minX = Math.max(0, Math.floor(x - r));
  const maxX = Math.min(width - 1, Math.ceil(x + r));
  const minY = Math.max(0, Math.floor(y - r));
  const maxY = Math.min(height - 1, Math.ceil(y + r));
  const innerR = r * 0.72;

  for (let py = minY; py <= maxY; py += 1) {
    for (let px = minX; px <= maxX; px += 1) {
      const dist = Math.hypot(px - x, py - y);
      if (dist > r) continue;

      const falloff =
        dist <= innerR ? 1 : Math.max(0, 1 - (dist - innerR) / (r - innerR));
      const pos = py * width + px;
      if (mode === 'erase') {
        const erased = Math.round(target[pos] * (1 - falloff));
        target[pos] = erased < 12 ? 0 : erased;
      } else {
        const added = Math.round(255 * falloff);
        target[pos] = Math.max(target[pos], added);
      }
    }
  }
}

/**
 * Applies a soft-edged circular brush ('add') or eraser ('erase') dab to a mask copy.
 */
export function applyBrushDab({
  mask,
  width,
  height,
  x,
  y,
  radius = 18,
  mode = 'add',
}) {
  const next = cloneMask(mask);
  applyBrushDabInPlace(next, width, height, x, y, radius, mode);
  return next;
}

/**
 * Applies a continuous multi-point Brush or Eraser stroke with adaptive interpolation
 * and zoom-independent effective radius.
 */
export function applyInterpolatedStroke({
  mask,
  width,
  height,
  points = [],
  brushRadius = 26,
  zoomScale = 1,
  mode = 'add',
}) {
  const next = cloneMask(mask);
  if (!points || points.length === 0) {
    return next;
  }
  const effectiveRadius = computeEffectiveBrushRadius(
    brushRadius,
    width,
    height,
    zoomScale
  );
  if (points.length === 1) {
    applyBrushDabInPlace(
      next,
      width,
      height,
      points[0].x,
      points[0].y,
      effectiveRadius,
      mode
    );
    return next;
  }
  for (let s = 1; s < points.length; s += 1) {
    const segPts = interpolateStrokePoints(points[s - 1], points[s], effectiveRadius);
    for (let i = 0; i < segPts.length; i += 1) {
      applyBrushDabInPlace(
        next,
        width,
        height,
        segPts[i].x,
        segPts[i].y,
        effectiveRadius,
        mode
      );
    }
  }
  return next;
}

export function computeMaskCoverage(mask) {
  if (!mask || mask.length === 0) {
    return 0;
  }
  let selected = 0;
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i] >= 128) {
      selected += 1;
    }
  }
  return selected / mask.length;
}
