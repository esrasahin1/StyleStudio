// Pure, deterministic Color Harmony generator for Monochromatic, Analogous,
// Complementary, and Triadic palettes with real-world outfit role mapping.
// Designed for standalone use and future Personal Color Analysis, My Wardrobe,
// and Outfit Studio integrations. Does NOT modify evaluateColorHarmony.

import { OUTFIT_ROLE_TEMPLATES } from '../data/colorHarmonyGuideData';
import { canonicalHex, hexToRgb, rgbToHex } from './colorHarmony';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function wrapHue(deg) {
  return ((Math.round(deg) % 360) + 360) % 360;
}

export function rgbToHsl({ r, g, b }) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;

  if (d === 0) {
    return { h: 0, s: 0, l: Math.round(l * 100) };
  }

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  switch (max) {
    case r:
      h = (g - b) / d + (g < b ? 6 : 0);
      break;
    case g:
      h = (b - r) / d + 2;
      break;
    default:
      h = (r - g) / d + 4;
      break;
  }

  return {
    h: wrapHue(h * 60),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToHex(h, s, l) {
  const hue = wrapHue(h) / 360;
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;

  if (sat === 0) {
    return rgbToHex(light, light, light);
  }

  const hueToChannel = (p, q, t) => {
    let wrapped = t;
    if (wrapped < 0) wrapped += 1;
    if (wrapped > 1) wrapped -= 1;
    if (wrapped < 1 / 6) return p + (q - p) * 6 * wrapped;
    if (wrapped < 1 / 2) return q;
    if (wrapped < 2 / 3) return p + (q - p) * (2 / 3 - wrapped) * 6;
    return p;
  };

  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;

  const r = hueToChannel(p, q, hue + 1 / 3);
  const g = hueToChannel(p, q, hue);
  const b = hueToChannel(p, q, hue - 1 / 3);

  return rgbToHex(r, g, b);
}

/**
 * Produces a human-friendly fashion color name and temperature label for any HEX.
 */
export function describeHexColor(hex) {
  const normalized = canonicalHex(hex);
  const hsl = rgbToHsl(hexToRgb(normalized));
  const { h, s, l } = hsl;

  if (l >= 92) {
    return {
      name: s >= 8 && h >= 20 && h <= 65 ? 'Warm Ivory' : 'Soft Alabaster',
      temperature: s >= 8 && h >= 20 && h <= 65 ? 'warm' : 'neutral',
      isNeutral: true,
      hsl,
    };
  }
  if (l <= 14) {
    return {
      name: s >= 14 && (h < 50 || h >= 330) ? 'Deep Espresso' : 'Soft Charcoal',
      temperature: s >= 14 && (h < 50 || h >= 330) ? 'warm' : 'neutral',
      isNeutral: true,
      hsl,
    };
  }
  if (s <= 11) {
    if (l >= 72) return { name: 'Warm Stone', temperature: 'neutral', isNeutral: true, hsl };
    if (l >= 45) return { name: 'Muted Taupe', temperature: 'neutral', isNeutral: true, hsl };
    return { name: 'Slate Grey', temperature: 'neutral', isNeutral: true, hsl };
  }

  let family = 'Rose';
  if (h < 14 || h >= 342) {
    family = l < 42 ? 'Burgundy' : l > 68 ? 'Blush' : 'Crimson';
  } else if (h < 28) {
    family = l < 42 ? 'Rust' : l > 68 ? 'Peach' : 'Terracotta';
  } else if (h < 46) {
    family = l < 36 ? 'Espresso' : l > 72 ? 'Cream' : s < 38 ? 'Sand' : 'Camel';
  } else if (h < 68) {
    family = l < 44 ? 'Olive' : l > 70 ? 'Butter' : 'Ochre';
  } else if (h < 105) {
    family = l < 42 ? 'Moss' : s < 28 ? 'Sage' : 'Olive';
  } else if (h < 162) {
    family = l < 38 ? 'Emerald' : l > 68 ? 'Mint' : 'Eucalyptus';
  } else if (h < 200) {
    family = l < 40 ? 'Deep Teal' : l > 68 ? 'Mist Blue' : 'Teal';
  } else if (h < 238) {
    family = l < 34 ? 'Navy' : l > 68 ? 'Ice Blue' : 'Slate Blue';
  } else if (h < 274) {
    family = l < 36 ? 'Indigo' : l > 68 ? 'Periwinkle' : 'Cobalt';
  } else if (h < 312) {
    family = l < 40 ? 'Plum' : l > 68 ? 'Lavender' : 'Amethyst';
  } else {
    family = l < 40 ? 'Wine' : l > 66 ? 'Dusty Rose' : 'Mauve';
  }

  const prefix =
    l >= 74 && !['Cream', 'Blush', 'Butter', 'Mist Blue', 'Ice Blue'].includes(family)
      ? 'Light '
      : l <= 30 && !['Navy', 'Espresso', 'Burgundy', 'Deep Teal'].includes(family)
        ? 'Deep '
        : s <= 30 && !['Sand', 'Sage', 'Dusty Rose'].includes(family)
          ? 'Muted '
          : '';

  const temperature = h < 75 || h >= 300 ? 'warm' : 'cool';

  return {
    name: `${prefix}${family}`.trim(),
    temperature,
    isNeutral: false,
    hsl,
  };
}

function pickBridgeNeutral(baseHsl) {
  const isWarm = baseHsl.h < 75 || baseHsl.h >= 300;
  // If base color is very light, anchor with a deeper neutral; otherwise light neutral
  if (baseHsl.l >= 68) {
    return isWarm ? '#604638' : '#2E343B';
  }
  return isWarm ? '#F5F0E8' : '#EFECE8';
}

function createSlot({ id, role, slotLabel, hex, isBase = false, toneNote = '' }) {
  const normalized = canonicalHex(hex);
  const info = describeHexColor(normalized);
  return {
    id,
    role,
    slotLabel,
    hex: normalized,
    name: info.name,
    temperature: info.temperature,
    isNeutral: info.isNeutral,
    isBase,
    isCustom: false,
    toneNote,
  };
}

/**
 * A. Monochromatic Harmony
 * Single hue family expressed across light tint, mid/base tone, and deep shade.
 */
export function generateMonochromaticHarmony(baseHex) {
  const base = canonicalHex(baseHex);
  const hsl = rgbToHsl(hexToRgb(base));

  // Ensure light, mid, and deep steps remain visibly distinct even at extreme base lightness
  const lightL = hsl.l >= 76 ? clamp(hsl.l - 18, 56, 72) : clamp(hsl.l + 28, 72, 91);
  const lightS = hsl.s < 10 ? hsl.s : clamp(Math.round(hsl.s * 0.58), 12, 46);

  const deepL = hsl.l <= 26 ? clamp(hsl.l + 20, 38, 52) : clamp(hsl.l - 26, 16, 36);
  const deepS = hsl.s < 10 ? hsl.s : clamp(Math.round(hsl.s * 0.88), 16, 68);

  const lightHex = hslToHex(hsl.h, lightS, lightL);
  const deepHex = hslToHex(hsl.h, deepS, deepL);

  const colors = [
    createSlot({
      id: 'mono-light',
      role: 'dominant',
      slotLabel: 'Light Tint',
      hex: lightHex,
      isBase: false,
      toneNote: 'Airy lighter value of the same hue',
    }),
    createSlot({
      id: 'mono-base',
      role: 'secondary',
      slotLabel: 'Base Color',
      hex: base,
      isBase: true,
      toneNote: 'Your selected anchor shade',
    }),
    createSlot({
      id: 'mono-deep',
      role: 'accent',
      slotLabel: 'Deep Shade',
      hex: deepHex,
      isBase: false,
      toneNote: 'Richer grounding depth in the same family',
    }),
  ];

  const neutralHint =
    hsl.s < 12
      ? 'Your base shade is close to neutral—monochromatic styling here relies on light-to-dark value steps and fabric texture.'
      : null;

  return {
    type: 'monochromatic',
    baseHex: base,
    options: {},
    colors,
    neutralHint,
    whyItWorks:
      'All three shades share one hue while stepping smoothly from light to deep, giving the outfit vertical flow and quiet cohesion.',
    templateKey: 'monochromatic',
  };
}

/**
 * B. Analogous Harmony
 * Neighboring hues on the color wheel with adjustable angular spread (20°, 30°, 45°).
 */
export function generateAnalogousHarmony(baseHex, spreadDegrees = 30) {
  const base = canonicalHex(baseHex);
  const hsl = rgbToHsl(hexToRgb(base));
  const spread = [20, 30, 45].includes(spreadDegrees) ? spreadDegrees : 30;

  // Lift saturation slightly for neighbors when base is nearly neutral so wheel neighbors stay legible
  const workingSat = hsl.s < 14 ? 26 : hsl.s;
  const workingLight = clamp(hsl.l, 22, 78);

  const leftHex = hslToHex(
    wrapHue(hsl.h - spread),
    clamp(Math.round(workingSat * 0.82), 18, 68),
    clamp(workingLight + 14, 34, 84)
  );
  const rightHex = hslToHex(
    wrapHue(hsl.h + spread),
    clamp(Math.round(workingSat * 0.92), 20, 74),
    clamp(workingLight - 10, 20, 66)
  );

  const colors = [
    createSlot({
      id: 'analog-left',
      role: 'dominant',
      slotLabel: `Neighbor -${spread}°`,
      hex: leftHex,
      isBase: false,
      toneNote: `Softer neighbor ${spread}° counter-clockwise`,
    }),
    createSlot({
      id: 'analog-base',
      role: 'secondary',
      slotLabel: 'Base Color',
      hex: base,
      isBase: true,
      toneNote: 'Your selected centerpiece shade',
    }),
    createSlot({
      id: 'analog-right',
      role: 'accent',
      slotLabel: `Neighbor +${spread}°`,
      hex: rightHex,
      isBase: false,
      toneNote: `Deeper neighbor ${spread}° clockwise`,
    }),
  ];

  const neutralHint =
    hsl.s < 14
      ? 'Your base color is very muted, so neighboring tones are softly tinted to keep the wheel transition visible.'
      : null;

  return {
    type: 'analogous',
    baseHex: base,
    options: { spreadDegrees: spread },
    colors,
    neutralHint,
    whyItWorks:
      spread <= 20
        ? 'A tight 20° spread stays close to tonal dressing, creating a calm and effortless transition.'
        : spread >= 45
          ? 'A wider 45° spread introduces livelier color movement while keeping shared undertone harmony.'
          : 'A classic 30° spread balances cohesion and variety—easy to layer across coats, knits, and accessories.',
    templateKey: 'analogous',
  };
}

/**
 * C. Complementary Harmony
 * Opposite hue (180°). Supports 'balanced' (neutral anchor + refined accent)
 * and 'high-contrast' (direct opposite energy) comparison modes.
 */
export function generateComplementaryHarmony(baseHex, mode = 'balanced') {
  const base = canonicalHex(baseHex);
  const hsl = rgbToHsl(hexToRgb(base));
  const resolvedMode = mode === 'high-contrast' ? 'high-contrast' : 'balanced';

  const oppositeHue = wrapHue(hsl.h + 180);
  const workingSat = hsl.s < 14 ? 32 : hsl.s;
  const bridgeNeutral = pickBridgeNeutral(hsl);

  const refinedOppositeHex = hslToHex(
    oppositeHue,
    clamp(Math.round(workingSat * 0.78), 22, 66),
    hsl.l < 42 ? clamp(hsl.l + 14, 38, 62) : clamp(hsl.l - 10, 28, 56)
  );

  const boldOppositeHex = hslToHex(
    oppositeHue,
    clamp(Math.max(workingSat, 52), 42, 82),
    clamp(hsl.l < 35 ? 48 : hsl.l > 70 ? 46 : hsl.l, 34, 62)
  );

  const colors =
    resolvedMode === 'balanced'
      ? [
          createSlot({
            id: 'comp-neutral',
            role: 'dominant',
            slotLabel: 'Neutral Anchor',
            hex: bridgeNeutral,
            isBase: false,
            toneNote: 'Calm neutral bridge for everyday wearability',
          }),
          createSlot({
            id: 'comp-base',
            role: 'secondary',
            slotLabel: 'Base Color',
            hex: base,
            isBase: true,
            toneNote: 'Your primary color statement',
          }),
          createSlot({
            id: 'comp-accent',
            role: 'accent',
            slotLabel: 'Opposite Accent',
            hex: refinedOppositeHex,
            isBase: false,
            toneNote: '180° opposite hue softened for an intentional accent',
          }),
        ]
      : [
          createSlot({
            id: 'comp-base',
            role: 'dominant',
            slotLabel: 'Base Color',
            hex: base,
            isBase: true,
            toneNote: 'Leads the silhouette with strong presence',
          }),
          createSlot({
            id: 'comp-bold-opposite',
            role: 'secondary',
            slotLabel: 'Direct Opposite',
            hex: boldOppositeHex,
            isBase: false,
            toneNote: '180° opposite hue at fuller contrast',
          }),
          createSlot({
            id: 'comp-support-neutral',
            role: 'accent',
            slotLabel: 'Grounding Neutral',
            hex: bridgeNeutral,
            isBase: false,
            toneNote: 'Small neutral detail to steady high contrast',
          }),
        ];

  const neutralHint =
    hsl.s < 14
      ? 'Near-neutral base shades have a subtle undertone; the opposite accent is gently boosted so you can see the contrast clearly.'
      : null;

  return {
    type: 'complementary',
    baseHex: base,
    options: { mode: resolvedMode },
    colors,
    neutralHint,
    comparisonNote:
      resolvedMode === 'balanced'
        ? 'Balanced Mode lets a calm neutral carry most of the look while the opposite color appears as a focused accent—easier for everyday dressing.'
        : 'High Contrast Mode puts both opposite colors side by side in larger pieces for bold, graphic energy. Switch to Balanced to compare a softer everyday approach.',
    whyItWorks:
      resolvedMode === 'balanced'
        ? 'Opposite colors bring crisp energy, while the neutral anchor keeps the silhouette refined and easy to wear.'
        : 'Direct 180° opposites amplify each other—best worn with clean tailoring and minimal patterns so the colors stay intentional.',
    templateKey:
      resolvedMode === 'balanced'
        ? 'complementaryBalanced'
        : 'complementaryHighContrast',
  };
}

/**
 * D. Triadic Harmony
 * Three evenly spaced hues (120° apart). Supports 'softened' (wearable everyday
 * editorial balance) and 'vibrant' (clearer three-tone statement) modes.
 */
export function generateTriadicHarmony(baseHex, mode = 'softened') {
  const base = canonicalHex(baseHex);
  const hsl = rgbToHsl(hexToRgb(base));
  const resolvedMode = mode === 'vibrant' ? 'vibrant' : 'softened';

  const workingSat = hsl.s < 14 ? 32 : hsl.s;
  const secondHue = wrapHue(hsl.h + 120);
  const thirdHue = wrapHue(hsl.h + 240);

  const secondHex =
    resolvedMode === 'softened'
      ? hslToHex(
          secondHue,
          clamp(Math.round(workingSat * 0.62), 18, 46),
          clamp(hsl.l >= 60 ? hsl.l - 14 : hsl.l + 14, 34, 74)
        )
      : hslToHex(
          secondHue,
          clamp(Math.max(workingSat, 48), 38, 76),
          clamp(hsl.l, 34, 62)
        );

  const thirdHex =
    resolvedMode === 'softened'
      ? hslToHex(
          thirdHue,
          clamp(Math.round(workingSat * 0.72), 20, 56),
          clamp(hsl.l <= 40 ? hsl.l + 18 : hsl.l - 12, 26, 66)
        )
      : hslToHex(
          thirdHue,
          clamp(Math.max(workingSat, 52), 42, 80),
          clamp(hsl.l <= 36 ? 48 : hsl.l, 32, 62)
        );

  const colors = [
    createSlot({
      id: 'triad-base',
      role: 'dominant',
      slotLabel: 'Base Color',
      hex: base,
      isBase: true,
      toneNote: 'Anchors the three-color balance',
    }),
    createSlot({
      id: 'triad-second',
      role: 'secondary',
      slotLabel: 'Triad +120°',
      hex: secondHex,
      isBase: false,
      toneNote:
        resolvedMode === 'softened'
          ? 'Softened 120° partner for easy layering'
          : 'Clear 120° partner for bold contrast',
    }),
    createSlot({
      id: 'triad-third',
      role: 'accent',
      slotLabel: 'Triad +240°',
      hex: thirdHex,
      isBase: false,
      toneNote: 'Third wheel point reserved for focused accents',
    }),
  ];

  const neutralHint =
    hsl.s < 14
      ? 'Because your base color is near-neutral, the two 120° partner tones are gently tinted to illustrate triadic spacing.'
      : null;

  return {
    type: 'triadic',
    baseHex: base,
    options: { mode: resolvedMode },
    colors,
    neutralHint,
    whyItWorks:
      resolvedMode === 'softened'
        ? 'Softening saturation keeps three evenly spaced colors harmonious and wearable rather than loud.'
        : 'Vibrant triadic hues create expressive energy—keep silhouettes clean and let the third tone stay compact.',
    templateKey: 'triadic',
  };
}

/**
 * Builds practical Dominant / Secondary / Accent garment role guidance
 * using 60/30/10 as a flexible styling suggestion (not a rigid rule).
 */
export function buildOutfitGuidance(harmonyResult) {
  const template =
    OUTFIT_ROLE_TEMPLATES[harmonyResult.templateKey] ||
    OUTFIT_ROLE_TEMPLATES.analogous;

  const byRole = {
    dominant:
      harmonyResult.colors.find((c) => c.role === 'dominant') ||
      harmonyResult.colors[0],
    secondary:
      harmonyResult.colors.find((c) => c.role === 'secondary') ||
      harmonyResult.colors[1],
    accent:
      harmonyResult.colors.find((c) => c.role === 'accent') ||
      harmonyResult.colors[2],
  };

  return {
    roles: [
      {
        key: 'dominant',
        ...template.dominant,
        color: byRole.dominant,
      },
      {
        key: 'secondary',
        ...template.secondary,
        color: byRole.secondary,
      },
      {
        key: 'accent',
        ...template.accent,
        color: byRole.accent,
      },
    ],
    proportionNote:
      'Think of 60 / 30 / 10 as a flexible starting point rather than a strict rule—adjust proportions freely to match your personal style.',
  };
}

/**
 * Unified modular entry point for Color Harmony screen and future
 * Personal Color Analysis, My Wardrobe, and Outfit Studio integrations.
 */
export function generateHarmonyPalette(type, baseHex, options = {}) {
  let result;
  switch (type) {
    case 'monochromatic':
      result = generateMonochromaticHarmony(baseHex);
      break;
    case 'analogous':
      result = generateAnalogousHarmony(baseHex, options.spreadDegrees);
      break;
    case 'complementary':
      result = generateComplementaryHarmony(baseHex, options.mode);
      break;
    case 'triadic':
      result = generateTriadicHarmony(baseHex, options.mode);
      break;
    default:
      result = generateAnalogousHarmony(baseHex, 30);
      break;
  }

  return {
    ...result,
    outfit: buildOutfitGuidance(result),
  };
}

/**
 * Applies user manual HEX overrides on secondary/accent slots while marking
 * edited slots as Custom and refreshing outfit guidance.
 */
export function applyManualOverrides(harmonyPalette, overrides = {}) {
  if (!harmonyPalette || !Array.isArray(harmonyPalette.colors)) {
    return harmonyPalette;
  }

  const hasOverrides = Object.keys(overrides).length > 0;
  if (!hasOverrides) {
    return {
      ...harmonyPalette,
      hasCustomOverrides: false,
    };
  }

  const nextColors = harmonyPalette.colors.map((slot) => {
    const customHex = overrides[slot.id];
    if (!customHex || slot.isBase) {
      return slot;
    }
    const normalized = canonicalHex(customHex);
    const info = describeHexColor(normalized);
    return {
      ...slot,
      hex: normalized,
      name: info.name,
      temperature: info.temperature,
      isNeutral: info.isNeutral,
      isCustom: normalized !== slot.hex,
    };
  });

  const anyCustom = nextColors.some((c) => c.isCustom);
  const updated = {
    ...harmonyPalette,
    colors: nextColors,
    hasCustomOverrides: anyCustom,
  };

  return {
    ...updated,
    outfit: buildOutfitGuidance(updated),
  };
}
