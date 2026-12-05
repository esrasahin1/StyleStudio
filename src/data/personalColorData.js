// Personal Color Analysis questionnaire data, plain-language help guides,
// and structured fashion color catalog (HEX + HSL + garment roles).
// Intentionally does NOT use the 4-season (Spring/Summer/Autumn/Winter) system.

export const PERSONAL_COLOR_QUESTIONS = [
  // SECTION A — PHYSICAL FEATURES
  {
    id: 'undertone',
    section: 'physical',
    sectionLabel: 'SECTION A · PHYSICAL FEATURES',
    title: 'Skin Undertone',
    prompt:
      'Which subtle undertone feels closest to your skin? If you are unsure, tap the help icon or choose "Not sure".',
    multiSelect: false,
    allowSkip: false,
    help: {
      whatItMeans:
        'Undertone is the subtle warm, cool, or balanced hue beneath your surface skin color. People with light, medium, or deep skin can each have warm, cool, or neutral undertones.',
      whyWeAsk:
        'Colors that echo or softly balance your undertone tend to make your complexion look naturally rested and harmonious.',
      howToAnswer:
        'Think about everyday clues: Does gold jewelry feel slightly more harmonious (often warm), silver jewelry (often cool), or both equally (often neutral)? Does warm ivory fabric look softer on you than stark pure white? Remember: no single clue is definitive—if clues feel mixed, choose Neutral or Not sure.',
      visualCues: [
        { label: 'Gold / Warm Ivory', swatches: ['#D4AF37', '#F5F0E8'] },
        { label: 'Silver / Crisp White', swatches: ['#C0C5CE', '#FFFFFF'] },
      ],
    },
    options: [
      {
        value: 'warm',
        label: 'Warm-Leaning',
        description:
          'Golden, peachy, or olive warmth; gold jewelry and warm cream often feel natural.',
        swatches: ['#E6C9A8', '#D4AF37', '#F5F0E8'],
      },
      {
        value: 'cool',
        label: 'Cool-Leaning',
        description:
          'Rosy, pink, or bluish coolness; silver jewelry and crisp white often feel fresh.',
        swatches: ['#E5C6C8', '#C0C5CE', '#F8F9FA'],
      },
      {
        value: 'neutral',
        label: 'Neutral / Balanced',
        description:
          'A balanced mix where both gold and silver jewelry look equally comfortable.',
        swatches: ['#DFC7B6', '#D4AF37', '#C0C5CE'],
      },
      {
        value: 'not_sure',
        label: 'Not sure',
        description:
          'That is completely fine—we will keep your undertone guidance balanced and flexible.',
        swatches: [],
      },
    ],
  },
  {
    id: 'skinDepth',
    section: 'physical',
    sectionLabel: 'SECTION A · PHYSICAL FEATURES',
    title: 'Skin Depth',
    prompt:
      'Which overall lightness or depth best describes your natural skin tone?',
    multiSelect: false,
    allowSkip: false,
    help: {
      whatItMeans:
        'Skin depth is how light, medium, or deep your overall complexion is—completely separate from whether your undertone is warm or cool.',
      whyWeAsk:
        'Knowing your overall depth helps us suggest light, mid-tone, and deep clothing shades that frame your face without feeling washed out or overly heavy.',
      howToAnswer:
        'Compare your natural skin in daylight with the three broad depth ranges below. Choose the closest everyday match—it is only an estimate.',
      visualCues: [
        { label: 'Light Range', swatches: ['#F4DFD0', '#EBD0BC'] },
        { label: 'Medium Range', swatches: ['#D6A984', '#B9855F'] },
        { label: 'Deep Range', swatches: ['#8C583A', '#593624'] },
      ],
    },
    options: [
      {
        value: 'light',
        label: 'Light',
        description: 'Fair to light complexion with higher lightness.',
        swatches: ['#F6E4D6', '#EDD2BE', '#E2BEA5'],
      },
      {
        value: 'medium',
        label: 'Medium',
        description: 'Light-medium, olive, tan, or golden-brown complexion.',
        swatches: ['#D7AD8B', '#C3906A', '#A87451'],
      },
      {
        value: 'deep',
        label: 'Deep',
        description: 'Rich brown to deep espresso complexion.',
        swatches: ['#8E5A3C', '#6E422B', '#4B2C1D'],
      },
      {
        value: 'not_sure',
        label: 'Not sure',
        description: 'We will focus on versatile mid-range depth recommendations.',
        swatches: [],
      },
    ],
  },
  {
    id: 'hairColor',
    section: 'physical',
    sectionLabel: 'SECTION A · PHYSICAL FEATURES',
    title: 'Natural Hair Color',
    prompt:
      'What is your natural (undyed) hair color? Use your root or natural shade rather than dyed color.',
    multiSelect: false,
    allowSkip: true,
    help: {
      whatItMeans:
        'Your natural hair color provides an anchor for your natural depth and undertone—especially when paired with your skin and eyes.',
      whyWeAsk:
        'Natural hair depth helps estimate how much light-to-dark contrast naturally frames your face.',
      howToAnswer:
        'If your hair is dyed, think of your natural root color or childhood/teenage shade. If you prefer not to include hair color, you can tap Skip.',
      visualCues: [],
    },
    options: [
      {
        value: 'blonde',
        label: 'Blonde / Light Golden',
        description: 'Light, honey, or ash blonde natural tones.',
        swatches: ['#DEC59A', '#C9AD7F'],
      },
      {
        value: 'light_brown',
        label: 'Light to Medium Brown',
        description: 'Soft chestnut, caramel, or mousy brown.',
        swatches: ['#9C7A5B', '#7E5E44'],
      },
      {
        value: 'auburn_red',
        label: 'Auburn / Copper / Red',
        description: 'Natural ginger, copper, or reddish-brown tones.',
        swatches: ['#A8583B', '#7F3C28'],
      },
      {
        value: 'dark_brown_black',
        label: 'Dark Brown / Black',
        description: 'Deep espresso brown to jet black hair.',
        swatches: ['#3D2B22', '#1C1A1B'],
      },
      {
        value: 'silver_grey',
        label: 'Silver / Grey / Salt & Pepper',
        description: 'Natural silver, pewter, or soft grey tones.',
        swatches: ['#B8BCC2', '#7D828A'],
      },
    ],
  },
  {
    id: 'eyeColor',
    section: 'physical',
    sectionLabel: 'SECTION A · PHYSICAL FEATURES',
    title: 'Eye Color',
    prompt: 'Which description is closest to your natural eye color?',
    multiSelect: false,
    allowSkip: true,
    help: {
      whatItMeans:
        'Eye color adds a subtle clue about clarity (soft vs. crisp) and natural contrast around your face.',
      whyWeAsk:
        'Accent colors in tops, scarves, and collars can quietly echo or brighten your natural eye tones.',
      howToAnswer:
        'Choose the closest everyday group. If your eyes shift in different light, pick Hazel / Green or tap Skip.',
      visualCues: [],
    },
    options: [
      {
        value: 'blue_grey',
        label: 'Blue / Cool Grey',
        description: 'Light blue, slate blue, or cool grey eyes.',
        swatches: ['#6B8CA6', '#8B9AA6'],
      },
      {
        value: 'green_hazel',
        label: 'Green / Hazel',
        description: 'Sage green, olive, or multi-toned hazel eyes.',
        swatches: ['#6B7D5C', '#8C7A4B'],
      },
      {
        value: 'warm_brown',
        label: 'Amber / Warm Light Brown',
        description: 'Golden brown, honey, or warm chestnut eyes.',
        swatches: ['#94683E', '#754C29'],
      },
      {
        value: 'deep_brown',
        label: 'Deep Brown / Dark',
        description: 'Dark espresso or near-black eyes.',
        swatches: ['#462E22', '#261A15'],
      },
    ],
  },
  {
    id: 'naturalContrast',
    section: 'physical',
    sectionLabel: 'SECTION A · PHYSICAL FEATURES',
    title: 'Natural Contrast',
    prompt:
      'How strong is the light-to-dark difference between your hair, skin, and eyes?',
    multiSelect: false,
    allowSkip: false,
    help: {
      whatItMeans:
        'Natural contrast is simply how far apart your darkest feature (often hair or eyes) and your lightest feature (often skin) are in brightness.',
      whyWeAsk:
        'It helps estimate whether softly blended tonal outfits or sharper light-against-dark pairings feel most effortless on you.',
      howToAnswer:
        'Imagine a black-and-white photo of yourself: if hair, skin, and eyes look close in shade, choose Low; if there is a gentle step between them, choose Medium; if dark hair/eyes stand out sharply against lighter skin (or bright eyes against deeper skin), choose High.',
      visualCues: [
        { label: 'Low Contrast', swatches: ['#DFC8B4', '#C4A88F', '#A98E76'] },
        { label: 'Medium Contrast', swatches: ['#E6D1BE', '#9B7558', '#593F30'] },
        { label: 'High Contrast', swatches: ['#F2E2D5', '#735747', '#1E1C1D'] },
      ],
    },
    options: [
      {
        value: 'low',
        label: 'Low Contrast',
        description:
          'Hair, skin, and eyes sit in a closely blended range of lightness or depth.',
        swatches: ['#DEC7B5', '#BFA48E', '#9F8672'],
      },
      {
        value: 'medium',
        label: 'Medium Contrast',
        description:
          'A balanced, noticeable difference between hair, skin, and eye depth.',
        swatches: ['#E5D0BE', '#9C7659', '#5A3E2E'],
      },
      {
        value: 'high',
        label: 'High Contrast',
        description:
          'A crisp, strong light-to-dark difference between features.',
        swatches: ['#F3E4D7', '#7C5D4B', '#1C1A1B'],
      },
      {
        value: 'not_sure',
        label: 'Not sure',
        description:
          'We will estimate from your hair, skin, and eye answers or keep contrast balanced.',
        swatches: [],
      },
    ],
  },

  // SECTION B — FASHION & COLOR PREFERENCES
  {
    id: 'colorCharacter',
    section: 'preferences',
    sectionLabel: 'SECTION B · FASHION & COLOR PREFERENCES',
    title: 'Preferred Color Character',
    prompt:
      'Which color moods do you naturally gravitate toward when dressing? Select up to 2.',
    multiSelect: true,
    maxSelections: 2,
    allowSkip: true,
    help: {
      whatItMeans:
        'Color character describes the overall mood and saturation of shades you enjoy wearing—independent of your physical features.',
      whyWeAsk:
        'We keep your personal taste separate from physical compatibility so our recommendations respect what you actually enjoy wearing.',
      howToAnswer:
        'Pick 1 or 2 moods that feel most like your wardrobe, or tap Skip for a balanced editorial mix.',
      visualCues: [],
    },
    options: [
      {
        value: 'earthy',
        label: 'Earthy & Warm',
        description: 'Terracotta, camel, olive, espresso, and rich organic tones.',
        swatches: ['#C8A986', '#B66E52', '#666E4C', '#604638'],
      },
      {
        value: 'pastel',
        label: 'Soft & Pastel',
        description: 'Airy cream, dusty rose, butter, and pale sage.',
        swatches: ['#F7EFE3', '#E8D29B', '#D8B4BA', '#B7C4B8'],
      },
      {
        value: 'muted',
        label: 'Muted & Understated',
        description: 'Dusty, powdery, low-saturation editorial shades.',
        swatches: ['#D5C5B2', '#9E9388', '#7B8A97', '#6E5664'],
      },
      {
        value: 'vivid',
        label: 'Vivid & Expressive',
        description: 'Crisp jewel tones, cobalt, emerald, burgundy, and coral.',
        swatches: ['#792F3D', '#1F5C4A', '#284B8C', '#D66B5A'],
      },
    ],
  },
  {
    id: 'outfitContrast',
    section: 'preferences',
    sectionLabel: 'SECTION B · FASHION & COLOR PREFERENCES',
    title: 'Preferred Outfit Contrast',
    prompt:
      'How do you like the lightness and darkness of pieces in an outfit to feel?',
    multiSelect: false,
    allowSkip: true,
    help: {
      whatItMeans:
        'Outfit contrast is how closely or sharply your top, bottom, and outerwear differ in brightness.',
      whyWeAsk:
        'Even two people with similar physical features can prefer totally different outfit contrast—some love head-to-toe tonal looks, others love crisp black-and-ivory contrast.',
      howToAnswer:
        'Think about your favorite everyday outfits: do you prefer seamless tonal layering, a gentle mix, or bold light-vs-dark pairings?',
      visualCues: [
        { label: 'Soft Tonal', swatches: ['#F5F0E8', '#DDD0BF', '#C4B19B'] },
        { label: 'Bold Contrast', swatches: ['#F5F0E8', '#792F3D', '#252525'] },
      ],
    },
    options: [
      {
        value: 'soft_tonal',
        label: 'Soft Tonal Combinations',
        description:
          'Gentle, head-to-toe tonal layers with low visual contrast.',
        swatches: ['#F5F0E8', '#E0D3C2', '#C5B39D'],
      },
      {
        value: 'balanced',
        label: 'Balanced Contrast',
        description:
          'A medium mix—such as light tops paired with mid-to-deep bottoms.',
        swatches: ['#F5F0E8', '#A6896E', '#5B4336'],
      },
      {
        value: 'bold_high',
        label: 'Bold High-Contrast',
        description:
          'Crisp light pieces paired with deep darks or statement accents.',
        swatches: ['#F7F5F0', '#792F3D', '#252525'],
      },
    ],
  },
  {
    id: 'favoriteNeutrals',
    section: 'preferences',
    sectionLabel: 'SECTION B · FASHION & COLOR PREFERENCES',
    title: 'Favorite Neutrals',
    prompt:
      'Which neutral colors do you reach for most in coats, trousers, and basics? Select up to 3.',
    multiSelect: true,
    maxSelections: 3,
    allowSkip: true,
    help: {
      whatItMeans:
        'Neutrals act as the quiet backbone of a wardrobe—typically 60% to 80% of an outfit—giving accent colors room to breathe.',
      whyWeAsk:
        'Your favorite neutrals help us build realistic outfit combinations you will actually want to wear.',
      howToAnswer:
        'Select up to 3 neutral shades you already love wearing, or tap Skip to let us suggest balanced neutrals.',
      visualCues: [],
    },
    options: [
      { value: 'ivory', label: 'Ivory', description: 'Warm, soft off-white.', swatches: ['#F5F0E8'] },
      { value: 'beige', label: 'Beige / Sand', description: 'Calm, sandy light neutral.', swatches: ['#D5C5B2'] },
      { value: 'camel', label: 'Camel', description: 'Warm golden tan.', swatches: ['#C8A986'] },
      { value: 'brown', label: 'Espresso Brown', description: 'Deep, rich chocolate brown.', swatches: ['#604638'] },
      { value: 'grey', label: 'Soft Grey / Stone', description: 'Cool-to-neutral tailored grey.', swatches: ['#9E9D99'] },
      { value: 'black', label: 'Charcoal / Black', description: 'Crisp, architectural dark.', swatches: ['#252525'] },
      { value: 'navy', label: 'Navy', description: 'Timeless deep ink blue.', swatches: ['#233044'] },
    ],
  },
  {
    id: 'preferredCombination',
    section: 'preferences',
    sectionLabel: 'SECTION B · FASHION & COLOR PREFERENCES',
    title: 'Preferred Color Combinations',
    prompt:
      'Which color-pairing approach appeals to you most for building outfits?',
    multiSelect: false,
    allowSkip: true,
    help: {
      whatItMeans:
        'Color harmony formulas describe how multiple colors in an outfit relate to each other on the color wheel.',
      whyWeAsk:
        'This shapes the Personalized Color Combinations section so your outfit formulas match your styling taste.',
      howToAnswer:
        'No need to know color theory—just pick the visual swatch example that feels closest to your style, or choose Balanced.',
      visualCues: [],
    },
    options: [
      {
        value: 'monochromatic',
        label: 'Monochromatic Tonal',
        description: 'Light, mid, and deep shades of one color family.',
        swatches: ['#F5F0E8', '#D5C5B2', '#9C826B', '#604638'],
      },
      {
        value: 'analogous',
        label: 'Analogous Flow',
        description: 'Neighboring shades on the wheel that blend smoothly.',
        swatches: ['#C8A986', '#B66E52', '#792F3D'],
      },
      {
        value: 'complementary',
        label: 'Complementary Contrast',
        description: 'Refined opposite hues softened with a neutral base.',
        swatches: ['#F5F0E8', '#C8A986', '#233044'],
      },
      {
        value: 'triadic',
        label: 'Triadic Editorial',
        description: 'Three spaced tones balanced with quiet proportions.',
        swatches: ['#D5C5B2', '#666E4C', '#792F3D'],
      },
      {
        value: 'balanced',
        label: 'Balanced (Neutrals + 1 Accent)',
        description: 'Two timeless neutrals anchored by one signature accent.',
        swatches: ['#F5F0E8', '#252525', '#792F3D'],
      },
    ],
  },
];

// Structured fashion color catalog with HEX, HSL, temperature, depth, character, and garment roles.
export const PERSONAL_COLOR_CATALOG = [
  // NEUTRALS
  {
    id: 'ivory',
    name: 'Warm Ivory',
    hex: '#F5F0E8',
    h: 37,
    s: 42,
    l: 94,
    temperature: 'warm',
    depth: 'light',
    character: 'muted',
    isNeutral: true,
    garmentRole: 'Crisp shirting, knitwear, and light tailored trousers',
  },
  {
    id: 'alabaster',
    name: 'Crisp Alabaster',
    hex: '#F6F7F8',
    h: 210,
    s: 12,
    l: 97,
    temperature: 'cool',
    depth: 'light',
    character: 'pastel',
    isNeutral: true,
    garmentRole: 'Poplin shirts, structured tees, and clean layering pieces',
  },
  {
    id: 'sand',
    name: 'Sand Beige',
    hex: '#D5C5B2',
    h: 33,
    s: 31,
    l: 77,
    temperature: 'neutral',
    depth: 'light',
    character: 'muted',
    isNeutral: true,
    garmentRole: 'Trench coats, linen trousers, and soft knitwear',
  },
  {
    id: 'camel',
    name: 'Warm Camel',
    hex: '#C8A986',
    h: 32,
    s: 37,
    l: 65,
    temperature: 'warm',
    depth: 'medium',
    character: 'earthy',
    isNeutral: true,
    garmentRole: 'Wool coats, blazers, suede bags, and belts',
  },
  {
    id: 'stone_grey',
    name: 'Stone Grey',
    hex: '#A7A6A2',
    h: 48,
    s: 3,
    l: 65,
    temperature: 'cool',
    depth: 'medium',
    character: 'muted',
    isNeutral: true,
    garmentRole: 'Tailored trousers, cashmere sweaters, and overcoats',
  },
  {
    id: 'taupe',
    name: 'Editorial Taupe',
    hex: '#9E9388',
    h: 30,
    s: 10,
    l: 58,
    temperature: 'neutral',
    depth: 'medium',
    character: 'muted',
    isNeutral: true,
    garmentRole: 'Relaxed suiting, midi skirts, and leather accessories',
  },
  {
    id: 'espresso',
    name: 'Espresso Brown',
    hex: '#604638',
    h: 21,
    s: 26,
    l: 30,
    temperature: 'warm',
    depth: 'deep',
    character: 'earthy',
    isNeutral: true,
    garmentRole: 'Structured outerwear, boots, leather bags, and suiting',
  },
  {
    id: 'navy',
    name: 'Deep Navy',
    hex: '#233044',
    h: 216,
    s: 32,
    l: 20,
    temperature: 'cool',
    depth: 'deep',
    character: 'muted',
    isNeutral: true,
    garmentRole: 'Tailored blazers, wide-leg trousers, and knit polo tops',
  },
  {
    id: 'charcoal',
    name: 'Soft Charcoal',
    hex: '#252525',
    h: 0,
    s: 0,
    l: 15,
    temperature: 'neutral',
    depth: 'deep',
    character: 'vivid',
    isNeutral: true,
    garmentRole: 'Architectural coats, trousers, loafers, and sleek bags',
  },

  // CHROMATIC COLORS
  {
    id: 'butter',
    name: 'Soft Butter',
    hex: '#E8D29B',
    h: 43,
    s: 61,
    l: 76,
    temperature: 'warm',
    depth: 'light',
    character: 'pastel',
    isNeutral: false,
    garmentRole: 'Silk blouses, fine cardigans, and sunlit warm-weather layers',
  },
  {
    id: 'apricot',
    name: 'Warm Apricot',
    hex: '#DF9D79',
    h: 21,
    s: 61,
    l: 67,
    temperature: 'warm',
    depth: 'light',
    character: 'pastel',
    isNeutral: false,
    garmentRole: 'Draped tops, knitwear, and subtle scarf accents',
  },
  {
    id: 'terracotta',
    name: 'Terracotta',
    hex: '#B66E52',
    h: 17,
    s: 41,
    l: 52,
    temperature: 'warm',
    depth: 'medium',
    character: 'earthy',
    isNeutral: false,
    garmentRole: 'Linen jackets, suede bags, and textured knits',
  },
  {
    id: 'olive',
    name: 'Muted Olive',
    hex: '#666E4C',
    h: 74,
    s: 18,
    l: 36,
    temperature: 'warm',
    depth: 'medium',
    character: 'earthy',
    isNeutral: false,
    garmentRole: 'Utility jackets, relaxed trousers, and overshirts',
  },
  {
    id: 'burgundy',
    name: 'Deep Burgundy',
    hex: '#792F3D',
    h: 349,
    s: 44,
    l: 33,
    temperature: 'warm',
    depth: 'deep',
    character: 'vivid',
    isNeutral: false,
    garmentRole: 'Statement leather bags, loafers, knitwear, and evening layers',
  },
  {
    id: 'coral',
    name: 'Warm Coral',
    hex: '#D66B5A',
    h: 8,
    s: 60,
    l: 60,
    temperature: 'warm',
    depth: 'medium',
    character: 'vivid',
    isNeutral: false,
    garmentRole: 'Focal tops, silk scarves, and warm-weather dresses',
  },
  {
    id: 'dusty_rose',
    name: 'Dusty Rose',
    hex: '#C699A0',
    h: 351,
    s: 28,
    l: 69,
    temperature: 'cool',
    depth: 'light',
    character: 'pastel',
    isNeutral: false,
    garmentRole: 'Cashmere knits, satin slips, and soft tailored shirts',
  },
  {
    id: 'periwinkle',
    name: 'Soft Periwinkle',
    hex: '#8C9BB8',
    h: 219,
    s: 23,
    l: 64,
    temperature: 'cool',
    depth: 'light',
    character: 'pastel',
    isNeutral: false,
    garmentRole: 'Crisp cotton shirting, light knits, and denim pairings',
  },
  {
    id: 'sage',
    name: 'Cool Sage',
    hex: '#8C9685',
    h: 95,
    s: 9,
    l: 55,
    temperature: 'neutral',
    depth: 'medium',
    character: 'muted',
    isNeutral: false,
    garmentRole: 'Trench coats, relaxed tailoring, and everyday tops',
  },
  {
    id: 'slate_blue',
    name: 'Slate Denim',
    hex: '#5F7896',
    h: 213,
    s: 22,
    l: 48,
    temperature: 'cool',
    depth: 'medium',
    character: 'muted',
    isNeutral: false,
    garmentRole: 'Structured denim, shirting, and tonal outerwear',
  },
  {
    id: 'plum',
    name: 'Muted Plum',
    hex: '#644658',
    h: 324,
    s: 18,
    l: 33,
    temperature: 'cool',
    depth: 'deep',
    character: 'muted',
    isNeutral: false,
    garmentRole: 'Wool coats, evening knitwear, and subtle accent bags',
  },
  {
    id: 'emerald',
    name: 'Deep Emerald',
    hex: '#1F5C4A',
    h: 162,
    s: 49,
    l: 24,
    temperature: 'cool',
    depth: 'deep',
    character: 'vivid',
    isNeutral: false,
    garmentRole: 'Evening tailoring, silk blouses, and jewel-tone accents',
  },
  {
    id: 'cobalt',
    name: 'Editorial Cobalt',
    hex: '#284B8C',
    h: 219,
    s: 56,
    l: 35,
    temperature: 'cool',
    depth: 'deep',
    character: 'vivid',
    isNeutral: false,
    garmentRole: 'Statement knits, crisp shirting, and structured bags',
  },
  {
    id: 'oxblood',
    name: 'Cool Oxblood',
    hex: '#6B1F2B',
    h: 351,
    s: 55,
    l: 27,
    temperature: 'cool',
    depth: 'deep',
    character: 'vivid',
    isNeutral: false,
    garmentRole: 'Leather jackets, boots, belts, and structured totes',
  },
];
