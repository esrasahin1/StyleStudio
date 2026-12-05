// Educational content, quick-start fashion colors, and garment role templates
// for the interactive Color Harmony experience.

export const HARMONY_TYPES = [
  {
    id: 'monochromatic',
    label: 'Monochromatic',
    shortLabel: 'Mono',
    eyebrow: 'SINGLE-HUE TONAL FLOW',
    tagline: 'Light, mid, and deep shades of one color family.',
    education: {
      whatItMeans:
        'Uses one base color family across lighter tints, medium tones, and deeper shades.',
      whyItWorks:
        'Because every piece shares the same hue, the eye moves smoothly from head to toe without visual friction.',
      outfitUses:
        'Ideal for elongated everyday silhouettes, minimalist tailoring, knit-on-trouser looks, and quiet luxury layering.',
      balanceTip:
        'Mix matte and textured fabrics—such as wool, silk, linen, or suede—so similar tones feel rich rather than flat.',
    },
  },
  {
    id: 'analogous',
    label: 'Analogous',
    shortLabel: 'Analogous',
    eyebrow: 'NEIGHBORING HUES',
    tagline: 'Colors sitting side by side on the wheel for smooth transitions.',
    education: {
      whatItMeans:
        'Combines your base color with its close neighbors on the color wheel (narrow 20°, classic 30°, or expressive 45°).',
      whyItWorks:
        'Neighboring hues naturally share undertones, so they feel cohesive while adding more variety than a single color.',
      outfitUses:
        'Great for relaxed daytime outfits, layered jackets over knits, and editorial palettes with gentle warmth or coolness.',
      balanceTip:
        'Let one color stay calmer and slightly lighter or deeper so all three shades do not compete at the exact same intensity.',
    },
  },
  {
    id: 'complementary',
    label: 'Complementary',
    shortLabel: 'Complement',
    eyebrow: 'OPPOSITE-WHEEL CONTRAST',
    tagline: 'Opposite colors paired for deliberate editorial energy.',
    education: {
      whatItMeans:
        'Pairs your base color with the hue directly across from it on the color wheel (180° opposite).',
      whyItWorks:
        'Opposites naturally sharpen and energize each other—creating instant focal interest when proportioned thoughtfully.',
      outfitUses:
        'Works beautifully for statement outerwear, crisp evening looks, or elevating a neutral outfit with one opposite accent.',
      balanceTip:
        'Compare Balanced vs. High Contrast above: anchoring opposites with a calm neutral makes everyday styling much easier to wear.',
    },
  },
  {
    id: 'triadic',
    label: 'Triadic',
    shortLabel: 'Triadic',
    eyebrow: 'THREE-WAY WHEEL BALANCE',
    tagline: 'Three evenly spaced colors (120° apart) styled with restraint.',
    education: {
      whatItMeans:
        'Selects three hues spaced evenly around the color wheel so each color brings its own distinct character.',
      whyItWorks:
        'Equal spacing creates natural visual equilibrium—lively and expressive without leaning too heavily to one side.',
      outfitUses:
        'Best for creative daytime looks, resort tailoring, or adding personality through a third accessory tone.',
      balanceTip:
        'Avoid wearing all three colors at full brightness and equal size. Soften the largest piece and keep the third color as a small accent.',
    },
  },
];

export const ANALOGOUS_SPREAD_OPTIONS = [
  {
    value: 20,
    label: '20° · Close',
    hint: 'Subtle, near-tonal flow',
  },
  {
    value: 30,
    label: '30° · Classic',
    hint: 'Natural everyday balance',
  },
  {
    value: 45,
    label: '45° · Expressive',
    hint: 'Wider editorial variety',
  },
];

export const COMPLEMENTARY_MODE_OPTIONS = [
  {
    value: 'balanced',
    label: 'Balanced',
    hint: 'Neutral anchor + refined accent',
  },
  {
    value: 'high-contrast',
    label: 'High Contrast',
    hint: 'Direct opposite energy',
  },
];

export const TRIADIC_MODE_OPTIONS = [
  {
    value: 'softened',
    label: 'Softened',
    hint: 'Muted base + wearable accents',
  },
  {
    value: 'vibrant',
    label: 'Vibrant',
    hint: 'Clearer three-color statement',
  },
];

export const HARMONY_SEED_PRESETS = [
  { id: 'burgundy', name: 'Burgundy', hex: '#792F3D' },
  { id: 'camel', name: 'Camel', hex: '#C8A986' },
  { id: 'olive', name: 'Olive', hex: '#666E4C' },
  { id: 'navy', name: 'Navy', hex: '#233044' },
  { id: 'terracotta', name: 'Terracotta', hex: '#B66E52' },
  { id: 'dusty-rose', name: 'Dusty Rose', hex: '#C699A0' },
  { id: 'emerald', name: 'Emerald', hex: '#215B4A' },
  { id: 'espresso', name: 'Espresso', hex: '#604638' },
];

export const OUTFIT_ROLE_TEMPLATES = {
  monochromatic: {
    dominant: {
      roleLabel: 'Dominant',
      suggestedShare: '~60%',
      garments: 'Tailored trousers, midi dress, or structured coat',
    },
    secondary: {
      roleLabel: 'Secondary',
      suggestedShare: '~30%',
      garments: 'Fine-gauge knit, silk blouse, or overshirt',
    },
    accent: {
      roleLabel: 'Accent',
      suggestedShare: '~10%',
      garments: 'Leather bag, belt, loafers, or silk scarf',
    },
  },
  analogous: {
    dominant: {
      roleLabel: 'Dominant',
      suggestedShare: '~60%',
      garments: 'Coat, blazer, or wide-leg tailored trousers',
    },
    secondary: {
      roleLabel: 'Secondary',
      suggestedShare: '~30%',
      garments: 'Knit sweater, crisp shirt, or draped top',
    },
    accent: {
      roleLabel: 'Accent',
      suggestedShare: '~10%',
      garments: 'Crossbody bag, neck scarf, or suede shoes',
    },
  },
  complementaryBalanced: {
    dominant: {
      roleLabel: 'Dominant',
      suggestedShare: '~60%',
      garments: 'Tailored coat, trousers, or neutral base layer',
    },
    secondary: {
      roleLabel: 'Secondary',
      suggestedShare: '~30%',
      garments: 'Knitwear, structured blazer, or midi skirt',
    },
    accent: {
      roleLabel: 'Accent',
      suggestedShare: '~10%',
      garments: 'Structured bag, belt, scarf, or statement heels',
    },
  },
  complementaryHighContrast: {
    dominant: {
      roleLabel: 'Dominant',
      suggestedShare: '~60%',
      garments: 'Statement coat, blazer, or full dress silhouette',
    },
    secondary: {
      roleLabel: 'Secondary',
      suggestedShare: '~30%',
      garments: 'Contrasting tailored trousers, skirt, or bold top',
    },
    accent: {
      roleLabel: 'Accent',
      suggestedShare: '~10%',
      garments: 'Quiet neutral shoes, bag, or belt to steady the eye',
    },
  },
  triadic: {
    dominant: {
      roleLabel: 'Dominant',
      suggestedShare: '~60%',
      garments: 'Tailored trousers, dress, or relaxed outer layer',
    },
    secondary: {
      roleLabel: 'Secondary',
      suggestedShare: '~30%',
      garments: 'Layered knit, structured shirt, or jacket',
    },
    accent: {
      roleLabel: 'Accent',
      suggestedShare: '~10%',
      garments: 'Leather bag, footwear, or subtle scarf accent',
    },
  },
};
