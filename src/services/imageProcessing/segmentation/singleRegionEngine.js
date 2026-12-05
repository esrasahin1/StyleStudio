// Phase 1.2 Edge-Aware Single-Garment Segmentation:
// 1. 3x3 smoothed Sobel luminance + chroma edgeMap (computed once per image).
// 2. Edge-aware CIELAB region growing (preserves soft fabric folds & texture,
//    blocks sharp garment-to-garment boundaries).
// 3. Controlled morphological bridge pruning + seed connected-component filter
//    (separates touching neighbor garments without losing thin sleeves/straps).
// 4. Bounded Border-Leak Auto-Tighten + 1px soft feathering.

export const SEGMENTATION_CONFIG = {
  dLWeight: 0.75,
  shadowDLWeight: 0.38,
  shadowChromaLimit: 7.5,
  shadowEdgeLimit: 10,
  seedPatchRadius: 2, // 5x5 adaptive seed patch
  textureNoiseFloor: 1.5,
  textureBonusScale: 0.75,
  maxAdaptiveTolBonus: 4.5,
  maxInternalHoleRatio: 0.008,
  minInternalHolePixels: 24,
  stepTolMin: 10,
  stepTolMax: 14,
  stepTolRatio: 0.62,
  edgeSoftFloor: 20,
  edgePenaltyWeight: 0.28,
  edgeHardStop: 62,
  borderLeakMinCorners: 3,
  borderLeakMinCoverage: 0.6,
  addMaxBorderEdgeRatio: 0.45,
  addMaxBorderCoverage: 0.35,
  colorDiffWarningThreshold: 28,
  autoTightenFactors: [0.68, 0.48],
  defaultTolerance: 18,
  tolerancePresets: [
    { label: 'Precise', value: 12 },
    { label: 'Balanced', value: 18 },
    { label: 'Broad', value: 26 },
  ],
};

function pivotRgb(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function pivotXyz(t) {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

export function rgb255ToLab(r255, g255, b255) {
  const r = pivotRgb(r255 / 255);
  const g = pivotRgb(g255 / 255);
  const b = pivotRgb(b255 / 255);

  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;

  const fx = pivotXyz(x);
  const fy = pivotXyz(y);
  const fz = pivotXyz(z);

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

export function deltaELab(lab1, lab2) {
  const dL = lab1.L - lab2.L;
  const da = lab1.a - lab2.a;
  const db = lab1.b - lab2.b;
  return Math.sqrt(dL * dL * SEGMENTATION_CONFIG.dLWeight + da * da + db * db);
}

/**
 * Shadow-tolerant CIELAB distance: relaxes dL weight ONLY when BOTH
 * chromaticity is very close (same fabric hue under shading) AND
 * local Sobel edge strength is below edgeSoftFloor (no seam/boundary).
 */
export function deltaEShadowAware(lab1, lab2, edgeValue) {
  const dL = lab1.L - lab2.L;
  const da = lab1.a - lab2.a;
  const db = lab1.b - lab2.b;
  const chromaDist = Math.hypot(da, db);
  const useShadowWeight =
    chromaDist <= SEGMENTATION_CONFIG.shadowChromaLimit &&
    edgeValue < SEGMENTATION_CONFIG.shadowEdgeLimit;
  const lWeight = useShadowWeight
    ? SEGMENTATION_CONFIG.shadowDLWeight
    : SEGMENTATION_CONFIG.dLWeight;
  return Math.sqrt(dL * dL * lWeight + da * da + db * db);
}

/**
 * Computes a noise-resistant 3x3 Sobel luminance + chroma edge map (0..255).
 * Applies a light 3x3 Gaussian pre-blur on luma/chroma so knit texture & grain
 * do not trigger false barriers while real garment seams/edges remain sharp.
 */
export function computeEdgeMap(rgba, width, height) {
  const total = width * height;
  const edgeMap = new Uint8Array(total);
  if (!rgba || width < 3 || height < 3) {
    return edgeMap;
  }

  const luma = new Float32Array(total);
  const cb = new Float32Array(total);
  const cr = new Float32Array(total);

  for (let p = 0; p < total; p += 1) {
    const idx = p * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    luma[p] = y;
    cb[p] = b - y;
    cr[p] = r - y;
  }

  // Light 3x3 Gaussian blur [1 2 1; 2 4 2; 1 2 1] / 16 to suppress knit/grain noise
  const sL = new Float32Array(total);
  const sCb = new Float32Array(total);
  const sCr = new Float32Array(total);

  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width;
    for (let x = 1; x < width - 1; x += 1) {
      const p = row + x;
      const pU = p - width;
      const pD = p + width;
      sL[p] =
        (luma[pU - 1] + 2 * luma[pU] + luma[pU + 1] +
          2 * luma[p - 1] + 4 * luma[p] + 2 * luma[p + 1] +
          luma[pD - 1] + 2 * luma[pD] + luma[pD + 1]) * 0.0625;
      sCb[p] =
        (cb[pU - 1] + 2 * cb[pU] + cb[pU + 1] +
          2 * cb[p - 1] + 4 * cb[p] + 2 * cb[p + 1] +
          cb[pD - 1] + 2 * cb[pD] + cb[pD + 1]) * 0.0625;
      sCr[p] =
        (cr[pU - 1] + 2 * cr[pU] + cr[pU + 1] +
          2 * cr[p - 1] + 4 * cr[p] + 2 * cr[p + 1] +
          cr[pD - 1] + 2 * cr[pD] + cr[pD + 1]) * 0.0625;
    }
  }

  // 3x3 Sobel on smoothed luminance + chroma
  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width;
    for (let x = 1; x < width - 1; x += 1) {
      const p = row + x;
      const pU = p - width;
      const pD = p + width;

      const gxL = -sL[pU - 1] + sL[pU + 1] - 2 * sL[p - 1] + 2 * sL[p + 1] - sL[pD - 1] + sL[pD + 1];
      const gyL = -sL[pU - 1] - 2 * sL[pU] - sL[pU + 1] + sL[pD - 1] + 2 * sL[pD] + sL[pD + 1];

      const gxCb = -sCb[pU - 1] + sCb[pU + 1] - 2 * sCb[p - 1] + 2 * sCb[p + 1] - sCb[pD - 1] + sCb[pD + 1];
      const gyCb = -sCb[pU - 1] - 2 * sCb[pU] - sCb[pU + 1] + sCb[pD - 1] + 2 * sCb[pD] + sCb[pD + 1];

      const gxCr = -sCr[pU - 1] + sCr[pU + 1] - 2 * sCr[p - 1] + 2 * sCr[p + 1] - sCr[pD - 1] + sCr[pD + 1];
      const gyCr = -sCr[pU - 1] - 2 * sCr[pU] - sCr[pU + 1] + sCr[pD - 1] + 2 * sCr[pD] + sCr[pD + 1];

      const mag =
        Math.hypot(gxL, gyL) * 0.25 +
        Math.hypot(gxCb, gyCb) * 0.22 +
        Math.hypot(gxCr, gyCr) * 0.22;

      edgeMap[p] = mag >= 255 ? 255 : Math.round(mag);
    }
  }

  return edgeMap;
}

export function detectBorderLeak(mask, width, height) {
  if (!mask || width < 3 || height < 3) {
    return { isLeak: false, cornersHit: 0, coverage: 0 };
  }

  const inset = Math.min(2, Math.floor(Math.min(width, height) / 4));
  const cornerCoords = [
    [inset, inset],
    [width - 1 - inset, inset],
    [inset, height - 1 - inset],
    [width - 1 - inset, height - 1 - inset],
  ];

  let cornersHit = 0;
  for (const [cx, cy] of cornerCoords) {
    if (mask[cy * width + cx] >= 128) {
      cornersHit += 1;
    }
  }

  let selected = 0;
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i] >= 128) {
      selected += 1;
    }
  }
  const coverage = selected / mask.length;
  const isLeak =
    cornersHit >= SEGMENTATION_CONFIG.borderLeakMinCorners &&
    coverage > SEGMENTATION_CONFIG.borderLeakMinCoverage;

  return { isLeak, cornersHit, coverage };
}

function keepSeedConnectedComponent(binaryMask, width, height, sx, sy) {
  const total = width * height;
  const out = new Uint8Array(total);
  const start = sy * width + sx;
  if (!binaryMask[start]) {
    return out;
  }

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  out[start] = 1;
  queue[tail++] = start;

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % width;
    const y = (pos - x) / width;

    if (x > 0 && binaryMask[pos - 1] && !out[pos - 1]) {
      out[pos - 1] = 1;
      queue[tail++] = pos - 1;
    }
    if (x < width - 1 && binaryMask[pos + 1] && !out[pos + 1]) {
      out[pos + 1] = 1;
      queue[tail++] = pos + 1;
    }
    if (y > 0 && binaryMask[pos - width] && !out[pos - width]) {
      out[pos - width] = 1;
      queue[tail++] = pos - width;
    }
    if (y < height - 1 && binaryMask[pos + width] && !out[pos + width]) {
      out[pos + width] = 1;
      queue[tail++] = pos + width;
    }
  }

  return out;
}

function erodeOnce(bin, width, height) {
  const out = new Uint8Array(width * height);
  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width;
    for (let x = 1; x < width - 1; x += 1) {
      const p = row + x;
      if (
        bin[p] &&
        bin[p - 1] &&
        bin[p + 1] &&
        bin[p - width] &&
        bin[p + width]
      ) {
        out[p] = 1;
      }
    }
  }
  return out;
}

function dilateConstrainedOnce(bin, allowedMask, width, height) {
  const out = new Uint8Array(bin);
  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width;
    for (let x = 1; x < width - 1; x += 1) {
      const p = row + x;
      if (out[p] || !allowedMask[p]) continue;
      if (
        bin[p - 1] ||
        bin[p + 1] ||
        bin[p - width] ||
        bin[p + width]
      ) {
        out[p] = 1;
      }
    }
  }
  return out;
}

/**
 * Controlled bridge pruning:
 * Erodes thin 1-2px leak bridges between touching garments, keeps ONLY the
 * connected component containing the seed, then dilates strictly inside the
 * original raw mask. Safely falls back if erosion would erase the seed (e.g. thin strap).
 */
export function pruneBridgesAndFilterComponent(
  rawBinary,
  width,
  height,
  sx,
  sy,
  overrideMaxPasses = null
) {
  const total = width * height;
  const start = sy * width + sx;
  const baseComponent = keepSeedConnectedComponent(rawBinary, width, height, sx, sy);

  // Tap Select keeps 2 passes on working-res photos; Add Area + uses controlled 1 pass
  const maxPasses =
    typeof overrideMaxPasses === 'number'
      ? overrideMaxPasses
      : Math.min(width, height) >= 240
        ? 2
        : 1;

  let eroded = baseComponent;
  let appliedPasses = 0;
  for (let pass = 0; pass < maxPasses; pass += 1) {
    const next = erodeOnce(eroded, width, height);
    if (!next[start]) {
      // Never allow erosion to erase the seed region (preserves thin sleeves/straps)
      break;
    }
    eroded = next;
    appliedPasses += 1;
  }

  if (appliedPasses === 0) {
    return baseComponent;
  }

  // Keep only the seed's connected component after thin bridges are broken
  let kept = keepSeedConnectedComponent(eroded, width, height, sx, sy);

  // Restore outer boundary & thin sleeves strictly inside rawBinary
  for (let pass = 0; pass < appliedPasses; pass += 1) {
    kept = dilateConstrainedOnce(kept, baseComponent, width, height);
  }

  // Verify seed is preserved
  if (!kept[start]) {
    return baseComponent;
  }

  // Count pixels to ensure we didn't accidentally collapse a tiny valid garment
  let keptCount = 0;
  for (let i = 0; i < total; i += 1) {
    if (kept[i]) keptCount += 1;
  }
  if (keptCount < 9) {
    return baseComponent;
  }

  return kept;
}

/**
 * Fills ONLY strictly enclosed, small internal holes inside binaryMask.
 * Runs exterior flood-fill from image edges first so open/background regions
 * and inter-garment gaps are NEVER filled and the outer boundary never expands.
 */
export function fillClosedInternalHoles(binaryMask, width, height) {
  const total = width * height;
  const out = new Uint8Array(binaryMask);
  if (width < 3 || height < 3) return out;

  const exterior = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const enqueueIfBg = (pos) => {
    if (!out[pos] && !exterior[pos]) {
      exterior[pos] = 1;
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < width; x += 1) {
    enqueueIfBg(x);
    enqueueIfBg((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y += 1) {
    enqueueIfBg(y * width);
    enqueueIfBg(y * width + (width - 1));
  }

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % width;
    const y = (pos - x) / width;
    if (x > 0) enqueueIfBg(pos - 1);
    if (x < width - 1) enqueueIfBg(pos + 1);
    if (y > 0) enqueueIfBg(pos - width);
    if (y < height - 1) enqueueIfBg(pos + width);
  }

  // Group remaining enclosed 0-pixels into connected components; fill only small holes
  const maxHolePixels = Math.max(
    SEGMENTATION_CONFIG.minInternalHolePixels,
    Math.round(total * SEGMENTATION_CONFIG.maxInternalHoleRatio)
  );
  const visitedHole = new Uint8Array(total);
  const compPixels = new Int32Array(total);

  for (let p = 0; p < total; p += 1) {
    if (out[p] || exterior[p] || visitedHole[p]) continue;
    let cHead = 0;
    let cTail = 0;
    visitedHole[p] = 1;
    compPixels[cTail++] = p;

    while (cHead < cTail) {
      const curr = compPixels[cHead++];
      const x = curr % width;
      const y = (curr - x) / width;
      const nbs = [
        x > 0 ? curr - 1 : -1,
        x < width - 1 ? curr + 1 : -1,
        y > 0 ? curr - width : -1,
        y < height - 1 ? curr + width : -1,
      ];
      for (let i = 0; i < 4; i += 1) {
        const np = nbs[i];
        if (np < 0 || out[np] || exterior[np] || visitedHole[np]) continue;
        visitedHole[np] = 1;
        compPixels[cTail++] = np;
      }
    }

    if (cTail <= maxHolePixels) {
      for (let i = 0; i < cTail; i += 1) {
        out[compPixels[i]] = 1;
      }
    }
  }

  return out;
}

function computeAdaptiveSeed(rgba, width, height, sx, sy) {
  const r = SEGMENTATION_CONFIG.seedPatchRadius; // 2 => 5x5 patch
  const samples = [];
  let sumL = 0;
  let sumA = 0;
  let sumB = 0;

  for (let dy = -r; dy <= r; dy += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      const nx = sx + dx;
      const ny = sy + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const idx = (ny * width + nx) * 4;
      const lab = rgb255ToLab(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
      samples.push(lab);
      sumL += lab.L;
      sumA += lab.a;
      sumB += lab.b;
    }
  }

  const count = Math.max(1, samples.length);
  const seedLab = { L: sumL / count, a: sumA / count, b: sumB / count };

  // Measure local fabric texture variation (flat backgrounds stay near 0 => 0 bonus)
  let sumDev = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sumDev += deltaELab(seedLab, samples[i]);
  }
  const localMad = sumDev / count;
  const adaptiveBonus =
    localMad > SEGMENTATION_CONFIG.textureNoiseFloor
      ? Math.min(
          SEGMENTATION_CONFIG.maxAdaptiveTolBonus,
          (localMad - SEGMENTATION_CONFIG.textureNoiseFloor) *
            SEGMENTATION_CONFIG.textureBonusScale
        )
      : 0;

  return { seedLab, adaptiveBonus };
}

function runSinglePassRegionGrow({
  rgba,
  edgeMap,
  width,
  height,
  sx,
  sy,
  tolerance,
  maxPrunePasses = null,
}) {
  const total = width * height;
  const rawBin = new Uint8Array(total);

  // 5x5 adaptive seed patch with bounded [0..4.5] local texture bonus
  const { seedLab, adaptiveBonus } = computeAdaptiveSeed(
    rgba,
    width,
    height,
    sx,
    sy
  );
  const effectiveTol = tolerance + adaptiveBonus;

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const startPos = sy * width + sx;
  visited[startPos] = 1;
  rawBin[startPos] = 1;
  queue[tail++] = startPos;

  const stepTol = Math.max(
    SEGMENTATION_CONFIG.stepTolMin,
    Math.min(
      SEGMENTATION_CONFIG.stepTolMax,
      effectiveTol * SEGMENTATION_CONFIG.stepTolRatio
    )
  );
  const edgeFloor = SEGMENTATION_CONFIG.edgeSoftFloor;
  const edgeWeight = SEGMENTATION_CONFIG.edgePenaltyWeight;
  const edgeHardStop = SEGMENTATION_CONFIG.edgeHardStop;

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % width;
    const y = (pos - x) / width;
    const currIdx = pos * 4;
    const currLab = rgb255ToLab(
      rgba[currIdx],
      rgba[currIdx + 1],
      rgba[currIdx + 2]
    );

    const neighbors = [
      x > 0 ? pos - 1 : -1,
      x < width - 1 ? pos + 1 : -1,
      y > 0 ? pos - width : -1,
      y < height - 1 ? pos + width : -1,
    ];

    for (let i = 0; i < 4; i += 1) {
      const nPos = neighbors[i];
      if (nPos < 0 || visited[nPos]) continue;

      const nIdx = nPos * 4;
      const nLab = rgb255ToLab(rgba[nIdx], rgba[nIdx + 1], rgba[nIdx + 2]);
      const nEdge = edgeMap ? edgeMap[nPos] : 0;

      const stepDistRaw = deltaELab(currLab, nLab);

      // Only apply hard edge barrier when there is an actual color/lightness transition
      if (stepDistRaw >= 4 && nEdge >= edgeHardStop) {
        visited[nPos] = 1;
        continue;
      }

      // Shadow-aware distance applies ONLY to cumulative seedDist (smooth cylindrical
      // shading across a sleeve); single-pixel stepDist stays strict to stop at seams.
      const seedDist = deltaEShadowAware(seedLab, nLab, nEdge);
      const stepDist = stepDistRaw;

      const edgePenalty =
        stepDistRaw >= 2.5 && nEdge > edgeFloor
          ? (nEdge - edgeFloor) * edgeWeight
          : 0;

      if (seedDist <= effectiveTol && stepDist + edgePenalty <= stepTol) {
        visited[nPos] = 1;
        rawBin[nPos] = 1;
        queue[tail++] = nPos;
      } else if (seedDist > effectiveTol) {
        visited[nPos] = 1;
      }
    }
  }

  // Prune thin inter-garment leak bridges & keep only the seed's connected component
  const filteredBin = pruneBridgesAndFilterComponent(
    rawBin,
    width,
    height,
    sx,
    sy,
    maxPrunePasses
  );

  // Fill strictly enclosed small internal holes (never touches outer contour or background)
  const filledBin = fillClosedInternalHoles(filteredBin, width, height);

  // Convert to 0..255 with soft 1px edge feathering
  const nextMask = new Uint8ClampedArray(total);
  for (let i = 0; i < total; i += 1) {
    if (filledBin[i]) nextMask[i] = 255;
  }

  const feathered = new Uint8ClampedArray(nextMask);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const p = y * width + x;
      const sum =
        nextMask[p] * 4 +
        nextMask[p - 1] +
        nextMask[p + 1] +
        nextMask[p - width] +
        nextMask[p + width];
      const avg = Math.round(sum / 8);
      if (nextMask[p] === 255 && avg < 255) {
        feathered[p] = avg;
      } else if (nextMask[p] === 0 && avg >= 96) {
        feathered[p] = Math.min(180, avg);
      }
    }
  }

  return feathered;
}

/**
 * Generates an edge-aware, bridge-pruned, feathered alpha mask from (seedX, seedY)
 * with automatic bounded border-leak tightening.
 * Optionally accepts a precomputed edgeMap so repeated taps stay fast.
 */
export function segmentGarmentFromSeedWithMeta({
  rgba,
  edgeMap = null,
  width,
  height,
  seedX,
  seedY,
  tolerance = SEGMENTATION_CONFIG.defaultTolerance,
  maxPrunePasses = null,
}) {
  if (!rgba || width <= 0 || height <= 0) {
    return {
      mask: new Uint8ClampedArray(0),
      borderLeakDetected: false,
      autoTightened: false,
      usedTolerance: tolerance,
      coverage: 0,
    };
  }

  const sx = Math.max(0, Math.min(width - 1, Math.round(seedX)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(seedY)));
  const activeEdgeMap = edgeMap || computeEdgeMap(rgba, width, height);

  let currentTol = tolerance;
  let mask = runSinglePassRegionGrow({
    rgba,
    edgeMap: activeEdgeMap,
    width,
    height,
    sx,
    sy,
    tolerance: currentTol,
    maxPrunePasses,
  });
  let leakInfo = detectBorderLeak(mask, width, height);
  let autoTightened = false;

  if (leakInfo.isLeak) {
    for (const factor of SEGMENTATION_CONFIG.autoTightenFactors) {
      const tighterTol = Math.max(6, Math.round(tolerance * factor * 10) / 10);
      const retryMask = runSinglePassRegionGrow({
        rgba,
        edgeMap: activeEdgeMap,
        width,
        height,
        sx,
        sy,
        tolerance: tighterTol,
        maxPrunePasses,
      });
      const retryLeak = detectBorderLeak(retryMask, width, height);
      mask = retryMask;
      leakInfo = retryLeak;
      currentTol = tighterTol;
      autoTightened = true;
      if (!retryLeak.isLeak) {
        break;
      }
    }
  }

  return {
    mask,
    borderLeakDetected: leakInfo.isLeak,
    autoTightened,
    usedTolerance: currentTol,
    coverage: leakInfo.coverage,
  };
}

export function segmentGarmentFromSeed(params) {
  return segmentGarmentFromSeedWithMeta(params).mask;
}

/**
 * Computes average CIELAB color inside selected pixels (mask >= 128).
 */
export function computeMaskMeanLab(rgba, mask) {
  if (!rgba || !mask || mask.length === 0) return null;
  let sumL = 0;
  let sumA = 0;
  let sumB = 0;
  let count = 0;
  const step = mask.length > 200000 ? 4 : 1;
  for (let p = 0; p < mask.length; p += step) {
    if (mask[p] < 128) continue;
    const idx = p * 4;
    const lab = rgb255ToLab(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
    sumL += lab.L;
    sumA += lab.a;
    sumB += lab.b;
    count += 1;
  }
  if (count === 0) return null;
  return { L: sumL / count, a: sumA / count, b: sumB / count };
}

/**
 * Computes the fraction of outer image perimeter pixels touched by a mask.
 * Helps detect large background strips even when fewer than 3 corners are hit.
 */
export function computePerimeterTouchRatio(mask, width, height) {
  if (!mask || width < 3 || height < 3) return 0;
  const perimeterTotal = 2 * width + 2 * (height - 2);
  let touched = 0;
  for (let x = 0; x < width; x += 1) {
    if (mask[x] >= 128) touched += 1;
    if (mask[(height - 1) * width + x] >= 128) touched += 1;
  }
  for (let y = 1; y < height - 1; y += 1) {
    if (mask[y * width] >= 128) touched += 1;
    if (mask[y * width + (width - 1)] >= 128) touched += 1;
  }
  return perimeterTotal > 0 ? touched / perimeterTotal : 0;
}

/**
 * Safely adds a newly tapped region to an existing garment mask (Add Area +).
 * - Computes candidate independently using edge-aware CIELAB + bridge pruning + auto-tighten.
 * - Rejects unsafe background-spilling candidates without altering existingMask.
 * - Flags noticeable color differences as a non-blocking warning (allows patterned/multi-color garments).
 */
export function addRegionToMaskWithMeta({
  rgba,
  edgeMap = null,
  existingMask,
  width,
  height,
  seedX,
  seedY,
  tolerance = SEGMENTATION_CONFIG.defaultTolerance,
}) {
  const total = width * height;
  const hasExisting =
    existingMask &&
    existingMask.length === total &&
    existingMask.some((v) => v >= 128);

  const candidateRes = segmentGarmentFromSeedWithMeta({
    rgba,
    edgeMap,
    width,
    height,
    seedX,
    seedY,
    tolerance,
    maxPrunePasses: 1, // Controlled 1-pass bridge pruning ONLY for Add Area +
  });

  // If no selection exists yet, treat Add Area + as a clean initial selection
  if (!hasExisting) {
    return {
      mask: candidateRes.mask,
      merged: true,
      rejected: false,
      rejectReason: null,
      borderLeakDetected: candidateRes.borderLeakDetected,
      autoTightened: candidateRes.autoTightened,
      usedTolerance: candidateRes.usedTolerance,
      coverage: candidateRes.coverage,
      colorDifferenceWarning: false,
      colorDeltaE: 0,
    };
  }

  // Safety check 1: Candidate itself spilled into background
  if (candidateRes.borderLeakDetected) {
    return {
      mask: existingMask,
      merged: false,
      rejected: true,
      rejectReason: 'candidate_border_leak',
      borderLeakDetected: true,
      autoTightened: candidateRes.autoTightened,
      usedTolerance: candidateRes.usedTolerance,
      coverage: detectBorderLeak(existingMask, width, height).coverage,
      colorDifferenceWarning: false,
      colorDeltaE: 0,
    };
  }

  // Safety check 2: Candidate is a large outer background band touching >45% of perimeter
  const perimeterRatio = computePerimeterTouchRatio(
    candidateRes.mask,
    width,
    height
  );
  if (
    perimeterRatio > SEGMENTATION_CONFIG.addMaxBorderEdgeRatio &&
    candidateRes.coverage > SEGMENTATION_CONFIG.addMaxBorderCoverage
  ) {
    return {
      mask: existingMask,
      merged: false,
      rejected: true,
      rejectReason: 'background_band_detected',
      borderLeakDetected: true,
      autoTightened: candidateRes.autoTightened,
      usedTolerance: candidateRes.usedTolerance,
      coverage: detectBorderLeak(existingMask, width, height).coverage,
      colorDifferenceWarning: false,
      colorDeltaE: 0,
    };
  }

  // Build candidate merged mask without mutating existingMask
  const mergedMask = new Uint8ClampedArray(total);
  let addedNewPixels = 0;
  for (let i = 0; i < total; i += 1) {
    const prevVal = existingMask[i];
    const candVal = candidateRes.mask[i];
    if (candVal >= 128 && prevVal < 128) {
      addedNewPixels += 1;
    }
    mergedMask[i] = candVal > prevVal ? candVal : prevVal;
  }

  // Safety check 3: No meaningful new area was added
  if (addedNewPixels < 4) {
    return {
      mask: existingMask,
      merged: false,
      rejected: true,
      rejectReason: 'already_selected',
      borderLeakDetected: false,
      autoTightened: candidateRes.autoTightened,
      usedTolerance: candidateRes.usedTolerance,
      coverage: detectBorderLeak(existingMask, width, height).coverage,
      colorDifferenceWarning: false,
      colorDeltaE: 0,
    };
  }

  // Safety check 4: Merged mask itself must not trigger a border leak
  const mergedLeak = detectBorderLeak(mergedMask, width, height);
  if (mergedLeak.isLeak) {
    return {
      mask: existingMask,
      merged: false,
      rejected: true,
      rejectReason: 'merged_border_leak',
      borderLeakDetected: true,
      autoTightened: candidateRes.autoTightened,
      usedTolerance: candidateRes.usedTolerance,
      coverage: detectBorderLeak(existingMask, width, height).coverage,
      colorDifferenceWarning: false,
      colorDeltaE: 0,
    };
  }

  // Soft, non-blocking color-difference check (allows patterned / multi-color garments)
  const existingLab = computeMaskMeanLab(rgba, existingMask);
  const candidateLab = computeMaskMeanLab(rgba, candidateRes.mask);
  const colorDeltaE =
    existingLab && candidateLab
      ? Math.round(deltaELab(existingLab, candidateLab) * 10) / 10
      : 0;
  const colorDifferenceWarning =
    colorDeltaE > SEGMENTATION_CONFIG.colorDiffWarningThreshold;

  return {
    mask: mergedMask,
    merged: true,
    rejected: false,
    rejectReason: null,
    borderLeakDetected: false,
    autoTightened: candidateRes.autoTightened,
    usedTolerance: candidateRes.usedTolerance,
    coverage: mergedLeak.coverage,
    colorDifferenceWarning,
    colorDeltaE,
  };
}
