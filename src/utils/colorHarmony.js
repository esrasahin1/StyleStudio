import { evaluatePalettePersonalCompatibility } from './personalColor';

export function canonicalHex(hex) {
  if (typeof hex !== 'string') {
    return '#000000';
  }
  const clean = hex.trim().replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{3}$/.test(clean)) {
    return (
      '#' +
      clean
        .split('')
        .map((ch) => ch + ch)
        .join('')
    );
  }
  if (/^[0-9A-F]{6}$/.test(clean)) {
    return `#${clean}`;
  }
  return '#000000';
}

export function hexToRgb(hex) {
  const full = canonicalHex(hex).slice(1);
  const num = parseInt(full, 16);
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

export function rgbToHex(r, g, b) {
  const toByte = (v) =>
    Math.max(0, Math.min(255, Math.round(v * 255)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

export function hsvToHex(h, s, v) {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const val = Math.max(0, Math.min(100, v)) / 100;

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let r = 0;
  let g = 0;
  let b = 0;

  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  return rgbToHex(r + m, g + m, b + m);
}

export function hexToHsv(hex) {
  const { r, g, b } = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) {
      h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    } else if (max === g) {
      h = ((b - r) / d + 2) * 60;
    } else {
      h = ((r - g) / d + 4) * 60;
    }
  }

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;

  return {
    h: Math.round(h) % 360,
    s: Math.round(s),
    v: Math.round(v),
  };
}

function rgbToHsl({ r, g, b }) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;

  if (d === 0) {
    return { h: 0, s: 0, l: l * 100 };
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
    h: (h * 60) % 360,
    s: s * 100,
    l: l * 100,
  };
}

function deriveTemperature(hsl, treatedAsNeutral) {
  if (treatedAsNeutral) {
    return 'neutral';
  }
  if (hsl.h < 75 || hsl.h >= 300) {
    return 'warm';
  }
  return 'cool';
}

function hueDistance(h1, h2) {
  const diff = Math.abs(h1 - h2) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/**
 * Rule-based, explainable styling harmony evaluator for 2-5 selected colors.
 * Supports both predefined palette entries and arbitrary HEX colors.
 */
export function evaluateColorHarmony(colors) {
  if (!Array.isArray(colors) || colors.length < 2) {
    return null;
  }

  const analyzed = colors.map((color) => {
    const normalizedHex = canonicalHex(color.hex);
    const hsl = rgbToHsl(hexToRgb(normalizedHex));
    const treatedAsNeutral =
      Boolean(color.isNeutral) || hsl.s < 16 || hsl.l > 91 || hsl.l < 14;
    const temp =
      color.temp === 'warm' || color.temp === 'cool' || color.temp === 'neutral'
        ? color.temp
        : deriveTemperature(hsl, treatedAsNeutral);
    return {
      ...color,
      hex: normalizedHex,
      name: color.name || normalizedHex,
      hsl,
      treatedAsNeutral,
      temp,
    };
  });

  const neutrals = analyzed.filter((c) => c.treatedAsNeutral);
  const accents = analyzed.filter((c) => !c.treatedAsNeutral);

  let score = 58;
  const reasons = [];

  // 1. Hue relationship among chromatic (accent) colors
  if (accents.length === 0) {
    score += 24;
    reasons.push(
      'All-neutral palette: timeless tonal neutrals naturally harmonize with minimal visual friction.'
    );
  } else if (accents.length === 1) {
    score += 26;
    reasons.push(
      `Neutral + single accent (${accents[0].name}): a classic editorial formula that lets one focal color shine.`
    );
  } else {
    const pairwiseDists = [];
    for (let i = 0; i < accents.length; i += 1) {
      for (let j = i + 1; j < accents.length; j += 1) {
        pairwiseDists.push(hueDistance(accents[i].hsl.h, accents[j].hsl.h));
      }
    }
    const maxDist = Math.max(...pairwiseDists);
    const minDist = Math.min(...pairwiseDists);
    const avgDist =
      pairwiseDists.reduce((sum, val) => sum + val, 0) / pairwiseDists.length;

    if (maxDist <= 28) {
      score += 22;
      reasons.push(
        'Monochromatic / closely related hues create a calm, cohesive tonal flow.'
      );
    } else if (maxDist <= 72) {
      score += 20;
      reasons.push(
        'Analogous hue neighborhood: neighboring colors on the wheel transition smoothly together.'
      );
    } else if (accents.length === 2 && avgDist >= 140 && avgDist <= 180) {
      score += 18;
      reasons.push(
        'Complementary contrast: opposite hues energize each other and create deliberate visual interest.'
      );
    } else if (accents.length === 3 && minDist >= 85 && maxDist <= 155) {
      score += 15;
      reasons.push(
        'Triadic-style balance: three spaced hues create a vibrant, editorial statement.'
      );
    } else if (accents.length >= 4 && neutrals.length === 0) {
      score -= 10;
      reasons.push(
        'Many competing accent hues without a neutral anchor can feel visually busy.'
      );
    } else {
      score += 8;
      reasons.push(
        'Eclectic hue mix: wide hue spacing creates bold contrast that works best when one shade leads.'
      );
    }
  }

  // 2. Neutral anchoring
  if (accents.length >= 2 && neutrals.length >= 1) {
    score += 8;
    reasons.push(
      `Neutral grounding (${neutrals.map((n) => n.name).join(', ')}) softens stronger hues and makes the pairing easier to wear.`
    );
  } else if (accents.length >= 3 && neutrals.length === 0) {
    score -= 6;
    reasons.push(
      'Adding a neutral like Ivory, Sand, or Charcoal could give the eye a resting point.'
    );
  }

  // 3. Lightness / value contrast
  const lightnessValues = analyzed.map((c) => c.hsl.l);
  const lightnessSpread =
    Math.max(...lightnessValues) - Math.min(...lightnessValues);

  if (lightnessSpread >= 32 && lightnessSpread <= 78) {
    score += 9;
    reasons.push(
      'Balanced light-to-dark contrast adds clear depth and silhouette definition.'
    );
  } else if (lightnessSpread < 16) {
    score -= 5;
    reasons.push(
      'Very similar lightness levels across all shades can look flat unless paired with varied fabric textures.'
    );
  } else if (lightnessSpread > 78) {
    score += 5;
    reasons.push(
      'High light-to-dark contrast creates a crisp, graphic look.'
    );
  }

  // 4. Temperature cohesion
  const temps = new Set(
    analyzed.map((c) => c.temp).filter((t) => t === 'warm' || t === 'cool')
  );
  if (temps.size === 1) {
    const onlyTemp = Array.from(temps)[0];
    score += 5;
    reasons.push(
      `Consistent ${onlyTemp} undertone keeps the overall mood unified.`
    );
  } else if (temps.size === 2 && neutrals.length >= 1) {
    score += 3;
    reasons.push(
      'Warm and cool tones are bridged smoothly by your neutral shade.'
    );
  }

  // 5. Saturation harmony
  const highSatCount = analyzed.filter((c) => c.hsl.s >= 52).length;
  if (highSatCount >= 3) {
    score -= 9;
    reasons.push(
      'Multiple highly saturated shades compete for attention—try letting one lead as an accent.'
    );
  } else if (highSatCount === 1 && analyzed.length >= 3) {
    score += 4;
    reasons.push(
      'One richer focal tone surrounded by softer shades feels intentional and refined.'
    );
  }

  const finalScore = Math.max(18, Math.min(98, Math.round(score)));

  let label = 'Creative Tension';
  let styleTip =
    'Try using the quietest shade as 70% of your outfit and reserve the boldest color for a bag, scarf, or shoe.';

  if (finalScore >= 88) {
    label = 'Editorial Harmony';
    styleTip =
      'This palette feels runway-ready. Use your lightest or deepest tone for tailored layers and echo the accent subtly.';
  } else if (finalScore >= 76) {
    label = 'Refined Balance';
    styleTip =
      'Well-proportioned combination. Let two tones anchor your silhouette and keep the remaining shade as a deliberate detail.';
  } else if (finalScore >= 62) {
    label = 'Expressive Mix';
    styleTip =
      'Playful contrast with personality. Balancing proportions—such as pairing a solid base with smaller accent pieces—keeps it polished.';
  }

  return {
    score: finalScore,
    label,
    reasons: reasons.slice(0, 4),
    styleTip,
    disclaimer:
      'Playful rule-based styling score for inspiration—not a scientific or definitive color measurement.',
  };
}

// ============================================================================
// THREE-LAYER COLOR SCORING SYSTEM (Pure, Independent Evaluators)
// Layer 1: scoreColorTheory(colors)           -> Objective color-wheel theory
// Layer 2: scoreFashionHarmony(colors)        -> Practical outfit coordination
// Layer 3: evaluatePalettePersonalCompatibility(colors, savedProfile)
// Orchestrator: evaluateThreeLayerHarmony(colors, savedProfile)
// ============================================================================

const STRICT_HEX_PATTERN = /^#?([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

function isCanonicalFashionNeutral(hsl) {
  if (hsl.s < 16 || hsl.l > 91 || hsl.l < 14) {
    return true;
  }
  // Classic low-chroma warm earth neutrals (e.g. Sand #D5C5B2, Espresso #604638)
  return hsl.h >= 15 && hsl.h <= 50 && hsl.s <= 34 && hsl.l >= 20 && hsl.l <= 85;
}

/**
 * Validates and normalizes 2–5 distinct colors (accepting HEX strings or { hex } objects)
 * without mutating the caller's array or objects.
 * Returns null on invalid HEX, unsupported count, or duplicate canonical HEX values.
 */
function normalizeScoringPalette(colors) {
  if (!Array.isArray(colors) || colors.length < 2 || colors.length > 5) {
    return null;
  }

  const parsed = [];
  const seenHexes = new Set();
  for (const item of colors) {
    const rawHex =
      typeof item === 'string'
        ? item
        : item && typeof item === 'object' && typeof item.hex === 'string'
          ? item.hex
          : null;

    if (!rawHex || !STRICT_HEX_PATTERN.test(rawHex.trim())) {
      return null;
    }

    const hex = canonicalHex(rawHex);
    if (seenHexes.has(hex)) {
      return null;
    }
    seenHexes.add(hex);

    const hsl = rgbToHsl(hexToRgb(hex));
    const isAchromatic = hsl.s < 12 || hsl.l > 93 || hsl.l < 10;
    const isFashionNeutral = isCanonicalFashionNeutral(hsl);
    const temp = deriveTemperature(hsl, isFashionNeutral);

    parsed.push({
      hex,
      name:
        item && typeof item === 'object' && typeof item.name === 'string' && item.name.trim()
          ? item.name.trim()
          : hex,
      hsl,
      isAchromatic,
      isFashionNeutral,
      temp,
    });
  }

  return parsed;
}

/**
 * Layer 1 — Objective Color Theory Score (0–100).
 * Evaluates pure color relationships without fashion wearability or neutral-anchoring penalties:
 * - Hue relationship geometry: up to 50 pts
 * - Lightness / value distribution: up to 26 pts
 * - Saturation / chroma balance: up to 24 pts
 */
export function scoreColorTheory(colors) {
  const palette = normalizeScoringPalette(colors);
  if (!palette) {
    return null;
  }

  const chromatic = palette.filter((c) => !c.isAchromatic);
  const reasons = [];

  // 1. Hue relationship geometry (0..50 pts)
  let huePoints = 30;
  let relationship = 'eclectic';

  if (chromatic.length === 0) {
    huePoints = 42;
    relationship = 'achromatic';
    reasons.push(
      'Achromatic tonal relationship relies cleanly on light-to-dark luminance steps.'
    );
  } else if (chromatic.length === 1) {
    huePoints = 46;
    relationship = 'single-hue';
    reasons.push(
      'Single-hue chromatic focus with clean achromatic value support.'
    );
  } else {
    const dists = [];
    for (let i = 0; i < chromatic.length; i += 1) {
      for (let j = i + 1; j < chromatic.length; j += 1) {
        dists.push(hueDistance(chromatic[i].hsl.h, chromatic[j].hsl.h));
      }
    }
    const maxDist = Math.max(...dists);
    const minDist = Math.min(...dists);
    const avgDist = dists.reduce((acc, v) => acc + v, 0) / dists.length;
    const sortedDists = [...dists].sort((a, b) => a - b);

    const isSplitComplementary =
      chromatic.length === 3 &&
      sortedDists[0] <= 65 &&
      sortedDists[1] >= 135 &&
      sortedDists[2] >= 135;

    let isTetradic = false;
    if (chromatic.length === 4) {
      const sortedHues = chromatic.map((c) => c.hsl.h).sort((a, b) => a - b);
      const circularGaps = [
        sortedHues[1] - sortedHues[0],
        sortedHues[2] - sortedHues[1],
        sortedHues[3] - sortedHues[2],
        sortedHues[0] + 360 - sortedHues[3],
      ];
      const maxGap = Math.max(...circularGaps);
      const minGap = Math.min(...circularGaps);
      const oppositePair1 = hueDistance(sortedHues[0], sortedHues[2]);
      const oppositePair2 = hueDistance(sortedHues[1], sortedHues[3]);
      isTetradic =
        minGap >= 40 &&
        maxGap <= 135 &&
        oppositePair1 >= 150 &&
        oppositePair2 >= 150;
    }

    if (maxDist <= 22) {
      huePoints = 48;
      relationship = 'monochromatic';
      reasons.push(
        'Monochromatic hue relationship (≤22° spread) establishes tight chromatic unity.'
      );
    } else if (maxDist <= 68) {
      huePoints = 46;
      relationship = 'analogous';
      reasons.push(
        'Analogous hue relationship (neighboring wheel hues within 68°) transitions smoothly.'
      );
    } else if (chromatic.length === 2 && avgDist >= 150 && avgDist <= 180) {
      huePoints = 48;
      relationship = 'complementary';
      reasons.push(
        'Complementary hue relationship (~180° opposite) creates textbook chromatic balance.'
      );
    } else if (chromatic.length === 3 && minDist >= 90 && maxDist <= 150) {
      huePoints = 46;
      relationship = 'triadic';
      reasons.push(
        'Triadic hue relationship (~120° spacing) delivers balanced three-way wheel symmetry.'
      );
    } else if (isSplitComplementary) {
      huePoints = 44;
      relationship = 'split-complementary';
      reasons.push(
        'Split-complementary hue relationship pairs opposition with two flanking wheel neighbors.'
      );
    } else if (isTetradic) {
      huePoints = 42;
      relationship = 'tetradic';
      reasons.push(
        'Tetradic four-point wheel distribution balances two opposing hue pairs across the circle.'
      );
    } else if (chromatic.length === 2 && avgDist >= 110 && avgDist < 150) {
      huePoints = 38;
      relationship = 'near-complementary';
      reasons.push(
        'Wide near-complementary hue spacing creates lively chromatic contrast.'
      );
    } else {
      huePoints = chromatic.length >= 4 ? 24 : 28;
      relationship = 'eclectic';
      reasons.push(
        'Irregular hue spacing sits outside classic wheel geometries, increasing chromatic tension.'
      );
    }
  }

  // 2. Lightness / value distribution (0..26 pts)
  const lightnessValues = palette.map((c) => c.hsl.l);
  const lightnessSpread =
    Math.max(...lightnessValues) - Math.min(...lightnessValues);

  let lightnessPoints = 18;
  if (lightnessSpread >= 28 && lightnessSpread <= 80) {
    lightnessPoints = 25;
    reasons.push(
      'Well-distributed light-to-dark value range provides clear visual separation.'
    );
  } else if (lightnessSpread > 80) {
    lightnessPoints = 22;
    reasons.push(
      'Wide value range creates crisp high-contrast tonal separation.'
    );
  } else if (lightnessSpread >= 15) {
    lightnessPoints = 17;
    reasons.push(
      'Moderate lightness range creates soft, subtle value steps.'
    );
  } else {
    lightnessPoints = 9;
    reasons.push(
      'Narrow lightness spread (<15%) reduces value separation between colors.'
    );
  }

  // 3. Saturation / chroma balance (0..24 pts)
  const satValues = palette.map((c) => c.hsl.s);
  const satSpread = Math.max(...satValues) - Math.min(...satValues);
  const extremeSatCount = palette.filter((c) => c.hsl.s >= 82).length;

  let saturationPoints = 20;
  if (extremeSatCount >= 3) {
    saturationPoints = 11;
    reasons.push(
      'Three or more extreme-saturation colors compete simultaneously without chroma hierarchy.'
    );
  } else if (extremeSatCount === 2 && palette.length <= 2 && satSpread < 12) {
    saturationPoints = 18;
    reasons.push(
      'Dual high-chroma shades carry intense visual energy.'
    );
  } else if (satSpread >= 18 || extremeSatCount <= 1) {
    saturationPoints = 23;
    reasons.push(
      'Balanced saturation distribution maintains clear chromatic hierarchy.'
    );
  } else {
    saturationPoints = 20;
    reasons.push(
      'Moderate saturation contrast keeps chroma vivid without overwhelming the palette.'
    );
  }

  const score = Math.max(
    0,
    Math.min(100, Math.round(huePoints + lightnessPoints + saturationPoints))
  );

  let label = 'High Chromatic Tension';
  if (score >= 86) {
    label = 'Classic Color Theory';
  } else if (score >= 72) {
    label = 'Balanced Relationships';
  } else if (score >= 56) {
    label = 'Expressive Contrast';
  }

  return {
    score,
    label,
    relationship,
    reasons: reasons.slice(0, 3),
  };
}

/**
 * Layer 2 — Fashion Harmony Score (0–100).
 * Evaluates practical clothing wearability and outfit coordination without claiming
 * to measure actual 60/30/10 garment area ratios:
 * - Neutral & accent balance: up to 32 pts
 * - Practical saturation restraint: up to 24 pts
 * - Warm/cool coordination & neutral bridging: up to 22 pts
 * - Practical dominant/secondary/accent structure potential: up to 22 pts
 */
export function scoreFashionHarmony(colors) {
  const palette = normalizeScoringPalette(colors);
  if (!palette) {
    return null;
  }

  const neutrals = palette.filter((c) => c.isFashionNeutral);
  const accents = palette.filter((c) => !c.isFashionNeutral);
  const reasons = [];

  // 1. Neutral & accent balance (0..32 pts)
  let accentMaxHueDist = 0;
  if (accents.length >= 2) {
    for (let i = 0; i < accents.length; i += 1) {
      for (let j = i + 1; j < accents.length; j += 1) {
        accentMaxHueDist = Math.max(
          accentMaxHueDist,
          hueDistance(accents[i].hsl.h, accents[j].hsl.h)
        );
      }
    }
  }
  const highSatCount = palette.filter((c) => c.hsl.s >= 55).length;
  const vividCount = palette.filter((c) => c.hsl.s >= 75).length;

  let balancePoints = 20;
  if (accents.length === 0) {
    balancePoints = 30;
    reasons.push(
      'All-neutral palette coordinates effortlessly across tailored layers and textures.'
    );
  } else if (neutrals.length >= 1 && accents.length === 1) {
    balancePoints = 32;
    reasons.push(
      'Neutral grounding with one focal accent is a highly wearable everyday outfit balance.'
    );
  } else if (neutrals.length >= 1 && accents.length === 2) {
    balancePoints = 28;
    reasons.push(
      'Neutral support steadies two accent shades for practical outfit coordination.'
    );
  } else if (neutrals.length === 0 && accents.length >= 2 && accentMaxHueDist <= 28 && highSatCount <= 1) {
    balancePoints = 28;
    reasons.push(
      'Cohesive tonal shades within one color family layer cleanly without needing separate neutrals.'
    );
  } else if (neutrals.length >= 1 && accents.length >= 3) {
    balancePoints = 20;
    reasons.push(
      'Multiple accents with neutral support work best when secondary accents stay compact.'
    );
  } else if (neutrals.length === 0 && accents.length === 2) {
    balancePoints = 19;
    reasons.push(
      'Two chromatic pieces without a neutral anchor create a bold color-blocked look.'
    );
  } else {
    balancePoints = 10;
    reasons.push(
      'Three or more chromatic colors without a grounding neutral can feel busy in real outfits.'
    );
  }

  // 2. Practical saturation restraint (0..24 pts)

  let satPoints = 20;
  if (highSatCount <= 1) {
    satPoints = 24;
    reasons.push(
      'Restrained saturation keeps the combination refined and easy to style.'
    );
  } else if (highSatCount === 2 && vividCount <= 1) {
    satPoints = 19;
  } else {
    satPoints = 9;
    reasons.push(
      'Multiple highly saturated shades compete for attention—try keeping one as a smaller detail.'
    );
  }

  // 3. Warm/cool coordination & neutral bridging (0..22 pts)
  const chromaticTemps = new Set(
    palette.map((c) => c.temp).filter((t) => t === 'warm' || t === 'cool')
  );
  let tempPoints = 18;
  if (chromaticTemps.size <= 1) {
    tempPoints = 22;
  } else if (neutrals.length >= 1) {
    tempPoints = 18;
    reasons.push(
      'Neutral pieces bridge warm and cool clothing tones smoothly.'
    );
  } else {
    tempPoints = 10;
    reasons.push(
      'Mixing warm and cool shades without a neutral bridge increases visual friction.'
    );
  }

  // 4. Practical dominant/secondary/accent structure potential (0..22 pts)
  const lightnessValues = palette.map((c) => c.hsl.l);
  const lightnessSpread =
    Math.max(...lightnessValues) - Math.min(...lightnessValues);
  const hasCalmBase = palette.some((c) => c.isFashionNeutral || c.hsl.s <= 35);
  const hasDepthStep = lightnessSpread >= 24;
  const hasFocalContrast =
    palette.length >= 2 && (accents.length >= 1 || lightnessSpread >= 35);

  let structurePoints = 15;
  if (hasCalmBase && hasDepthStep && hasFocalContrast) {
    structurePoints = 22;
    reasons.push(
      'Palette naturally supports a calm base, supporting layer, and focal accent structure.'
    );
  } else if (hasCalmBase || hasDepthStep) {
    structurePoints = 15;
  } else {
    structurePoints = 8;
    reasons.push(
      'Lacks a quiet grounding shade to anchor larger garments like coats or trousers.'
    );
  }

  const score = Math.max(
    0,
    Math.min(100, Math.round(balancePoints + satPoints + tempPoints + structurePoints))
  );

  let label = 'Challenging to Coordinate';
  let styleTip =
    'Anchor the outfit with a quiet neutral base garment and keep the boldest shade to a bag, scarf, or shoe.';

  if (score >= 86) {
    label = 'Editorial Wearability';
    styleTip =
      'Ready to wear as a cohesive outfit—let your calmest shade lead larger pieces and repeat the accent subtly.';
  } else if (score >= 72) {
    label = 'Polished Outfit Balance';
    styleTip =
      'Well-balanced for real clothing—pair your quietest shade on trousers or outerwear with a focused accent piece.';
  } else if (score >= 56) {
    label = 'Bold Styling Mix';
    styleTip =
      'Intentional styling works best here: use clean silhouettes and let one shade take the largest visual role.';
  }

  return {
    score,
    label,
    reasons: reasons.slice(0, 3),
    styleTip,
  };
}

/**
 * Three-Layer Scoring Orchestrator.
 * Computes Color Theory, Fashion Harmony, and Personal Style Compatibility independently.
 * - When a valid Personal Color profile is available:
 *   overallSummary.score = round(0.35 * colorTheory + 0.40 * fashionHarmony + 0.25 * personalCompatibility)
 * - When no valid profile is available:
 *   overallSummary.score = round(0.45 * colorTheory + 0.55 * fashionHarmony)
 *   (missing personalCompatibility is NEVER treated as 0 or 50).
 */
export function evaluateThreeLayerHarmony(colors, savedProfile = null) {
  const colorTheory = scoreColorTheory(colors);
  const fashionHarmony = scoreFashionHarmony(colors);
  if (!colorTheory || !fashionHarmony) {
    return null;
  }

  const personalCompatibility = evaluatePalettePersonalCompatibility(
    colors,
    savedProfile
  );
  const personalIncluded = Boolean(
    personalCompatibility &&
      personalCompatibility.available &&
      typeof personalCompatibility.score === 'number'
  );

  const weights = personalIncluded
    ? { colorTheory: 0.35, fashionHarmony: 0.4, personalCompatibility: 0.25 }
    : { colorTheory: 0.45, fashionHarmony: 0.55, personalCompatibility: 0 };

  const summaryScore = personalIncluded
    ? Math.round(
        colorTheory.score * weights.colorTheory +
          fashionHarmony.score * weights.fashionHarmony +
          personalCompatibility.score * weights.personalCompatibility
      )
    : Math.round(
        colorTheory.score * weights.colorTheory +
          fashionHarmony.score * weights.fashionHarmony
      );

  let summaryLabel = 'Creative Tension';
  if (summaryScore >= 86) {
    summaryLabel = 'Editorial Harmony';
  } else if (summaryScore >= 74) {
    summaryLabel = 'Refined Balance';
  } else if (summaryScore >= 60) {
    summaryLabel = 'Expressive Mix';
  }

  return {
    colorTheory,
    fashionHarmony,
    personalCompatibility,
    overallSummary: {
      score: Math.max(0, Math.min(100, summaryScore)),
      label: summaryLabel,
      personalCompatibilityIncluded: personalIncluded,
      weights,
      disclaimer:
        'Rule-based styling guidance separating objective color theory, practical outfit harmony, and optional personal color preferences—not a scientific measurement.',
    },
  };
}
