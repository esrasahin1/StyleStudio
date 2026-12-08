// Stable wardrobe taxonomy for StyleStudio's My Wardrobe feature.
// Category identifiers are immutable keys used in persistence, filtering,
// Outfit Studio, Outfit Planner, and future AI Stylist metadata.

export const WARDROBE_CATEGORIES = [
  {
    id: 'tops',
    label: 'Tops',
    suggestedTypes: [
      'Shirt',
      'Blouse',
      'Sleeveless Blouse',
      'T-Shirt',
      'Tank Top',
      'Crop Top',
      'Knit Sweater',
      'Fleece / Sweatshirt',
      'Turtleneck',
      'Camisole',
      'Polo',
    ],
  },
  {
    id: 'bottoms',
    label: 'Bottoms',
    suggestedTypes: [
      'Trousers',
      'Tailored Pants',
      'Jeans',
      'Midi Skirt',
      'Mini Skirt',
      'Shorts',
      'Capri / Long Shorts',
      'Joggers / Sweatpants',
      'Leggings',
    ],
  },
  {
    id: 'dresses',
    label: 'Dresses',
    suggestedTypes: [
      'Midi Dress',
      'Maxi Dress',
      'Slip Dress',
      'Shirt Dress',
      'Evening Dress',
      'Jumpsuit',
    ],
  },
  {
    id: 'outerwear',
    label: 'Outerwear',
    suggestedTypes: [
      'Tailored Blazer',
      'Trench Coat',
      'Wool Coat',
      'Leather Jacket',
      'Denim Jacket',
      'Cardigan',
      'Bomber Jacket',
    ],
  },
  {
    id: 'shoes',
    label: 'Shoes',
    suggestedTypes: [
      'Loafers',
      'Heels',
      'Ankle Boots',
      'Knee-High Boots',
      'Sneakers',
      'Ballet Flats',
      'Sandals',
    ],
  },
  {
    id: 'bags',
    label: 'Bags',
    suggestedTypes: [
      'Tote Bag',
      'Shoulder Bag',
      'Crossbody Bag',
      'Clutch',
      'Structured Handbag',
      'Mini Bag',
    ],
  },
  {
    id: 'accessories',
    label: 'Accessories',
    suggestedTypes: [
      'Belt',
      'Silk Scarf',
      'Sunglasses',
      'Jewelry',
      'Watch',
      'Hat',
      'Gloves',
    ],
  },
];

export const WARDROBE_CATEGORY_IDS = WARDROBE_CATEGORIES.map((c) => c.id);

export const WARDROBE_CATEGORY_MAP = WARDROBE_CATEGORIES.reduce((acc, cat) => {
  acc[cat.id] = cat;
  return acc;
}, {});

export const WARDROBE_SEASONS = [
  { id: 'spring', label: 'Spring' },
  { id: 'summer', label: 'Summer' },
  { id: 'autumn', label: 'Autumn' },
  { id: 'winter', label: 'Winter' },
];

export const WARDROBE_SEASON_IDS = WARDROBE_SEASONS.map((s) => s.id);

export const WARDROBE_SLEEVE_LENGTHS = [
  { id: 'sleeveless', label: 'Sleeveless' },
  { id: 'spaghetti_straps', label: 'Spaghetti Straps' },
  { id: 'short', label: 'Short' },
  { id: 'three_quarter', label: 'Three-quarter' },
  { id: 'long', label: 'Long' },
  { id: 'off_shoulder', label: 'Off-shoulder' },
  { id: 'strapless', label: 'Strapless' },
];

export const WARDROBE_SLEEVE_LENGTH_IDS = WARDROBE_SLEEVE_LENGTHS.map(
  (s) => s.id
);

const WARDROBE_SLEEVE_LENGTH_SET = new Set(WARDROBE_SLEEVE_LENGTH_IDS);

export const WARDROBE_TOP_LENGTHS = [
  { id: 'cropped', label: 'Cropped' },
  { id: 'regular', label: 'Regular' },
  { id: 'longline', label: 'Longline' },
];

export const WARDROBE_TOP_LENGTH_IDS = WARDROBE_TOP_LENGTHS.map((l) => l.id);

const WARDROBE_TOP_LENGTH_SET = new Set(WARDROBE_TOP_LENGTH_IDS);

export const WARDROBE_FITS = [
  { id: 'slim', label: 'Slim' },
  { id: 'regular', label: 'Regular' },
  { id: 'relaxed', label: 'Relaxed' },
  { id: 'oversized', label: 'Oversized' },
];

export const WARDROBE_FIT_IDS = WARDROBE_FITS.map((f) => f.id);
const WARDROBE_FIT_SET = new Set(WARDROBE_FIT_IDS);

export const WARDROBE_STYLE_TAGS = [
  { id: 'basic', label: 'Basic' },
  { id: 'classic', label: 'Classic' },
  { id: 'casual', label: 'Casual' },
  { id: 'sporty', label: 'Sporty' },
  { id: 'streetwear', label: 'Streetwear' },
  { id: 'old-money', label: 'Old Money' },
  { id: 'elegant', label: 'Elegant' },
];

export const WARDROBE_STYLE_TAG_IDS = WARDROBE_STYLE_TAGS.map((t) => t.id);
const WARDROBE_STYLE_TAG_SET = new Set(WARDROBE_STYLE_TAG_IDS);
export const MAX_WARDROBE_STYLE_TAGS = 3;

export const WARDROBE_SOURCE_TYPES = {
  GALLERY: 'gallery',
  CAMERA: 'camera',
  RECOLOR_EXPERIMENT: 'recolor_experiment',
};

export const WARDROBE_SORT_OPTIONS = {
  NEWEST: 'newest',
  OLDEST: 'oldest',
  CATEGORY: 'category',
  TITLE_ASC: 'title_asc',
};

export function isValidWardrobeCategory(value) {
  if (typeof value !== 'string') {
    return false;
  }
  return Object.prototype.hasOwnProperty.call(
    WARDROBE_CATEGORY_MAP,
    value.trim().toLowerCase()
  );
}

export function normalizeWardrobeCategory(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const clean = value.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(WARDROBE_CATEGORY_MAP, clean)
    ? clean
    : null;
}

export function getWardrobeCategoryLabel(categoryId) {
  const normalized = normalizeWardrobeCategory(categoryId);
  return normalized ? WARDROBE_CATEGORY_MAP[normalized].label : '';
}

export function normalizeWardrobeSleeveLength(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const clean = value.trim().toLowerCase();
  return WARDROBE_SLEEVE_LENGTH_SET.has(clean) ? clean : null;
}

export function normalizeWardrobeTopLength(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const clean = value.trim().toLowerCase();
  return WARDROBE_TOP_LENGTH_SET.has(clean) ? clean : null;
}

export function normalizeWardrobeFit(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const clean = value.trim().toLowerCase();
  return WARDROBE_FIT_SET.has(clean) ? clean : null;
}

export function normalizeWardrobeStyleTags(rawTags) {
  if (!Array.isArray(rawTags)) {
    return [];
  }
  const seen = new Set();
  const clean = [];
  for (const entry of rawTags) {
    if (clean.length >= MAX_WARDROBE_STYLE_TAGS) {
      break;
    }
    if (typeof entry !== 'string') {
      continue;
    }
    const normalized = entry.trim().toLowerCase();
    if (!WARDROBE_STYLE_TAG_SET.has(normalized) || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    clean.push(normalized);
  }
  return clean;
}
