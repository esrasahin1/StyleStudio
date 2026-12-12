// Deterministic, pure local rule-based outfit recommendation engine for StyleStudio.
// Uses ONLY the user's real wardrobe items and saved preferences — never invents
// garments, URIs, or unsupported claims, and never calls external/LLM APIs.
// Identified in UI as: "Local Rule-Based Stylist".

import {
  getWardrobeCategoryLabel,
  normalizeWardrobeFit,
  normalizeWardrobeStyleTags,
  WARDROBE_CATEGORY_IDS,
  WARDROBE_SEASON_IDS,
} from '../data/wardrobeTaxonomy.js';
import {
  evaluateThreeLayerHarmony,
  hexToHsv,
  hexToRgb,
} from './colorHarmony.js';
import { extractOutfitColorStory } from './outfitPreviewHelper.js';
import { evaluateGarmentCompatibility } from './personalColor.js';
import {
  createUserStyleProfile,
  getFavoriteColorHexes,
  normalizeFavoriteColorHex,
  OCCASION_PREFERENCE_OPTIONS,
  STYLE_PREFERENCE_OPTIONS,
} from './userStyleProfileModel.js';
import { canonicalizeWardrobeHex } from './wardrobeModel.js';

export const STYLIST_ENGINE_TYPE = 'local_rule_based';
export const STYLIST_ENGINE_LABEL = 'Local Rule-Based Stylist';

export const STYLIST_INSTRUCTIONS = {
  MORE_CASUAL: 'more_casual',
  MORE_FORMAL: 'more_formal',
  MORE_MINIMAL: 'more_minimal',
  MORE_COLORFUL: 'more_colorful',
  AVOID_COLOR: 'avoid_color',
  PREFER_COLOR: 'prefer_color',
  REPLACE_CATEGORY: 'replace_category',
};

const VALID_CATEGORY_SET = new Set(WARDROBE_CATEGORY_IDS);
const VALID_SEASON_SET = new Set(WARDROBE_SEASON_IDS);
const VALID_STYLE_SET = new Set(STYLE_PREFERENCE_OPTIONS.map((s) => s.id));
const VALID_OCCASION_SET = new Set(
  OCCASION_PREFERENCE_OPTIONS.map((o) => o.id)
);
const VALID_INSTRUCTION_SET = new Set(Object.values(STYLIST_INSTRUCTIONS));

const STYLE_NAME_MAP = Object.fromEntries(
  STYLE_PREFERENCE_OPTIONS.map((s) => [s.id, s.name])
);
const OCCASION_LABEL_MAP = Object.fromEntries(
  OCCASION_PREFERENCE_OPTIONS.map((o) => [o.id, o.label])
);
const SEASON_LABEL_MAP = {
  spring: 'Spring',
  summer: 'Summer',
  autumn: 'Autumn',
  winter: 'Winter',
};

/**
 * Mirrors the exact hex palettes from src/data/discoverStyles.js without
 * importing image require() assets so this engine stays pure & Node-testable.
 */
export const STYLE_PALETTES = {
  'old-money': ['#F5F0E8', '#C8A986', '#233044', '#604638', '#792F3D'],
  minimalist: ['#F5F0E8', '#D6CFC5', '#9E9388', '#252525'],
  classic: ['#F4EFE6', '#D5C5B2', '#604638', '#252525'],
  casual: ['#F2ECE1', '#D2C4B4', '#6A7F99', '#7C5D48'],
  streetwear: ['#EFECE6', '#9A9893', '#555D47', '#1C1C1C'],
  bohemian: ['#F3EBDD', '#D5C5B2', '#B66E52', '#5B3E31'],
  gothic: ['#161618', '#2C2A2E', '#6B1F2B', '#8A868E'],
  sporty: ['#F4F1EC', '#B9B5AE', '#8C9685', '#31363A'],
};

// Target formality scale: 1 (very casual/sporty) .. 5 (formal/evening)
const STYLE_PROFILES = {
  'old-money': {
    targetFormality: 3.9,
    preferredFits: ['slim', 'regular'],
    disfavoredFits: ['oversized'],
    preferredStyleTags: ['old-money', 'classic', 'elegant'],
    conflictingStyleTags: ['sporty', 'streetwear'],
    keywords: [
      'blazer',
      'trouser',
      'tailored',
      'loafer',
      'knit',
      'sweater',
      'polo',
      'shirt',
      'blouse',
      'trench',
      'wool',
      'scarf',
      'belt',
      'watch',
      'cashmere',
      'linen',
    ],
    incompatibleKeywords: [
      'jogger',
      'sweatpants',
      'tracksuit',
      'track jacket',
      'track pants',
      'hoodie',
      'fleece',
      'sweatshirt',
      'legging',
      'cargo',
      'graphic',
      'crop',
      'bomber',
      'athletic',
    ],
  },
  minimalist: {
    targetFormality: 3.2,
    preferredFits: ['regular', 'slim', 'relaxed'],
    disfavoredFits: [],
    preferredStyleTags: ['basic', 'classic', 'elegant'],
    conflictingStyleTags: [],
    keywords: [
      'tailored',
      'trouser',
      'shirt',
      't-shirt',
      'tee',
      'slip',
      'blazer',
      'coat',
      'turtleneck',
      'loafer',
      'boot',
      'tote',
      'clean',
      'minimal',
    ],
    incompatibleKeywords: ['graphic', 'printed', 'cargo', 'tracksuit', 'boho'],
  },
  classic: {
    targetFormality: 3.6,
    preferredFits: ['slim', 'regular'],
    disfavoredFits: ['oversized'],
    preferredStyleTags: ['classic', 'basic', 'elegant', 'old-money'],
    conflictingStyleTags: ['sporty', 'streetwear'],
    keywords: [
      'shirt',
      'blouse',
      'blazer',
      'trench',
      'trouser',
      'tailored',
      'midi',
      'loafer',
      'heel',
      'ballet',
      'handbag',
      'belt',
      'classic',
    ],
    incompatibleKeywords: [
      'jogger',
      'sweatpants',
      'tracksuit',
      'hoodie',
      'legging',
      'cargo',
      'graphic',
      'crop',
    ],
  },
  casual: {
    targetFormality: 2.1,
    preferredFits: ['regular', 'relaxed'],
    disfavoredFits: [],
    preferredStyleTags: ['casual', 'basic'],
    conflictingStyleTags: ['elegant'],
    keywords: [
      't-shirt',
      'tee',
      'fleece',
      'sweatshirt',
      'jean',
      'denim',
      'jogger',
      'sweatpants',
      'capri',
      'long shorts',
      'sneaker',
      'cardigan',
      'sweater',
      'short',
      'sandal',
      'crossbody',
      'tote',
      'relaxed',
      'casual',
    ],
    incompatibleKeywords: ['evening', 'gown', 'tuxedo', 'stiletto', 'clutch'],
  },
  streetwear: {
    targetFormality: 1.9,
    preferredFits: ['oversized', 'relaxed'],
    disfavoredFits: ['slim'],
    preferredStyleTags: ['streetwear', 'casual'],
    conflictingStyleTags: ['old-money', 'elegant', 'classic'],
    keywords: [
      'oversized',
      'bomber',
      'leather jacket',
      'hoodie',
      'graphic',
      'cargo',
      'jean',
      'denim',
      'jogger',
      'capri',
      'long shorts',
      'sneaker',
      't-shirt',
      'tee',
      'sweatshirt',
      'crop',
      'urban',
      'streetwear',
      'cap',
      'sunglasses',
      'beanie',
    ],
    incompatibleKeywords: [
      'midi skirt',
      'skirt',
      'heel',
      'stiletto',
      'evening',
      'gown',
      'clutch',
      'ballet',
      'loafer',
      'silk blouse',
      'blouse',
      'tuxedo',
      'formal',
      'trench',
    ],
  },
  bohemian: {
    targetFormality: 2.4,
    preferredFits: ['relaxed', 'oversized'],
    disfavoredFits: [],
    preferredStyleTags: ['casual'],
    conflictingStyleTags: ['sporty'],
    keywords: [
      'maxi',
      'midi',
      'blouse',
      'linen',
      'cardigan',
      'sandal',
      'boot',
      'scarf',
      'jewelry',
      'skirt',
      'camisole',
      'boho',
      'flowy',
    ],
    incompatibleKeywords: ['tracksuit', 'jogger', 'sweatpants', 'athletic'],
  },
  gothic: {
    targetFormality: 3.4,
    preferredFits: ['slim', 'regular', 'oversized'],
    disfavoredFits: [],
    preferredStyleTags: ['elegant', 'streetwear'],
    conflictingStyleTags: ['sporty'],
    keywords: [
      'leather',
      'boot',
      'coat',
      'turtleneck',
      'evening',
      'mini',
      'maxi',
      'clutch',
      'blazer',
      'dark',
      'black',
      'silver',
    ],
    incompatibleKeywords: ['tracksuit', 'sweatpants', 'athletic'],
  },
  sporty: {
    targetFormality: 1.3,
    preferredFits: ['regular', 'relaxed', 'slim'],
    disfavoredFits: ['oversized'],
    preferredStyleTags: ['sporty', 'casual'],
    conflictingStyleTags: ['old-money', 'elegant', 'classic', 'streetwear'],
    keywords: [
      'tracksuit',
      'track jacket',
      'track pants',
      'zip-up',
      'zip up',
      'sweat set',
      'fleece',
      'sweatshirt',
      'jogger',
      'sweatpants',
      'legging',
      'sneaker',
      'capri',
      'long shorts',
      'short',
      'tank',
      'polo',
      'athletic',
      'sport',
      'running',
      'training',
      'gym',
      'hat',
    ],
    incompatibleKeywords: [
      'skirt',
      'midi skirt',
      'mini skirt',
      'heel',
      'stiletto',
      'evening',
      'gown',
      'clutch',
      'blazer',
      'silk',
      'blouse',
      'slip dress',
      'ballet',
      'loafer',
      'trench',
      'wool coat',
      'handbag',
      'tailored',
    ],
  },
};

const STYLE_CONFLICTING_OCCASIONS = {
  sporty: new Set(['work_office', 'formal_events', 'evening_dinner']),
  streetwear: new Set(['work_office', 'formal_events']),
  'old-money': new Set(['active_leisure']),
  classic: new Set(['active_leisure']),
};

const OCCASION_PROFILES = {
  everyday: {
    targetFormality: 2.0,
    keywords: [
      't-shirt',
      'fleece',
      'sweatshirt',
      'jean',
      'jogger',
      'sweatpants',
      'capri',
      'long shorts',
      'sneaker',
      'cardigan',
      'tote',
      'casual',
      'flat',
    ],
  },
  work_office: {
    targetFormality: 3.9,
    keywords: [
      'blazer',
      'shirt',
      'blouse',
      'trouser',
      'tailored',
      'loafer',
      'heel',
      'midi',
      'trench',
      'structured',
      'tote',
    ],
  },
  evening_dinner: {
    targetFormality: 4.1,
    keywords: [
      'slip',
      'evening',
      'heel',
      'blazer',
      'blouse',
      'clutch',
      'mini',
      'boot',
      'jewelry',
      'coat',
    ],
  },
  formal_events: {
    targetFormality: 4.7,
    keywords: [
      'evening',
      'maxi',
      'midi',
      'heel',
      'clutch',
      'tailored',
      'blazer',
      'silk',
      'jewelry',
      'dress',
    ],
  },
  weekend_brunch: {
    targetFormality: 2.6,
    keywords: [
      'blouse',
      'midi',
      'skirt',
      'jean',
      'loafer',
      'sandal',
      'ballet',
      'cardigan',
      'crossbody',
      'sunglasses',
    ],
  },
  travel: {
    targetFormality: 2.1,
    keywords: [
      'sneaker',
      'fleece',
      'sweatshirt',
      'jogger',
      'sweatpants',
      'capri',
      'long shorts',
      't-shirt',
      'sweater',
      'cardigan',
      'trouser',
      'jean',
      'tote',
      'crossbody',
      'trench',
      'legging',
    ],
  },
  active_leisure: {
    targetFormality: 1.3,
    keywords: [
      'sneaker',
      'fleece',
      'sweatshirt',
      'jogger',
      'sweatpants',
      'capri',
      'long shorts',
      'legging',
      'short',
      'tank',
      't-shirt',
      'sport',
      'hat',
    ],
  },
};

function clampScore(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
}

function colorDistanceRgb(hexA, hexB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  // Max Euclidean distance in unit RGB cube is sqrt(3) ~= 1.732
  return Math.sqrt(dr * dr + dg * dg + db * db) / Math.sqrt(3);
}

function isNeutralHex(hex) {
  const { s, v } = hexToHsv(hex);
  return s <= 18 || v <= 16 || (s <= 26 && v >= 86);
}

function getGarmentSearchText(item) {
  const parts = [
    item.title,
    item.garmentType,
    item.category,
    item.brand,
    ...(Array.isArray(item.tags) ? item.tags : []),
  ];
  return parts
    .filter((entry) => typeof entry === 'string' && entry.trim().length > 0)
    .join(' ')
    .toLowerCase();
}

/**
 * Estimates a garment's formality level (1 = sporty/casual .. 5 = formal)
 * strictly from its actual category and type/title/tags text.
 */
function estimateGarmentFormality(item) {
  const text = getGarmentSearchText(item);

  if (
    /\b(evening|gown|tuxedo|satin|silk|clutch|stilettos?|formal)\b/.test(text)
  ) {
    return 4.7;
  }
  if (
    /\b(blazers?|tailored|trousers?|suits?|heels?|trench|wool coat|structured|blouses?|shirt dress|slip dress)\b/.test(
      text
    )
  ) {
    return 4.0;
  }
  if (
    /\b(shirts?|loafers?|midi|turtlenecks?|knits?|sweaters?|ballet|ankle boots?|handbags?|belts?|watch|scarf)\b/.test(
      text
    )
  ) {
    return 3.3;
  }
  if (
    /\b(leggings?|athletic|sporty?|hoodies?|fleece|sweatshirts?|sweatpants|joggers?|tracksuits?|track jackets?|track pants?|zip-?ups?|sweat ?sets?|track|running|training|gym)\b/.test(
      text
    )
  ) {
    return 1.25;
  }
  if (
    /\b(t-shirts?|tees?|jeans?|denim|sneakers?|capris?|long shorts|shorts?|tanks?|sandals?|crop|bombers?|caps?)\b/.test(
      text
    )
  ) {
    return 1.9;
  }

  switch (item.category) {
    case 'dresses':
      return 3.6;
    case 'outerwear':
      return 3.4;
    case 'bottoms':
    case 'tops':
    case 'shoes':
      return 2.8;
    default:
      return 3.0;
  }
}

function extractGarmentColorHex(colorEntry) {
  if (typeof colorEntry === 'string') {
    return canonicalizeWardrobeHex(colorEntry);
  }
  if (colorEntry && typeof colorEntry === 'object' && !Array.isArray(colorEntry)) {
    return canonicalizeWardrobeHex(colorEntry.hex);
  }
  return null;
}

function normalizeMainColorForStory(rawMainColor, canonicalHex) {
  if (!canonicalHex) {
    return null;
  }
  if (
    rawMainColor &&
    typeof rawMainColor === 'object' &&
    !Array.isArray(rawMainColor)
  ) {
    return {
      ...rawMainColor,
      hex: canonicalHex,
    };
  }
  return { hex: canonicalHex };
}

function sanitizeWardrobeForStylist(rawItems) {
  if (!Array.isArray(rawItems)) {
    return [];
  }

  const seenIds = new Set();
  const valid = [];

  for (const item of rawItems) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    if (typeof item.id !== 'string' || !item.id.trim()) {
      continue;
    }
    const id = item.id.trim();
    if (seenIds.has(id)) {
      continue;
    }
    const category =
      typeof item.category === 'string'
        ? item.category.trim().toLowerCase()
        : '';
    if (!VALID_CATEGORY_SET.has(category)) {
      continue;
    }

    seenIds.add(id);
    const mainHex = extractGarmentColorHex(item.mainColor);
    const secondaryHexes = Array.isArray(item.secondaryColors)
      ? item.secondaryColors.map(extractGarmentColorHex).filter(Boolean)
      : [];
    const seasons = Array.isArray(item.seasons)
      ? item.seasons
          .filter(
            (s) =>
              typeof s === 'string' && VALID_SEASON_SET.has(s.trim().toLowerCase())
          )
          .map((s) => s.trim().toLowerCase())
      : [];

    valid.push({
      ...item,
      id,
      category,
      fit: normalizeWardrobeFit(item.fit),
      styleTags: normalizeWardrobeStyleTags(item.styleTags),
      mainColor: normalizeMainColorForStory(item.mainColor, mainHex),
      mainColorHex: mainHex,
      secondaryColors: secondaryHexes,
      seasons,
      tags: Array.isArray(item.tags)
        ? item.tags.filter((t) => typeof t === 'string' && t.trim().length > 0)
        : [],
    });
  }

  // Deterministic ordering by stable ID
  valid.sort((a, b) => a.id.localeCompare(b.id));
  return valid;
}

function normalizeStructuredInstructions(rawInstructions) {
  const normalized = {
    flags: new Set(),
    avoidColors: [],
    preferColors: [],
    replaceCategories: [],
    appliedList: [],
  };

  if (!Array.isArray(rawInstructions)) {
    return normalized;
  }

  const seenApplied = new Set();

  for (const entry of rawInstructions) {
    let type = null;
    let value = null;

    if (typeof entry === 'string') {
      type = entry.trim().toLowerCase();
    } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      type =
        typeof entry.type === 'string' ? entry.type.trim().toLowerCase() : null;
      value = entry.value ?? entry.hex ?? entry.color ?? entry.category ?? null;
    }

    if (!type || !VALID_INSTRUCTION_SET.has(type)) {
      continue;
    }

    if (
      type === STYLIST_INSTRUCTIONS.AVOID_COLOR ||
      type === STYLIST_INSTRUCTIONS.PREFER_COLOR
    ) {
      const hex = normalizeFavoriteColorHex(value);
      if (!hex) {
        continue;
      }
      const list =
        type === STYLIST_INSTRUCTIONS.AVOID_COLOR
          ? normalized.avoidColors
          : normalized.preferColors;
      if (!list.includes(hex)) {
        list.push(hex);
      }
      const key = `${type}:${hex}`;
      if (!seenApplied.has(key)) {
        seenApplied.add(key);
        normalized.appliedList.push({ type, value: hex });
      }
      continue;
    }

    if (type === STYLIST_INSTRUCTIONS.REPLACE_CATEGORY) {
      const cat =
        typeof value === 'string' ? value.trim().toLowerCase() : null;
      if (!cat || !VALID_CATEGORY_SET.has(cat)) {
        continue;
      }
      if (!normalized.replaceCategories.includes(cat)) {
        normalized.replaceCategories.push(cat);
      }
      const key = `${type}:${cat}`;
      if (!seenApplied.has(key)) {
        seenApplied.add(key);
        normalized.appliedList.push({ type, value: cat });
      }
      continue;
    }

    normalized.flags.add(type);
    if (!seenApplied.has(type)) {
      seenApplied.add(type);
      normalized.appliedList.push({ type, value: null });
    }
  }

  return normalized;
}

function getOutfitHexes(items) {
  const seen = new Set();
  const hexes = [];
  for (const item of items) {
    const hex = item.mainColorHex || extractGarmentColorHex(item.mainColor);
    if (hex && !seen.has(hex)) {
      seen.add(hex);
      hexes.push(hex);
    }
  }
  return hexes;
}

function scoreColorAndPersonal(items, personalColorProfile) {
  const hexes = getOutfitHexes(items);
  if (hexes.length === 0) {
    return {
      colorHarmonyScore: 65,
      personalColorScore: null,
      personalColorApplied: false,
      harmonyLabel: null,
      allNeutral: false,
    };
  }

  const allNeutral = hexes.every(isNeutralHex);

  if (hexes.length >= 2) {
    const threeLayer = evaluateThreeLayerHarmony(
      hexes.slice(0, 5),
      personalColorProfile
    );
    if (threeLayer && threeLayer.overallSummary) {
      const personalIncluded = Boolean(
        threeLayer.overallSummary.personalCompatibilityIncluded
      );
      const personalScore = personalIncluded
        ? clampScore(threeLayer.personalCompatibility?.score)
        : null;
      return {
        colorHarmonyScore: clampScore(threeLayer.overallSummary.score),
        personalColorScore: personalScore,
        personalColorApplied: personalIncluded,
        harmonyLabel: threeLayer.overallSummary.label || null,
        allNeutral,
      };
    }
  }

  // Single-color / monochrome outfit (e.g., dress or same-color top+bottom)
  let personalScore = null;
  let personalApplied = false;
  if (personalColorProfile) {
    const compat = evaluateGarmentCompatibility(hexes[0], personalColorProfile);
    if (compat && compat.available && typeof compat.score === 'number') {
      personalScore = clampScore(compat.score);
      personalApplied = true;
    }
  }

  const baseMonochrome = allNeutral ? 86 : 84;
  const combined = personalApplied
    ? clampScore(baseMonochrome * 0.75 + personalScore * 0.25)
    : baseMonochrome;

  return {
    colorHarmonyScore: combined,
    personalColorScore: personalScore,
    personalColorApplied: personalApplied,
    harmonyLabel: 'Monochrome Balance',
    allNeutral,
  };
}

const ATHLETIC_TOP_REGEX =
  /\b(tracksuits?|track jackets?|zip-?ups?|sweat ?sets?|fleece|sweatshirts?|hoodies?|athletic|sporty?|training)\b/;
const ATHLETIC_BOTTOM_REGEX =
  /\b(tracksuits?|track pants?|sweat ?sets?|joggers?|sweatpants|leggings?)\b/;

function isAthleticTop(item) {
  if (!item || item.category !== 'tops') {
    return false;
  }
  const text = getGarmentSearchText(item);
  return (
    ATHLETIC_TOP_REGEX.test(text) ||
    (Array.isArray(item.styleTags) && item.styleTags.includes('sporty'))
  );
}

function isAthleticBottom(item) {
  if (!item || item.category !== 'bottoms') {
    return false;
  }
  const text = getGarmentSearchText(item);
  return (
    ATHLETIC_BOTTOM_REGEX.test(text) ||
    (Array.isArray(item.styleTags) && item.styleTags.includes('sporty'))
  );
}

/**
 * Detects a coordinated athletic top + bottom set (matching or tonal colors),
 * such as a separately saved tracksuit top + matching joggers.
 */
function hasCoordinatedAthleticSet(items) {
  const athTop = items.find(isAthleticTop);
  const athBottom = items.find(isAthleticBottom);
  if (!athTop || !athBottom) {
    return false;
  }
  const topHex = athTop.mainColorHex || extractGarmentColorHex(athTop.mainColor);
  const bottomHex =
    athBottom.mainColorHex || extractGarmentColorHex(athBottom.mainColor);
  if (!topHex || !bottomHex) {
    return false;
  }
  return colorDistanceRgb(topHex, bottomHex) <= 0.12;
}

/**
 * Scores an individual garment (0..100) against a target style using
 * garmentType/title/tags keywords, optional fit, optional styleTags,
 * formality proximity, and soft incompatible-piece penalties.
 */
function scoreGarmentForStyle(item, styleId) {
  const profile = STYLE_PROFILES[styleId];
  if (!profile || !item) {
    return 65;
  }

  const text = getGarmentSearchText(item);
  const itemFormality = estimateGarmentFormality(item);
  const formalityDiff = Math.abs(itemFormality - profile.targetFormality);
  let score = Math.max(30, 82 - formalityDiff * 18);

  // 1. Keyword affinity from actual garmentType / title / tags
  let positiveHits = 0;
  for (const kw of profile.keywords) {
    if (text.includes(kw)) {
      positiveHits += 1;
    }
  }
  if (positiveHits > 0) {
    score += Math.min(26, positiveHits * 13);
  }

  // 2. Soft penalty for clearly off-style garments (never hard-locks out)
  let incompatibleHits = 0;
  for (const badKw of profile.incompatibleKeywords || []) {
    if (text.includes(badKw)) {
      incompatibleHits += 1;
    }
  }
  if (incompatibleHits > 0) {
    score -= Math.min(38, incompatibleHits * 24);
  }

  // 3. Explicit optional styleTags signal
  const styleTags = Array.isArray(item.styleTags) ? item.styleTags : [];
  if (styleTags.includes(styleId)) {
    score += 24;
  } else if (
    styleTags.some((t) => (profile.preferredStyleTags || []).includes(t))
  ) {
    score += 11;
  }
  if (
    styleTags.some((t) => (profile.conflictingStyleTags || []).includes(t)) &&
    !styleTags.includes(styleId)
  ) {
    score -= 16;
  }

  // 4. Explicit optional fit signal
  if (item.fit) {
    if ((profile.preferredFits || []).includes(item.fit)) {
      score += styleId === 'streetwear' && item.fit === 'oversized' ? 18 : 10;
    } else if ((profile.disfavoredFits || []).includes(item.fit)) {
      score -= 8;
    }
  }

  // Streetwear vs Sporty structural differentiation:
  // Streetwear favors oversized/urban layering (bomber, hoodie, jeans, cargo, graphic)
  // over pure tracksuits/leggings; Sporty favors athletic/tracksuit pieces.
  if (styleId === 'streetwear') {
    if (/\b(tracksuits?|track pants?|leggings?|gym|running|training)\b/.test(text)) {
      score -= 12;
    }
    if (
      /\b(oversized|bomber|leather jacket|hoodie|cargo|graphic|jeans?|denim)\b/.test(
        text
      ) ||
      item.fit === 'oversized'
    ) {
      score += 10;
    }
  } else if (styleId === 'sporty') {
    if (
      /\b(tracksuits?|track jackets?|track pants?|zip-?ups?|sweat ?sets?|fleece|sweatshirts?|joggers?|sweatpants|sneakers?|leggings?)\b/.test(
        text
      )
    ) {
      score += 12;
    }
    if (
      (styleTags.includes('streetwear') && !styleTags.includes('sporty')) ||
      /\b(graphic|cargo|leather jacket)\b/.test(text)
    ) {
      score -= 10;
    }
  }

  return clampScore(score);
}

function scoreStyleCompatibility(items, requestedStyle, preferredStyles) {
  const targetStyles = requestedStyle
    ? [requestedStyle]
    : preferredStyles.length > 0
      ? preferredStyles
      : [];

  if (targetStyles.length === 0) {
    return {
      score: 72,
      matchedStyle: null,
      matchesUserPreference: false,
      coordinatedAthleticSet: false,
    };
  }

  const hexes = getOutfitHexes(items);
  const avgFormality =
    items.reduce((sum, item) => sum + estimateGarmentFormality(item), 0) /
    Math.max(1, items.length);
  const coordinatedSet = hasCoordinatedAthleticSet(items);

  let bestScore = 0;
  let bestStyle = targetStyles[0];

  for (const styleId of targetStyles) {
    const palette = STYLE_PALETTES[styleId] || [];
    const profile = STYLE_PROFILES[styleId];
    if (!profile) {
      continue;
    }

    // 1. Per-piece style affinity (0..100) — evaluates every garment individually
    const perPieceScores = items.map((item) =>
      scoreGarmentForStyle(item, styleId)
    );
    const perPieceAvg =
      perPieceScores.reduce((sum, val) => sum + val, 0) /
      Math.max(1, perPieceScores.length);

    // 2. Outfit-level formality alignment (0..100)
    const formalityDiff = Math.abs(avgFormality - profile.targetFormality);
    const formalityScore = Math.max(20, 100 - formalityDiff * 24);

    // 3. Palette proximity (0..100)
    let paletteScore = 65;
    if (hexes.length > 0 && palette.length > 0) {
      const proximities = hexes.map((hex) => {
        const minDist = Math.min(
          ...palette.map((pHex) => colorDistanceRgb(hex, pHex))
        );
        return Math.max(0, 100 - minDist * 145);
      });
      paletteScore =
        proximities.reduce((sum, val) => sum + val, 0) / proximities.length;
    }

    // 4. Coordinated athletic set bonus (tracksuit top + matching joggers in Sporty/Casual)
    let setBonus = 0;
    if (coordinatedSet) {
      if (styleId === 'sporty') {
        setBonus = 12;
      } else if (styleId === 'casual') {
        setBonus = 5;
      }
    }

    const styleTotal = clampScore(
      perPieceAvg * 0.55 + formalityScore * 0.2 + paletteScore * 0.25 + setBonus
    );

    if (styleTotal > bestScore) {
      bestScore = styleTotal;
      bestStyle = styleId;
    }
  }

  const matchesUserPreference =
    preferredStyles.length > 0 && preferredStyles.includes(bestStyle);

  // Subtle boost when requested style also matches user's saved preferred style
  const finalScore = clampScore(
    bestScore + (requestedStyle && matchesUserPreference ? 4 : 0)
  );

  return {
    score: finalScore,
    matchedStyle: bestStyle,
    matchesUserPreference,
    coordinatedAthleticSet: coordinatedSet,
  };
}

function scoreOccasionSuitability(
  items,
  occasion,
  userOccasions,
  requestedStyle = null
) {
  let effectiveOccasion = occasion || null;
  if (!effectiveOccasion && Array.isArray(userOccasions) && userOccasions.length > 0) {
    const conflicts = requestedStyle
      ? STYLE_CONFLICTING_OCCASIONS[requestedStyle]
      : null;
    effectiveOccasion =
      userOccasions.find((occ) => !conflicts || !conflicts.has(occ)) || null;
  }

  if (!effectiveOccasion || !OCCASION_PROFILES[effectiveOccasion]) {
    return { score: 74, effectiveOccasion: null };
  }

  const profile = OCCASION_PROFILES[effectiveOccasion];
  const avgFormality =
    items.reduce((sum, item) => sum + estimateGarmentFormality(item), 0) /
    Math.max(1, items.length);
  const formalityDiff = Math.abs(avgFormality - profile.targetFormality);
  const formalityScore = Math.max(20, 100 - formalityDiff * 25);

  const combinedText = items.map(getGarmentSearchText).join(' ');
  let hits = 0;
  for (const kw of profile.keywords) {
    if (combinedText.includes(kw)) {
      hits += 1;
    }
  }
  const keywordScore = Math.min(100, 55 + hits * 15);

  // Soft boost for Elegant-tagged pieces in Formal / Evening occasions
  let occasionTagAdjust = 0;
  if (
    effectiveOccasion === 'formal_events' ||
    effectiveOccasion === 'evening_dinner'
  ) {
    const hasElegant = items.some(
      (i) => Array.isArray(i.styleTags) && i.styleTags.includes('elegant')
    );
    const hasSportyBottom = items.some(
      (i) =>
        i.category === 'bottoms' &&
        /\b(joggers?|sweatpants|track pants?|leggings?)\b/.test(
          getGarmentSearchText(i)
        )
    );
    if (hasElegant) occasionTagAdjust += 10;
    if (hasSportyBottom) occasionTagAdjust -= 18;
  }

  return {
    score: clampScore(
      formalityScore * 0.68 + keywordScore * 0.32 + occasionTagAdjust
    ),
    effectiveOccasion,
  };
}

function scoreSeasonCompatibility(items, season, userSeasons) {
  const targetSeasons = season
    ? [season]
    : userSeasons.length > 0
      ? userSeasons
      : [];

  if (targetSeasons.length === 0) {
    return { score: 75, effectiveSeason: null };
  }

  const perItemScores = items.map((item) => {
    if (!Array.isArray(item.seasons) || item.seasons.length === 0) {
      return 74; // Neutral/all-season versatile
    }
    const matches = item.seasons.some((s) => targetSeasons.includes(s));
    return matches ? 96 : 36;
  });

  let avg =
    perItemScores.reduce((sum, val) => sum + val, 0) /
    Math.max(1, perItemScores.length);

  // Sensible outerwear adjustment for cold/hot seasons
  const hasOuterwear = items.some((i) => i.category === 'outerwear');
  if (
    hasOuterwear &&
    (targetSeasons.includes('autumn') || targetSeasons.includes('winter'))
  ) {
    avg += 6;
  } else if (hasOuterwear && targetSeasons.length === 1 && targetSeasons[0] === 'summer') {
    avg -= 12;
  }

  return {
    score: clampScore(avg),
    effectiveSeason: targetSeasons[0],
  };
}

function scorePreferencesAndInstructions(items, favoriteColorHexes, instructions) {
  let score = 70;
  const hexes = getOutfitHexes(items);
  let favoriteColorsMatched = 0;

  if (favoriteColorHexes.length > 0 && hexes.length > 0) {
    for (const hex of hexes) {
      const close = favoriteColorHexes.some(
        (favHex) => colorDistanceRgb(hex, favHex) <= 0.16
      );
      if (close) {
        favoriteColorsMatched += 1;
      }
    }
    if (favoriteColorsMatched > 0) {
      score += Math.min(20, favoriteColorsMatched * 10);
    }
  }

  const avgFormality =
    items.reduce((sum, item) => sum + estimateGarmentFormality(item), 0) /
    Math.max(1, items.length);

  if (instructions.flags.has(STYLIST_INSTRUCTIONS.MORE_CASUAL)) {
    score += avgFormality <= 2.5 ? 16 : -14;
  }
  if (instructions.flags.has(STYLIST_INSTRUCTIONS.MORE_FORMAL)) {
    score += avgFormality >= 3.5 ? 16 : -14;
  }
  if (instructions.flags.has(STYLIST_INSTRUCTIONS.MORE_MINIMAL)) {
    const neutralRatio =
      hexes.length > 0
        ? hexes.filter(isNeutralHex).length / hexes.length
        : 0.5;
    score += neutralRatio >= 0.65 && items.length <= 4 ? 14 : -8;
  }
  if (instructions.flags.has(STYLIST_INSTRUCTIONS.MORE_COLORFUL)) {
    const vibrantCount = hexes.filter((h) => hexToHsv(h).s >= 38).length;
    score += vibrantCount >= 1 ? 14 : -10;
  }

  for (const avoidHex of instructions.avoidColors) {
    const containsAvoided = hexes.some(
      (hex) => colorDistanceRgb(hex, avoidHex) <= 0.15
    );
    if (containsAvoided) {
      score -= 32;
    } else {
      score += 6;
    }
  }

  for (const preferHex of instructions.preferColors) {
    const containsPreferred = hexes.some(
      (hex) => colorDistanceRgb(hex, preferHex) <= 0.16
    );
    if (containsPreferred) {
      score += 18;
    } else {
      score -= 6;
    }
  }

  return {
    score: clampScore(score),
    favoriteColorsMatched,
  };
}

function buildExplanations({
  colorResult,
  styleResult,
  occasionResult,
  seasonResult,
  prefResult,
  requestedStyle,
  occasion,
  season,
  instructions,
}) {
  const explanations = [];

  // 1. Color harmony explanation
  if (colorResult.allNeutral) {
    explanations.push('The neutral palette creates a balanced look.');
  } else if (colorResult.colorHarmonyScore >= 82) {
    explanations.push('The color palette creates a cohesive, well-balanced look.');
  } else if (colorResult.colorHarmonyScore >= 68) {
    explanations.push('The selected tones pair together with clean visual balance.');
  } else {
    explanations.push('This combination pairs contrasting tones for an expressive mix.');
  }

  // 2. Style explanation
  if (requestedStyle && STYLE_NAME_MAP[requestedStyle]) {
    explanations.push(
      `These pieces align with your requested ${STYLE_NAME_MAP[requestedStyle]} style.`
    );
  } else if (
    styleResult.matchedStyle &&
    STYLE_NAME_MAP[styleResult.matchedStyle]
  ) {
    explanations.push(
      `These pieces complement your preferred ${STYLE_NAME_MAP[styleResult.matchedStyle]} style.`
    );
  }

  // 3. Occasion explanation
  if (occasion && OCCASION_LABEL_MAP[occasion]) {
    explanations.push(
      `This outfit is suitable for ${OCCASION_LABEL_MAP[occasion]}.`
    );
  } else if (
    occasionResult.effectiveOccasion &&
    OCCASION_LABEL_MAP[occasionResult.effectiveOccasion]
  ) {
    explanations.push(
      `This outfit fits your ${OCCASION_LABEL_MAP[occasionResult.effectiveOccasion]} preference.`
    );
  }

  // 4. Season / Personal Color / Favorite Color / Instruction detail (keep concise: max 4)
  if (
    explanations.length < 4 &&
    season &&
    SEASON_LABEL_MAP[season] &&
    seasonResult.score >= 70
  ) {
    explanations.push(
      `Selected pieces work well for ${SEASON_LABEL_MAP[season]}.`
    );
  }

  if (
    explanations.length < 4 &&
    colorResult.personalColorApplied &&
    colorResult.personalColorScore >= 72
  ) {
    explanations.push(
      'The colors complement your saved personal color profile.'
    );
  } else if (explanations.length < 4 && prefResult.favoriteColorsMatched > 0) {
    explanations.push(
      'Incorporates tones close to your saved favorite colors.'
    );
  }

  if (explanations.length < 4 && instructions.appliedList.length > 0) {
    const first = instructions.appliedList[0];
    if (first.type === STYLIST_INSTRUCTIONS.MORE_CASUAL) {
      explanations.push('Styled in a more relaxed direction per your instruction.');
    } else if (first.type === STYLIST_INSTRUCTIONS.MORE_FORMAL) {
      explanations.push('Elevated toward a more formal direction per your instruction.');
    } else if (first.type === STYLIST_INSTRUCTIONS.MORE_MINIMAL) {
      explanations.push('Streamlined for a cleaner, more minimal silhouette.');
    } else if (first.type === STYLIST_INSTRUCTIONS.MORE_COLORFUL) {
      explanations.push('Selected to bring richer color presence to the look.');
    }
  }

  return explanations.slice(0, 4);
}

function computeSwapCompatibility(items, byCategory) {
  const swappableGarmentIds = [];
  const swappableCategories = [];
  const alternativeCountsByCategory = {};

  for (const item of items) {
    const pool = byCategory[item.category] || [];
    const altCount = pool.filter((candidate) => candidate.id !== item.id).length;
    alternativeCountsByCategory[item.category] = altCount;
    if (altCount > 0) {
      swappableGarmentIds.push(item.id);
      if (!swappableCategories.includes(item.category)) {
        swappableCategories.push(item.category);
      }
    }
  }

  return {
    swappableGarmentIds,
    swappableCategories,
    alternativeCountsByCategory,
  };
}

function evaluateOutfitCandidate(items, context) {
  const {
    requestedStyle,
    occasion,
    season,
    userStyleProfile,
    personalColorProfile,
    favoriteColorHexes,
    instructions,
    byCategory,
    baseType,
  } = context;

  const colorResult = scoreColorAndPersonal(items, personalColorProfile);
  const styleResult = scoreStyleCompatibility(
    items,
    requestedStyle,
    userStyleProfile.preferredStyles
  );
  const occasionResult = scoreOccasionSuitability(
    items,
    occasion,
    userStyleProfile.occasions,
    requestedStyle
  );
  const seasonResult = scoreSeasonCompatibility(
    items,
    season,
    userStyleProfile.preferredSeasons
  );
  const prefResult = scorePreferencesAndInstructions(
    items,
    favoriteColorHexes,
    instructions
  );

  const setCohesionBoost =
    requestedStyle === 'sporty' && styleResult.coordinatedAthleticSet ? 4 : 0;

  const overallScore = requestedStyle
    ? clampScore(
        styleResult.score * 0.4 +
          colorResult.colorHarmonyScore * 0.22 +
          occasionResult.score * 0.16 +
          seasonResult.score * 0.12 +
          prefResult.score * 0.1 +
          setCohesionBoost
      )
    : clampScore(
        colorResult.colorHarmonyScore * 0.3 +
          styleResult.score * 0.25 +
          occasionResult.score * 0.2 +
          seasonResult.score * 0.15 +
          prefResult.score * 0.1
      );

  const garmentIds = items.map((i) => i.id);
  const canonicalKey = [...garmentIds].sort().join('|');
  const deterministicId = `rec-${baseType}-${[...garmentIds].sort().join('_')}`;

  const explanations = buildExplanations({
    colorResult,
    styleResult,
    occasionResult,
    seasonResult,
    prefResult,
    requestedStyle,
    occasion,
    season,
    instructions,
  });

  return {
    canonicalKey,
    recommendation: {
      id: deterministicId,
      engine: STYLIST_ENGINE_TYPE,
      engineLabel: STYLIST_ENGINE_LABEL,
      garmentIds,
      baseType,
      requestedStyle,
      occasion,
      season,
      overallScore,
      scoreBreakdown: {
        colorHarmony: colorResult.colorHarmonyScore,
        styleMatch: styleResult.score,
        occasionFit: occasionResult.score,
        seasonFit: seasonResult.score,
        preferenceMatch: prefResult.score,
        personalColorScore: colorResult.personalColorScore,
      },
      explanations,
      colorStory: extractOutfitColorStory(items),
      appliedPreferences: {
        requestedStyle,
        effectiveStyles: requestedStyle
          ? [requestedStyle]
          : [...userStyleProfile.preferredStyles],
        occasion: occasionResult.effectiveOccasion,
        season: seasonResult.effectiveSeason,
        favoriteColorsUsed: prefResult.favoriteColorsMatched > 0,
        personalColorApplied: colorResult.personalColorApplied,
        instructionsApplied: instructions.appliedList,
      },
      swapCompatibility: computeSwapCompatibility(items, byCategory),
    },
  };
}

function pickBestOptionalPiece(
  currentItems,
  candidates,
  context,
  { requireNonDegrading = false } = {}
) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return null;
  }

  const usedIds = new Set(currentItems.map((i) => i.id));
  const baselineScore = requireNonDegrading
    ? evaluateOutfitCandidate(currentItems, context).recommendation.overallScore
    : -1;
  let bestItem = null;
  let bestScore = -1;

  for (const candidate of candidates) {
    if (usedIds.has(candidate.id)) {
      continue;
    }
    const trial = [...currentItems, candidate];
    const { recommendation } = evaluateOutfitCandidate(trial, context);
    if (
      recommendation.overallScore > bestScore ||
      (recommendation.overallScore === bestScore &&
        bestItem &&
        candidate.id.localeCompare(bestItem.id) < 0)
    ) {
      bestScore = recommendation.overallScore;
      bestItem = candidate;
    }
  }

  if (requireNonDegrading && bestScore < baselineScore - 2) {
    return null;
  }

  return bestItem;
}

function preRankCategoryPool(pool, context, limit = 12) {
  if (!Array.isArray(pool) || pool.length <= limit) {
    return Array.isArray(pool) ? pool : [];
  }

  const targetStyle =
    context.requestedStyle ||
    (context.userStyleProfile.preferredStyles.length > 0
      ? context.userStyleProfile.preferredStyles[0]
      : null);
  const targetSeasons = context.season
    ? [context.season]
    : context.userStyleProfile.preferredSeasons;

  const scored = pool.map((item) => {
    const styleScore = targetStyle ? scoreGarmentForStyle(item, targetStyle) : 65;
    let seasonScore = 74;
    if (targetSeasons.length > 0 && Array.isArray(item.seasons) && item.seasons.length > 0) {
      seasonScore = item.seasons.some((s) => targetSeasons.includes(s)) ? 95 : 40;
    }
    return {
      item,
      rankScore: styleScore * 0.75 + seasonScore * 0.25,
    };
  });

  scored.sort((a, b) => {
    if (b.rankScore !== a.rankScore) {
      return b.rankScore - a.rankScore;
    }
    return a.item.id.localeCompare(b.item.id);
  });

  return scored.slice(0, limit).map((entry) => entry.item);
}

function groupByCategory(items) {
  const groups = {
    tops: [],
    bottoms: [],
    dresses: [],
    outerwear: [],
    shoes: [],
    bags: [],
    accessories: [],
  };
  for (const item of items) {
    if (groups[item.category]) {
      groups[item.category].push(item);
    }
  }
  return groups;
}

function buildOutfitWithOptionals(baseItems, byCategory, context) {
  const items = [...baseItems];
  const isMinimal = context.instructions.flags.has(
    STYLIST_INSTRUCTIONS.MORE_MINIMAL
  );
  const isSummerOnly =
    context.season === 'summer' ||
    (!context.season &&
      context.userStyleProfile.preferredSeasons.length === 1 &&
      context.userStyleProfile.preferredSeasons[0] === 'summer');

  // 1. Shoes (always try to include if available)
  const bestShoes = pickBestOptionalPiece(items, byCategory.shoes, context);
  if (bestShoes) {
    items.push(bestShoes);
  }

  // 2. Outerwear (include when available unless strictly summer-only or off-style)
  if (byCategory.outerwear.length > 0 && !isSummerOnly) {
    const bestOuterwear = pickBestOptionalPiece(
      items,
      byCategory.outerwear,
      context,
      { requireNonDegrading: Boolean(context.requestedStyle) }
    );
    if (bestOuterwear) {
      items.push(bestOuterwear);
    }
  }

  // 3. Bag
  if (byCategory.bags.length > 0 && (!isMinimal || items.length < 4)) {
    const bestBag = pickBestOptionalPiece(items, byCategory.bags, context);
    if (bestBag) {
      items.push(bestBag);
    }
  }

  // 4. Accessory (skip when more_minimal and already 4+ pieces)
  if (byCategory.accessories.length > 0 && (!isMinimal || items.length < 4)) {
    const bestAccessory = pickBestOptionalPiece(
      items,
      byCategory.accessories,
      context
    );
    if (bestAccessory) {
      items.push(bestAccessory);
    }
  }

  return items;
}

/**
 * Generates 1–3 deterministic outfit recommendations strictly from the user's
 * real wardrobe items and saved preferences.
 */
export function generateOutfitRecommendations(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      engine: STYLIST_ENGINE_TYPE,
      engineLabel: STYLIST_ENGINE_LABEL,
      status: 'invalid_input',
      emptyReason: 'Invalid stylist request input.',
      recommendations: [],
    };
  }

  const wardrobeItems = sanitizeWardrobeForStylist(input.wardrobeItems);
  if (wardrobeItems.length === 0) {
    return {
      engine: STYLIST_ENGINE_TYPE,
      engineLabel: STYLIST_ENGINE_LABEL,
      status: 'empty_wardrobe',
      emptyReason:
        'Your wardrobe is empty. Add at least a top and bottom, or a dress, to receive outfit recommendations.',
      recommendations: [],
    };
  }

  const byCategory = groupByCategory(wardrobeItems);
  const hasTopBottom =
    byCategory.tops.length > 0 && byCategory.bottoms.length > 0;
  const hasDress = byCategory.dresses.length > 0;

  if (!hasTopBottom && !hasDress) {
    let emptyReason =
      'Add at least one top and one bottom, or a dress, to build a complete outfit.';
    if (byCategory.tops.length > 0 && byCategory.bottoms.length === 0) {
      emptyReason =
        'You have tops in your wardrobe, but no bottoms or dresses yet. Add a bottom or dress to build complete outfits.';
    } else if (byCategory.bottoms.length > 0 && byCategory.tops.length === 0) {
      emptyReason =
        'You have bottoms in your wardrobe, but no tops or dresses yet. Add a top or dress to build complete outfits.';
    }

    return {
      engine: STYLIST_ENGINE_TYPE,
      engineLabel: STYLIST_ENGINE_LABEL,
      status: 'insufficient_wardrobe',
      emptyReason,
      recommendations: [],
    };
  }

  const userStyleProfile = createUserStyleProfile(input.userStyleProfile);
  const personalColorProfile =
    input.personalColorProfile &&
    typeof input.personalColorProfile === 'object' &&
    !Array.isArray(input.personalColorProfile)
      ? input.personalColorProfile
      : null;

  const requestedStyle =
    typeof input.requestedStyle === 'string' &&
    VALID_STYLE_SET.has(input.requestedStyle.trim().toLowerCase())
      ? input.requestedStyle.trim().toLowerCase()
      : null;

  const occasion =
    typeof input.occasion === 'string' &&
    VALID_OCCASION_SET.has(input.occasion.trim().toLowerCase())
      ? input.occasion.trim().toLowerCase()
      : null;

  const season =
    typeof input.season === 'string' &&
    VALID_SEASON_SET.has(input.season.trim().toLowerCase())
      ? input.season.trim().toLowerCase()
      : null;

  const maxRecommendations = Math.max(
    1,
    Math.min(
      10,
      typeof input.maxRecommendations === 'number' &&
        Number.isFinite(input.maxRecommendations)
        ? Math.floor(input.maxRecommendations)
        : 3
    )
  );

  const instructions = normalizeStructuredInstructions(input.instructions);
  const favoriteColorHexes = getFavoriteColorHexes(userStyleProfile);

  const baseContext = {
    requestedStyle,
    occasion,
    season,
    userStyleProfile,
    personalColorProfile,
    favoriteColorHexes,
    instructions,
    byCategory,
  };

  // Pre-rank pools by style & season relevance before bounding so relevant
  // items beyond index 12 alphabetically are never silently dropped.
  const topsPool = preRankCategoryPool(byCategory.tops, baseContext, 12);
  const bottomsPool = preRankCategoryPool(byCategory.bottoms, baseContext, 12);
  const dressesPool = preRankCategoryPool(byCategory.dresses, baseContext, 12);

  const rawCandidates = [];

  for (const top of topsPool) {
    for (const bottom of bottomsPool) {
      if (top.id === bottom.id) {
        continue;
      }
      const ctx = { ...baseContext, baseType: 'top_bottom' };
      const fullItems = buildOutfitWithOptionals([top, bottom], byCategory, ctx);
      const evaluated = evaluateOutfitCandidate(fullItems, ctx);
      rawCandidates.push({
        ...evaluated,
        baseKey: `${top.id}|${bottom.id}`,
      });
    }
  }

  for (const dress of dressesPool) {
    const ctx = { ...baseContext, baseType: 'dress' };
    const fullItems = buildOutfitWithOptionals([dress], byCategory, ctx);
    const evaluated = evaluateOutfitCandidate(fullItems, ctx);
    rawCandidates.push({
      ...evaluated,
      baseKey: dress.id,
    });
  }

  // Deduplicate by exact garment set and sort deterministically
  const seenKeys = new Set();
  const uniqueCandidates = [];
  for (const candidate of rawCandidates) {
    if (seenKeys.has(candidate.canonicalKey)) {
      continue;
    }
    seenKeys.add(candidate.canonicalKey);
    uniqueCandidates.push(candidate);
  }

  uniqueCandidates.sort((a, b) => {
    if (b.recommendation.overallScore !== a.recommendation.overallScore) {
      return b.recommendation.overallScore - a.recommendation.overallScore;
    }
    return a.canonicalKey.localeCompare(b.canonicalKey);
  });

  // Select up to 1–3 diverse recommendations (prefer distinct base combinations)
  const selected = [];
  const usedBaseKeys = new Set();

  for (const candidate of uniqueCandidates) {
    if (selected.length >= maxRecommendations) {
      break;
    }
    if (usedBaseKeys.has(candidate.baseKey)) {
      continue;
    }
    usedBaseKeys.add(candidate.baseKey);
    selected.push(candidate.recommendation);
  }

  // Fill remaining slots only if fewer unique bases exist
  if (selected.length < maxRecommendations) {
    const selectedIds = new Set(selected.map((r) => r.id));
    for (const candidate of uniqueCandidates) {
      if (selected.length >= maxRecommendations) {
        break;
      }
      if (!selectedIds.has(candidate.recommendation.id)) {
        selectedIds.add(candidate.recommendation.id);
        selected.push(candidate.recommendation);
      }
    }
  }

  return {
    engine: STYLIST_ENGINE_TYPE,
    engineLabel: STYLIST_ENGINE_LABEL,
    status: 'ok',
    emptyReason: null,
    recommendations: selected,
  };
}

/**
 * Pure helper to replace a single garment in an existing recommendation while
 * keeping all unaffected garment IDs unchanged, preserving outfit validity,
 * and excluding rejected items.
 */
export function swapOutfitPiece(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      success: false,
      replacedGarmentId: null,
      newGarmentId: null,
      category: null,
      recommendation: null,
      reason: 'Invalid swap request.',
    };
  }

  const { recommendation, targetGarmentId, targetCategory } = input;
  if (
    !recommendation ||
    typeof recommendation !== 'object' ||
    !Array.isArray(recommendation.garmentIds) ||
    recommendation.garmentIds.length === 0
  ) {
    return {
      success: false,
      replacedGarmentId: null,
      newGarmentId: null,
      category: null,
      recommendation: null,
      reason: 'No valid outfit recommendation provided for swapping.',
    };
  }

  const wardrobeItems = sanitizeWardrobeForStylist(input.wardrobeItems);
  const itemById = new Map(wardrobeItems.map((item) => [item.id, item]));
  const byCategory = groupByCategory(wardrobeItems);

  // Resolve current outfit items strictly from actual wardrobe
  const currentItems = recommendation.garmentIds
    .map((id) => itemById.get(id))
    .filter(Boolean);

  if (currentItems.length !== recommendation.garmentIds.length) {
    return {
      success: false,
      replacedGarmentId: null,
      newGarmentId: null,
      category: null,
      recommendation: null,
      reason:
        'One or more garments in this outfit are no longer in your wardrobe.',
    };
  }

  const normalizedCategory =
    typeof targetCategory === 'string'
      ? targetCategory.trim().toLowerCase()
      : null;

  let targetIndex = -1;
  if (typeof targetGarmentId === 'string' && targetGarmentId.trim()) {
    const cleanTargetId = targetGarmentId.trim();
    targetIndex = currentItems.findIndex((item) => item.id === cleanTargetId);
  } else if (normalizedCategory) {
    targetIndex = currentItems.findIndex(
      (item) => item.category === normalizedCategory
    );
  }

  if (targetIndex === -1) {
    return {
      success: false,
      replacedGarmentId: null,
      newGarmentId: null,
      category: normalizedCategory,
      recommendation: null,
      reason: 'Target garment was not found in this recommendation.',
    };
  }

  const targetItem = currentItems[targetIndex];
  const category = targetItem.category;

  const rejectedSet = new Set([
    targetItem.id,
    ...(Array.isArray(input.rejectedGarmentIds)
      ? input.rejectedGarmentIds.filter((id) => typeof id === 'string')
      : []),
  ]);
  const unaffectedIds = new Set(
    currentItems.filter((_, idx) => idx !== targetIndex).map((item) => item.id)
  );

  // Strictly same-category real wardrobe replacements so outfit base stays valid
  const candidates = (byCategory[category] || []).filter(
    (candidate) =>
      !rejectedSet.has(candidate.id) && !unaffectedIds.has(candidate.id)
  );

  if (candidates.length === 0) {
    const categoryLabel = getWardrobeCategoryLabel(category) || category;
    return {
      success: false,
      replacedGarmentId: targetItem.id,
      newGarmentId: null,
      category,
      recommendation: null,
      reason: `No other suitable ${categoryLabel} item is available in your wardrobe.`,
    };
  }

  const userStyleProfile = createUserStyleProfile(input.userStyleProfile);
  const personalColorProfile =
    input.personalColorProfile &&
    typeof input.personalColorProfile === 'object' &&
    !Array.isArray(input.personalColorProfile)
      ? input.personalColorProfile
      : null;

  const requestedStyle =
    typeof input.requestedStyle === 'string' &&
    VALID_STYLE_SET.has(input.requestedStyle.trim().toLowerCase())
      ? input.requestedStyle.trim().toLowerCase()
      : recommendation.requestedStyle || null;

  const occasion =
    typeof input.occasion === 'string' &&
    VALID_OCCASION_SET.has(input.occasion.trim().toLowerCase())
      ? input.occasion.trim().toLowerCase()
      : recommendation.occasion || null;

  const season =
    typeof input.season === 'string' &&
    VALID_SEASON_SET.has(input.season.trim().toLowerCase())
      ? input.season.trim().toLowerCase()
      : recommendation.season || null;

  const instructions = normalizeStructuredInstructions(input.instructions);
  const favoriteColorHexes = getFavoriteColorHexes(userStyleProfile);
  const baseType = currentItems.some((item) => item.category === 'dresses')
    ? 'dress'
    : 'top_bottom';

  const context = {
    requestedStyle,
    occasion,
    season,
    userStyleProfile,
    personalColorProfile,
    favoriteColorHexes,
    instructions,
    byCategory,
    baseType,
  };

  let bestCandidate = null;
  let bestEvaluated = null;

  for (const candidate of candidates) {
    const nextItems = [...currentItems];
    nextItems[targetIndex] = candidate;
    const evaluated = evaluateOutfitCandidate(nextItems, context);
    if (
      !bestEvaluated ||
      evaluated.recommendation.overallScore >
        bestEvaluated.recommendation.overallScore ||
      (evaluated.recommendation.overallScore ===
        bestEvaluated.recommendation.overallScore &&
        candidate.id.localeCompare(bestCandidate.id) < 0)
    ) {
      bestCandidate = candidate;
      bestEvaluated = evaluated;
    }
  }

  return {
    success: true,
    replacedGarmentId: targetItem.id,
    newGarmentId: bestCandidate.id,
    category,
    recommendation: bestEvaluated.recommendation,
    reason: `Swapped ${getWardrobeCategoryLabel(category) || category} with an alternative from your wardrobe.`,
  };
}
