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
      'T-Shirt',
      'Knit Sweater',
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
