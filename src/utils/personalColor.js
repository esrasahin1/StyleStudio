import {
  PERSONAL_COLOR_CATALOG,
  PERSONAL_COLOR_QUESTIONS,
} from '../data/personalColorData';
import { canonicalHex, hexToRgb } from './colorHarmony';

const FAVORITE_NEUTRAL_MAP = {
  ivory: 'ivory',
  beige: 'sand',
  camel: 'camel',
  brown: 'espresso',
  grey: 'stone_grey',
  black: 'charcoal',
  navy: 'navy',
};

const CHARACTER_LABELS = {
  earthy: 'Earthy & Warm',
  pastel: 'Soft & Pastel',
  muted: 'Muted & Understated',
  vivid: 'Vivid & Expressive',
};

const OUTFIT_CONTRAST_LABELS = {
  soft_tonal: 'Soft Tonal Combinations',
  balanced: 'Balanced Contrast',
  bold_high: 'Bold High-Contrast',
};

const COMBINATION_LABELS = {
  monochromatic: 'Monochromatic Tonal',
  analogous: 'Analogous Flow',
  complementary: 'Complementary Contrast',
  triadic: 'Triadic Editorial',
  balanced: 'Balanced (Neutrals + Accent)',
};

function hueDistance(h1, h2) {
  const diff = Math.abs(h1 - h2) % 360;
  return diff > 180 ? 360 - diff : diff;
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
  if (max === r) {
    h = (g - b) / d + (g < b ? 6 : 0);
  } else if (max === g) {
    h = (b - r) / d + 2;
  } else {
    h = (r - g) / d + 4;
  }
  return { h: (h * 60) % 360, s: s * 100, l: l * 100 };
}

function resolvePhysicalProfile(answers = {}) {
  const basisNotes = [];

  // 1. Undertone resolution (never overclaims when "not_sure")
  let undertone = 'neutral';
  let undertoneLabel = 'Balanced / Neutral-Leaning (Estimated)';
  let undertoneConfidence = 'estimated';
  let undertoneState = answers.undertone === 'not_sure' ? 'uncertain' : 'missing';

  if (answers.undertone === 'warm') {
    undertone = 'warm';
    undertoneLabel = 'Warm-Leaning';
    undertoneConfidence = 'direct';
    undertoneState = 'direct';
    basisNotes.push('Skin undertone selected as Warm-Leaning.');
  } else if (answers.undertone === 'cool') {
    undertone = 'cool';
    undertoneLabel = 'Cool-Leaning';
    undertoneConfidence = 'direct';
    undertoneState = 'direct';
    basisNotes.push('Skin undertone selected as Cool-Leaning.');
  } else if (answers.undertone === 'neutral') {
    undertone = 'neutral';
    undertoneLabel = 'Neutral / Balanced';
    undertoneConfidence = 'direct';
    undertoneState = 'direct';
    basisNotes.push('Skin undertone selected as Neutral / Balanced.');
  } else {
    // Soft cue estimation from hair/eye if undertone was "not_sure" or skipped
    let warmCue = 0;
    let coolCue = 0;
    if (answers.hairColor === 'auburn_red' || answers.hairColor === 'blonde') {
      warmCue += 1;
    }
    if (answers.hairColor === 'silver_grey') {
      coolCue += 1;
    }
    if (answers.eyeColor === 'warm_brown' || answers.eyeColor === 'green_hazel') {
      warmCue += 1;
    }
    if (answers.eyeColor === 'blue_grey') {
      coolCue += 1;
    }

    if (warmCue > coolCue) {
      undertone = 'warm';
      undertoneLabel = 'Balanced, Slightly Warm-Leaning (Estimated)';
      undertoneState = 'estimated';
    } else if (coolCue > warmCue) {
      undertone = 'cool';
      undertoneLabel = 'Balanced, Slightly Cool-Leaning (Estimated)';
      undertoneState = 'estimated';
    } else {
      undertone = 'neutral';
      undertoneLabel = 'Balanced / Neutral-Leaning (Estimated)';
      undertoneState = answers.undertone === 'not_sure' ? 'uncertain' : 'missing';
    }
    basisNotes.push(
      'Skin undertone marked as "Not sure"—kept flexible and gently balanced.'
    );
  }

  // 2. Skin Depth resolution
  let skinDepth = 'medium';
  let skinDepthLabel = 'Medium (Estimated)';
  let skinDepthState = answers.skinDepth === 'not_sure' ? 'uncertain' : 'missing';
  if (answers.skinDepth === 'light') {
    skinDepth = 'light';
    skinDepthLabel = 'Light';
    skinDepthState = 'direct';
    basisNotes.push('Skin depth selected as Light.');
  } else if (answers.skinDepth === 'medium') {
    skinDepth = 'medium';
    skinDepthLabel = 'Medium';
    skinDepthState = 'direct';
    basisNotes.push('Skin depth selected as Medium.');
  } else if (answers.skinDepth === 'deep') {
    skinDepth = 'deep';
    skinDepthLabel = 'Deep';
    skinDepthState = 'direct';
    basisNotes.push('Skin depth selected as Deep.');
  } else {
    basisNotes.push(
      'Skin depth marked as "Not sure"—using versatile mid-range depth.'
    );
  }

  // 3. Natural Contrast resolution
  let naturalContrast = 'medium';
  let naturalContrastLabel = 'Medium (Estimated)';
  let naturalContrastState =
    answers.naturalContrast === 'not_sure' ? 'uncertain' : 'missing';
  if (answers.naturalContrast === 'low') {
    naturalContrast = 'low';
    naturalContrastLabel = 'Low';
    naturalContrastState = 'direct';
    basisNotes.push('Natural contrast selected as Low.');
  } else if (answers.naturalContrast === 'medium') {
    naturalContrast = 'medium';
    naturalContrastLabel = 'Medium';
    naturalContrastState = 'direct';
    basisNotes.push('Natural contrast selected as Medium.');
  } else if (answers.naturalContrast === 'high') {
    naturalContrast = 'high';
    naturalContrastLabel = 'High';
    naturalContrastState = 'direct';
    basisNotes.push('Natural contrast selected as High.');
  } else {
    // Estimate contrast from skin depth vs natural hair depth
    if (
      skinDepth === 'light' &&
      answers.hairColor === 'dark_brown_black'
    ) {
      naturalContrast = 'high';
      naturalContrastLabel = 'High (Estimated from hair & skin)';
      naturalContrastState =
        skinDepthState === 'direct'
          ? 'estimated'
          : answers.naturalContrast === 'not_sure'
            ? 'uncertain'
            : 'missing';
    } else if (
      (skinDepth === 'light' && answers.hairColor === 'blonde') ||
      (skinDepth === 'deep' && answers.hairColor === 'dark_brown_black')
    ) {
      naturalContrast = 'low';
      naturalContrastLabel = 'Low to Medium (Estimated from hair & skin)';
      naturalContrastState =
        skinDepthState === 'direct'
          ? 'estimated'
          : answers.naturalContrast === 'not_sure'
            ? 'uncertain'
            : 'missing';
    } else {
      naturalContrast = 'medium';
      naturalContrastLabel = 'Medium (Estimated)';
      naturalContrastState =
        answers.naturalContrast === 'not_sure' ? 'uncertain' : 'missing';
    }
    basisNotes.push(
      'Natural contrast estimated conservatively because "Not sure" was chosen.'
    );
  }

  return {
    undertone,
    undertoneLabel,
    undertoneConfidence,
    skinDepth,
    skinDepthLabel,
    naturalContrast,
    naturalContrastLabel,
    traitStates: {
      undertone: undertoneState,
      skinDepth: skinDepthState,
      naturalContrast: naturalContrastState,
    },
    basisNotes,
  };
}

function resolvePreferenceProfile(answers = {}) {
  const colorCharacters = Array.isArray(answers.colorCharacter)
    ? answers.colorCharacter.filter((c) => Boolean(CHARACTER_LABELS[c]))
    : [];
  const outfitContrast = OUTFIT_CONTRAST_LABELS[answers.outfitContrast]
    ? answers.outfitContrast
    : 'balanced';
  const favoriteNeutrals = Array.isArray(answers.favoriteNeutrals)
    ? answers.favoriteNeutrals.filter((n) => Boolean(FAVORITE_NEUTRAL_MAP[n]))
    : [];
  const preferredCombination = COMBINATION_LABELS[answers.preferredCombination]
    ? answers.preferredCombination
    : 'balanced';

  return {
    colorCharacters,
    colorCharacterLabel:
      colorCharacters.length > 0
        ? colorCharacters.map((c) => CHARACTER_LABELS[c]).join(' & ')
        : 'Balanced Editorial Mix',
    outfitContrast,
    outfitContrastLabel: OUTFIT_CONTRAST_LABELS[outfitContrast],
    favoriteNeutrals,
    preferredCombination,
    preferredCombinationLabel: COMBINATION_LABELS[preferredCombination],
  };
}

function scorePhysicalCompatibility(color, physical) {
  let score = 50;
  const reasons = [];

  // Undertone alignment
  if (physical.undertone === 'neutral') {
    score += color.temperature === 'neutral' ? 20 : 14;
    reasons.push('works flexibly with a balanced undertone');
  } else if (color.temperature === physical.undertone) {
    score += 24;
    reasons.push(`echoes your ${physical.undertone}-leaning undertone`);
  } else if (color.temperature === 'neutral') {
    score += 18;
    reasons.push('acts as a gentle bridge for your undertone');
  } else {
    score += 4;
  }

  // Skin depth & lightness alignment
  if (physical.skinDepth === 'light') {
    if (color.l >= 50 && color.l <= 88) {
      score += 16;
      reasons.push('offers airy lightness without overpowering fair features');
    } else if (color.l < 35 && physical.naturalContrast === 'high') {
      score += 14;
      reasons.push('adds crisp depth for high natural contrast');
    } else {
      score += 8;
    }
  } else if (physical.skinDepth === 'deep') {
    if (color.l <= 45 || color.s >= 40) {
      score += 16;
      reasons.push('brings rich pigment depth that complements deeper skin');
    } else if (color.l >= 80) {
      score += 12;
      reasons.push('creates luminous light contrast against deeper tones');
    } else {
      score += 8;
    }
  } else {
    if (color.l >= 30 && color.l <= 76) {
      score += 16;
      reasons.push('sits smoothly in a flattering medium depth range');
    } else {
      score += 11;
    }
  }

  // Natural contrast & saturation balance
  if (physical.naturalContrast === 'low') {
    if (color.s <= 38) {
      score += 14;
      reasons.push('keeps saturation soft for low natural contrast');
    } else {
      score += 5;
    }
  } else if (physical.naturalContrast === 'high') {
    if (color.s >= 42 || color.l <= 28 || color.l >= 90) {
      score += 14;
      reasons.push('matches crisp high natural contrast');
    } else {
      score += 7;
    }
  } else {
    if (color.s >= 18 && color.s <= 56) {
      score += 13;
      reasons.push('balances clarity and softness for medium contrast');
    } else {
      score += 9;
    }
  }

  return { score, physicalReason: reasons[0] || 'balanced editorial tone' };
}

function scorePreferenceAlignment(color, preferences) {
  let score = 0;
  let prefReason = '';

  if (preferences.colorCharacters.includes(color.character)) {
    score += 22;
    prefReason = `matches your ${CHARACTER_LABELS[color.character]} preference`;
  } else if (preferences.colorCharacters.length === 0) {
    score += 10;
  }

  if (preferences.outfitContrast === 'soft_tonal' && color.s <= 36) {
    score += 8;
  } else if (
    preferences.outfitContrast === 'bold_high' &&
    (color.s >= 44 || color.l <= 28 || color.l >= 90)
  ) {
    score += 8;
  } else if (preferences.outfitContrast === 'balanced') {
    score += 6;
  }

  return { score, prefReason };
}

function buildOutfitCombinations(
  bestNeutrals,
  recommendedColors,
  physical,
  preferences
) {
  const lightNeutral =
    bestNeutrals.find((n) => n.l >= 70) ||
    PERSONAL_COLOR_CATALOG.find((c) => c.id === 'ivory');
  const deepNeutral =
    bestNeutrals.find((n) => n.l <= 38) ||
    PERSONAL_COLOR_CATALOG.find((c) => c.id === 'charcoal');
  const midNeutral =
    bestNeutrals.find((n) => n.l > 38 && n.l < 70) ||
    PERSONAL_COLOR_CATALOG.find((c) => c.id === 'sand');

  const leadAccent = recommendedColors[0];
  const secondaryAccent = recommendedColors[1] || recommendedColors[0];

  // Find an analogous partner (hue distance 15°–65°)
  const analogousPartner =
    recommendedColors.find(
      (c) =>
        c.id !== leadAccent.id &&
        hueDistance(c.h, leadAccent.h) >= 15 &&
        hueDistance(c.h, leadAccent.h) <= 70
    ) || secondaryAccent;

  // Find a complementary partner (hue distance 120°–180°)
  const complementaryPartner =
    recommendedColors.find(
      (c) =>
        c.id !== leadAccent.id &&
        hueDistance(c.h, leadAccent.h) >= 120 &&
        hueDistance(c.h, leadAccent.h) <= 180
    ) ||
    PERSONAL_COLOR_CATALOG.find(
      (c) =>
        !c.isNeutral &&
        c.id !== leadAccent.id &&
        hueDistance(c.h, leadAccent.h) >= 120
    ) ||
    secondaryAccent;

  // Find a triadic partner (hue distance 85°–145°)
  const triadicThird =
    recommendedColors.find(
      (c) =>
        c.id !== leadAccent.id &&
        c.id !== analogousPartner.id &&
        hueDistance(c.h, leadAccent.h) >= 80
    ) ||
    PERSONAL_COLOR_CATALOG.find(
      (c) =>
        !c.isNeutral &&
        c.id !== leadAccent.id &&
        hueDistance(c.h, leadAccent.h) >= 85 &&
        hueDistance(c.h, leadAccent.h) <= 150
    ) ||
    secondaryAccent;

  const isSoftTonal = preferences.outfitContrast === 'soft_tonal';
  const isBoldHigh = preferences.outfitContrast === 'bold_high';

  const baseDominant = isSoftTonal
    ? lightNeutral
    : isBoldHigh
      ? deepNeutral
      : midNeutral;
  const baseSecondary = isSoftTonal
    ? midNeutral
    : isBoldHigh
      ? lightNeutral
      : lightNeutral;

  const formulas = {
    balanced: {
      id: 'combo-balanced',
      title: 'Signature Everyday Balance',
      harmonyType: 'Neutrals + Single Accent (60 / 30 / 10)',
      dominant: {
        color: baseDominant,
        garment: 'Coat or wide-leg trousers',
        share: '60%',
      },
      secondary: {
        color: baseSecondary,
        garment: 'Knit top or crisp shirt',
        share: '30%',
      },
      accent: {
        color: leadAccent,
        garment: 'Leather bag, belt, or scarf',
        share: '10%',
      },
      explanation: `Two grounding neutrals (${baseDominant.name} and ${baseSecondary.name}) carry 90% of the silhouette so ${leadAccent.name} stands out intentionally without visual clutter.`,
    },
    monochromatic: {
      id: 'combo-monochromatic',
      title: 'Layered Tonal Silhouette',
      harmonyType: 'Monochromatic Tonal Flow',
      dominant: {
        color: lightNeutral,
        garment: 'Tailored trousers or midi dress',
        share: '60%',
      },
      secondary: {
        color: midNeutral,
        garment: 'Relaxed blazer or cardigan',
        share: '30%',
      },
      accent: {
        color: deepNeutral,
        garment: 'Structured loafers and leather tote',
        share: '10%',
      },
      explanation: `Stepping cleanly from ${lightNeutral.name} through ${midNeutral.name} to ${deepNeutral.name} elongates the silhouette and keeps contrast calm—ideal for mixing wool, silk, and leather textures.`,
    },
    analogous: {
      id: 'combo-analogous',
      title: 'Editorial Analogous Pairing',
      harmonyType: 'Analogous Harmony',
      dominant: {
        color: lightNeutral,
        garment: 'Relaxed trousers or base layer',
        share: '60%',
      },
      secondary: {
        color: leadAccent,
        garment: 'Fine knitwear or overshirt',
        share: '30%',
      },
      accent: {
        color: analogousPartner,
        garment: 'Crossbody bag or neck scarf',
        share: '10%',
      },
      explanation: `${leadAccent.name} and ${analogousPartner.name} sit close on the color wheel for a smooth transition, while ${lightNeutral.name} keeps the outfit breathable and wearable.`,
    },
    complementary: {
      id: 'combo-complementary',
      title: 'Refined Contrast Pairing',
      harmonyType: 'Complementary + Neutral Anchor',
      dominant: {
        color: isBoldHigh ? deepNeutral : lightNeutral,
        garment: 'Tailored trousers or coat',
        share: '60%',
      },
      secondary: {
        color: leadAccent,
        garment: 'Blazer, shirt, or knit top',
        share: '30%',
      },
      accent: {
        color: complementaryPartner,
        garment: 'Structured bag or statement shoe',
        share: '10%',
      },
      explanation: `Opposite-side tones (${leadAccent.name} and ${complementaryPartner.name}) create crisp editorial energy while a neutral base prevents the contrast from feeling harsh.`,
    },
    triadic: {
      id: 'combo-triadic',
      title: 'Curated Three-Tone Edit',
      harmonyType: 'Softened Triadic Balance',
      dominant: {
        color: midNeutral,
        garment: 'Outerwear or tailored trousers',
        share: '60%',
      },
      secondary: {
        color: leadAccent,
        garment: 'Top or fine-gauge knit',
        share: '30%',
      },
      accent: {
        color: triadicThird,
        garment: 'Bag, scarf, or shoe detail',
        share: '10%',
      },
      explanation: `Three spaced tones feel cohesive when ${midNeutral.name} acts as the calm 60% anchor and ${triadicThird.name} is kept to a focused 10% accent.`,
    },
  };

  // Lead with the user's preferred harmony formula, followed by 2 complementary everyday formulas
  const primaryKey = formulas[preferences.preferredCombination]
    ? preferences.preferredCombination
    : 'balanced';
  const order = [
    primaryKey,
    primaryKey === 'balanced' ? 'analogous' : 'balanced',
    primaryKey === 'monochromatic' ? 'complementary' : 'monochromatic',
  ];

  return order.map((key) => formulas[key]);
}

/**
 * Main deterministic Personal Color Analysis engine.
 * Explicitly separates Physical Compatibility from Fashion Preferences.
 * Never uses the 4-season (Spring/Summer/Autumn/Winter) classification.
 */
export function evaluatePersonalColorProfile(answers = {}) {
  const physical = resolvePhysicalProfile(answers);
  const preferences = resolvePreferenceProfile(answers);

  const neutralsPool = PERSONAL_COLOR_CATALOG.filter((c) => c.isNeutral);
  const chromaticPool = PERSONAL_COLOR_CATALOG.filter((c) => !c.isNeutral);

  const favoriteNeutralIds = new Set(
    preferences.favoriteNeutrals.map((k) => FAVORITE_NEUTRAL_MAP[k])
  );

  // Rank neutrals: physical compatibility + user's favorite neutrals
  const rankedNeutrals = neutralsPool
    .map((color) => {
      const phys = scorePhysicalCompatibility(color, physical);
      const isFav = favoriteNeutralIds.has(color.id);
      const total = phys.score + (isFav ? 18 : 0);
      const reason = isFav
        ? `Matches your favorite neutral preference and ${phys.physicalReason}.`
        : `${phys.physicalReason.charAt(0).toUpperCase()}${phys.physicalReason.slice(1)} as a wardrobe anchor.`;
      return {
        ...color,
        compatibilityScore: phys.score,
        totalScore: total,
        reason,
      };
    })
    .sort((a, b) => b.totalScore - a.totalScore || a.id.localeCompare(b.id));

  const bestNeutrals = rankedNeutrals.slice(0, 4);

  // Rank chromatic colors: separate physical compatibility & preference alignment
  const rankedChromatic = chromaticPool
    .map((color) => {
      const phys = scorePhysicalCompatibility(color, physical);
      const pref = scorePreferenceAlignment(color, preferences);
      const total = phys.score + pref.score;
      const reasonParts = [
        `${phys.physicalReason.charAt(0).toUpperCase()}${phys.physicalReason.slice(1)}`,
      ];
      if (pref.prefReason) {
        reasonParts.push(pref.prefReason);
      }
      return {
        ...color,
        compatibilityScore: phys.score,
        preferenceScore: pref.score,
        totalScore: total,
        reason: `${reasonParts.join(' and ')}.`,
      };
    })
    .sort((a, b) => b.totalScore - a.totalScore || a.id.localeCompare(b.id));

  const recommendedColors = rankedChromatic.slice(0, 6);

  // Colors to Experiment With: alternative shades outside top 6, framed positively
  const experimentCandidates = rankedChromatic.slice(6);
  const experimentColors = experimentCandidates
    .slice(0, 4)
    .map((color) => ({
      ...color,
      experimentTip:
        color.l <= 38
          ? `Try ${color.name} in structured pieces like bags, shoes, or evening layers paired with ${bestNeutrals[0].name}.`
          : `Try ${color.name} as a fresh accent scarf, top, or soft layer balanced by ${bestNeutrals[0].name}.`,
    }));

  const personalizedCombinations = buildOutfitCombinations(
    bestNeutrals,
    recommendedColors,
    physical,
    preferences
  );

  return {
    schemaVersion: 1,
    source: 'self_assessment',
    answers: { ...answers },
    physical,
    preferences,
    recommendedColors,
    bestNeutrals,
    experimentColors,
    personalizedCombinations,
    disclaimer:
      'This personal color profile is an estimated styling guide based on your self-assessment answers—not a scientific diagnosis or photo/AI analysis. Personal style always comes first.',
    separationNote:
      'Personal Color Compatibility guides how shades may relate to your features, while Outfit Color Harmony evaluates how clothing colors work together in a single look.',
  };
}

const VALID_ANSWER_VALUES_BY_KEY = Object.fromEntries(
  PERSONAL_COLOR_QUESTIONS.map((q) => [
    q.id,
    {
      multiSelect: Boolean(q.multiSelect),
      values: new Set(q.options.map((opt) => opt.value)),
    },
  ])
);

const VALID_UNDERTONES = new Set(['warm', 'cool', 'neutral']);
const VALID_DEPTHS = new Set(['light', 'medium', 'deep']);
const VALID_CONTRASTS = new Set(['low', 'medium', 'high']);

function hasValidProfileAnswers(answers) {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    return false;
  }
  for (const [key, spec] of Object.entries(VALID_ANSWER_VALUES_BY_KEY)) {
    const val = answers[key];
    if (spec.multiSelect) {
      if (
        Array.isArray(val) &&
        val.some((item) => typeof item === 'string' && spec.values.has(item.trim()))
      ) {
        return true;
      }
    } else if (typeof val === 'string' && spec.values.has(val.trim())) {
      return true;
    }
  }
  return false;
}

function resolvePhysicalFromProfile(savedProfile) {
  if (
    !savedProfile ||
    typeof savedProfile !== 'object' ||
    Array.isArray(savedProfile)
  ) {
    return null;
  }

  // 1. Already-computed profile containing physical traits
  const phys = savedProfile.physical;
  if (
    phys &&
    typeof phys === 'object' &&
    !Array.isArray(phys) &&
    VALID_UNDERTONES.has(phys.undertone) &&
    VALID_DEPTHS.has(phys.skinDepth) &&
    VALID_CONTRASTS.has(phys.naturalContrast)
  ) {
    return phys;
  }

  // 2. Persisted profile containing answers -> derive via canonical resolver
  if (hasValidProfileAnswers(savedProfile.answers)) {
    return resolvePhysicalProfile(savedProfile.answers);
  }

  return null;
}

const STRICT_HEX_REGEX = /^#?([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

function extractValidHex(item) {
  const raw =
    typeof item === 'string'
      ? item
      : item && typeof item === 'object' && typeof item.hex === 'string'
        ? item.hex
        : null;
  if (!raw || !STRICT_HEX_REGEX.test(raw.trim())) {
    return null;
  }
  return canonicalHex(raw);
}

function buildColorProxyFromHex(normalizedHex) {
  const hsl = rgbToHsl(hexToRgb(normalizedHex));
  const isNeutral = hsl.s < 16 || hsl.l > 91 || hsl.l < 14;
  const temperature = isNeutral
    ? 'neutral'
    : hsl.h < 75 || hsl.h >= 300
      ? 'warm'
      : 'cool';

  let character = 'muted';
  if (hsl.l >= 66 && hsl.s >= 16 && hsl.s <= 65) {
    character = 'pastel';
  } else if (hsl.s >= 44 && hsl.l >= 20 && hsl.l <= 68) {
    character = 'vivid';
  } else if (
    temperature === 'warm' &&
    hsl.s >= 16 &&
    hsl.s <= 46 &&
    hsl.l >= 24 &&
    hsl.l <= 66
  ) {
    character = 'earthy';
  }

  return {
    hex: normalizedHex,
    h: hsl.h,
    s: hsl.s,
    l: hsl.l,
    temperature,
    isNeutral,
    character,
  };
}

function resolvePreferencesFromProfile(savedProfile) {
  if (
    savedProfile &&
    typeof savedProfile === 'object' &&
    savedProfile.preferences &&
    typeof savedProfile.preferences === 'object' &&
    Array.isArray(savedProfile.preferences.colorCharacters) &&
    typeof savedProfile.preferences.outfitContrast === 'string'
  ) {
    return savedProfile.preferences;
  }
  if (savedProfile && hasValidProfileAnswers(savedProfile.answers)) {
    return resolvePreferenceProfile(savedProfile.answers);
  }
  return resolvePreferenceProfile({});
}

/**
 * Reusable modular helper for future My Wardrobe, Outfit Studio, Color Match Challenge,
 * and AI Stylist integrations: evaluates how an arbitrary garment HEX relates to a saved
 * Personal Color Profile (either computed or persisted with `answers`) without declaring
 * any color universally right or wrong.
 */
export function evaluateGarmentCompatibility(hex, savedProfile) {
  const normalized = extractValidHex(hex);
  if (!normalized) {
    return null;
  }

  const physical = resolvePhysicalFromProfile(savedProfile);
  if (!physical) {
    return null;
  }

  const colorProxy = buildColorProxyFromHex(normalized);
  const { score, physicalReason } = scorePhysicalCompatibility(
    colorProxy,
    physical
  );

  let tier = 'Experimental';
  if (score >= 82) {
    tier = 'High Affinity';
  } else if (score >= 68) {
    tier = 'Balanced Match';
  }

  return {
    hex: normalized,
    tier,
    reason: physicalReason,
  };
}

const VALID_TRAIT_STATES = new Set(['direct', 'estimated', 'uncertain', 'missing']);

/**
 * Pure informational confidence classifier for Personal Color Analysis profiles.
 * Classifies the 5 scoring-active traits (3 physical + 2 preferences) into
 * 'direct' | 'estimated' | 'uncertain' | 'missing' without altering any score.
 */
export function computePersonalProfileConfidence(
  savedProfile,
  resolvedPhysical = null
) {
  if (
    !savedProfile ||
    typeof savedProfile !== 'object' ||
    Array.isArray(savedProfile)
  ) {
    return null;
  }

  const physical = resolvedPhysical || resolvePhysicalFromProfile(savedProfile);
  if (!physical) {
    return null;
  }

  const hasAnswersObject =
    savedProfile.answers &&
    typeof savedProfile.answers === 'object' &&
    !Array.isArray(savedProfile.answers);

  // 1. Physical trait states (undertone, skinDepth, naturalContrast)
  let physicalStates;
  if (
    physical.traitStates &&
    typeof physical.traitStates === 'object' &&
    VALID_TRAIT_STATES.has(physical.traitStates.undertone) &&
    VALID_TRAIT_STATES.has(physical.traitStates.skinDepth) &&
    VALID_TRAIT_STATES.has(physical.traitStates.naturalContrast)
  ) {
    physicalStates = {
      undertone: physical.traitStates.undertone,
      skinDepth:
        physical.traitStates.skinDepth === 'estimated'
          ? 'missing'
          : physical.traitStates.skinDepth,
      naturalContrast: physical.traitStates.naturalContrast,
    };
  } else if (hasAnswersObject) {
    physicalStates = { ...resolvePhysicalProfile(savedProfile.answers).traitStates };
  } else {
    // Synthetic computed profile without answers or traitStates
    const undertoneState =
      physical.undertoneConfidence === 'direct'
        ? 'direct'
        : physical.undertoneConfidence === 'estimated'
          ? 'estimated'
          : 'missing';
    const skinDepthState =
      typeof physical.skinDepthLabel === 'string' &&
      physical.skinDepthLabel.trim().length > 0 &&
      !physical.skinDepthLabel.includes('(Estimated)')
        ? 'direct'
        : 'missing';
    const naturalContrastState =
      typeof physical.naturalContrastLabel === 'string' &&
      physical.naturalContrastLabel.trim().length > 0
        ? physical.naturalContrastLabel.includes('(Estimated from hair & skin)')
          ? 'estimated'
          : physical.naturalContrastLabel.includes('(Estimated)')
            ? 'missing'
            : 'direct'
        : 'missing';

    physicalStates = {
      undertone: undertoneState,
      skinDepth: skinDepthState,
      naturalContrast: naturalContrastState,
    };
  }

  // 2. Preference trait states (colorCharacter, outfitContrast)
  let colorCharacterState = 'missing';
  let outfitContrastState = 'missing';
  const charSpec = VALID_ANSWER_VALUES_BY_KEY.colorCharacter;
  const contrastSpec = VALID_ANSWER_VALUES_BY_KEY.outfitContrast;

  if (hasAnswersObject) {
    const rawChars = savedProfile.answers.colorCharacter;
    if (
      Array.isArray(rawChars) &&
      rawChars.some(
        (item) => typeof item === 'string' && charSpec.values.has(item.trim())
      )
    ) {
      colorCharacterState = 'direct';
    }
    const rawContrast = savedProfile.answers.outfitContrast;
    if (
      typeof rawContrast === 'string' &&
      contrastSpec.values.has(rawContrast.trim())
    ) {
      outfitContrastState = 'direct';
    }
  } else if (
    savedProfile.preferences &&
    typeof savedProfile.preferences === 'object'
  ) {
    const prefChars = savedProfile.preferences.colorCharacters;
    if (
      Array.isArray(prefChars) &&
      prefChars.some(
        (item) => typeof item === 'string' && charSpec.values.has(item.trim())
      )
    ) {
      colorCharacterState = 'direct';
    }
  }

  const physValues = [
    physicalStates.undertone,
    physicalStates.skinDepth,
    physicalStates.naturalContrast,
  ];
  const pDirect = physValues.filter((s) => s === 'direct').length;
  const pEstimated = physValues.filter((s) => s === 'estimated').length;
  const pUncertain = physValues.filter((s) => s === 'uncertain').length;
  const pMissing = physValues.filter((s) => s === 'missing').length;

  const prefValues = [colorCharacterState, outfitContrastState];
  const prefDirect = prefValues.filter((s) => s === 'direct').length;
  const prefMissing = prefValues.filter((s) => s === 'missing').length;

  let level = 'low';
  let label = 'Low Confidence';
  let note = 'Low confidence · More profile details needed · Complete profile →';

  const isHigh =
    (pDirect === 3 && prefDirect >= 1) ||
    (pDirect === 2 && pEstimated === 1 && prefDirect === 2);

  const isModerate =
    !isHigh &&
    (pDirect >= 2 ||
      (pDirect === 1 && (pEstimated >= 1 || prefDirect >= 1)) ||
      (pDirect === 0 && pEstimated >= 2 && prefDirect >= 1));

  if (isHigh) {
    level = 'high';
    label = 'High Confidence';
    note = null;
  } else if (isModerate) {
    level = 'moderate';
    label = 'Moderate Confidence';
    note =
      pDirect === 3 && prefMissing > 0
        ? 'Moderate confidence · Add style preferences to refine →'
        : 'Moderate confidence · Some profile details are uncertain · Refine →';
  }

  return {
    level,
    label,
    physical: {
      states: physicalStates,
      direct: pDirect,
      estimated: pEstimated,
      uncertain: pUncertain,
      missing: pMissing,
    },
    preferences: {
      states: {
        colorCharacter: colorCharacterState,
        outfitContrast: outfitContrastState,
      },
      direct: prefDirect,
      missing: prefMissing,
    },
    note,
  };
}

/**
 * Layer 3 (Personal Style Compatibility):
 * Evaluates a 2–5 color palette against a saved Personal Color Analysis profile
 * (computed or persisted with `answers`). Resolves the profile once and reuses
 * the canonical physical compatibility & preference alignment formulas.
 * Never invents default answers or a fake score when no valid profile exists.
 */
export function evaluatePalettePersonalCompatibility(colors, savedProfile) {
  if (!Array.isArray(colors) || colors.length < 2 || colors.length > 5) {
    return null;
  }

  const normalizedHexes = [];
  const seenHexes = new Set();
  for (const item of colors) {
    const hex = extractValidHex(item);
    if (!hex || seenHexes.has(hex)) {
      return null;
    }
    seenHexes.add(hex);
    normalizedHexes.push(hex);
  }

  const physical = resolvePhysicalFromProfile(savedProfile);
  if (!physical) {
    return {
      available: false,
      score: null,
      label: 'Not Set — Take Personal Color Analysis',
      reasons: [],
      perColor: [],
      confidence: null,
    };
  }

  const confidence = computePersonalProfileConfidence(savedProfile, physical);

  const preferences = resolvePreferencesFromProfile(savedProfile);
  const proxies = normalizedHexes.map((hex) => buildColorProxyFromHex(hex));

  let combinedSum = 0;
  let highAffinityCount = 0;
  let prefMatchCount = 0;
  const perColor = [];

  for (const proxy of proxies) {
    const { score: physRaw, physicalReason } = scorePhysicalCompatibility(
      proxy,
      physical
    );
    const { score: prefRaw, prefReason } = scorePreferenceAlignment(
      proxy,
      preferences
    );

    const physNorm = Math.max(0, Math.min(100, physRaw));
    const prefNorm = Math.max(0, Math.min(100, Math.round((prefRaw / 30) * 100)));
    const colorScore = Math.round(physNorm * 0.75 + prefNorm * 0.25);

    if (physRaw >= 82) highAffinityCount += 1;
    if (prefReason) prefMatchCount += 1;

    let tier = 'Experimental';
    if (physRaw >= 82) tier = 'High Affinity';
    else if (physRaw >= 68) tier = 'Balanced Match';

    combinedSum += colorScore;
    perColor.push({
      hex: proxy.hex,
      score: colorScore,
      tier,
      reason: physicalReason,
    });
  }

  const lightnessValues = proxies.map((p) => p.l);
  const lightnessSpread =
    Math.max(...lightnessValues) - Math.min(...lightnessValues);

  let contrastAdj = 0;
  let contrastReason = '';
  if (preferences.outfitContrast === 'soft_tonal') {
    if (lightnessSpread <= 42) {
      contrastAdj = 5;
      contrastReason = 'Lightness range aligns with your Soft Tonal preference.';
    } else if (lightnessSpread >= 68) {
      contrastAdj = -4;
      contrastReason = 'High contrast exceeds your Soft Tonal preference.';
    }
  } else if (preferences.outfitContrast === 'bold_high') {
    if (lightnessSpread >= 45) {
      contrastAdj = 5;
      contrastReason = 'Strong light-to-dark contrast fits your Bold High-Contrast preference.';
    } else if (lightnessSpread <= 22) {
      contrastAdj = -4;
      contrastReason = 'Subtle contrast is softer than your Bold High-Contrast preference.';
    }
  } else if (lightnessSpread >= 24 && lightnessSpread <= 74) {
    contrastAdj = 4;
    contrastReason = 'Light-to-dark range aligns with your Balanced Contrast preference.';
  }

  const finalScore = Math.max(
    0,
    Math.min(100, Math.round(combinedSum / proxies.length + contrastAdj))
  );

  const safeUndertoneLabel = (
    typeof physical.undertoneLabel === 'string' && physical.undertoneLabel.trim()
      ? physical.undertoneLabel
      : physical.undertone
  ).toLowerCase();

  const reasons = [];
  if (highAffinityCount === proxies.length) {
    reasons.push(
      `All ${proxies.length} shades show high affinity with your ${safeUndertoneLabel} profile.`
    );
  } else if (highAffinityCount > 0) {
    reasons.push(
      `${highAffinityCount} of ${proxies.length} shades closely match your ${safeUndertoneLabel} undertone and depth.`
    );
  } else {
    reasons.push(
      `These shades sit outside your core ${safeUndertoneLabel} comfort zone—best worn as expressive accents.`
    );
  }

  if (prefMatchCount > 0 && preferences.colorCharacters.length > 0) {
    reasons.push(
      `Echoes your ${preferences.colorCharacterLabel} preference (${prefMatchCount}/${proxies.length} shades).`
    );
  }

  if (contrastReason) {
    reasons.push(contrastReason);
  }

  let label = 'Experimental Contrast';
  if (finalScore >= 82) {
    label = 'High Personal Affinity';
  } else if (finalScore >= 68) {
    label = 'Balanced Personal Fit';
  } else if (finalScore >= 52) {
    label = 'Flexible Match';
  }

  return {
    available: true,
    score: finalScore,
    label,
    reasons: reasons.slice(0, 3),
    perColor,
    confidence,
  };
}
