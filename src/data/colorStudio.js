export const DISCOVER_VISUAL_ASSETS = {
  aiStylistCover: require('../../assets/ai-stylist-cover.jpg'),
  seasonalPalettesCover: require('../../assets/seasonal-palettes.jpg'),
  personalColorAnalysisCover: require('../../assets/personal-color-analysis.jpg'),
  colorHarmonyCover: require('../../assets/color-harmony.jpg'),
  tryDifferentColorsCover: require('../../assets/try-different-colors.jpg'),
  colorMatchChallengeCover: require('../../assets/color-match-challenge.jpg'),
};

export const FEATURED_DISCOVER_STYLE_IDS = [
  'old-money',
  'casual',
  'streetwear',
  'bohemian',
];

export const COLOR_STUDIO_FEATURES = [
  {
    id: 'seasonal-palettes',
    eyebrow: 'CURATED PALETTES',
    title: 'Seasonal Palettes',
    subtitle: 'Explore Spring, Summer, Autumn, and Winter color stories.',
    badge: '4 Seasons',
    swatches: ['#F3E2C6', '#D49A6A', '#6E8B74', '#792F3D', '#233044'],
    coverImage: DISCOVER_VISUAL_ASSETS.seasonalPalettesCover,
    status: 'local-guide',
  },
  {
    id: 'personal-color-analysis',
    eyebrow: 'UNDERTONE & CONTRAST',
    title: 'Personal Color Analysis',
    subtitle: 'Discover which undertones and depths naturally flatter you.',
    badge: 'Preview',
    swatches: ['#F5E6D3', '#D9B18E', '#B67A63', '#8C5243', '#4E342E'],
    coverImage: DISCOVER_VISUAL_ASSETS.personalColorAnalysisCover,
    status: 'preview',
  },
  {
    id: 'color-harmony',
    eyebrow: 'COLOR THEORY',
    title: 'Color Harmony',
    subtitle: 'Learn how tonal, analogous, and contrasting hues pair well.',
    badge: 'Guide',
    swatches: ['#F5F0E8', '#C8A986', '#792F3D', '#3D4E63'],
    coverImage: DISCOVER_VISUAL_ASSETS.colorHarmonyCover,
    status: 'local-guide',
  },
  {
    id: 'try-different-colors',
    eyebrow: 'COLOR EXPLORER',
    title: 'Try Different Colors',
    subtitle: 'Preview how silhouettes feel across different colorways.',
    badge: 'Swatch Preview',
    swatches: ['#EFE8DC', '#8C9685', '#792F3D', '#2B3A4A', '#252525'],
    coverImage: DISCOVER_VISUAL_ASSETS.tryDifferentColorsCover,
    status: 'local-preview',
  },
  {
    id: 'color-match-challenge',
    eyebrow: 'INTERACTIVE GAME',
    title: 'Color Match Challenge',
    subtitle: 'Pick 2–5 colors to test your pairing and save favorite combos.',
    badge: 'Play Now',
    swatches: ['#F5F0E8', '#C8A986', '#B66E52', '#792F3D', '#233044'],
    coverImage: DISCOVER_VISUAL_ASSETS.colorMatchChallengeCover,
    status: 'interactive',
  },
];

export const SEASONAL_PALETTES = [
  {
    id: 'spring',
    name: 'Spring',
    undertone: 'Warm & Luminous',
    summary:
      'Fresh, sunlit tones with gentle warmth and clear vibrancy. Ideal for airy fabrics, light tailoring, and golden accents.',
    swatches: [
      { name: 'Warm Ivory', hex: '#FAF3E6' },
      { name: 'Butter', hex: '#EAD29B' },
      { name: 'Apricot', hex: '#E39A74' },
      { name: 'Coral', hex: '#D66B5A' },
      { name: 'Leaf', hex: '#7DA078' },
      { name: 'Warm Camel', hex: '#C69D72' },
    ],
    stylingNote:
      'Pair Warm Ivory or Camel as your base with one bright accent like Coral or Leaf.',
  },
  {
    id: 'summer',
    name: 'Summer',
    undertone: 'Cool & Muted',
    summary:
      'Soft, powdery shades with cool undertones and low-to-medium contrast. Effortlessly refined in matte silk, cotton, and cashmere.',
    swatches: [
      { name: 'Chalk', hex: '#F2F0EC' },
      { name: 'Dove', hex: '#C5C2BE' },
      { name: 'Dusty Rose', hex: '#C79AA0' },
      { name: 'Periwinkle', hex: '#8C9BB8' },
      { name: 'Eucalyptus', hex: '#88A096' },
      { name: 'Slate Plum', hex: '#685666' },
    ],
    stylingNote:
      'Layer tonal cool neutrals like Dove and Chalk with Dusty Rose or Slate Plum for soft depth.',
  },
  {
    id: 'autumn',
    name: 'Autumn',
    undertone: 'Warm & Earthy',
    summary:
      'Rich, grounded earth pigments with golden depth. Shines in suede, wool, leather, and textured knitwear.',
    swatches: [
      { name: 'Oatmeal', hex: '#EDE3D2' },
      { name: 'Sand', hex: '#D5C5B2' },
      { name: 'Terracotta', hex: '#B66E52' },
      { name: 'Olive', hex: '#666E4C' },
      { name: 'Espresso', hex: '#604638' },
      { name: 'Burgundy', hex: '#792F3D' },
    ],
    stylingNote:
      'Anchor rich hues like Terracotta or Burgundy with Espresso and Oatmeal for quiet luxury warmth.',
  },
  {
    id: 'winter',
    name: 'Winter',
    undertone: 'Cool & High-Contrast',
    summary:
      'Crisp, saturated jewel tones paired with pure icy neutrals and deep ink. Built for sharp tailoring and dramatic contrast.',
    swatches: [
      { name: 'Alabaster', hex: '#F7F7F5' },
      { name: 'Silver', hex: '#B8BDC4' },
      { name: 'Cobalt', hex: '#284B8C' },
      { name: 'Emerald', hex: '#1F5C4A' },
      { name: 'Oxblood', hex: '#6B1F2B' },
      { name: 'Obsidian', hex: '#1D1E22' },
    ],
    stylingNote:
      'Contrast Alabaster or Obsidian against a single crisp jewel tone such as Emerald or Oxblood.',
  },
];

export const WINTER_SUB_PALETTES = [
  {
    id: 'cool-winter',
    name: 'Cool Winter',
    description:
      'Crisp, frosty elegance built around icy blues, cool navy, pure white, charcoal, and cool berry tones.',
    swatches: [
      { name: 'Icy Blue', hex: '#B8D0E6' },
      { name: 'Cool Navy', hex: '#1F2F4A' },
      { name: 'Pure White', hex: '#FAFAFA' },
      { name: 'Charcoal', hex: '#36393F' },
      { name: 'Cool Berry', hex: '#7E2C4D' },
    ],
    outfits: [
      {
        id: 'cool-winter-elegant-city',
        title: 'Elegant City',
        caption:
          'Cool navy tailored coat, pure white silk shirt, charcoal wide-leg trousers, icy blue cashmere scarf, and cool berry leather tote.',
        image: require('../../assets/seasonal-palettes/winter/cool-winter-elegant-city.jpg'),
      },
      {
        id: 'cool-winter-modern-casual',
        title: 'Modern Casual',
        caption:
          'Icy blue cashmere knit over pure white cotton tee, tailored charcoal trousers, cool navy belt, and cool berry crossbody bag.',
        image: require('../../assets/seasonal-palettes/winter/cool-winter-modern-casual.jpg'),
      },
      {
        id: 'cool-winter-evening-elegance',
        title: 'Evening Elegance',
        caption:
          'Cool berry satin column dress paired with a draped charcoal wool coat, icy blue satin clutch, and dark navy heels.',
        image: require('../../assets/seasonal-palettes/winter/cool-winter-evening-elegance.jpg'),
      },
    ],
  },
  {
    id: 'deep-winter',
    name: 'Deep Winter',
    description:
      'Rich, dramatic depth combining deep burgundy, emerald green, black, deep navy, and plush plum.',
    swatches: [
      { name: 'Deep Burgundy', hex: '#5E1826' },
      { name: 'Emerald Green', hex: '#0E5A42' },
      { name: 'Black', hex: '#17171A' },
      { name: 'Deep Navy', hex: '#162238' },
      { name: 'Plum', hex: '#4C233E' },
    ],
    outfits: [
      {
        id: 'deep-winter-elegant-city',
        title: 'Elegant City',
        caption:
          'Structured black wool overcoat, emerald green silk blouse, deep navy tailored trousers, and deep burgundy leather bag.',
        image: require('../../assets/seasonal-palettes/winter/deep-winter-elegant-city.jpg'),
      },
      {
        id: 'deep-winter-modern-casual',
        title: 'Modern Casual',
        caption:
          'Plum cashmere turtleneck, deep navy blazer, black wool trousers, emerald silk neck scarf, and deep burgundy crossbody bag.',
        image: require('../../assets/seasonal-palettes/winter/deep-winter-modern-casual.jpg'),
      },
      {
        id: 'deep-winter-evening-elegance',
        title: 'Evening Elegance',
        caption:
          'Deep burgundy velvet midi dress layered with a black tailored coat, emerald green satin clutch, and black evening heels.',
        image: require('../../assets/seasonal-palettes/winter/deep-winter-evening-elegance.jpg'),
      },
    ],
  },
  {
    id: 'bright-winter',
    name: 'Bright Winter',
    description:
      'High-clarity, striking contrast uniting vivid cobalt blue, fuchsia, cool red, pure white, and crisp black.',
    swatches: [
      { name: 'Vivid Cobalt Blue', hex: '#1B4FD8' },
      { name: 'Fuchsia', hex: '#D6197A' },
      { name: 'Cool Red', hex: '#C9182B' },
      { name: 'Pure White', hex: '#FAFAFA' },
      { name: 'Crisp Black', hex: '#151517' },
    ],
    outfits: [
      {
        id: 'bright-winter-elegant-city',
        title: 'Elegant City',
        caption:
          'Vivid cobalt blue tailored blazer, pure white silk shirt, crisp black trousers, and a bold fuchsia structured handbag.',
        image: require('../../assets/seasonal-palettes/winter/bright-winter-elegant-city.jpg'),
      },
      {
        id: 'bright-winter-modern-casual',
        title: 'Modern Casual',
        caption:
          'Cool red knit layered over crisp pure white poplin shirt, crisp black trousers, vivid cobalt shoulder bag, and white sneakers.',
        image: require('../../assets/seasonal-palettes/winter/bright-winter-modern-casual.jpg'),
      },
      {
        id: 'bright-winter-evening-elegance',
        title: 'Evening Elegance',
        caption:
          'Vibrant fuchsia silk satin midi dress with a draped crisp black blazer, vivid cobalt satin clutch, and black evening heels.',
        image: require('../../assets/seasonal-palettes/winter/bright-winter-evening-elegance.jpg'),
      },
    ],
  },
];

export const PERSONAL_COLOR_DIMENSIONS = [
  {
    title: 'Undertone',
    detail:
      'Warm undertones lean golden or peach; cool undertones lean pink or blue; neutral undertones sit evenly between both.',
  },
  {
    title: 'Value (Depth)',
    detail:
      'Describes whether lighter, medium, or deeper shades frame your features most naturally without overpowering them.',
  },
  {
    title: 'Contrast Level',
    detail:
      'The visual difference between your hair, skin, and eye depth helps guide whether tonal or high-contrast outfits feel most balanced.',
  },
];

export const COLOR_HARMONY_GUIDES = [
  {
    id: 'monochromatic',
    title: 'Monochromatic Tonal',
    formula: 'One hue across light, mid, and deep values',
    description:
      'Creates an elongated, serene silhouette. Mixing matte and textured fabrics keeps tonal outfits dimensional.',
    swatches: ['#F5F0E8', '#D5C5B2', '#9C826B', '#604638'],
  },
  {
    id: 'analogous',
    title: 'Analogous Warmth',
    formula: 'Neighboring hues on the color wheel',
    description:
      'Naturally cohesive and easy to wear. Keeps visual flow gentle while introducing richer color personality.',
    swatches: ['#C8A986', '#B66E52', '#792F3D'],
  },
  {
    id: 'complementary',
    title: 'Refined Contrast',
    formula: 'Opposite hues softened with a neutral',
    description:
      'Pairing muted opposites like Navy and Camel brings editorial energy without feeling harsh.',
    swatches: ['#F5F0E8', '#C8A986', '#233044'],
  },
  {
    id: 'neutral-accent',
    title: 'Neutral + Accent',
    formula: 'Two timeless neutrals + one signature color',
    description:
      'The most versatile everyday formula: let neutrals carry 80% of the outfit and use one focal accent.',
    swatches: ['#F5F0E8', '#252525', '#792F3D'],
  },
];

export const GARMENT_COLOR_SWATCHES = [
  { id: 'ivory', name: 'Ivory', hex: '#F5F0E8' },
  { id: 'sand', name: 'Sand', hex: '#D5C5B2' },
  { id: 'camel', name: 'Camel', hex: '#C8A986' },
  { id: 'terracotta', name: 'Terracotta', hex: '#B66E52' },
  { id: 'burgundy', name: 'Burgundy', hex: '#792F3D' },
  { id: 'sage', name: 'Sage', hex: '#8C9685' },
  { id: 'olive', name: 'Olive', hex: '#555D47' },
  { id: 'navy', name: 'Navy', hex: '#233044' },
  { id: 'espresso', name: 'Espresso', hex: '#604638' },
  { id: 'charcoal', name: 'Charcoal', hex: '#252525' },
];

export const CHALLENGE_COLORS = [
  { id: 'ivory', name: 'Ivory', hex: '#F5F0E8', isNeutral: true, temp: 'warm' },
  { id: 'sand', name: 'Sand', hex: '#D5C5B2', isNeutral: true, temp: 'warm' },
  { id: 'taupe', name: 'Taupe', hex: '#9E9388', isNeutral: true, temp: 'neutral' },
  { id: 'espresso', name: 'Espresso', hex: '#604638', isNeutral: true, temp: 'warm' },
  { id: 'charcoal', name: 'Charcoal', hex: '#252525', isNeutral: true, temp: 'cool' },
  { id: 'camel', name: 'Camel', hex: '#C8A986', isNeutral: false, temp: 'warm' },
  { id: 'butter', name: 'Butter', hex: '#E8D29B', isNeutral: false, temp: 'warm' },
  { id: 'terracotta', name: 'Terracotta', hex: '#B66E52', isNeutral: false, temp: 'warm' },
  { id: 'burgundy', name: 'Burgundy', hex: '#792F3D', isNeutral: false, temp: 'warm' },
  { id: 'dusty-rose', name: 'Dusty Rose', hex: '#C699A0', isNeutral: false, temp: 'cool' },
  { id: 'sage', name: 'Sage', hex: '#8C9685', isNeutral: false, temp: 'cool' },
  { id: 'olive', name: 'Olive', hex: '#555D47', isNeutral: false, temp: 'warm' },
  { id: 'emerald', name: 'Emerald', hex: '#215B4A', isNeutral: false, temp: 'cool' },
  { id: 'denim', name: 'Denim', hex: '#5F7896', isNeutral: false, temp: 'cool' },
  { id: 'navy', name: 'Navy', hex: '#233044', isNeutral: false, temp: 'cool' },
  { id: 'plum', name: 'Plum', hex: '#5B3A4D', isNeutral: false, temp: 'cool' },
  { id: 'coral', name: 'Coral', hex: '#D86C5C', isNeutral: false, temp: 'warm' },
  { id: 'cobalt', name: 'Cobalt', hex: '#2C5294', isNeutral: false, temp: 'cool' },
];
