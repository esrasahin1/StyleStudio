import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !path.extname(specifier) &&
      context.parentURL &&
      context.parentURL.startsWith('file:')
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const candidate = path.resolve(parentDir, `${specifier}.js`);
      if (fs.existsSync(candidate)) {
        return {
          shortCircuit: true,
          url: pathToFileURL(candidate).href,
        };
      }
    }

    return nextResolve(specifier, context);
  },
});

const engine = await import('../aiStylistEngine.js');

function buildSampleWardrobe() {
  return [
    {
      id: 'top-ivory-blouse',
      category: 'tops',
      garmentType: 'Silk Blouse',
      title: 'Ivory Silk Blouse',
      mainColor: { hex: '#F5F0E8', name: 'Ivory', isNeutral: true },
      seasons: ['spring', 'autumn'],
      tags: ['classic', 'tailored'],
    },
    {
      id: 'top-navy-tee',
      category: 'tops',
      garmentType: 'T-Shirt',
      title: 'Relaxed Cotton T-Shirt',
      mainColor: '#233044',
      seasons: ['spring', 'summer'],
      tags: ['casual'],
    },
    {
      id: 'top-bright-coral',
      category: 'tops',
      garmentType: 'Knit Top',
      title: 'Vibrant Coral Knit',
      mainColor: '#E85D4A',
      seasons: ['spring', 'summer'],
      tags: ['colorful'],
    },
    {
      id: 'bottom-camel-trousers',
      category: 'bottoms',
      garmentType: 'Tailored Trousers',
      title: 'Camel Tailored Trousers',
      mainColor: '#C8A986',
      seasons: ['spring', 'autumn', 'winter'],
      tags: ['classic', 'work'],
    },
    {
      id: 'bottom-denim-jeans',
      category: 'bottoms',
      garmentType: 'Jeans',
      title: 'Straight Denim Jeans',
      mainColor: '#6A7F99',
      seasons: ['spring', 'autumn'],
      tags: ['casual'],
    },
    {
      id: 'dress-burgundy-midi',
      category: 'dresses',
      garmentType: 'Midi Dress',
      title: 'Burgundy Evening Midi Dress',
      mainColor: '#792F3D',
      seasons: ['autumn', 'winter'],
      tags: ['evening', 'formal'],
    },
    {
      id: 'outer-espresso-blazer',
      category: 'outerwear',
      garmentType: 'Tailored Blazer',
      title: 'Espresso Wool Blazer',
      mainColor: '#604638',
      seasons: ['autumn', 'winter'],
      tags: ['classic', 'old-money'],
    },
    {
      id: 'shoes-espresso-loafers',
      category: 'shoes',
      garmentType: 'Loafers',
      title: 'Leather Loafers',
      mainColor: '#604638',
      seasons: ['spring', 'autumn'],
      tags: ['classic'],
    },
    {
      id: 'shoes-white-sneakers',
      category: 'shoes',
      garmentType: 'Sneakers',
      title: 'White Leather Sneakers',
      mainColor: '#F4F1EC',
      seasons: ['spring', 'summer', 'autumn'],
      tags: ['casual', 'sporty'],
    },
    {
      id: 'bag-sand-tote',
      category: 'bags',
      garmentType: 'Structured Handbag',
      title: 'Sand Leather Tote',
      mainColor: '#D5C5B2',
      seasons: ['spring', 'autumn'],
      tags: ['classic'],
    },
    {
      id: 'acc-gold-watch',
      category: 'accessories',
      garmentType: 'Watch',
      title: 'Classic Watch',
      mainColor: '#C9A86A',
      seasons: [],
      tags: ['classic'],
    },
  ];
}

test('1. Engine identifies as Local Rule-Based Stylist and matches all 8 discoverStyles palettes', () => {
  assert.equal(engine.STYLIST_ENGINE_TYPE, 'local_rule_based');
  assert.equal(engine.STYLIST_ENGINE_LABEL, 'Local Rule-Based Stylist');

  const discoverPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../data/discoverStyles.js'
  );
  const source = fs.readFileSync(discoverPath, 'utf8');
  const discoveredIds = [...source.matchAll(/^\s+id:\s*'([^']+)'/gm)].map(
    (m) => m[1]
  );

  assert.equal(discoveredIds.length, 8);
  assert.deepEqual(Object.keys(engine.STYLE_PALETTES), discoveredIds);
});

test('2. Recommendations strictly use real wardrobe IDs, valid bases, and zero duplicate garments', () => {
  const wardrobe = buildSampleWardrobe();
  const validIds = new Set(wardrobe.map((w) => w.id));
  const byId = new Map(wardrobe.map((w) => [w.id, w]));

  const result = engine.generateOutfitRecommendations({
    wardrobeItems: wardrobe,
    requestedStyle: 'old-money',
    occasion: 'work_office',
    season: 'autumn',
  });

  assert.equal(result.status, 'ok');
  assert.equal(result.engineLabel, 'Local Rule-Based Stylist');
  assert.ok(result.recommendations.length >= 1 && result.recommendations.length <= 3);

  for (const rec of result.recommendations) {
    assert.ok(typeof rec.id === 'string' && rec.id.length > 0);
    assert.ok(rec.overallScore >= 0 && rec.overallScore <= 100);
    assert.ok(Array.isArray(rec.explanations) && rec.explanations.length >= 1);
    assert.ok(Array.isArray(rec.colorStory) && rec.colorStory.length >= 1);

    // Every ID must exist in real wardrobe and be unique within the outfit
    const seenInOutfit = new Set();
    for (const id of rec.garmentIds) {
      assert.ok(validIds.has(id), `Invented garment ID detected: ${id}`);
      assert.ok(!seenInOutfit.has(id), `Duplicate garment ID in outfit: ${id}`);
      seenInOutfit.add(id);
    }

    // Must have a valid outfit base: either (top + bottom) OR (dress)
    const cats = rec.garmentIds.map((id) => byId.get(id).category);
    const hasDress = cats.includes('dresses');
    const hasTop = cats.includes('tops');
    const hasBottom = cats.includes('bottoms');
    assert.ok(
      hasDress || (hasTop && hasBottom),
      'Outfit must have either a dress or both top and bottom'
    );
    assert.ok(!(hasDress && (hasTop || hasBottom)), 'Dress base must not mix with top/bottom');
  }
});

test('3. Dress-only wardrobe generates valid dress-based recommendation without inventing tops/bottoms', () => {
  const dressOnlyWardrobe = [
    {
      id: 'dress-01',
      category: 'dresses',
      garmentType: 'Slip Dress',
      mainColor: '#792F3D',
      seasons: ['autumn'],
    },
    {
      id: 'shoes-01',
      category: 'shoes',
      garmentType: 'Heels',
      mainColor: '#252525',
      seasons: ['autumn'],
    },
  ];

  const result = engine.generateOutfitRecommendations({
    wardrobeItems: dressOnlyWardrobe,
    occasion: 'evening_dinner',
  });

  assert.equal(result.status, 'ok');
  assert.equal(result.recommendations.length, 1);
  assert.equal(result.recommendations[0].baseType, 'dress');
  assert.deepEqual(result.recommendations[0].garmentIds, [
    'dress-01',
    'shoes-01',
  ]);
});

test('4. Identical inputs produce 100% deterministic output with no duplicate recommendations', () => {
  const input = {
    wardrobeItems: buildSampleWardrobe(),
    userStyleProfile: {
      preferredStyles: ['classic', 'old-money'],
      favoriteColors: ['ivory', 'camel'],
      occasions: ['work_office'],
      preferredSeasons: ['autumn'],
    },
    requestedStyle: 'classic',
    occasion: 'work_office',
    season: 'autumn',
  };

  const run1 = engine.generateOutfitRecommendations(input);
  const run2 = engine.generateOutfitRecommendations(input);

  assert.deepEqual(run1, run2);

  // No duplicate recommendation IDs or garment signatures
  const signatures = run1.recommendations.map((r) =>
    [...r.garmentIds].sort().join('|')
  );
  assert.equal(new Set(signatures).size, signatures.length);
});

test('5. Style, occasion, season, personal color, and instructions influence ranking meaningfully', () => {
  const wardrobe = buildSampleWardrobe();

  const formalResult = engine.generateOutfitRecommendations({
    wardrobeItems: wardrobe,
    requestedStyle: 'old-money',
    occasion: 'work_office',
    season: 'autumn',
    instructions: ['more_formal'],
  });

  const casualResult = engine.generateOutfitRecommendations({
    wardrobeItems: wardrobe,
    requestedStyle: 'casual',
    occasion: 'everyday',
    season: 'summer',
    instructions: ['more_casual'],
  });

  assert.equal(formalResult.status, 'ok');
  assert.equal(casualResult.status, 'ok');

  // Formal work autumn look should favor tailored blazer/trousers/blouse over casual sneakers/jeans
  const formalTopPick = formalResult.recommendations[0];
  assert.ok(
    formalTopPick.garmentIds.includes('bottom-camel-trousers') ||
      formalTopPick.garmentIds.includes('dress-burgundy-midi')
  );
  assert.ok(formalTopPick.garmentIds.includes('outer-espresso-blazer'));

  // Casual summer look should omit autumn/winter wool blazer and favor casual pieces
  const casualTopPick = casualResult.recommendations[0];
  assert.ok(!casualTopPick.garmentIds.includes('outer-espresso-blazer'));
  assert.ok(casualTopPick.garmentIds.includes('shoes-white-sneakers'));

  // Avoid color instruction penalizes coral (#E85D4A)
  const avoidCoral = engine.generateOutfitRecommendations({
    wardrobeItems: wardrobe,
    instructions: [{ type: 'avoid_color', value: '#E85D4A' }],
  });
  assert.ok(
    !avoidCoral.recommendations[0].garmentIds.includes('top-bright-coral')
  );

  // Personal color profile is applied when valid answers exist
  const withPersonalColor = engine.generateOutfitRecommendations({
    wardrobeItems: wardrobe,
    personalColorProfile: {
      answers: {
        undertone: 'warm',
        skinDepth: 'medium',
        naturalContrast: 'medium',
        colorCharacter: ['earthy'],
      },
    },
  });
  assert.equal(
    withPersonalColor.recommendations[0].appliedPreferences.personalColorApplied,
    true
  );
  assert.equal(
    typeof withPersonalColor.recommendations[0].scoreBreakdown.personalColorScore,
    'number'
  );
});

test('6. Piece swap replaces only target garment, preserves unaffected IDs, and excludes rejected items', () => {
  const wardrobe = buildSampleWardrobe();
  const generated = engine.generateOutfitRecommendations({
    wardrobeItems: wardrobe,
    requestedStyle: 'classic',
    occasion: 'work_office',
    season: 'autumn',
  });

  const baseRec = generated.recommendations.find(
    (r) => r.baseType === 'top_bottom'
  );
  assert.ok(baseRec);

  const originalTopId = baseRec.garmentIds.find((id) => id.startsWith('top-'));
  const unaffectedOriginalIds = baseRec.garmentIds.filter(
    (id) => id !== originalTopId
  );

  const swap1 = engine.swapOutfitPiece({
    recommendation: baseRec,
    targetGarmentId: originalTopId,
    wardrobeItems: wardrobe,
    requestedStyle: 'classic',
    occasion: 'work_office',
    season: 'autumn',
  });

  assert.equal(swap1.success, true);
  assert.equal(swap1.replacedGarmentId, originalTopId);
  assert.ok(swap1.newGarmentId && swap1.newGarmentId !== originalTopId);
  assert.equal(swap1.category, 'tops');

  // All unaffected IDs remain completely unchanged
  for (const id of unaffectedOriginalIds) {
    assert.ok(swap1.recommendation.garmentIds.includes(id));
  }
  assert.ok(!swap1.recommendation.garmentIds.includes(originalTopId));
  assert.equal(swap1.recommendation.requestedStyle, 'classic');
  assert.equal(swap1.recommendation.occasion, 'work_office');

  // Second swap excluding BOTH previous tops must pick the 3rd top
  const swap2 = engine.swapOutfitPiece({
    recommendation: swap1.recommendation,
    targetCategory: 'tops',
    wardrobeItems: wardrobe,
    rejectedGarmentIds: [originalTopId],
    requestedStyle: 'classic',
    occasion: 'work_office',
    season: 'autumn',
  });

  assert.equal(swap2.success, true);
  assert.ok(
    swap2.newGarmentId !== originalTopId &&
      swap2.newGarmentId !== swap1.newGarmentId
  );

  // Third swap excluding all other tops returns clean failure
  const swap3 = engine.swapOutfitPiece({
    recommendation: swap2.recommendation,
    targetCategory: 'tops',
    wardrobeItems: wardrobe,
    rejectedGarmentIds: [originalTopId, swap1.newGarmentId],
  });

  assert.equal(swap3.success, false);
  assert.equal(swap3.newGarmentId, null);
  assert.equal(swap3.recommendation, null);
  assert.ok(swap3.reason.includes('Tops'));
});

test('7. Swap handles missing/deleted garments and single-item categories safely', () => {
  const wardrobe = buildSampleWardrobe();
  const generated = engine.generateOutfitRecommendations({
    wardrobeItems: wardrobe,
    season: 'autumn',
  });
  const rec = generated.recommendations[0];

  // Outerwear only has 1 item -> cannot swap
  const noAltOuterwear = engine.swapOutfitPiece({
    recommendation: rec,
    targetCategory: 'outerwear',
    wardrobeItems: wardrobe,
  });
  assert.equal(noAltOuterwear.success, false);
  assert.equal(noAltOuterwear.recommendation, null);

  // If a garment was deleted from wardrobe, swap fails safely without fabricating
  const reducedWardrobe = wardrobe.filter((w) => w.id !== rec.garmentIds[0]);
  const deletedSwap = engine.swapOutfitPiece({
    recommendation: rec,
    targetGarmentId: rec.garmentIds[0],
    wardrobeItems: reducedWardrobe,
  });
  assert.equal(deletedSwap.success, false);
  assert.ok(deletedSwap.reason.includes('no longer in your wardrobe'));
});

test('8. Empty states, missing categories, incomplete profiles, and malformed inputs fail safely', () => {
  // Invalid top-level input
  assert.equal(engine.generateOutfitRecommendations(null).status, 'invalid_input');
  assert.equal(engine.generateOutfitRecommendations([]).status, 'invalid_input');

  // Empty wardrobe
  const emptyRes = engine.generateOutfitRecommendations({ wardrobeItems: [] });
  assert.equal(emptyRes.status, 'empty_wardrobe');
  assert.deepEqual(emptyRes.recommendations, []);
  assert.ok(emptyRes.emptyReason.length > 0);

  // Tops only (no bottoms, no dresses)
  const topsOnly = engine.generateOutfitRecommendations({
    wardrobeItems: [
      { id: 't1', category: 'tops', mainColor: '#F5F0E8' },
      { id: 's1', category: 'shoes', mainColor: '#252525' },
    ],
  });
  assert.equal(topsOnly.status, 'insufficient_wardrobe');
  assert.deepEqual(topsOnly.recommendations, []);

  // Bottoms only (no tops, no dresses)
  const bottomsOnly = engine.generateOutfitRecommendations({
    wardrobeItems: [{ id: 'b1', category: 'bottoms', mainColor: '#233044' }],
  });
  assert.equal(bottomsOnly.status, 'insufficient_wardrobe');
  assert.deepEqual(bottomsOnly.recommendations, []);

  // Corrupted entries + incomplete userStyleProfile still succeed when valid items exist
  const mixedRes = engine.generateOutfitRecommendations({
    wardrobeItems: [
      null,
      { id: '', category: 'tops' },
      { id: 'bad-cat', category: 'spacesuits' },
      { id: 'real-top', category: 'tops', mainColor: '#F5F0E8' },
      { id: 'real-bottom', category: 'bottoms', mainColor: '#252525' },
    ],
    userStyleProfile: null,
    personalColorProfile: 'corrupted',
    requestedStyle: 'unknown-style',
    occasion: 'moon-landing',
    instructions: ['unsupported_freeform_text', { type: 'avoid_color', value: 'not-a-hex' }],
  });

  assert.equal(mixedRes.status, 'ok');
  assert.equal(mixedRes.recommendations.length, 1);
  assert.deepEqual(mixedRes.recommendations[0].garmentIds, [
    'real-top',
    'real-bottom',
  ]);
  assert.deepEqual(
    mixedRes.recommendations[0].appliedPreferences.instructionsApplied,
    []
  );
});

test('9. New casual/sporty garment types (Fleece, Joggers, Capri, Sneakers) score, generate, and swap cleanly', () => {
  const mixedWardrobe = [
    {
      id: 'top-fleece',
      category: 'tops',
      garmentType: 'Fleece / Sweatshirt',
      title: 'Heather Fleece Sweatshirt',
      mainColor: { hex: '#B9B5AE', name: 'Heather' },
      seasons: ['spring', 'autumn', 'winter'],
    },
    {
      id: 'top-formal-blouse',
      category: 'tops',
      garmentType: 'Silk Blouse',
      title: 'Ivory Silk Blouse',
      mainColor: { hex: '#F5F0E8', name: 'Ivory' },
      seasons: ['spring', 'autumn'],
    },
    {
      id: 'bottom-joggers',
      category: 'bottoms',
      garmentType: 'Joggers / Sweatpants',
      title: 'Slate Joggers',
      mainColor: { hex: '#31363A', name: 'Slate' },
      seasons: ['spring', 'autumn', 'winter'],
    },
    {
      id: 'bottom-capri',
      category: 'bottoms',
      garmentType: 'Capri / Long Shorts',
      title: 'Sage Capri Long Shorts',
      mainColor: { hex: '#8C9685', name: 'Sage' },
      seasons: ['spring', 'summer'],
    },
    {
      id: 'shoes-sneakers',
      category: 'shoes',
      garmentType: 'Sneakers',
      title: 'Chalk Sneakers',
      mainColor: { hex: '#F4F1EC', name: 'Chalk' },
      seasons: ['spring', 'summer', 'autumn'],
    },
    {
      id: 'shoes-heels',
      category: 'shoes',
      garmentType: 'Heels',
      title: 'Black Heels',
      mainColor: { hex: '#252525', name: 'Charcoal' },
      seasons: ['spring', 'autumn'],
    },
  ];

  // Sporty / Active & Leisure should rank Fleece + Joggers + Sneakers #1
  const sportyResult = engine.generateOutfitRecommendations({
    wardrobeItems: mixedWardrobe,
    requestedStyle: 'sporty',
    occasion: 'active_leisure',
    season: 'autumn',
  });
  assert.equal(sportyResult.status, 'ok');
  const topSporty = sportyResult.recommendations[0];
  assert.ok(topSporty.garmentIds.includes('top-fleece'));
  assert.ok(topSporty.garmentIds.includes('bottom-joggers'));
  assert.ok(topSporty.garmentIds.includes('shoes-sneakers'));

  // Replace Piece on bottoms swaps Joggers -> Capri / Long Shorts while preserving top & shoes
  const swapped = engine.swapOutfitPiece({
    recommendation: topSporty,
    targetGarmentId: 'bottom-joggers',
    wardrobeItems: mixedWardrobe,
    requestedStyle: 'sporty',
    occasion: 'active_leisure',
    season: 'spring',
  });
  assert.equal(swapped.success, true);
  assert.equal(swapped.newGarmentId, 'bottom-capri');
  assert.ok(swapped.recommendation.garmentIds.includes('top-fleece'));
  assert.ok(swapped.recommendation.garmentIds.includes('shoes-sneakers'));
});

test('10. Sporty prioritizes matching tracksuit top + joggers + sneakers while Streetwear produces a distinct urban look', () => {
  const wardrobe = [
    // Separately saved matching navy tracksuit top + joggers
    {
      id: 'top-tracksuit-zip',
      category: 'tops',
      garmentType: 'Fleece / Sweatshirt',
      title: 'Navy Tracksuit Zip-Up Top',
      mainColor: { hex: '#233044', name: 'Navy' },
      fit: 'regular',
      styleTags: ['sporty'],
      seasons: ['spring', 'autumn'],
    },
    {
      id: 'bottom-track-joggers',
      category: 'bottoms',
      garmentType: 'Joggers / Sweatpants',
      title: 'Navy Matching Track Joggers',
      mainColor: { hex: '#233044', name: 'Navy' },
      fit: 'relaxed',
      styleTags: ['sporty'],
      seasons: ['spring', 'autumn'],
    },
    // Distinct Streetwear pieces
    {
      id: 'top-oversized-hoodie',
      category: 'tops',
      garmentType: 'Graphic Hoodie',
      title: 'Oversized Graphic Hoodie',
      mainColor: { hex: '#1C1C1C', name: 'Jet' },
      fit: 'oversized',
      styleTags: ['streetwear'],
      seasons: ['spring', 'autumn'],
    },
    {
      id: 'bottom-cargo-jeans',
      category: 'bottoms',
      garmentType: 'Cargo Jeans',
      title: 'Oversized Cargo Denim',
      mainColor: { hex: '#555D47', name: 'Olive' },
      fit: 'oversized',
      styleTags: ['streetwear'],
      seasons: ['spring', 'autumn'],
    },
    {
      id: 'outer-bomber',
      category: 'outerwear',
      garmentType: 'Bomber Jacket',
      title: 'Black Bomber Jacket',
      mainColor: { hex: '#1C1C1C', name: 'Jet' },
      fit: 'oversized',
      styleTags: ['streetwear'],
      seasons: ['spring', 'autumn'],
    },
    // Generic high-harmony neutral skirt + blouse
    {
      id: 'top-ivory-blouse',
      category: 'tops',
      garmentType: 'Silk Blouse',
      title: 'Ivory Silk Blouse',
      mainColor: { hex: '#F5F0E8', name: 'Ivory' },
      fit: 'slim',
      styleTags: ['old-money', 'elegant'],
      seasons: ['spring', 'autumn'],
    },
    {
      id: 'bottom-beige-skirt',
      category: 'bottoms',
      garmentType: 'Midi Skirt',
      title: 'Sand Midi Skirt',
      mainColor: { hex: '#D5C5B2', name: 'Sand' },
      fit: 'regular',
      styleTags: ['classic', 'elegant'],
      seasons: ['spring', 'autumn'],
    },
    {
      id: 'shoes-sneakers',
      category: 'shoes',
      garmentType: 'Sneakers',
      title: 'White Sneakers',
      mainColor: { hex: '#F4F1EC', name: 'Chalk' },
      seasons: ['spring', 'autumn'],
    },
    {
      id: 'shoes-heels',
      category: 'shoes',
      garmentType: 'Heels',
      title: 'Black Heels',
      mainColor: { hex: '#252525', name: 'Charcoal' },
      styleTags: ['elegant'],
      seasons: ['spring', 'autumn'],
    },
  ];

  const sportyRes = engine.generateOutfitRecommendations({
    wardrobeItems: wardrobe,
    requestedStyle: 'sporty',
    season: 'autumn',
  });
  const streetRes = engine.generateOutfitRecommendations({
    wardrobeItems: wardrobe,
    requestedStyle: 'streetwear',
    season: 'autumn',
  });

  assert.equal(sportyRes.status, 'ok');
  assert.equal(streetRes.status, 'ok');

  // Sporty #1 must select matching tracksuit top + matching joggers + sneakers
  const sportyTop = sportyRes.recommendations[0];
  assert.ok(sportyTop.garmentIds.includes('top-tracksuit-zip'));
  assert.ok(sportyTop.garmentIds.includes('bottom-track-joggers'));
  assert.ok(sportyTop.garmentIds.includes('shoes-sneakers'));
  assert.ok(!sportyTop.garmentIds.includes('bottom-beige-skirt'));
  assert.ok(!sportyTop.garmentIds.includes('shoes-heels'));

  // Streetwear #1 must differ meaningfully from Sporty #1 and favor urban oversized pieces
  const streetTop = streetRes.recommendations[0];
  assert.notDeepEqual(
    [...streetTop.garmentIds].sort(),
    [...sportyTop.garmentIds].sort()
  );
  assert.ok(
    streetTop.garmentIds.includes('top-oversized-hoodie') ||
      streetTop.garmentIds.includes('bottom-cargo-jeans')
  );
  assert.ok(!streetTop.garmentIds.includes('bottom-beige-skirt'));
  assert.ok(!streetTop.garmentIds.includes('shoes-heels'));
});

test('11. Soft penalties demote off-style pieces without locking out sparse wardrobes, and demote joggers in Old Money/Formal', () => {
  // Sparse wardrobe with ONLY a skirt bottom must still produce a valid Sporty fallback
  const sparseWardrobe = [
    { id: 't1', category: 'tops', garmentType: 'T-Shirt', mainColor: '#F4F1EC' },
    { id: 'b1', category: 'bottoms', garmentType: 'Midi Skirt', mainColor: '#D5C5B2' },
  ];
  const sparseSporty = engine.generateOutfitRecommendations({
    wardrobeItems: sparseWardrobe,
    requestedStyle: 'sporty',
  });
  assert.equal(sparseSporty.status, 'ok');
  assert.equal(sparseSporty.recommendations.length, 1);

  // Old Money / Formal demotes joggers/sweatpants in favor of tailored trousers
  const mixedForOldMoney = [
    {
      id: 'top-cashmere',
      category: 'tops',
      garmentType: 'Knit Sweater',
      mainColor: '#F5F0E8',
      fit: 'regular',
      styleTags: ['old-money'],
    },
    {
      id: 'bottom-trousers',
      category: 'bottoms',
      garmentType: 'Tailored Trousers',
      mainColor: '#C8A986',
      fit: 'regular',
      styleTags: ['old-money', 'classic'],
    },
    {
      id: 'bottom-joggers',
      category: 'bottoms',
      garmentType: 'Joggers / Sweatpants',
      mainColor: '#C8A986',
      fit: 'relaxed',
      styleTags: ['sporty'],
    },
  ];
  const oldMoneyRes = engine.generateOutfitRecommendations({
    wardrobeItems: mixedForOldMoney,
    requestedStyle: 'old-money',
    occasion: 'formal_events',
  });
  assert.equal(oldMoneyRes.status, 'ok');
  assert.ok(oldMoneyRes.recommendations[0].garmentIds.includes('bottom-trousers'));
  assert.ok(!oldMoneyRes.recommendations[0].garmentIds.includes('bottom-joggers'));
});

test('12. Pre-ranked candidate pool selects relevant items beyond the previous 12-item alphabetical limit', () => {
  const largeWardrobe = [];
  for (let i = 1; i <= 15; i += 1) {
    const pad = String(i).padStart(2, '0');
    largeWardrobe.push({
      id: `aa-top-${pad}`,
      category: 'tops',
      garmentType: 'Silk Blouse',
      mainColor: '#F5F0E8',
      styleTags: ['elegant'],
    });
    largeWardrobe.push({
      id: `aa-bottom-${pad}`,
      category: 'bottoms',
      garmentType: 'Midi Skirt',
      mainColor: '#D5C5B2',
      styleTags: ['elegant'],
    });
  }
  // Alphabetically last (index 16), would have been dropped by old .slice(0, 12)
  largeWardrobe.push({
    id: 'zz-tracksuit-top',
    category: 'tops',
    garmentType: 'Fleece / Sweatshirt',
    title: 'Slate Tracksuit Top',
    mainColor: '#31363A',
    styleTags: ['sporty'],
  });
  largeWardrobe.push({
    id: 'zz-tracksuit-joggers',
    category: 'bottoms',
    garmentType: 'Joggers / Sweatpants',
    title: 'Slate Tracksuit Joggers',
    mainColor: '#31363A',
    styleTags: ['sporty'],
  });

  const sportyLarge = engine.generateOutfitRecommendations({
    wardrobeItems: largeWardrobe,
    requestedStyle: 'sporty',
  });
  assert.equal(sportyLarge.status, 'ok');
  assert.ok(sportyLarge.recommendations[0].garmentIds.includes('zz-tracksuit-top'));
  assert.ok(sportyLarge.recommendations[0].garmentIds.includes('zz-tracksuit-joggers'));
});
