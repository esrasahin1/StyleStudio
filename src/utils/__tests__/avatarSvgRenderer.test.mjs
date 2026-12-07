import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@react-native-async-storage/async-storage') {
      return {
        shortCircuit: true,
        url: 'data:text/javascript,export default { async getItem() { return null; }, async setItem() {}, async removeItem() {} };',
      };
    }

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

const avatarModel = await import('../avatarProfileModel.js');
const renderer = await import('../avatarSvgRenderer.js');
const outfitModel = await import('../outfitModel.js');
const wardrobeModel = await import('../wardrobeModel.js');
const taxonomy = await import('../../data/wardrobeTaxonomy.js');

function makeGarment(id, category, garmentType, hex = '#604638', extra = {}) {
  return wardrobeModel.createWardrobeItem({
    id,
    assetId: `asset-${id}`,
    imageUri: `file:///documents/stylestudio/media/wardrobe/${id}.jpg`,
    width: 1152,
    height: 1536,
    category,
    garmentType,
    mainColor: { hex },
    ...extra,
  });
}

test('1. Default avatar and empty outfit render valid deterministic 260x520 SVG with base slip', () => {
  const svgA = renderer.buildAvatarSvgMarkup(null, null, []);
  const svgB = renderer.buildAvatarSvgMarkup(null, null, []);

  assert.equal(svgA, svgB); // deterministic
  assert.ok(svgA.startsWith('<svg '));
  assert.ok(svgA.endsWith('</svg>'));
  assert.ok(svgA.includes('viewBox="0 0 260 520"'));
  assert.ok(svgA.includes('data-layer="base-body"'));
  assert.ok(svgA.includes('data-layer="base-slip"'));
  assert.ok(svgA.includes('data-layer="hair-back"'));
  assert.ok(svgA.includes('data-layer="hair-front"'));

  const html = renderer.buildAvatarHtmlDocument(null, null, []);
  assert.ok(html.includes('<!DOCTYPE html>'));
  assert.ok(html.includes(svgA));
});

test('2. All 6 skin tones, 6 hairstyles, 6 hair colors, 5 silhouettes, and 3 height presets render distinct valid SVGs', () => {
  for (const skin of avatarModel.AVATAR_SKIN_TONES) {
    const svg = renderer.buildAvatarSvgMarkup({ skinTone: skin.id });
    assert.ok(svg.includes(`fill="${skin.hex}"`), `Missing skin hex for ${skin.id}`);
  }

  const hairSvgs = new Set();
  for (const style of avatarModel.AVATAR_HAIR_STYLES) {
    const svg = renderer.buildAvatarSvgMarkup({ hairStyle: style.id });
    assert.ok(svg.includes('data-layer="hair-back"'));
    hairSvgs.add(svg);
  }
  assert.equal(hairSvgs.size, avatarModel.AVATAR_HAIR_STYLES.length);

  for (const color of avatarModel.AVATAR_HAIR_COLORS) {
    const svg = renderer.buildAvatarSvgMarkup({ hairColor: color.id });
    assert.ok(svg.includes(`fill="${color.hex}"`), `Missing hair hex for ${color.id}`);
  }

  const silhouetteSvgs = new Set();
  for (const sil of avatarModel.AVATAR_BODY_SILHOUETTES) {
    silhouetteSvgs.add(renderer.buildAvatarSvgMarkup({ bodySilhouette: sil.id }));
  }
  assert.equal(silhouetteSvgs.size, avatarModel.AVATAR_BODY_SILHOUETTES.length);

  const heightSvgs = new Set();
  for (const h of avatarModel.AVATAR_HEIGHT_PRESETS) {
    heightSvgs.add(renderer.buildAvatarSvgMarkup({ heightPreset: h.id }));
  }
  assert.equal(heightSvgs.size, avatarModel.AVATAR_HEIGHT_PRESETS.length);
});

test('3. Top + bottom + outerwear + shoes + bag + accessory render in layered order with exact colors', () => {
  const top = makeGarment('w-top', 'tops', 'Turtleneck Knit', '#F5F0E8');
  const bottom = makeGarment('w-bot', 'bottoms', 'Tailored Trousers', '#252525', {
    secondaryColors: [{ hex: '#D5C5B2', name: 'Sand' }],
  });
  const coat = makeGarment('w-coat', 'outerwear', 'Trench Coat', '#C8A986');
  const boots = makeGarment('w-shoes', 'shoes', 'Ankle Boots', '#604638');
  const tote = makeGarment('w-bag', 'bags', 'Tote Bag', '#792F3D');
  const scarf = makeGarment('w-acc', 'accessories', 'Silk Scarf', '#8C9685');

  const outfit = outfitModel.createOutfit({
    id: 'o-full',
    name: 'Full Layered Look',
    garmentIds: ['w-top', 'w-bot', 'w-coat', 'w-shoes', 'w-bag', 'w-acc'],
  });

  const svg = renderer.buildAvatarSvgMarkup(
    avatarModel.createAvatarProfile({ skinTone: 'olive', hairStyle: 'low_bun' }),
    outfit,
    [top, bottom, coat, boots, tote, scarf]
  );

  assert.equal(svg.includes('data-layer="base-slip"'), false);
  assert.ok(svg.includes('data-layer="shoes"'));
  assert.ok(svg.includes('data-layer="bottoms"'));
  assert.ok(svg.includes('data-layer="tops"'));
  assert.ok(svg.includes('data-layer="outerwear"'));
  assert.ok(svg.includes('data-layer="bags"'));
  assert.ok(svg.includes('data-layer="accessories"'));
  assert.ok(svg.includes('#F5F0E8'));
  assert.ok(svg.includes('#252525'));
  assert.ok(svg.includes('#C8A986'));
  assert.ok(svg.includes('#792F3D'));
  assert.ok(svg.includes('#8C9685'));

  // Layer ordering: outerwear appears after tops and bottoms
  assert.ok(svg.indexOf('data-layer="tops"') < svg.indexOf('data-layer="outerwear"'));
  assert.ok(svg.indexOf('data-layer="bottoms"') < svg.indexOf('data-layer="outerwear"'));
});

test('4. Dress outfit renders full-body dress layer and supports outerwear layering', () => {
  const dress = makeGarment('w-dress', 'dresses', 'Silk Slip Dress', '#792F3D');
  const blazer = makeGarment('w-blazer', 'outerwear', 'Tailored Blazer', '#252525');
  const outfit = outfitModel.createOutfit({
    id: 'o-dress',
    name: 'Evening Slip',
    garmentIds: ['w-dress', 'w-blazer'],
  });

  const summary = renderer.describeRenderedAvatarLayers(null, outfit, [dress, blazer]);
  assert.equal(summary.layers.dress, dress);
  assert.equal(summary.layers.top, null);
  assert.equal(summary.layers.bottom, null);
  assert.equal(summary.layers.outerwear, blazer);
  assert.equal(summary.layers.usesDefaultBaseSlip, false);

  const svg = renderer.buildAvatarSvgMarkup(null, outfit, [dress, blazer]);
  assert.ok(svg.includes('data-layer="dresses"'));
  assert.ok(svg.includes('data-layer="outerwear"'));
  assert.equal(svg.includes('data-layer="tops"'), false);
  assert.equal(svg.includes('data-layer="bottoms"'), false);
});

test('5. Missing/invalid garment data, invalid HEX fallback, and SVG XML escaping are safe', () => {
  assert.equal(
    renderer.escapeXml(`<script>"a"&'b'</script>`),
    '&lt;script&gt;&quot;a&quot;&amp;&apos;b&apos;&lt;/script&gt;'
  );

  // Malicious untrusted text & invalid hex must never leak into SVG markup
  const badGarment = {
    id: 'w-bad',
    category: 'tops',
    garmentType: '"><script>alert(1)</script> Blouse',
    title: '<svg onload=evil()>',
    mainColor: { hex: 'javascript:alert(1)' },
  };
  const outfit = {
    id: 'o-bad',
    name: '<script>xss</script>',
    garmentIds: ['w-bad', 'w-missing-deleted'],
  };

  const svg = renderer.buildAvatarSvgMarkup(null, outfit, [badGarment]);
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.endsWith('</svg>'));
  assert.equal(svg.includes('<script'), false);
  assert.equal(svg.includes('javascript:'), false);
  assert.equal(svg.includes('onload='), false);
  // Falls back safely to valid editorial hex (#F5F0E8 for tops)
  assert.ok(svg.includes('data-layer="tops"'));
  assert.ok(svg.includes('fill="#F5F0E8"'));
});

test('6. Explicit sleeveless overrides blouse/shirt and all 7 sleeve styles & 3 top lengths render distinct SVGs', () => {
  // Explicit sleeveLength='sleeveless' on a Blouse MUST NOT render long sleeves
  const sleevelessBlouse = makeGarment('w-sl-blouse', 'tops', 'Blouse', '#F5F0E8', {
    sleeveLength: 'sleeveless',
  });
  const longBlouse = makeGarment('w-lg-blouse', 'tops', 'Blouse', '#F5F0E8', {
    sleeveLength: 'long',
  });

  const slConstruction = renderer.resolveTopConstruction(sleevelessBlouse);
  assert.equal(slConstruction.sleeveStyle, 'sleeveless');
  assert.equal(slConstruction.styleKind, 'blouse');

  const slSvg = renderer.buildAvatarSvgMarkup(null, { id: 'o1', name: 'A', garmentIds: ['w-sl-blouse'] }, [sleevelessBlouse]);
  const lgSvg = renderer.buildAvatarSvgMarkup(null, { id: 'o2', name: 'B', garmentIds: ['w-lg-blouse'] }, [longBlouse]);
  assert.ok(slSvg.includes('data-sleeve="sleeveless"'));
  assert.ok(lgSvg.includes('data-sleeve="long"'));
  assert.notEqual(slSvg, lgSvg);

  // All 7 sleeve styles produce 7 distinct valid SVGs
  const sleeveSvgs = new Set();
  for (const option of taxonomy.WARDROBE_SLEEVE_LENGTHS) {
    const item = makeGarment(`w-sl-${option.id}`, 'tops', 'Blouse', '#792F3D', {
      sleeveLength: option.id,
    });
    const svg = renderer.buildAvatarSvgMarkup(
      null,
      { id: `o-${option.id}`, name: option.label, garmentIds: [item.id] },
      [item]
    );
    assert.ok(svg.includes(`data-sleeve="${option.id}"`), `Missing data-sleeve="${option.id}"`);
    sleeveSvgs.add(svg);
  }
  assert.equal(sleeveSvgs.size, 7);

  // All 3 top lengths produce 3 distinct valid SVGs
  const lengthSvgs = new Set();
  for (const len of taxonomy.WARDROBE_TOP_LENGTHS) {
    const item = makeGarment(`w-len-${len.id}`, 'tops', 'T-Shirt', '#604638', {
      garmentLength: len.id,
    });
    const svg = renderer.buildAvatarSvgMarkup(
      null,
      { id: `o-len-${len.id}`, name: len.label, garmentIds: [item.id] },
      [item]
    );
    assert.ok(svg.includes(`data-length="${len.id}"`), `Missing data-length="${len.id}"`);
    lengthSvgs.add(svg);
  }
  assert.equal(lengthSvgs.size, 3);
});

test('7. Text-based construction inference evaluates modifiers before generic nouns and ignores notes', () => {
  // Modifier in garmentType beats generic "Blouse" noun
  const textSleevelessBlouse = makeGarment('w-t1', 'tops', 'Sleeveless Blouse', '#F5F0E8');
  assert.equal(renderer.resolveTopConstruction(textSleevelessBlouse).sleeveStyle, 'sleeveless');

  // Modifier in title/tags beats generic "Shirt" noun
  const taggedShortShirt = makeGarment('w-t2', 'tops', 'Shirt', '#F5F0E8', {
    title: 'Linen Short-Sleeve Resort Shirt',
  });
  assert.equal(renderer.resolveTopConstruction(taggedShortShirt).sleeveStyle, 'short');

  const threeQuarterBlouse = makeGarment('w-t3', 'tops', 'Blouse', '#F5F0E8', {
    tags: ['3/4', 'office'],
  });
  assert.equal(renderer.resolveTopConstruction(threeQuarterBlouse).sleeveStyle, 'three_quarter');

  const offShoulderTop = makeGarment('w-t4', 'tops', 'Off-Shoulder Blouse', '#792F3D');
  assert.equal(renderer.resolveTopConstruction(offShoulderTop).sleeveStyle, 'off_shoulder');

  const straplessTop = makeGarment('w-t5', 'tops', 'Strapless Silk Top', '#792F3D');
  assert.equal(renderer.resolveTopConstruction(straplessTop).sleeveStyle, 'strapless');

  const cropTop = makeGarment('w-t6', 'tops', 'Crop Top', '#D5C5B2');
  assert.equal(renderer.resolveTopConstruction(cropTop).topLength, 'cropped');

  // Notes MUST NEVER trigger construction inference
  const blouseWithNotes = makeGarment('w-t7', 'tops', 'Blouse', '#F5F0E8', {
    notes: 'Pair with a sleeveless vest or strapless slip underneath, cropped jacket optional',
  });
  const fromNotes = renderer.resolveTopConstruction(blouseWithNotes);
  assert.equal(fromNotes.sleeveStyle, 'long');
  assert.equal(fromNotes.topLength, 'regular');
});

test('8. Shirt, blouse, T-shirt, sweater, and turtleneck render visually distinguishable SVG details', () => {
  const styles = [
    { id: 'shirt', type: 'Shirt', detail: 'data-detail="shirt-placket"' },
    { id: 'blouse', type: 'Blouse', detail: 'data-detail="blouse-drape"' },
    { id: 'tshirt', type: 'T-Shirt', detail: 'data-detail="tshirt-crew"' },
    { id: 'sweater', type: 'Knit Sweater', detail: 'data-detail="sweater-knit"' },
    { id: 'turtleneck', type: 'Turtleneck', detail: 'data-detail="turtleneck-collar"' },
  ];

  const svgs = new Set();
  for (const entry of styles) {
    const item = makeGarment(`w-st-${entry.id}`, 'tops', entry.type, '#604638');
    const svg = renderer.buildAvatarSvgMarkup(
      null,
      { id: `o-st-${entry.id}`, name: entry.type, garmentIds: [item.id] },
      [item]
    );
    assert.ok(svg.includes(`data-style="${entry.id}"`), `Expected data-style="${entry.id}"`);
    assert.ok(svg.includes(entry.detail), `Expected ${entry.detail} for ${entry.type}`);
    svgs.add(svg);
  }
  assert.equal(svgs.size, styles.length);
});

test('9. Editorial studio gradients, 6 distinct front+back hairstyles, and dark/light garment contrast work cleanly', () => {
  // Base avatar includes all core editorial gradient defs
  const baseSvg = renderer.buildAvatarSvgMarkup(null, null, []);
  assert.ok(baseSvg.includes('id="studioBg"'));
  assert.ok(baseSvg.includes('id="floorShadow"'));
  assert.ok(baseSvg.includes('id="skinGrad"'));
  assert.ok(baseSvg.includes('id="skinLimbGrad"'));
  assert.ok(baseSvg.includes('id="hairGrad"'));
  assert.ok(baseSvg.includes('id="hairBackGrad"'));
  assert.ok(baseSvg.includes('id="slipGrad"'));

  // All 6 hairstyles must have distinct BOTH front and back layer markup
  const frontLayers = new Set();
  const backLayers = new Set();
  for (const style of avatarModel.AVATAR_HAIR_STYLES) {
    const svg = renderer.buildAvatarSvgMarkup({ hairStyle: style.id });
    const frontMatch = svg.match(/<g data-layer="hair-front"[\s\S]*?<\/g>/);
    const backMatch = svg.match(/<g data-layer="hair-back"[\s\S]*?<\/g>/);
    assert.ok(frontMatch, `Missing hair-front for ${style.id}`);
    assert.ok(backMatch, `Missing hair-back for ${style.id}`);
    assert.ok(frontMatch[0].includes(`data-hair-style="${style.id}"`));
    assert.ok(backMatch[0].includes(`data-hair-style="${style.id}"`));
    frontLayers.add(frontMatch[0]);
    backLayers.add(backMatch[0]);
  }
  assert.equal(frontLayers.size, 6);
  assert.equal(backLayers.size, 6);

  // Dark charcoal garment and light ivory garment both generate adaptive fabric gradients & visible strokes
  const darkBlazer = makeGarment('w-dark-blazer', 'outerwear', 'Tailored Blazer', '#252525');
  const ivoryBlouse = makeGarment('w-light-blouse', 'tops', 'Sleeveless Blouse', '#F5F0E8', {
    sleeveLength: 'sleeveless',
  });
  const dressedSvg = renderer.buildAvatarSvgMarkup(
    null,
    { id: 'o-contrast', name: 'Contrast Look', garmentIds: ['w-light-blouse', 'w-dark-blazer'] },
    [ivoryBlouse, darkBlazer]
  );
  assert.ok(dressedSvg.includes('id="garmentGrad-top"'));
  assert.ok(dressedSvg.includes('id="garmentGrad-outerwear"'));
  assert.ok(dressedSvg.includes('data-sleeve="sleeveless"'));
  assert.ok(dressedSvg.includes('fill="#252525"'));
  assert.ok(dressedSvg.includes('fill="#F5F0E8"'));
});

test('10. Painterly multi-plane face/anatomy definitions use clipped planes and bounded shared blur filters', () => {
  const svg = renderer.buildAvatarSvgMarkup(null, null, []);

  // Exactly 2 shared blur filters for iOS WKWebView performance
  const filterMatches = svg.match(/<filter /g) || [];
  assert.equal(filterMatches.length, 2);
  assert.ok(svg.includes('id="softPlaneBlur"'));
  assert.ok(svg.includes('id="ambientShadeBlur"'));
  assert.ok(svg.includes('id="skinFaceGrad"'));

  // Clipped painterly anatomical planes & facial structure
  assert.ok(svg.includes('id="clip-avatar-face"'));
  assert.ok(svg.includes('id="clip-avatar-torso"'));
  assert.ok(svg.includes('id="clip-avatar-legs"'));
  assert.ok(svg.includes('data-anatomy="editorial-human"'));
  assert.ok(svg.includes('data-detail="editorial-face"'));
  assert.ok(svg.includes('data-detail="ears"'));
});
