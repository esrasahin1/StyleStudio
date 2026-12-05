// Pure, deterministic OKLAB luminance-preserving recoloring engine.
// Preserves fabric folds, shadows, highlights, and micro-texture while
// keeping background and unselected pixels byte-for-byte unchanged.
// Always renders from the immutable original RGBA buffer.

import { hexToRgb } from '../../utils/colorHarmony';
import { normalizeStrictHex } from './contracts';

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(c) {
  const clamped = clamp01(c);
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

/**
 * Converts sRGB channels in [0, 1] to Björn Ottosson's OKLAB color space.
 */
export function rgbToOklab(r, g, b) {
  const lr = srgbToLinear(clamp01(r));
  const lg = srgbToLinear(clamp01(g));
  const lb = srgbToLinear(clamp01(b));

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(Math.max(0, l));
  const m_ = Math.cbrt(Math.max(0, m));
  const s_ = Math.cbrt(Math.max(0, s));

  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

/**
 * Converts OKLAB back to sRGB channels in [0, 1].
 */
export function oklabToRgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  return {
    r: clamp01(linearToSrgb(lr)),
    g: clamp01(linearToSrgb(lg)),
    b: clamp01(linearToSrgb(lb)),
  };
}

export function hexToOklab(hex) {
  const normalized = normalizeStrictHex(hex) || '#792F3D';
  const { r, g, b } = hexToRgb(normalized);
  return rgbToOklab(r, g, b);
}

/**
 * Recolors a single sRGB pixel (0..255) toward targetOklab while preserving
 * local luminance structure (folds, shadows, highlights, fabric texture).
 */
export function recolorPixelOklab(r255, g255, b255, targetOklab, options = {}) {
  const meanMaskL =
    typeof options.meanMaskL === 'number' ? options.meanMaskL : 0.55;
  const strength =
    typeof options.strength === 'number' ? clamp01(options.strength) : 1;

  const src = rgbToOklab(r255 / 255, g255 / 255, b255 / 255);

  // Preserve micro-texture & fold contrast by shifting relative to the garment's
  // average lightness with a bounded, midtone-weighted envelope so black shadows
  // stay deep and specular highlights do not clip.
  const midtoneWeight = Math.sin(Math.PI * clamp01(src.L));
  const desiredShift = (targetOklab.L - meanMaskL) * 0.62;
  const outL = clamp01(src.L + desiredShift * midtoneWeight * strength);

  // Attenuate chroma near pure black / pure white so lighting remains natural.
  const chromaEnvelope = Math.pow(Math.sin(Math.PI * clamp01(outL)), 0.75);
  const targetChromaScale = 0.25 + 0.75 * chromaEnvelope;

  const outA =
    src.a * (1 - strength) + targetOklab.a * targetChromaScale * strength;
  const outB =
    src.b * (1 - strength) + targetOklab.b * targetChromaScale * strength;

  const out = oklabToRgb(outL, outA, outB);
  return [
    Math.round(out.r * 255),
    Math.round(out.g * 255),
    Math.round(out.b * 255),
  ];
}

/**
 * Computes average OKLAB lightness inside the masked region so lightness
 * shifting adapts realistically to light, mid-tone, or dark source garments.
 */
export function computeMeanMaskLightness(originalRgba, maskAlpha) {
  let sumL = 0;
  let weightSum = 0;
  const totalPixels = maskAlpha.length;
  // Sample every 2nd pixel for speed on large working images
  const step = totalPixels > 250000 ? 4 : 1;

  for (let p = 0; p < totalPixels; p += step) {
    const a = maskAlpha[p];
    if (a < 32) continue;
    const idx = p * 4;
    const lab = rgbToOklab(
      originalRgba[idx] / 255,
      originalRgba[idx + 1] / 255,
      originalRgba[idx + 2] / 255
    );
    const w = a / 255;
    sumL += lab.L * w;
    weightSum += w;
  }

  return weightSum > 0 ? sumL / weightSum : 0.55;
}

/**
 * Recolors an RGBA buffer from an IMMUTABLE original buffer + alpha mask (0..255).
 * Returns a brand-new Uint8ClampedArray; never mutates originalRgba.
 */
export function recolorImageBuffer({
  originalRgba,
  maskAlpha,
  targetHex,
  strength = 1,
}) {
  const normalizedHex = normalizeStrictHex(targetHex);
  if (!normalizedHex || !originalRgba || !maskAlpha) {
    return originalRgba ? new Uint8ClampedArray(originalRgba) : null;
  }

  const output = new Uint8ClampedArray(originalRgba);
  const targetOklab = hexToOklab(normalizedHex);
  const meanMaskL = computeMeanMaskLightness(originalRgba, maskAlpha);
  const totalPixels = maskAlpha.length;

  for (let p = 0; p < totalPixels; p += 1) {
    const alpha = maskAlpha[p];
    if (alpha === 0) {
      // Unselected pixels stay byte-for-byte identical to originalRgba
      continue;
    }

    const idx = p * 4;
    const r0 = originalRgba[idx];
    const g0 = originalRgba[idx + 1];
    const b0 = originalRgba[idx + 2];

    const [r1, g1, b1] = recolorPixelOklab(r0, g0, b0, targetOklab, {
      meanMaskL,
      strength,
    });

    if (alpha === 255) {
      output[idx] = r1;
      output[idx + 1] = g1;
      output[idx + 2] = b1;
    } else {
      const t = alpha / 255;
      output[idx] = Math.round(r0 * (1 - t) + r1 * t);
      output[idx + 1] = Math.round(g0 * (1 - t) + g1 * t);
      output[idx + 2] = Math.round(b0 * (1 - t) + b1 * t);
    }
  }

  return output;
}

/**
 * Future-ready multi-layer compositor for Phase 2 (independent recoloring
 * of multiple garment masks in a single pass from the immutable original).
 */
export function recolorMultiLayerBuffer({ originalRgba, layers = [] }) {
  if (!originalRgba) return null;
  const activeLayers = layers.filter(
    (l) => l && l.maskAlpha && normalizeStrictHex(l.targetHex)
  );
  if (activeLayers.length === 0) {
    return new Uint8ClampedArray(originalRgba);
  }

  let current = new Uint8ClampedArray(originalRgba);
  for (const layer of activeLayers) {
    const layerResult = recolorImageBuffer({
      originalRgba,
      maskAlpha: layer.maskAlpha,
      targetHex: layer.targetHex,
      strength: layer.strength ?? 1,
    });
    const totalPixels = layer.maskAlpha.length;
    for (let p = 0; p < totalPixels; p += 1) {
      const a = layer.maskAlpha[p];
      if (a === 0) continue;
      const idx = p * 4;
      const t = a / 255;
      current[idx] = Math.round(current[idx] * (1 - t) + layerResult[idx] * t);
      current[idx + 1] = Math.round(
        current[idx + 1] * (1 - t) + layerResult[idx + 1] * t
      );
      current[idx + 2] = Math.round(
        current[idx + 2] * (1 - t) + layerResult[idx + 2] * t
      );
    }
  }
  return current;
}
