// General, season-agnostic data architecture for Seasonal Palettes.
// All four main seasons define three style & color exploration characters (12 total).
// These are seasonal styling exploration categories — not Personal Color Analysis diagnoses.
// Existing Winter `outfits` data and static require() asset references are preserved for a future phase.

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

export const SPRING_SUB_PALETTES = [
  {
    id: 'light-spring',
    name: 'Light Spring',
    undertone: 'Warm & Airy Light',
    description:
      'Delicate, sunlit pastels and soft golden neutrals with gentle clarity and low-to-medium contrast.',
    swatches: [
      { name: 'Warm Ivory', hex: '#FAF3E6' },
      { name: 'Soft Peach', hex: '#F2C1A2' },
      { name: 'Buttercup', hex: '#EED484' },
      { name: 'Mint Sage', hex: '#A7CBB5' },
      { name: 'Light Camel', hex: '#D4B48C' },
    ],
    stylingTip:
      'Keep contrast gentle by layering Warm Ivory or Light Camel with airy accents like Soft Peach and Mint Sage.',
  },
  {
    id: 'warm-spring',
    name: 'Warm Spring',
    undertone: 'Golden & Sunlit Warm',
    description:
      'Rich golden warmth with lively honey, terracotta-coral, and fresh botanical greens.',
    swatches: [
      { name: 'Cream Silk', hex: '#F6EBD8' },
      { name: 'Golden Camel', hex: '#C89B65' },
      { name: 'Warm Apricot', hex: '#E08E62' },
      { name: 'Coral Poppy', hex: '#D96452' },
      { name: 'Warm Leaf', hex: '#6F9362' },
    ],
    stylingTip:
      'Anchor outfits in Cream Silk or Golden Camel and introduce a single sunlit focal piece in Coral Poppy or Warm Leaf.',
  },
  {
    id: 'bright-spring',
    name: 'Bright Spring',
    undertone: 'Warm & High-Clarity',
    description:
      'Crisp, luminous warmth balancing clear turquoise, vibrant coral, warm white, and tailored navy.',
    swatches: [
      { name: 'Warm White', hex: '#FCF8F0' },
      { name: 'Clear Coral', hex: '#E65B4F' },
      { name: 'Bright Turquoise', hex: '#28A6A8' },
      { name: 'Marigold', hex: '#E5A93B' },
      { name: 'Warm Navy', hex: '#23395B' },
    ],
    stylingTip:
      'Pair clean Warm White or Warm Navy tailoring with one saturated accent like Clear Coral or Bright Turquoise for crisp energy.',
  },
];

export const SUMMER_SUB_PALETTES = [
  {
    id: 'light-summer',
    name: 'Light Summer',
    undertone: 'Cool & Airy Soft',
    description:
      'Breezy, cool-toned pastels and chalky neutrals that favor light layering and delicate softness.',
    swatches: [
      { name: 'Soft Chalk', hex: '#F3F2EE' },
      { name: 'Powder Blue', hex: '#A7C0D8' },
      { name: 'Petal Rose', hex: '#D9B2BA' },
      { name: 'Cool Lavender', hex: '#B4AAC8' },
      { name: 'Dove Grey', hex: '#C4C6C8' },
    ],
    stylingTip:
      'Build effortless daytime looks by pairing Soft Chalk or Dove Grey with tonal touches of Powder Blue or Petal Rose.',
  },
  {
    id: 'cool-summer',
    name: 'Cool Summer',
    undertone: 'Cool & Refined Rose-Blue',
    description:
      'Polished cool pigments led by slate blue, raspberry rose, misty silver, and muted navy.',
    swatches: [
      { name: 'Cool Alabaster', hex: '#EFEFF0' },
      { name: 'Slate Blue', hex: '#5D7A99' },
      { name: 'Raspberry Rose', hex: '#A94F6D' },
      { name: 'Cool Taupe', hex: '#948B8E' },
      { name: 'Soft Navy', hex: '#2F4159' },
    ],
    stylingTip:
      'Use Soft Navy or Cool Taupe as a sleek base and brighten the neckline with Cool Alabaster or Raspberry Rose.',
  },
  {
    id: 'soft-summer',
    name: 'Soft Summer',
    undertone: 'Cool-Neutral & Muted',
    description:
      'Powdery, low-saturation hues with gentle greyed undertones for serene, tonal dressing.',
    swatches: [
      { name: 'Oyster Grey', hex: '#DCDAD6' },
      { name: 'Dusty Mauve', hex: '#A88995' },
      { name: 'Eucalyptus', hex: '#7E998E' },
      { name: 'Smoky Blue', hex: '#6F8294' },
      { name: 'Pewter Slate', hex: '#62666D' },
    ],
    stylingTip:
      'Keep contrast muted by combining Oyster Grey and Pewter Slate with matte fabrics in Eucalyptus or Dusty Mauve.',
  },
];

export const AUTUMN_SUB_PALETTES = [
  {
    id: 'soft-autumn',
    name: 'Soft Autumn',
    undertone: 'Warm-Neutral & Muted Earth',
    description:
      'Velvety, sun-faded earth tones blending oatmeal, warm sage, muted terracotta, and soft taupe.',
    swatches: [
      { name: 'Warm Oatmeal', hex: '#EAE0D0' },
      { name: 'Muted Sage', hex: '#8A9478' },
      { name: 'Soft Terracotta', hex: '#C2826B' },
      { name: 'Warm Taupe', hex: '#A69584' },
      { name: 'Soft Cocoa', hex: '#6E5849' },
    ],
    stylingTip:
      'Layer textured knits and suede in Warm Oatmeal and Warm Taupe, adding quiet warmth with Muted Sage or Soft Terracotta.',
  },
  {
    id: 'warm-autumn',
    name: 'Warm Autumn',
    undertone: 'Golden & Richly Warm',
    description:
      'Sumptuous golden-earth shades uniting camel, burnt rust, olive green, warm cream, and warm espresso.',
    swatches: [
      { name: 'Warm Cream', hex: '#F2E7D3' },
      { name: 'Rich Camel', hex: '#B98A58' },
      { name: 'Burnt Rust', hex: '#B05535' },
      { name: 'Moss Olive', hex: '#5D663E' },
      { name: 'Warm Espresso', hex: '#563B2C' },
    ],
    stylingTip:
      'Ground rich pigments like Burnt Rust and Moss Olive with Rich Camel or Warm Espresso for timeless editorial warmth.',
  },
  {
    id: 'deep-autumn',
    name: 'Deep Autumn',
    undertone: 'Warm & Deeply Grounded',
    description:
      'Intense, moody earth tones pairing dark espresso, deep burgundy, forest olive, and antique bronze.',
    swatches: [
      { name: 'Parchment', hex: '#E8DEC8' },
      { name: 'Antique Bronze', hex: '#8F6B43' },
      { name: 'Deep Burgundy', hex: '#6E2732' },
      { name: 'Forest Olive', hex: '#3D4B35' },
      { name: 'Dark Espresso', hex: '#3A2820' },
    ],
    stylingTip:
      'Balance deep staples like Dark Espresso and Forest Olive with luminous Parchment or Deep Burgundy accents.',
  },
];

export const WINTER_SUB_PALETTES = [
  {
    id: 'cool-winter',
    name: 'Cool Winter',
    undertone: 'Cool & Frosty Crisp',
    description:
      'Crisp, frosty elegance built around icy blues, cool navy, pure white, charcoal, and cool berry tones.',
    swatches: [
      { name: 'Icy Blue', hex: '#B8D0E6' },
      { name: 'Cool Navy', hex: '#1F2F4A' },
      { name: 'Pure White', hex: '#FAFAFA' },
      { name: 'Charcoal', hex: '#36393F' },
      { name: 'Cool Berry', hex: '#7E2C4D' },
    ],
    stylingTip:
      'Contrast Pure White and Icy Blue against structured Cool Navy or Charcoal tailoring, finishing with Cool Berry accents.',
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
    undertone: 'Cool-Neutral & Deeply Dramatic',
    description:
      'Rich, dramatic depth combining deep burgundy, emerald green, black, deep navy, and plush plum.',
    swatches: [
      { name: 'Deep Burgundy', hex: '#5E1826' },
      { name: 'Emerald Green', hex: '#0E5A42' },
      { name: 'Black', hex: '#17171A' },
      { name: 'Deep Navy', hex: '#162238' },
      { name: 'Plum', hex: '#4C233E' },
    ],
    stylingTip:
      'Anchor looks in Black or Deep Navy and introduce jewel-like richness through Deep Burgundy, Emerald Green, or Plum.',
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
    undertone: 'Cool & High-Contrast Vivid',
    description:
      'High-clarity, striking contrast uniting vivid cobalt blue, fuchsia, cool red, pure white, and crisp black.',
    swatches: [
      { name: 'Vivid Cobalt Blue', hex: '#1B4FD8' },
      { name: 'Fuchsia', hex: '#D6197A' },
      { name: 'Cool Red', hex: '#C9182B' },
      { name: 'Pure White', hex: '#FAFAFA' },
      { name: 'Crisp Black', hex: '#151517' },
    ],
    stylingTip:
      'Keep bases razor-sharp in Pure White and Crisp Black so a single bold piece in Vivid Cobalt Blue, Fuchsia, or Cool Red shines.',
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

export const SEASON_SUB_PALETTES = {
  spring: SPRING_SUB_PALETTES,
  summer: SUMMER_SUB_PALETTES,
  autumn: AUTUMN_SUB_PALETTES,
  winter: WINTER_SUB_PALETTES,
};

export function getSubPalettesForSeason(seasonId) {
  const list = SEASON_SUB_PALETTES[seasonId];
  return Array.isArray(list) ? list : [];
}

export function findSubPalette(seasonId, subPaletteId) {
  if (!subPaletteId) {
    return null;
  }
  return (
    getSubPalettesForSeason(seasonId).find((sub) => sub.id === subPaletteId) ||
    null
  );
}
