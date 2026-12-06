// Pure slot organizer and color-story extractor for StyleStudio's
// Editorial Outfit Preview and future Phase 5 My Avatar renderer.
// Never duplicates image files or mutates wardrobe/outfit records.

import { describeHexColor } from './colorHarmonyGenerator';
import { resolveOutfitGarments } from './outfitModel';
import { canonicalizeWardrobeHex } from './wardrobeModel';

/**
 * Organizes an outfit's resolved wardrobe garments into deterministic
 * fashion-editorial styling slots:
 * - dresses (full-body)
 * - tops & bottoms
 * - mainLook ([...dresses, ...tops, ...bottoms, ...other])
 * - outerwear
 * - shoes (footwear)
 * - bags & accessories -> finishingTouches ([...bags, ...accessories])
 *
 * Preserves original garment object references and reports any missing/deleted
 * wardrobe IDs safely without crashing.
 */
export function organizeOutfitPreviewSlots(outfit, wardrobeItems = []) {
  const { resolvedItems, missingIds, missingCount, isComplete } =
    resolveOutfitGarments(outfit, wardrobeItems);

  const dresses = [];
  const tops = [];
  const bottoms = [];
  const outerwear = [];
  const shoes = [];
  const bags = [];
  const accessories = [];
  const other = [];

  for (const item of resolvedItems) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    switch (item.category) {
      case 'dresses':
        dresses.push(item);
        break;
      case 'tops':
        tops.push(item);
        break;
      case 'bottoms':
        bottoms.push(item);
        break;
      case 'outerwear':
        outerwear.push(item);
        break;
      case 'shoes':
        shoes.push(item);
        break;
      case 'bags':
        bags.push(item);
        break;
      case 'accessories':
        accessories.push(item);
        break;
      default:
        other.push(item);
        break;
    }
  }

  const mainLook = [...dresses, ...tops, ...bottoms, ...other];
  const finishingTouches = [...bags, ...accessories];

  return {
    dresses,
    tops,
    bottoms,
    outerwear,
    shoes,
    bags,
    accessories,
    other,
    mainLook,
    finishingTouches,
    hasDress: dresses.length > 0,
    resolvedItems,
    missingIds,
    missingCount,
    isComplete,
    isEmpty: resolvedItems.length === 0,
  };
}

/**
 * Extracts a deterministic, deduplicated Color Story palette from resolved
 * wardrobe garments. Safely skips missing or invalid HEX values.
 */
export function extractOutfitColorStory(resolvedItems = []) {
  if (!Array.isArray(resolvedItems)) {
    return [];
  }

  const byHex = new Map();
  const ordered = [];

  for (const item of resolvedItems) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const rawHex =
      item.mainColor && typeof item.mainColor === 'object'
        ? item.mainColor.hex
        : null;
    const hex = canonicalizeWardrobeHex(rawHex);
    if (!hex) {
      continue;
    }

    if (byHex.has(hex)) {
      byHex.get(hex).count += 1;
      continue;
    }

    const described = describeHexColor(hex);
    const name =
      item.mainColor &&
      typeof item.mainColor.name === 'string' &&
      item.mainColor.name.trim().length > 0
        ? item.mainColor.name.trim()
        : described.name;
    const temperature =
      item.mainColor &&
      typeof item.mainColor.temperature === 'string' &&
      item.mainColor.temperature.trim().length > 0
        ? item.mainColor.temperature.trim().toLowerCase()
        : described.temperature;
    const isNeutral =
      item.mainColor && typeof item.mainColor.isNeutral === 'boolean'
        ? item.mainColor.isNeutral
        : Boolean(described.isNeutral);

    const entry = {
      hex,
      name,
      temperature,
      isNeutral,
      count: 1,
    };
    byHex.set(hex, entry);
    ordered.push(entry);
  }

  return ordered;
}
