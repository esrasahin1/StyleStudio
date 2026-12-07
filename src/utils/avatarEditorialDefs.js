// Reusable Luxury Editorial SVG lighting definitions, adaptive color shading,
// painterly soft-blur shading filters, and natural adult human landmarks
// for StyleStudio's 2D fashion illustration (Phase 6 Step 6.2A).

import { canonicalizeWardrobeHex } from './wardrobeModel';

export const SILHOUETTE_PARAMS = {
  petite_slim: {
    shoulderW: 29.0,
    bustW: 21.8,
    waistW: 15.6,
    hipW: 25.4,
    thighW: 11.6,
    calfW: 6.6,
    armW: 5.7,
    wristW: 3.4,
    ankleW: 3.9,
  },
  balanced: {
    shoulderW: 32.0,
    bustW: 24.8,
    waistW: 17.6,
    hipW: 28.8,
    thighW: 13.2,
    calfW: 7.4,
    armW: 6.3,
    wristW: 3.7,
    ankleW: 4.2,
  },
  athletic: {
    shoulderW: 35.4,
    bustW: 25.8,
    waistW: 19.8,
    hipW: 28.2,
    thighW: 14.0,
    calfW: 8.0,
    armW: 7.1,
    wristW: 4.0,
    ankleW: 4.4,
  },
  curvy: {
    shoulderW: 31.4,
    bustW: 28.4,
    waistW: 18.6,
    hipW: 34.8,
    thighW: 15.8,
    calfW: 8.3,
    armW: 6.9,
    wristW: 3.8,
    ankleW: 4.4,
  },
  tall_draped: {
    shoulderW: 33.4,
    bustW: 23.8,
    waistW: 17.0,
    hipW: 27.6,
    thighW: 12.3,
    calfW: 7.0,
    armW: 6.0,
    wristW: 3.5,
    ankleW: 4.0,
  },
};

export const HEIGHT_PARAMS = {
  petite: {
    headY: 65,
    shoulderY: 115,
    waistY: 194,
    hipY: 236,
    kneeY: 344,
    ankleY: 446,
    footY: 470,
  },
  average: {
    headY: 56,
    shoulderY: 106,
    waistY: 188,
    hipY: 232,
    kneeY: 352,
    ankleY: 462,
    footY: 488,
  },
  tall: {
    headY: 48,
    shoulderY: 98,
    waistY: 184,
    hipY: 230,
    kneeY: 360,
    ankleY: 476,
    footY: 502,
  },
};

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function hexToRgbBytes(hex) {
  const clean = (canonicalizeWardrobeHex(hex) || '#D5C5B2').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbBytesToHex(r, g, b) {
  const toHex = (v) => clampByte(v).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function getPerceivedLuminance(hex) {
  const { r, g, b } = hexToRgbBytes(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function shadeHex(hex, factor) {
  const { r, g, b } = hexToRgbBytes(hex);
  if (factor < 0) {
    const k = 1 + factor;
    return rgbBytesToHex(r * k, g * k, b * k);
  }
  return rgbBytesToHex(
    r + (255 - r) * factor,
    g + (255 - g) * factor,
    b + (255 - b) * factor
  );
}

/**
 * Resolves adaptive studio lighting colors for any garment so very dark
 * garments (e.g. charcoal/black) preserve visible construction lines and
 * very light garments (e.g. ivory/white) hold crisp shape against the studio backdrop.
 */
export function resolveEditorialGarmentPalette(item, fallbackHex = '#D5C5B2') {
  const rawMain =
    item && item.mainColor && typeof item.mainColor === 'object'
      ? item.mainColor.hex
      : null;
  const fill = canonicalizeWardrobeHex(rawMain) || fallbackHex;
  const lum = getPerceivedLuminance(fill);

  const isVeryDark = lum < 0.22;
  const isVeryLight = lum > 0.82;

  const highlight = isVeryDark
    ? shadeHex(fill, 0.24)
    : isVeryLight
      ? shadeHex(fill, 0.1)
      : shadeHex(fill, 0.2);

  const shadow = isVeryDark
    ? shadeHex(fill, -0.35)
    : isVeryLight
      ? shadeHex(fill, -0.15)
      : shadeHex(fill, -0.22);

  const stroke = isVeryDark
    ? shadeHex(fill, 0.18)
    : isVeryLight
      ? shadeHex(fill, -0.28)
      : shadeHex(fill, -0.34);

  const detailStroke = isVeryDark
    ? shadeHex(fill, 0.28)
    : isVeryLight
      ? shadeHex(fill, -0.24)
      : shadeHex(fill, -0.26);

  let accent = null;
  if (item && Array.isArray(item.secondaryColors)) {
    for (const sec of item.secondaryColors) {
      const hex = canonicalizeWardrobeHex(sec && sec.hex);
      if (hex) {
        accent = hex;
        break;
      }
    }
  }

  return {
    fill,
    highlight,
    shadow,
    stroke,
    detailStroke,
    accent,
    isVeryDark,
    isVeryLight,
  };
}

/**
 * Computes named adult human anatomical landmarks for the 260x520 editorial
 * illustration. Keeps garment alignment anchors reliable while introducing
 * natural ~7.8-head proportions and a subtle editorial stance balance.
 */
export function getAvatarLandmarks(profile, viewAngle = 0) {
  const s =
    SILHOUETTE_PARAMS[profile.bodySilhouette] || SILHOUETTE_PARAMS.balanced;
  const h = HEIGHT_PARAMS[profile.heightPreset] || HEIGHT_PARAMS.average;
  const cx = 130;

  const headRx = 16.8;
  const headRy = 21.8;
  const jawY = h.headY + 10.5;
  const chinY = h.headY + 22.5;
  const neckTopY = h.headY + 18.5;
  const neckY = h.shoulderY - 12;
  const bustY = h.shoulderY + 28;
  const underbustY = h.shoulderY + 42;
  const elbowY = Math.round(h.shoulderY + (h.waistY - h.shoulderY) * 0.86);
  const wristY = h.hipY + 18;
  const handY = wristY + 25;
  const crotchY = h.hipY + 16;
  const midThighY = Math.round(h.hipY + (h.kneeY - h.hipY) * 0.45);
  const calfY = Math.round(h.kneeY + (h.ankleY - h.kneeY) * 0.36);

  // Subtle editorial stance balance (keeps garments aligned while avoiding rigid symmetry)
  const stanceShiftX = 1.2;
  const leftLegX = cx - Math.max(10.5, s.hipW * 0.42) + stanceShiftX * 0.35;
  const rightLegX = cx + Math.max(10.5, s.hipW * 0.42) + stanceShiftX * 0.35;

  return {
    cx,
    viewAngle,
    stanceShiftX,
    ...s,
    ...h,
    headRx,
    headRy,
    jawY,
    chinY,
    neckTopY,
    neckY,
    bustY,
    underbustY,
    elbowY,
    wristY,
    handY,
    crotchY,
    midThighY,
    calfY,
    leftLegX,
    rightLegX,
  };
}

/**
 * Builds deterministic offline SVG <defs> for painterly Luxury Editorial studio
 * lighting, two lightweight shared soft-blur filters (iOS WKWebView-friendly),
 * multi-stop skin/hair depth, and cylindrical garment fabric gradients.
 */
export function buildEditorialDefs({
  skinHex,
  hairHex,
  garmentPalettes = {},
}) {
  const skinLum = getPerceivedLuminance(skinHex);
  const skinHighlight = shadeHex(skinHex, skinLum < 0.35 ? 0.24 : 0.18);
  const skinMidShadow = shadeHex(skinHex, skinLum < 0.35 ? -0.22 : -0.15);
  const skinDeepShadow = shadeHex(skinHex, skinLum < 0.35 ? -0.38 : -0.28);
  const skinLimbShadow = shadeHex(skinHex, skinLum < 0.35 ? -0.3 : -0.22);

  const hairLum = getPerceivedLuminance(hairHex);
  const hairHighlight = shadeHex(hairHex, hairLum < 0.25 ? 0.32 : 0.22);
  const hairShadow = shadeHex(hairHex, hairLum < 0.25 ? -0.35 : -0.26);

  const garmentGradientDefs = Object.entries(garmentPalettes)
    .filter(([, pal]) => Boolean(pal && pal.fill))
    .map(
      ([key, pal]) => `
    <linearGradient id="garmentGrad-${key}" x1="12%" y1="8%" x2="92%" y2="88%">
      <stop offset="0%" stop-color="${pal.highlight}"/>
      <stop offset="46%" stop-color="${pal.fill}"/>
      <stop offset="100%" stop-color="${pal.shadow}"/>
    </linearGradient>`
    )
    .join('');

  return `<defs>
    <!-- Lightweight shared painterly shading filters (2 filters total for fast iOS WKWebView) -->
    <filter id="softPlaneBlur" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="1.55"/>
    </filter>
    <filter id="ambientShadeBlur" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="2.8"/>
    </filter>

    <radialGradient id="studioBg" cx="44%" cy="30%" r="72%">
      <stop offset="0%" stop-color="#FCF9F4"/>
      <stop offset="56%" stop-color="#F4EFE6"/>
      <stop offset="100%" stop-color="#E7DDD0"/>
    </radialGradient>
    <radialGradient id="floorShadow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#4E382C" stop-opacity="0.26"/>
      <stop offset="55%" stop-color="#9A8370" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="#D5C5B2" stop-opacity="0"/>
    </radialGradient>

    <!-- Multi-plane studio skin gradients (warm top-left key light, soft right-side falloff) -->
    <linearGradient id="skinGrad" x1="12%" y1="8%" x2="90%" y2="86%">
      <stop offset="0%" stop-color="${skinHighlight}"/>
      <stop offset="38%" stop-color="${skinHex}"/>
      <stop offset="78%" stop-color="${skinMidShadow}"/>
      <stop offset="100%" stop-color="${skinDeepShadow}"/>
    </linearGradient>
    <radialGradient id="skinFaceGrad" cx="38%" cy="34%" r="64%">
      <stop offset="0%" stop-color="${skinHighlight}"/>
      <stop offset="52%" stop-color="${skinHex}"/>
      <stop offset="86%" stop-color="${skinMidShadow}"/>
      <stop offset="100%" stop-color="${skinDeepShadow}"/>
    </radialGradient>
    <linearGradient id="skinLimbGrad" x1="10%" y1="12%" x2="92%" y2="84%">
      <stop offset="0%" stop-color="${skinHighlight}"/>
      <stop offset="35%" stop-color="${skinHex}"/>
      <stop offset="100%" stop-color="${skinLimbShadow}"/>
    </linearGradient>

    <linearGradient id="hairGrad" x1="20%" y1="0%" x2="82%" y2="100%">
      <stop offset="0%" stop-color="${hairHighlight}"/>
      <stop offset="38%" stop-color="${hairHex}"/>
      <stop offset="100%" stop-color="${hairShadow}"/>
    </linearGradient>
    <linearGradient id="hairBackGrad" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="${hairHex}"/>
      <stop offset="100%" stop-color="${hairShadow}"/>
    </linearGradient>
    <linearGradient id="slipGrad" x1="14%" y1="8%" x2="88%" y2="92%">
      <stop offset="0%" stop-color="#FAF6EF"/>
      <stop offset="48%" stop-color="#EFE7DA"/>
      <stop offset="100%" stop-color="#D9CBB8"/>
    </linearGradient>${garmentGradientDefs}
  </defs>`;
}
