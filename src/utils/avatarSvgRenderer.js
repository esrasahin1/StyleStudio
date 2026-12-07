// Pure, deterministic 2D Luxury Editorial fashion croquis SVG renderer
// for StyleStudio's My Avatar feature (Phase 6 Step 6.1).
// Renders stylized 2D vector fashion illustrations colored with the user's real
// wardrobe garments — never pastes rectangular photos and never claims AI photo fitting.

import {
  normalizeWardrobeSleeveLength,
  normalizeWardrobeTopLength,
} from '../data/wardrobeTaxonomy';
import {
  buildEditorialDefs,
  getAvatarLandmarks,
  getPerceivedLuminance,
  resolveEditorialGarmentPalette,
  shadeHex,
} from './avatarEditorialDefs';
import {
  AVATAR_HAIR_COLORS,
  AVATAR_SKIN_TONES,
  createAvatarProfile,
  validateAndNormalizeAvatarProfile,
} from './avatarProfileModel';
import { organizeOutfitPreviewSlots } from './outfitPreviewHelper';

export const AVATAR_VIEWBOX_WIDTH = 260;
export const AVATAR_VIEWBOX_HEIGHT = 520;

const SKIN_HEX_MAP = AVATAR_SKIN_TONES.reduce((acc, entry) => {
  acc[entry.id] = entry.hex;
  return acc;
}, {});

const HAIR_HEX_MAP = AVATAR_HAIR_COLORS.reduce((acc, entry) => {
  acc[entry.id] = entry.hex;
  return acc;
}, {});

export function escapeXml(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeTypeString(item) {
  return item && typeof item.garmentType === 'string'
    ? item.garmentType.trim().toLowerCase()
    : '';
}

/**
 * Collects trusted construction text cues from garmentType, title, subcategory,
 * and tags only — intentionally excludes free-form notes to avoid false positives.
 */
function buildTopCueText(item) {
  if (!item || typeof item !== 'object') {
    return '';
  }
  const parts = [];
  if (typeof item.garmentType === 'string' && item.garmentType.trim()) {
    parts.push(item.garmentType.trim());
  }
  if (typeof item.title === 'string' && item.title.trim()) {
    parts.push(item.title.trim());
  }
  if (typeof item.subcategory === 'string' && item.subcategory.trim()) {
    parts.push(item.subcategory.trim());
  }
  if (Array.isArray(item.tags)) {
    for (const tag of item.tags) {
      if (typeof tag === 'string' && tag.trim()) {
        parts.push(tag.trim());
      }
    }
  }
  return parts.join(' ').toLowerCase();
}

/**
 * Resolves a top's sleeve/shoulder construction, top length, and garment style
 * with strict precedence:
 * A. Explicit valid item.sleeveLength / item.garmentLength
 * B. Explicit modifier cues in garmentType, title, subcategory, and tags (never notes)
 * C. Generic garment type fallback
 */
export function resolveTopConstruction(topItem) {
  const cueText = buildTopCueText(topItem);
  const isTShirtCue = /\bt[-\s]?shirt\b|\btee\b|\bpolo\b/.test(cueText);

  let styleKind = 'classic';
  if (/\bturtleneck\b|\bmock[-\s]?neck\b|\brollneck\b/.test(cueText)) {
    styleKind = 'turtleneck';
  } else if (
    /\bsweater\b|\bknit\b|\bpullover\b|\bcashmere\b|\bjumper\b/.test(cueText)
  ) {
    styleKind = 'sweater';
  } else if (isTShirtCue) {
    styleKind = 'tshirt';
  } else if (
    /\bshirt\b|\bbutton[-\s]?down\b|\boxford\b|\bpoplin\b/.test(cueText)
  ) {
    styleKind = 'shirt';
  } else if (/\bblouse\b|\bpeplum\b/.test(cueText)) {
    styleKind = 'blouse';
  } else if (/\bcamisole\b|\bcami\b|\bspaghetti\b/.test(cueText)) {
    styleKind = 'camisole';
  } else if (/\btank\b/.test(cueText)) {
    styleKind = 'tank';
  } else if (/\bcrop\b|\bcropped\b/.test(cueText)) {
    styleKind = 'crop';
  }

  const explicitSleeve =
    topItem && typeof topItem === 'object'
      ? normalizeWardrobeSleeveLength(topItem.sleeveLength)
      : null;

  let sleeveStyle = explicitSleeve;
  if (!sleeveStyle) {
    if (/\bstrapless\b|\bbandeau\b|\btube\s*top\b/.test(cueText)) {
      sleeveStyle = 'strapless';
    } else if (/\boff[-\s]?shoulder\b|\bbardot\b/.test(cueText)) {
      sleeveStyle = 'off_shoulder';
    } else if (/\bspaghetti\b|\bcamisole\b|\bcami\b/.test(cueText)) {
      sleeveStyle = 'spaghetti_straps';
    } else if (/\bsleeveless\b|\btank\b|\bhalter\b|\bvest\s*top\b/.test(cueText)) {
      sleeveStyle = 'sleeveless';
    } else if (/\b3\/4\b|\bthree[-\s]?quarter\b|\belbow[-\s]?sleeve\b/.test(cueText)) {
      sleeveStyle = 'three_quarter';
    } else if (/\bshort[-\s]?sleeve\b|\bcap[-\s]?sleeve\b|\bhalf[-\s]?sleeve\b/.test(cueText)) {
      sleeveStyle = 'short';
    } else if (/\blong[-\s]?sleeve\b|\bfull[-\s]?sleeve\b/.test(cueText)) {
      sleeveStyle = 'long';
    } else if (isTShirtCue) {
      sleeveStyle = 'short';
    } else if (
      styleKind === 'sweater' ||
      styleKind === 'turtleneck' ||
      styleKind === 'shirt' ||
      styleKind === 'blouse'
    ) {
      sleeveStyle = 'long';
    } else {
      sleeveStyle = 'short';
    }
  }

  const explicitLength =
    topItem && typeof topItem === 'object'
      ? normalizeWardrobeTopLength(topItem.garmentLength)
      : null;

  let topLength = explicitLength;
  if (!topLength) {
    if (/\bcrop\b|\bcropped\b/.test(cueText)) {
      topLength = 'cropped';
    } else if (/\blongline\b|\btunic\b/.test(cueText)) {
      topLength = 'longline';
    } else {
      topLength = 'regular';
    }
  }

  return {
    sleeveStyle,
    topLength,
    styleKind,
  };
}

function normalizeSlotsInput(outfitOrSlots, wardrobeItems = []) {
  if (
    outfitOrSlots &&
    typeof outfitOrSlots === 'object' &&
    Array.isArray(outfitOrSlots.resolvedItems) &&
    Array.isArray(outfitOrSlots.mainLook)
  ) {
    return outfitOrSlots;
  }
  return organizeOutfitPreviewSlots(outfitOrSlots, wardrobeItems);
}

function resolveProfile(avatarProfile) {
  if (!avatarProfile || typeof avatarProfile !== 'object') {
    return createAvatarProfile();
  }
  const checked = validateAndNormalizeAvatarProfile(avatarProfile, {
    defaultTimestamp: true,
  });
  return checked.valid ? checked.profile : createAvatarProfile();
}

function renderHairBack(style, hairHex, g) {
  const lum = getPerceivedLuminance(hairHex);
  const shadow = shadeHex(hairHex, lum < 0.25 ? -0.35 : -0.26);
  const strandTone = shadeHex(hairHex, lum < 0.25 ? 0.16 : -0.16);
  const { cx, headY, shoulderY } = g;

  switch (style) {
    case 'sleek_bob':
      return `<g data-layer="hair-back" data-hair-style="sleek_bob">
        <path d="M ${cx - 19.5} ${headY - 8} C ${cx - 26} ${headY + 8}, ${cx - 25.5} ${headY + 26}, ${cx - 19} ${headY + 36} C ${cx - 14} ${headY + 41}, ${cx - 7} ${headY + 40}, ${cx} ${headY + 39} C ${cx + 7} ${headY + 40}, ${cx + 14} ${headY + 41}, ${cx + 19} ${headY + 36} C ${cx + 25.5} ${headY + 26}, ${cx + 26} ${headY + 8}, ${cx + 19.5} ${headY - 8} Z" fill="url(#hairBackGrad)" stroke="${shadow}" stroke-width="0.75"/>
        <path d="M ${cx - 21} ${headY + 12} Q ${cx - 22} ${headY + 28} ${cx - 16} ${headY + 36} M ${cx + 21} ${headY + 12} Q ${cx + 22} ${headY + 28} ${cx + 16} ${headY + 36}" fill="none" stroke="${strandTone}" stroke-width="0.7" opacity="0.5"/>
      </g>`;

    case 'low_bun':
      return `<g data-layer="hair-back" data-hair-style="low_bun">
        <path d="M ${cx - 12} ${headY + 18} C ${cx - 16.5} ${headY + 24}, ${cx - 14} ${headY + 35}, ${cx} ${headY + 36} C ${cx + 14} ${headY + 35}, ${cx + 16.5} ${headY + 24}, ${cx + 12} ${headY + 18} Z" fill="url(#hairBackGrad)" stroke="${shadow}" stroke-width="0.75"/>
        <path d="M ${cx - 9} ${headY + 26} Q ${cx} ${headY + 31} ${cx + 9} ${headY + 26}" fill="none" stroke="${strandTone}" stroke-width="0.8" opacity="0.6"/>
        <ellipse cx="${cx}" cy="${headY + 2}" rx="18.2" ry="20.5" fill="${hairHex}"/>
      </g>`;

    case 'shoulder_straight':
      return `<g data-layer="hair-back" data-hair-style="shoulder_straight">
        <path d="M ${cx - 20} ${headY - 8} C ${cx - 25} ${headY + 14}, ${cx - 25.5} ${shoulderY + 2}, ${cx - 22.5} ${shoulderY + 20} C ${cx - 19} ${shoulderY + 26}, ${cx - 11} ${shoulderY + 25}, ${cx} ${shoulderY + 24} C ${cx + 11} ${shoulderY + 25}, ${cx + 19} ${shoulderY + 26}, ${cx + 22.5} ${shoulderY + 20} C ${cx + 25.5} ${shoulderY + 2}, ${cx + 25} ${headY + 14}, ${cx + 20} ${headY - 8} Z" fill="url(#hairBackGrad)" stroke="${shadow}" stroke-width="0.75"/>
        <path d="M ${cx - 19.5} ${headY + 18} L ${cx - 20.5} ${shoulderY + 19} M ${cx + 19.5} ${headY + 18} L ${cx + 20.5} ${shoulderY + 19}" fill="none" stroke="${strandTone}" stroke-width="0.7" opacity="0.45"/>
      </g>`;

    case 'curly_volume':
      return `<g data-layer="hair-back" data-hair-style="curly_volume">
        <path d="M ${cx - 20} ${headY - 16} C ${cx - 31} ${headY - 12}, ${cx - 35} ${headY - 1}, ${cx - 31} ${headY + 8} C ${cx - 37} ${headY + 16}, ${cx - 36} ${headY + 29}, ${cx - 29} ${headY + 36} C ${cx - 33} ${headY + 46}, ${cx - 25} ${shoulderY + 14}, ${cx - 15} ${shoulderY + 15} C ${cx - 8} ${shoulderY + 17}, ${cx + 8} ${shoulderY + 17}, ${cx + 15} ${shoulderY + 15} C ${cx + 25} ${shoulderY + 14}, ${cx + 33} ${headY + 46}, ${cx + 29} ${headY + 36} C ${cx + 36} ${headY + 29}, ${cx + 37} ${headY + 16}, ${cx + 31} ${headY + 8} C ${cx + 35} ${headY - 1}, ${cx + 31} ${headY - 12}, ${cx + 20} ${headY - 16} Z" fill="url(#hairBackGrad)" stroke="${shadow}" stroke-width="0.8"/>
        <path d="M ${cx - 26} ${headY + 12} C ${cx - 30} ${headY + 20}, ${cx - 24} ${headY + 26}, ${cx - 27} ${headY + 34} M ${cx + 26} ${headY + 12} C ${cx + 30} ${headY + 20}, ${cx + 24} ${headY + 26}, ${cx + 27} ${headY + 34}" fill="none" stroke="${strandTone}" stroke-width="0.85" opacity="0.55"/>
      </g>`;

    case 'cropped_pixie':
      return `<g data-layer="hair-back" data-hair-style="cropped_pixie">
        <path d="M ${cx - 18.5} ${headY - 4} C ${cx - 19} ${headY - 22}, ${cx + 19} ${headY - 22}, ${cx + 18.5} ${headY - 4} C ${cx + 18} ${headY + 6}, ${cx + 14} ${headY + 14}, ${cx + 10} ${headY + 16} L ${cx - 10} ${headY + 16} C ${cx - 14} ${headY + 14}, ${cx - 18} ${headY + 6}, ${cx - 18.5} ${headY - 4} Z" fill="url(#hairBackGrad)" stroke="${shadow}" stroke-width="0.7"/>
      </g>`;

    case 'long_waves':
    default:
      return `<g data-layer="hair-back" data-hair-style="long_waves">
        <path d="M ${cx - 20} ${headY - 10} C ${cx - 28} ${headY + 6}, ${cx - 23} ${headY + 24}, ${cx - 27} ${shoulderY + 6} C ${cx - 31} ${shoulderY + 24}, ${cx - 24} ${shoulderY + 42}, ${cx - 27} ${shoulderY + 56} C ${cx - 28} ${shoulderY + 66}, ${cx - 18} ${shoulderY + 72}, ${cx - 10} ${shoulderY + 70} L ${cx + 10} ${shoulderY + 70} C ${cx + 18} ${shoulderY + 72}, ${cx + 28} ${shoulderY + 66}, ${cx + 27} ${shoulderY + 56} C ${cx + 24} ${shoulderY + 42}, ${cx + 31} ${shoulderY + 24}, ${cx + 27} ${shoulderY + 6} C ${cx + 23} ${headY + 24}, ${cx + 28} ${headY + 6}, ${cx + 20} ${headY - 10} Z" fill="url(#hairBackGrad)" stroke="${shadow}" stroke-width="0.75"/>
        <path d="M ${cx - 22} ${shoulderY + 6} C ${cx - 25} ${shoulderY + 24}, ${cx - 18} ${shoulderY + 42}, ${cx - 21} ${shoulderY + 60} M ${cx + 22} ${shoulderY + 6} C ${cx + 25} ${shoulderY + 24}, ${cx + 18} ${shoulderY + 42}, ${cx + 21} ${shoulderY + 60}" fill="none" stroke="${strandTone}" stroke-width="0.85" opacity="0.5"/>
      </g>`;
  }
}

function renderHairFront(style, hairHex, g) {
  const lum = getPerceivedLuminance(hairHex);
  const highlight = shadeHex(hairHex, lum < 0.25 ? 0.32 : 0.22);
  const shadow = shadeHex(hairHex, lum < 0.25 ? -0.32 : -0.24);
  const { cx, headY, shoulderY } = g;

  switch (style) {
    case 'cropped_pixie':
      return `<g data-layer="hair-front" data-hair-style="cropped_pixie">
        <path d="M ${cx - 17} ${headY - 4} C ${cx - 17.5} ${headY - 22.5}, ${cx + 15.5} ${headY - 23.5}, ${cx + 17.5} ${headY - 5} C ${cx + 13} ${headY - 12}, ${cx + 4} ${headY - 15}, ${cx - 4} ${headY - 11.5} C ${cx - 9} ${headY - 9.5}, ${cx - 14} ${headY - 7}, ${cx - 17} ${headY - 4} Z" fill="${hairHex}"/>
        <path d="M ${cx - 17} ${headY - 4} C ${cx - 17.5} ${headY - 22.5}, ${cx + 15.5} ${headY - 23.5}, ${cx + 17.5} ${headY - 5} C ${cx + 13} ${headY - 12}, ${cx + 4} ${headY - 15}, ${cx - 4} ${headY - 11.5} C ${cx - 9} ${headY - 9.5}, ${cx - 14} ${headY - 7}, ${cx - 17} ${headY - 4} Z" fill="url(#hairGrad)" opacity="0.65" stroke="${shadow}" stroke-width="0.5"/>
        <path d="M ${cx - 11} ${headY - 15.5} Q ${cx - 1} ${headY - 20.5} ${cx + 10.5} ${headY - 14}" fill="none" stroke="${highlight}" stroke-width="1.15" stroke-linecap="round" opacity="0.6"/>
        <path d="M ${cx - 5} ${headY - 13.5} Q ${cx + 2} ${headY - 16} ${cx + 9} ${headY - 11.5}" fill="none" stroke="${highlight}" stroke-width="0.7" stroke-linecap="round" opacity="0.4"/>
      </g>`;

    case 'low_bun':
      return `<g data-layer="hair-front" data-hair-style="low_bun">
        <path d="M ${cx - 16.5} ${headY - 3} C ${cx - 17.5} ${headY - 21.5}, ${cx + 17.5} ${headY - 21.5}, ${cx + 16.5} ${headY - 3} C ${cx + 13.5} ${headY - 12}, ${cx + 5} ${headY - 15}, ${cx} ${headY - 13.5} C ${cx - 5} ${headY - 15}, ${cx - 13.5} ${headY - 12}, ${cx - 16.5} ${headY - 3} Z" fill="${hairHex}"/>
        <path d="M ${cx - 16.5} ${headY - 3} C ${cx - 17.5} ${headY - 21.5}, ${cx + 17.5} ${headY - 21.5}, ${cx + 16.5} ${headY - 3} C ${cx + 13.5} ${headY - 12}, ${cx + 5} ${headY - 15}, ${cx} ${headY - 13.5} C ${cx - 5} ${headY - 15}, ${cx - 13.5} ${headY - 12}, ${cx - 16.5} ${headY - 3} Z" fill="url(#hairGrad)" opacity="0.65" stroke="${shadow}" stroke-width="0.5"/>
        <path d="M ${cx} ${headY - 20.5} L ${cx} ${headY - 14}" stroke="${highlight}" stroke-width="0.65" opacity="0.55"/>
        <path d="M ${cx - 10} ${headY - 15.5} Q ${cx - 3.5} ${headY - 19.5} ${cx - 1} ${headY - 16} M ${cx + 1} ${headY - 16} Q ${cx + 3.5} ${headY - 19.5} ${cx + 10} ${headY - 15.5}" fill="none" stroke="${highlight}" stroke-width="1.0" stroke-linecap="round" opacity="0.58"/>
      </g>`;

    case 'sleek_bob':
      return `<g data-layer="hair-front" data-hair-style="sleek_bob">
        <path d="M ${cx - 19} ${headY - 4} C ${cx - 19.5} ${headY - 23}, ${cx + 19.5} ${headY - 23}, ${cx + 19} ${headY - 4} C ${cx + 21} ${headY + 12}, ${cx + 19.5} ${headY + 26}, ${cx + 14.5} ${headY + 34} C ${cx + 15.5} ${headY + 21}, ${cx + 16.5} ${headY + 8}, ${cx + 14.5} ${headY - 7} C ${cx + 10} ${headY - 13.5}, ${cx + 3} ${headY - 15}, ${cx} ${headY - 12} C ${cx - 3} ${headY - 15}, ${cx - 10} ${headY - 13.5}, ${cx - 14.5} ${headY - 7} C ${cx - 16.5} ${headY + 8}, ${cx - 15.5} ${headY + 21}, ${cx - 14.5} ${headY + 34} C ${cx - 19.5} ${headY + 26}, ${cx - 21} ${headY + 12}, ${cx - 19} ${headY - 4} Z" fill="${hairHex}"/>
        <path d="M ${cx - 19} ${headY - 4} C ${cx - 19.5} ${headY - 23}, ${cx + 19.5} ${headY - 23}, ${cx + 19} ${headY - 4} C ${cx + 21} ${headY + 12}, ${cx + 19.5} ${headY + 26}, ${cx + 14.5} ${headY + 34} C ${cx + 15.5} ${headY + 21}, ${cx + 16.5} ${headY + 8}, ${cx + 14.5} ${headY - 7} C ${cx + 10} ${headY - 13.5}, ${cx + 3} ${headY - 15}, ${cx} ${headY - 12} C ${cx - 3} ${headY - 15}, ${cx - 10} ${headY - 13.5}, ${cx - 14.5} ${headY - 7} C ${cx - 16.5} ${headY + 8}, ${cx - 15.5} ${headY + 21}, ${cx - 14.5} ${headY + 34} C ${cx - 19.5} ${headY + 26}, ${cx - 21} ${headY + 12}, ${cx - 19} ${headY - 4} Z" fill="url(#hairGrad)" opacity="0.65" stroke="${shadow}" stroke-width="0.55"/>
        <path d="M ${cx - 12.5} ${headY - 13.5} Q ${cx - 5} ${headY - 19} ${cx - 1} ${headY - 15} M ${cx + 1} ${headY - 15} Q ${cx + 5} ${headY - 19} ${cx + 12.5} ${headY - 13.5}" fill="none" stroke="${highlight}" stroke-width="1.2" stroke-linecap="round" opacity="0.6"/>
      </g>`;

    case 'shoulder_straight':
      return `<g data-layer="hair-front" data-hair-style="shoulder_straight">
        <path d="M ${cx - 19.5} ${headY - 4} C ${cx - 20} ${headY - 23}, ${cx + 20} ${headY - 23}, ${cx + 19.5} ${headY - 4} C ${cx + 21.5} ${headY + 16}, ${cx + 21} ${shoulderY + 4}, ${cx + 18} ${shoulderY + 16} C ${cx + 16.5} ${shoulderY + 2}, ${cx + 16.5} ${headY + 8}, ${cx + 14.5} ${headY - 6} C ${cx + 10} ${headY - 13}, ${cx + 2} ${headY - 15.5}, ${cx - 3} ${headY - 12.5} C ${cx - 7} ${headY - 14.5}, ${cx - 12} ${headY - 12}, ${cx - 14.5} ${headY - 6} C ${cx - 16.5} ${headY + 8}, ${cx - 16.5} ${shoulderY + 2}, ${cx - 18} ${shoulderY + 16} C ${cx - 21} ${shoulderY + 4}, ${cx - 21.5} ${headY + 16}, ${cx - 19.5} ${headY - 4} Z" fill="${hairHex}"/>
        <path d="M ${cx - 19.5} ${headY - 4} C ${cx - 20} ${headY - 23}, ${cx + 20} ${headY - 23}, ${cx + 19.5} ${headY - 4} C ${cx + 21.5} ${headY + 16}, ${cx + 21} ${shoulderY + 4}, ${cx + 18} ${shoulderY + 16} C ${cx + 16.5} ${shoulderY + 2}, ${cx + 16.5} ${headY + 8}, ${cx + 14.5} ${headY - 6} C ${cx + 10} ${headY - 13}, ${cx + 2} ${headY - 15.5}, ${cx - 3} ${headY - 12.5} C ${cx - 7} ${headY - 14.5}, ${cx - 12} ${headY - 12}, ${cx - 14.5} ${headY - 6} C ${cx - 16.5} ${headY + 8}, ${cx - 16.5} ${shoulderY + 2}, ${cx - 18} ${shoulderY + 16} C ${cx - 21} ${shoulderY + 4}, ${cx - 21.5} ${headY + 16}, ${cx - 19.5} ${headY - 4} Z" fill="url(#hairGrad)" opacity="0.65" stroke="${shadow}" stroke-width="0.55"/>
        <path d="M ${cx - 13} ${headY - 13} Q ${cx - 3} ${headY - 19.5} ${cx + 11.5} ${headY - 13.5}" fill="none" stroke="${highlight}" stroke-width="1.15" stroke-linecap="round" opacity="0.55"/>
      </g>`;

    case 'curly_volume':
      return `<g data-layer="hair-front" data-hair-style="curly_volume">
        <path d="M ${cx - 20} ${headY - 3} C ${cx - 25} ${headY - 17}, ${cx - 14} ${headY - 27}, ${cx} ${headY - 24.5} C ${cx + 14} ${headY - 27}, ${cx + 25} ${headY - 17}, ${cx + 20} ${headY - 3} C ${cx + 16} ${headY - 10}, ${cx + 10} ${headY - 14.5}, ${cx + 4} ${headY - 12.5} C ${cx + 1} ${headY - 15}, ${cx - 5} ${headY - 14.5}, ${cx - 9} ${headY - 11.5} C ${cx - 14} ${headY - 12.5}, ${cx - 17.5} ${headY - 8}, ${cx - 20} ${headY - 3} Z" fill="${hairHex}"/>
        <path d="M ${cx - 20} ${headY - 3} C ${cx - 25} ${headY - 17}, ${cx - 14} ${headY - 27}, ${cx} ${headY - 24.5} C ${cx + 14} ${headY - 27}, ${cx + 25} ${headY - 17}, ${cx + 20} ${headY - 3} C ${cx + 16} ${headY - 10}, ${cx + 10} ${headY - 14.5}, ${cx + 4} ${headY - 12.5} C ${cx + 1} ${headY - 15}, ${cx - 5} ${headY - 14.5}, ${cx - 9} ${headY - 11.5} C ${cx - 14} ${headY - 12.5}, ${cx - 17.5} ${headY - 8}, ${cx - 20} ${headY - 3} Z" fill="url(#hairGrad)" opacity="0.65" stroke="${shadow}" stroke-width="0.55"/>
        <path d="M ${cx - 16} ${headY - 16} Q ${cx - 9} ${headY - 22.5} ${cx - 2} ${headY - 18} M ${cx + 2} ${headY - 18.5} Q ${cx + 9} ${headY - 22.5} ${cx + 16} ${headY - 15.5}" fill="none" stroke="${highlight}" stroke-width="1.15" stroke-linecap="round" opacity="0.55"/>
      </g>`;

    case 'long_waves':
    default:
      return `<g data-layer="hair-front" data-hair-style="long_waves">
        <path d="M ${cx - 19.5} ${headY - 4} C ${cx - 21} ${headY - 23.5}, ${cx + 21} ${headY - 23.5}, ${cx + 19.5} ${headY - 4} C ${cx + 21.5} ${headY + 12}, ${cx + 17.5} ${headY + 24}, ${cx + 20} ${shoulderY + 14} C ${cx + 16} ${headY + 26}, ${cx + 16.5} ${headY + 10}, ${cx + 14.5} ${headY - 6} C ${cx + 10.5} ${headY - 13}, ${cx + 4} ${headY - 15.5}, ${cx - 1} ${headY - 11.5} C ${cx - 5.5} ${headY - 14.5}, ${cx - 11.5} ${headY - 12.5}, ${cx - 14.5} ${headY - 6} C ${cx - 16.5} ${headY + 10}, ${cx - 16} ${headY + 26}, ${cx - 20} ${shoulderY + 14} C ${cx - 17.5} ${headY + 24}, ${cx - 21.5} ${headY + 12}, ${cx - 19.5} ${headY - 4} Z" fill="${hairHex}"/>
        <path d="M ${cx - 19.5} ${headY - 4} C ${cx - 21} ${headY - 23.5}, ${cx + 21} ${headY - 23.5}, ${cx + 19.5} ${headY - 4} C ${cx + 21.5} ${headY + 12}, ${cx + 17.5} ${headY + 24}, ${cx + 20} ${shoulderY + 14} C ${cx + 16} ${headY + 26}, ${cx + 16.5} ${headY + 10}, ${cx + 14.5} ${headY - 6} C ${cx + 10.5} ${headY - 13}, ${cx + 4} ${headY - 15.5}, ${cx - 1} ${headY - 11.5} C ${cx - 5.5} ${headY - 14.5}, ${cx - 11.5} ${headY - 12.5}, ${cx - 14.5} ${headY - 6} C ${cx - 16.5} ${headY + 10}, ${cx - 16} ${headY + 26}, ${cx - 20} ${shoulderY + 14} C ${cx - 17.5} ${headY + 24}, ${cx - 21.5} ${headY + 12}, ${cx - 19.5} ${headY - 4} Z" fill="url(#hairGrad)" opacity="0.65" stroke="${shadow}" stroke-width="0.55"/>
        <path d="M ${cx - 13} ${headY - 13.5} Q ${cx - 4.5} ${headY - 19.5} ${cx + 0.5} ${headY - 15} M ${cx + 2.5} ${headY - 16} Q ${cx + 9} ${headY - 19.5} ${cx + 14.5} ${headY - 12}" fill="none" stroke="${highlight}" stroke-width="1.2" stroke-linecap="round" opacity="0.58"/>
      </g>`;
  }
}

function renderBaseBody(skinHex, hairHex, g) {
  const skinLum = getPerceivedLuminance(skinHex);
  const skinShadow = shadeHex(skinHex, skinLum < 0.35 ? -0.28 : -0.19);
  const skinDeepShadow = shadeHex(skinHex, skinLum < 0.35 ? -0.42 : -0.3);
  const skinEdge = shadeHex(skinHex, skinLum < 0.35 ? -0.32 : -0.22);
  const skinHighlight = shadeHex(skinHex, skinLum < 0.35 ? 0.24 : 0.19);
  const blushTone = shadeHex(skinHex, skinLum < 0.35 ? -0.16 : -0.13);
  const lipUpper = shadeHex(skinHex, skinLum < 0.35 ? -0.34 : -0.28);
  const lipLower = shadeHex(skinHex, skinLum < 0.35 ? -0.22 : -0.19);
  const lipHighlight = shadeHex(skinHex, skinLum < 0.35 ? 0.14 : 0.12);
  const browColor = shadeHex(
    hairHex,
    getPerceivedLuminance(hairHex) > 0.55 ? -0.3 : -0.05
  );
  const irisColor = skinLum < 0.35 ? '#261914' : '#3B2820';

  const {
    cx,
    stanceShiftX,
    headY,
    headRx,
    jawY,
    chinY,
    neckTopY,
    shoulderY,
    bustY,
    underbustY,
    elbowY,
    waistY,
    hipY,
    crotchY,
    wristY,
    handY,
    midThighY,
    kneeY,
    calfY,
    ankleY,
    footY,
    shoulderW,
    bustW,
    waistW,
    hipW,
    thighW,
    calfW,
    armW,
    wristW,
    ankleW,
    leftLegX,
    rightLegX,
  } = g;

  const legInnerGap = 2.4;
  const hipBias = stanceShiftX * 0.45;
  const leftOuterThigh = Math.min(cx - hipW - 0.6, leftLegX - thighW * 0.58);
  const leftInnerThigh = Math.min(cx - legInnerGap, leftLegX + thighW * 0.44);
  const rightOuterThigh = Math.max(cx + hipW + 0.6, rightLegX + thighW * 0.58);
  const rightInnerThigh = Math.max(cx + legInnerGap, rightLegX - thighW * 0.44);

  const leftArmOuterX = cx - shoulderW - 5.2;
  const rightArmOuterX = cx + shoulderW + 5.6;

  // Natural relaxed arms with elbow taper, wrist bone contour, and thumb/finger hand silhouette
  const leftArmPath = `M ${cx - shoulderW + 2.5} ${shoulderY + 2.5} C ${leftArmOuterX - 1.2} ${shoulderY + 24}, ${leftArmOuterX - 4.2} ${elbowY - 12}, ${leftArmOuterX - 3.2} ${elbowY + 6} C ${leftArmOuterX - 4.2} ${elbowY + 28}, ${leftArmOuterX - 2.2} ${wristY - 14}, ${leftArmOuterX - 0.6} ${wristY} C ${leftArmOuterX - 3.4} ${wristY + 6}, ${leftArmOuterX - 4.2} ${wristY + 14}, ${leftArmOuterX - 2.4} ${handY - 3} C ${leftArmOuterX - 1.2} ${handY + 0.8}, ${leftArmOuterX + 0.8} ${handY + 0.5}, ${leftArmOuterX + 1.8} ${handY - 4} C ${leftArmOuterX + 2.6} ${wristY + 14}, ${leftArmOuterX + 3.6} ${wristY + 11}, ${leftArmOuterX + 4.8} ${wristY + 8.5} C ${leftArmOuterX + 5.4} ${wristY + 6.5}, ${leftArmOuterX + 4.4} ${wristY + 2.5}, ${leftArmOuterX + wristW + 1.4} ${wristY - 2} C ${leftArmOuterX + armW + 1.2} ${elbowY + 14}, ${leftArmOuterX + armW + 1.8} ${elbowY - 8}, ${cx - bustW + 1.5} ${shoulderY + 27} Z`;
  const rightArmPath = `M ${cx + shoulderW - 2.5} ${shoulderY + 2.5} C ${rightArmOuterX + 1.4} ${shoulderY + 24}, ${rightArmOuterX + 4.6} ${elbowY - 12}, ${rightArmOuterX + 3.4} ${elbowY + 6} C ${rightArmOuterX + 4.4} ${elbowY + 28}, ${rightArmOuterX + 2.2} ${wristY - 14}, ${rightArmOuterX + 0.6} ${wristY} C ${rightArmOuterX + 3.4} ${wristY + 6}, ${rightArmOuterX + 4.2} ${wristY + 14}, ${rightArmOuterX + 2.4} ${handY - 3} C ${rightArmOuterX + 1.2} ${handY + 0.8}, ${rightArmOuterX - 0.8} ${handY + 0.5}, ${rightArmOuterX - 1.8} ${handY - 4} C ${rightArmOuterX - 2.6} ${wristY + 14}, ${rightArmOuterX - 3.6} ${wristY + 11}, ${rightArmOuterX - 4.8} ${wristY + 8.5} C ${rightArmOuterX - 5.4} ${wristY + 6.5}, ${rightArmOuterX - 4.4} ${wristY + 2.5}, ${rightArmOuterX - wristW - 1.4} ${wristY - 2} C ${rightArmOuterX - armW - 1.2} ${elbowY + 14}, ${rightArmOuterX - armW - 1.8} ${elbowY - 8}, ${cx + bustW - 1.5} ${shoulderY + 27} Z`;

  // Grounded adult legs using thighW, calfW, ankleW with natural knee/calf/foot anatomy
  const leftLegPath = `M ${cx - hipW + 0.8 + hipBias} ${hipY - 2} C ${leftOuterThigh - 1.2} ${midThighY - 8}, ${leftLegX - calfW - 2.4} ${kneeY - 16}, ${leftLegX - calfW - 0.4} ${kneeY + 2} C ${leftLegX - calfW - 2.4} ${calfY - 2}, ${leftLegX - ankleW - 1.1} ${ankleY - 18}, ${leftLegX - ankleW} ${ankleY} C ${leftLegX - ankleW - 1.6} ${footY - 8}, ${leftLegX - 6.6} ${footY - 1.5}, ${leftLegX - 4.6} ${footY + 2.4} C ${leftLegX - 1.2} ${footY + 4.4}, ${leftLegX + 3.6} ${footY + 3.8}, ${leftLegX + 5.2} ${footY + 0.8} C ${leftLegX + 5.6} ${footY - 5}, ${leftLegX + ankleW + 0.3} ${ankleY + 2}, ${leftLegX + ankleW} ${ankleY} C ${leftLegX + calfW + 1.6} ${calfY + 4}, ${leftLegX + calfW + 0.5} ${kneeY + 8}, ${leftLegX + calfW - 0.5} ${kneeY - 2} C ${leftInnerThigh} ${midThighY + 12}, ${cx - legInnerGap} ${crotchY + 18}, ${cx - 0.4} ${crotchY} Z`;
  const rightLegPath = `M ${cx + hipW - 0.8 + hipBias} ${hipY - 2} C ${rightOuterThigh + 1.2} ${midThighY - 8}, ${rightLegX + calfW + 2.4} ${kneeY - 16}, ${rightLegX + calfW + 0.4} ${kneeY + 2} C ${rightLegX + calfW + 2.4} ${calfY - 2}, ${rightLegX + ankleW + 1.1} ${ankleY - 18}, ${rightLegX + ankleW} ${ankleY} C ${rightLegX + ankleW + 1.6} ${footY - 8}, ${rightLegX + 6.6} ${footY - 1.5}, ${rightLegX + 4.6} ${footY + 2.4} C ${rightLegX + 1.2} ${footY + 4.4}, ${rightLegX - 3.6} ${footY + 3.8}, ${rightLegX - 5.2} ${footY + 0.8} C ${rightLegX - 5.6} ${footY - 5}, ${rightLegX - ankleW - 0.3} ${ankleY + 2}, ${rightLegX - ankleW} ${ankleY} C ${rightLegX - calfW - 1.6} ${calfY + 4}, ${rightLegX - calfW - 0.5} ${kneeY + 8}, ${rightLegX - calfW + 0.5} ${kneeY - 2} C ${rightInnerThigh} ${midThighY + 12}, ${cx + legInnerGap} ${crotchY + 18}, ${cx + 0.4} ${crotchY} Z`;

  // Unified natural neck, trapezius shoulder slope, ribcage, waist, and hip flow
  const torsoNeckPath = `M ${cx - 6.8} ${neckTopY} C ${cx - 7.0} ${shoulderY - 10}, ${cx - 10.5} ${shoulderY - 3.5}, ${cx - 16.5} ${shoulderY - 1.2} C ${cx - 23.5} ${shoulderY + 0.4}, ${cx - shoulderW} ${shoulderY + 2.4}, ${cx - shoulderW - 0.4} ${shoulderY + 9.5} C ${cx - bustW - 2.0} ${bustY}, ${cx - bustW + 0.6} ${underbustY + 5}, ${cx - waistW + hipBias * 0.4} ${waistY} C ${cx - hipW - 1.4 + hipBias} ${hipY - 14}, ${cx - hipW - 0.4 + hipBias} ${hipY - 2}, ${cx - hipW + 1.0 + hipBias} ${hipY + 5} C ${cx - hipW * 0.52} ${crotchY + 1.5}, ${cx - 4} ${crotchY + 3.2}, ${cx} ${crotchY + 3.2} C ${cx + 4} ${crotchY + 3.2}, ${cx + hipW * 0.52} ${crotchY + 1.5}, ${cx + hipW - 1.0 + hipBias} ${hipY + 5} C ${cx + hipW + 0.4 + hipBias} ${hipY - 2}, ${cx + hipW + 1.4 + hipBias} ${hipY - 14}, ${cx + waistW + hipBias * 0.4} ${waistY} C ${cx + bustW - 0.6} ${underbustY + 5}, ${cx + bustW + 2.0} ${bustY}, ${cx + shoulderW + 0.4} ${shoulderY + 9.5} C ${cx + shoulderW} ${shoulderY + 2.4}, ${cx + 23.5} ${shoulderY + 0.4}, ${cx + 16.5} ${shoulderY - 1.2} C ${cx + 10.5} ${shoulderY - 3.5}, ${cx + 7.0} ${shoulderY - 10}, ${cx + 6.8} ${neckTopY} Z`;

  // Natural adult oval-tapered head with refined cheekbones and jawline
  const headPath = `M ${cx - headRx} ${headY - 3.5} C ${cx - headRx} ${headY - 21}, ${cx + headRx} ${headY - 21}, ${cx + headRx} ${headY - 3.5} C ${cx + headRx + 0.3} ${headY + 4.5}, ${cx + headRx * 0.86} ${jawY + 4.5}, ${cx + 7.6} ${chinY - 2.2} C ${cx + 3.4} ${chinY + 1.2}, ${cx - 3.4} ${chinY + 1.2}, ${cx - 7.6} ${chinY - 2.2} C ${cx - headRx * 0.86} ${jawY + 4.5}, ${cx - headRx - 0.3} ${headY + 4.5}, ${cx - headRx} ${headY - 3.5} Z`;

  return `<g data-layer="base-body" data-anatomy="editorial-human">
    <defs>
      <clipPath id="clip-avatar-face"><path d="${headPath}"/></clipPath>
      <clipPath id="clip-avatar-torso"><path d="${torsoNeckPath}"/></clipPath>
      <clipPath id="clip-avatar-legs"><path d="${leftLegPath}"/><path d="${rightLegPath}"/></clipPath>
    </defs>

    <!-- Grounded studio floor shadow -->
    <ellipse cx="${cx + stanceShiftX * 0.4}" cy="${footY + 6.5}" rx="48" ry="8.5" fill="url(#floorShadow)"/>

    <!-- Arms & hands (borderless painterly shading) -->
    <path d="${leftArmPath}" fill="${skinHex}"/>
    <path d="${leftArmPath}" fill="url(#skinLimbGrad)" opacity="0.82" stroke="${skinEdge}" stroke-width="0.38" stroke-opacity="0.45"/>
    <path d="${rightArmPath}" fill="${skinHex}"/>
    <path d="${rightArmPath}" fill="url(#skinLimbGrad)" opacity="0.82" stroke="${skinEdge}" stroke-width="0.38" stroke-opacity="0.45"/>
    <!-- Subtle inner elbow & wrist anatomical shading -->
    <path d="M ${leftArmOuterX + 0.8} ${elbowY + 2} Q ${leftArmOuterX + 3.2} ${elbowY + 5} ${leftArmOuterX + 4.8} ${elbowY + 3} M ${rightArmOuterX - 0.8} ${elbowY + 2} Q ${rightArmOuterX - 3.2} ${elbowY + 5} ${rightArmOuterX - 4.8} ${elbowY + 3}" fill="none" stroke="${skinShadow}" stroke-width="0.7" opacity="0.45"/>

    <!-- Sculpted legs & grounded feet -->
    <path d="${leftLegPath}" fill="${skinHex}"/>
    <path d="${leftLegPath}" fill="url(#skinLimbGrad)" opacity="0.8" stroke="${skinEdge}" stroke-width="0.38" stroke-opacity="0.45"/>
    <path d="${rightLegPath}" fill="${skinHex}"/>
    <path d="${rightLegPath}" fill="url(#skinLimbGrad)" opacity="0.8" stroke="${skinEdge}" stroke-width="0.38" stroke-opacity="0.45"/>
    <!-- Clipped painterly leg volume: inner-thigh shadow, patella light, calf modeling -->
    <g clip-path="url(#clip-avatar-legs)">
      <path d="M ${leftLegX + 2} ${crotchY} C ${leftLegX + 5} ${midThighY}, ${leftLegX + 4} ${kneeY}, ${leftLegX + 2} ${ankleY}" fill="none" stroke="${skinDeepShadow}" stroke-width="4.2" opacity="0.22" filter="url(#ambientShadeBlur)"/>
      <path d="M ${rightLegX + 3} ${crotchY} C ${rightLegX + 7} ${midThighY}, ${rightLegX + 6} ${kneeY}, ${rightLegX + 3.5} ${ankleY}" fill="none" stroke="${skinDeepShadow}" stroke-width="4.8" opacity="0.26" filter="url(#ambientShadeBlur)"/>
      <ellipse cx="${leftLegX - 2}" cy="${midThighY}" rx="3.4" ry="26" fill="${skinHighlight}" opacity="0.3" filter="url(#ambientShadeBlur)"/>
      <ellipse cx="${rightLegX - 2}" cy="${midThighY}" rx="3.4" ry="26" fill="${skinHighlight}" opacity="0.28" filter="url(#ambientShadeBlur)"/>
      <ellipse cx="${leftLegX - 0.6}" cy="${kneeY - 2}" rx="3.2" ry="4.5" fill="${skinHighlight}" opacity="0.36" filter="url(#softPlaneBlur)"/>
      <ellipse cx="${rightLegX - 0.6}" cy="${kneeY - 2}" rx="3.2" ry="4.5" fill="${skinHighlight}" opacity="0.34" filter="url(#softPlaneBlur)"/>
      <path d="M ${leftLegX - 2.6} ${kneeY + 2.5} Q ${leftLegX} ${kneeY + 5} ${leftLegX + 2.6} ${kneeY + 2} M ${rightLegX - 2.6} ${kneeY + 2} Q ${rightLegX} ${kneeY + 5} ${rightLegX + 2.6} ${kneeY + 2.5}" fill="none" stroke="${skinShadow}" stroke-width="0.85" opacity="0.45"/>
      <ellipse cx="${leftLegX - 1.5}" cy="${calfY + 12}" rx="2.2" ry="22" fill="${skinHighlight}" opacity="0.32" filter="url(#softPlaneBlur)"/>
      <ellipse cx="${rightLegX - 1.5}" cy="${calfY + 12}" rx="2.2" ry="22" fill="${skinHighlight}" opacity="0.3" filter="url(#softPlaneBlur)"/>
    </g>

    <!-- Unified neck, shoulders, torso & hips (borderless painterly planes) -->
    <path d="${torsoNeckPath}" fill="${skinHex}"/>
    <path d="${torsoNeckPath}" fill="url(#skinGrad)" opacity="0.86" stroke="${skinEdge}" stroke-width="0.38" stroke-opacity="0.42"/>
    <g clip-path="url(#clip-avatar-torso)">
      <!-- Under-jaw cast shadow & neck sternocleidomastoid planes -->
      <ellipse cx="${cx + 0.5}" cy="${neckTopY + 3.5}" rx="9.5" ry="6.2" fill="${skinDeepShadow}" opacity="0.46" filter="url(#softPlaneBlur)"/>
      <path d="M ${cx - 5.5} ${neckTopY + 6} L ${cx - 2.5} ${shoulderY + 5} M ${cx + 5.5} ${neckTopY + 6} L ${cx + 2.5} ${shoulderY + 5}" fill="none" stroke="${skinShadow}" stroke-width="2.2" opacity="0.28" filter="url(#softPlaneBlur)"/>
      <!-- Right-side torso & ribcage volumetric shadow -->
      <path d="M ${cx + bustW - 4} ${shoulderY + 14} C ${cx + bustW + 2} ${bustY + 8}, ${cx + waistW + 2} ${waistY}, ${cx + hipW - 2} ${hipY + 8} L ${cx + hipW + 10} ${hipY + 8} L ${cx + shoulderW + 8} ${shoulderY + 10} Z" fill="${skinDeepShadow}" opacity="0.28" filter="url(#ambientShadeBlur)"/>
      <!-- Top-left studio key light on collarbone, chest, and left hip -->
      <ellipse cx="${cx - 11}" cy="${shoulderY + 13}" rx="9" ry="5" fill="${skinHighlight}" opacity="0.32" filter="url(#ambientShadeBlur)"/>
      <ellipse cx="${cx - 8}" cy="${bustY - 1}" rx="7.5" ry="7" fill="${skinHighlight}" opacity="0.28" filter="url(#ambientShadeBlur)"/>
      <ellipse cx="${cx + 7}" cy="${bustY}" rx="6.5" ry="6.5" fill="${skinHighlight}" opacity="0.18" filter="url(#ambientShadeBlur)"/>
      <!-- Soft anatomical under-bust & waist modeling -->
      <path d="M ${cx - bustW + 4} ${underbustY - 2} Q ${cx - bustW * 0.42} ${underbustY + 3.5} ${cx - 1.5} ${underbustY - 1.5} M ${cx + 1.5} ${underbustY - 1.5} Q ${cx + bustW * 0.42} ${underbustY + 3.5} ${cx + bustW - 4} ${underbustY - 2}" fill="none" stroke="${skinDeepShadow}" stroke-width="2.2" opacity="0.26" filter="url(#softPlaneBlur)"/>
      <!-- Suprasternal notch & sculpted clavicle highlights -->
      <ellipse cx="${cx}" cy="${shoulderY + 6.5}" rx="3.2" ry="1.8" fill="${skinShadow}" opacity="0.34" filter="url(#softPlaneBlur)"/>
      <path d="M ${cx - 19} ${shoulderY + 6} Q ${cx - 9} ${shoulderY + 9.2} ${cx - 2.6} ${shoulderY + 7.2} M ${cx + 19} ${shoulderY + 6} Q ${cx + 9} ${shoulderY + 9.2} ${cx + 2.6} ${shoulderY + 7.2}" fill="none" stroke="${skinShadow}" stroke-width="0.9" stroke-linecap="round" opacity="0.5"/>
      <path d="M ${cx - 17} ${shoulderY + 4.8} Q ${cx - 9} ${shoulderY + 7.4} ${cx - 3.6} ${shoulderY + 6.2} M ${cx + 17} ${shoulderY + 4.8} Q ${cx + 9} ${shoulderY + 7.4} ${cx + 3.6} ${shoulderY + 6.2}" fill="none" stroke="${skinHighlight}" stroke-width="0.95" stroke-linecap="round" opacity="0.52"/>
    </g>

    <!-- Anatomically shaped ears with inner concha shadow -->
    <g data-detail="ears">
      <path d="M ${cx - headRx + 0.8} ${headY - 2.5} C ${cx - headRx - 3.4} ${headY - 2.2}, ${cx - headRx - 3.0} ${headY + 6.2}, ${cx - headRx + 1.0} ${headY + 7.5} Z" fill="${skinHex}" stroke="${skinEdge}" stroke-width="0.35" stroke-opacity="0.45"/>
      <path d="M ${cx - headRx - 1.2} ${headY + 0.5} Q ${cx - headRx - 0.2} ${headY + 2.8} ${cx - headRx - 0.8} ${headY + 5.2}" fill="none" stroke="${skinShadow}" stroke-width="0.85" opacity="0.55"/>
      <path d="M ${cx + headRx - 0.8} ${headY - 2.5} C ${cx + headRx + 3.4} ${headY - 2.2}, ${cx + headRx + 3.0} ${headY + 6.2}, ${cx + headRx - 1.0} ${headY + 7.5} Z" fill="${skinHex}" stroke="${skinEdge}" stroke-width="0.35" stroke-opacity="0.45"/>
      <path d="M ${cx + headRx + 1.2} ${headY + 0.5} Q ${cx + headRx + 0.2} ${headY + 2.8} ${cx + headRx + 0.8} ${headY + 5.2}" fill="none" stroke="${skinShadow}" stroke-width="0.85" opacity="0.55"/>
    </g>

    <!-- Sculpted Adult Human Head & Painterly Multi-Plane Face -->
    <g data-detail="editorial-face">
      <path d="${headPath}" fill="${skinHex}"/>
      <path d="${headPath}" fill="url(#skinFaceGrad)" opacity="0.88" stroke="${skinEdge}" stroke-width="0.38" stroke-opacity="0.42"/>

      <g clip-path="url(#clip-avatar-face)">
        <!-- Right-side temple & jaw shading plane -->
        <path d="M ${cx + 7} ${headY - 18} C ${cx + 15} ${headY - 6}, ${cx + 14} ${jawY + 2}, ${cx + 3} ${chinY + 2} L ${cx + headRx + 4} ${chinY + 2} L ${cx + headRx + 4} ${headY - 20} Z" fill="${skinDeepShadow}" opacity="0.28" filter="url(#ambientShadeBlur)"/>
        <!-- Soft forehead, cheekbone & chin key-light planes -->
        <ellipse cx="${cx - 3.5}" cy="${headY - 9.5}" rx="7.5" ry="4.2" fill="${skinHighlight}" opacity="0.34" filter="url(#softPlaneBlur)"/>
        <ellipse cx="${cx - 9.5}" cy="${headY + 5.0}" rx="4.4" ry="2.8" fill="${skinHighlight}" opacity="0.34" filter="url(#softPlaneBlur)"/>
        <ellipse cx="${cx + 8.8}" cy="${headY + 5.2}" rx="3.8" ry="2.4" fill="${skinHighlight}" opacity="0.2" filter="url(#softPlaneBlur)"/>
        <ellipse cx="${cx - 0.5}" cy="${chinY - 4.2}" rx="3.8" ry="2.2" fill="${skinHighlight}" opacity="0.28" filter="url(#softPlaneBlur)"/>

        <!-- Warm editorial cheek contour wash -->
        <ellipse cx="${cx - 10.2}" cy="${headY + 7.2}" rx="4.2" ry="2.4" fill="${blushTone}" opacity="0.28" filter="url(#softPlaneBlur)"/>
        <ellipse cx="${cx + 10.2}" cy="${headY + 7.2}" rx="4.2" ry="2.4" fill="${blushTone}" opacity="0.3" filter="url(#softPlaneBlur)"/>

        <!-- Soft orbital eye socket depth -->
        <ellipse cx="${cx - 6.8}" cy="${headY - 0.6}" rx="4.8" ry="2.8" fill="${skinShadow}" opacity="0.32" filter="url(#softPlaneBlur)"/>
        <ellipse cx="${cx + 6.8}" cy="${headY - 0.6}" rx="4.8" ry="2.8" fill="${skinShadow}" opacity="0.36" filter="url(#softPlaneBlur)"/>

        <!-- Sculpted nasal bridge light & right-side nasal plane shadow -->
        <path d="M ${cx - 0.6} ${headY - 1.5} L ${cx - 0.8} ${headY + 7.2}" fill="none" stroke="${skinHighlight}" stroke-width="1.6" stroke-linecap="round" opacity="0.52" filter="url(#softPlaneBlur)"/>
        <path d="M ${cx + 1.4} ${headY - 1.2} L ${cx + 2.0} ${headY + 7.6} L ${cx + 0.2} ${headY + 8.8}" fill="none" stroke="${skinShadow}" stroke-width="1.8" stroke-linecap="round" opacity="0.45" filter="url(#softPlaneBlur)"/>
        <!-- Under-lip chin shadow & subtle philtrum -->
        <ellipse cx="${cx}" cy="${headY + 17.5}" rx="3.6" ry="1.4" fill="${skinDeepShadow}" opacity="0.32" filter="url(#softPlaneBlur)"/>
      </g>

      <!-- Natural softly shaped adult eyebrows -->
      <path d="M ${cx - 11.4} ${headY - 4.1} Q ${cx - 7.2} ${headY - 6.6} ${cx - 2.6} ${headY - 4.5} Q ${cx - 7.0} ${headY - 5.2} ${cx - 11.4} ${headY - 4.1} Z" fill="${browColor}" opacity="0.86"/>
      <path d="M ${cx + 11.4} ${headY - 4.1} Q ${cx + 7.2} ${headY - 6.6} ${cx + 2.6} ${headY - 4.5} Q ${cx + 7.0} ${headY - 5.2} ${cx + 11.4} ${headY - 4.1} Z" fill="${browColor}" opacity="0.86"/>

      <!-- Readable adult almond eyes: eyelid crease, sclera, iris, pupil, catchlight, tapered lash line -->
      <path d="M ${cx - 10.6} ${headY - 1.8} Q ${cx - 6.8} ${headY - 3.7} ${cx - 3.2} ${headY - 1.4} M ${cx + 3.2} ${headY - 1.4} Q ${cx + 6.8} ${headY - 3.7} ${cx + 10.6} ${headY - 1.8}" fill="none" stroke="${skinDeepShadow}" stroke-width="0.62" stroke-linecap="round" opacity="0.58"/>
      <path d="M ${cx - 10.2} ${headY + 0.5} Q ${cx - 6.8} ${headY - 1.9} ${cx - 3.4} ${headY + 0.7} Q ${cx - 6.8} ${headY + 2.1} ${cx - 10.2} ${headY + 0.5} Z" fill="#FBF8F3" opacity="0.92"/>
      <path d="M ${cx + 3.4} ${headY + 0.7} Q ${cx + 6.8} ${headY - 1.9} ${cx + 10.2} ${headY + 0.5} Q ${cx + 6.8} ${headY + 2.1} ${cx + 3.4} ${headY + 0.7} Z" fill="#FBF8F3" opacity="0.92"/>
      <circle cx="${cx - 6.7}" cy="${headY + 0.45}" r="1.55" fill="${irisColor}"/>
      <circle cx="${cx + 6.7}" cy="${headY + 0.45}" r="1.55" fill="${irisColor}"/>
      <circle cx="${cx - 6.7}" cy="${headY + 0.45}" r="0.72" fill="#181210"/>
      <circle cx="${cx + 6.7}" cy="${headY + 0.45}" r="0.72" fill="#181210"/>
      <circle cx="${cx - 7.15}" cy="${headY - 0.05}" r="0.45" fill="#FFFFFF" opacity="0.92"/>
      <circle cx="${cx + 6.25}" cy="${headY - 0.05}" r="0.45" fill="#FFFFFF" opacity="0.92"/>
      <path d="M ${cx - 10.8} ${headY + 0.1} Q ${cx - 6.8} ${headY - 2.2} ${cx - 3.2} ${headY + 0.7} M ${cx + 3.2} ${headY + 0.7} Q ${cx + 6.8} ${headY - 2.2} ${cx + 10.8} ${headY + 0.1}" fill="none" stroke="#231B18" stroke-width="1.2" stroke-linecap="round" opacity="0.92"/>
      <path d="M ${cx - 9.4} ${headY + 1.2} Q ${cx - 6.8} ${headY + 2.0} ${cx - 4.0} ${headY + 1.1} M ${cx + 4.0} ${headY + 1.1} Q ${cx + 6.8} ${headY + 2.0} ${cx + 9.4} ${headY + 1.2}" fill="none" stroke="${skinDeepShadow}" stroke-width="0.45" opacity="0.5"/>

      <!-- Delicate nostril & nose-tip shading (no harsh wireframe) -->
      <path d="M ${cx - 2.2} ${headY + 7.9} Q ${cx} ${headY + 9.2} ${cx + 2.2} ${headY + 7.9}" fill="none" stroke="${skinDeepShadow}" stroke-width="0.72" stroke-linecap="round" opacity="0.58"/>
      <ellipse cx="${cx - 1.5}" cy="${headY + 8.1}" rx="0.75" ry="0.42" fill="${skinDeepShadow}" opacity="0.48"/>
      <ellipse cx="${cx + 1.5}" cy="${headY + 8.1}" rx="0.75" ry="0.42" fill="${skinDeepShadow}" opacity="0.48"/>

      <!-- Natural sculpted adult lips with subtle volume & sheen -->
      <path d="M ${cx - 5.2} ${headY + 13.4} Q ${cx - 2.2} ${headY + 11.7} ${cx} ${headY + 12.6} Q ${cx + 2.2} ${headY + 11.7} ${cx + 5.2} ${headY + 13.4} Q ${cx} ${headY + 14.0} ${cx - 5.2} ${headY + 13.4} Z" fill="${lipUpper}" opacity="0.9"/>
      <path d="M ${cx - 4.8} ${headY + 13.5} Q ${cx} ${headY + 16.5} ${cx + 4.8} ${headY + 13.5} Q ${cx} ${headY + 14.2} ${cx - 4.8} ${headY + 13.5} Z" fill="${lipLower}" opacity="0.88"/>
      <path d="M ${cx - 4.8} ${headY + 13.45} Q ${cx} ${headY + 14.05} ${cx + 4.8} ${headY + 13.45}" fill="none" stroke="${skinDeepShadow}" stroke-width="0.48" opacity="0.55"/>
      <ellipse cx="${cx - 0.6}" cy="${headY + 14.9}" rx="2.0" ry="0.65" fill="${lipHighlight}" opacity="0.42"/>
    </g>
  </g>`;
}

function renderDefaultBaseSlip(g) {
  const { cx, stanceShiftX, shoulderY, bustY, waistY, hipY, bustW, waistW, hipW } = g;
  const hipBias = stanceShiftX * 0.45;
  const hemY = hipY + 38;
  const slipPath = `M ${cx - bustW + 1.5} ${shoulderY + 24} Q ${cx - bustW * 0.45} ${shoulderY + 20.5} ${cx} ${shoulderY + 25.5} Q ${cx + bustW * 0.45} ${shoulderY + 20.5} ${cx + bustW - 1.5} ${shoulderY + 24} L ${cx + waistW + 0.6 + hipBias * 0.4} ${waistY} C ${cx + hipW + 1.2 + hipBias} ${hipY - 6}, ${cx + hipW + 1.2 + hipBias} ${hipY + 16}, ${cx + hipW + 2 + hipBias} ${hemY} Q ${cx + hipBias} ${hemY + 4.5} ${cx - hipW - 2 + hipBias} ${hemY} C ${cx - hipW - 1.2 + hipBias} ${hipY + 16}, ${cx - hipW - 1.2 + hipBias} ${hipY - 6}, ${cx - waistW - 0.6 + hipBias * 0.4} ${waistY} Z`;

  return `<g data-layer="base-slip">
    <!-- Soft studio cast shadow beneath hem -->
    <path d="M ${cx - hipW - 1 + hipBias} ${hemY + 1} Q ${cx + hipBias} ${hemY + 6.5} ${cx + hipW + 1 + hipBias} ${hemY + 1} L ${cx + hipW + hipBias} ${hemY + 5} Q ${cx + hipBias} ${hemY + 9.5} ${cx - hipW + hipBias} ${hemY + 5} Z" fill="#604638" opacity="0.16" filter="url(#softPlaneBlur)"/>
    <path d="M ${cx - 13.5} ${shoulderY + 2} L ${cx - 14.5} ${shoulderY + 23.5} M ${cx + 13.5} ${shoulderY + 2} L ${cx + 14.5} ${shoulderY + 23.5}" stroke="#C8B6A0" stroke-width="1.3"/>
    <path d="${slipPath}" fill="url(#slipGrad)" stroke="#C6B49D" stroke-width="0.65"/>
    <!-- Tailored studio princess seams & soft center highlight -->
    <path d="M ${cx - 9} ${bustY + 2} Q ${cx - 7.5} ${waistY} ${cx - 11 + hipBias} ${hemY - 4} M ${cx + 9} ${bustY + 2} Q ${cx + 7.5} ${waistY} ${cx + 11 + hipBias} ${hemY - 4}" fill="none" stroke="#C6B49D" stroke-width="0.65" opacity="0.65"/>
  </g>`;
}

function renderShoes(shoesItem, palette, g) {
  if (!shoesItem || !palette) return '';
  const { fill, stroke, detailStroke, accent } = palette;
  const type = normalizeTypeString(shoesItem);
  const { cx, ankleY, footY, kneeY, calfW, ankleW, leftLegX, rightLegX } = g;

  if (type.includes('boot')) {
    const isKnee = type.includes('knee');
    const shaftTop = isKnee ? kneeY + 12 : ankleY - 28;
    const shaftW = isKnee ? calfW + 1.4 : ankleW + 2.2;
    const leftBoot = `M ${leftLegX - shaftW} ${shaftTop} L ${leftLegX - ankleW - 1.2} ${ankleY} C ${leftLegX - ankleW - 2.6} ${footY - 7}, ${leftLegX - 7.2} ${footY}, ${leftLegX - 4.8} ${footY + 3.2} C ${leftLegX - 0.8} ${footY + 5}, ${leftLegX + 4.4} ${footY + 4.4}, ${leftLegX + 5.6} ${footY + 1} L ${leftLegX + ankleW + 1.2} ${ankleY} L ${leftLegX + shaftW} ${shaftTop} Q ${leftLegX} ${shaftTop + 2.5} ${leftLegX - shaftW} ${shaftTop} Z`;
    const rightBoot = `M ${rightLegX + shaftW} ${shaftTop} L ${rightLegX + ankleW + 1.2} ${ankleY} C ${rightLegX + ankleW + 2.6} ${footY - 7}, ${rightLegX + 7.2} ${footY}, ${rightLegX + 4.8} ${footY + 3.2} C ${rightLegX + 0.8} ${footY + 5}, ${rightLegX - 4.4} ${footY + 4.4}, ${rightLegX - 5.6} ${footY + 1} L ${rightLegX - ankleW - 1.2} ${ankleY} L ${rightLegX - shaftW} ${shaftTop} Q ${rightLegX} ${shaftTop + 2.5} ${rightLegX + shaftW} ${shaftTop} Z`;

    return `<g data-layer="shoes" data-variant="boots">
      <path d="${leftBoot}" fill="${fill}"/>
      <path d="${leftBoot}" fill="url(#garmentGrad-shoes)" opacity="0.72" stroke="${stroke}" stroke-width="0.8"/>
      <path d="${rightBoot}" fill="${fill}"/>
      <path d="${rightBoot}" fill="url(#garmentGrad-shoes)" opacity="0.72" stroke="${stroke}" stroke-width="0.8"/>
      <path d="M ${leftLegX - ankleW} ${ankleY + 1} Q ${leftLegX} ${ankleY + 3} ${leftLegX + ankleW} ${ankleY + 1} M ${rightLegX - ankleW} ${ankleY + 1} Q ${rightLegX} ${ankleY + 3} ${rightLegX + ankleW} ${ankleY + 1}" fill="none" stroke="${detailStroke}" stroke-width="0.65" opacity="0.6"/>
    </g>`;
  }

  if (type.includes('sneaker')) {
    const soleColor = accent || '#F5F0E8';
    const leftSnk = `M ${leftLegX - ankleW - 1.2} ${ankleY - 3} L ${leftLegX - 7.6} ${footY + 0.5} L ${leftLegX + 6.2} ${footY + 0.5} L ${leftLegX + ankleW + 1} ${ankleY - 3} Q ${leftLegX} ${ankleY + 2} ${leftLegX - ankleW - 1.2} ${ankleY - 3} Z`;
    const rightSnk = `M ${rightLegX + ankleW + 1.2} ${ankleY - 3} L ${rightLegX + 7.6} ${footY + 0.5} L ${rightLegX - 6.2} ${footY + 0.5} L ${rightLegX - ankleW - 1} ${ankleY - 3} Q ${rightLegX} ${ankleY + 2} ${rightLegX + ankleW + 1.2} ${ankleY - 3} Z`;
    return `<g data-layer="shoes" data-variant="sneakers">
      <path d="${leftSnk}" fill="${fill}"/>
      <path d="${leftSnk}" fill="url(#garmentGrad-shoes)" opacity="0.68" stroke="${stroke}" stroke-width="0.75"/>
      <rect x="${leftLegX - 7.8}" y="${footY - 0.2}" width="14.2" height="3.8" rx="1.6" fill="${soleColor}" stroke="${stroke}" stroke-width="0.55"/>
      <path d="${rightSnk}" fill="${fill}"/>
      <path d="${rightSnk}" fill="url(#garmentGrad-shoes)" opacity="0.68" stroke="${stroke}" stroke-width="0.75"/>
      <rect x="${rightLegX - 6.4}" y="${footY - 0.2}" width="14.2" height="3.8" rx="1.6" fill="${soleColor}" stroke="${stroke}" stroke-width="0.55"/>
    </g>`;
  }

  const leftClassic = `M ${leftLegX - ankleW - 1} ${ankleY + 3} C ${leftLegX - 7.5} ${footY - 4}, ${leftLegX - 7.2} ${footY + 2.5}, ${leftLegX - 1.2} ${footY + 4.2} C ${leftLegX + 4.4} ${footY + 4.2}, ${leftLegX + 6.2} ${footY + 0.5}, ${leftLegX + ankleW + 0.8} ${ankleY + 3} Q ${leftLegX} ${ankleY + 11.5} ${leftLegX - ankleW - 1} ${ankleY + 3} Z`;
  const rightClassic = `M ${rightLegX + ankleW + 1} ${ankleY + 3} C ${rightLegX + 7.5} ${footY - 4}, ${rightLegX + 7.2} ${footY + 2.5}, ${rightLegX + 1.2} ${footY + 4.2} C ${rightLegX - 4.4} ${footY + 4.2}, ${rightLegX - 6.2} ${footY + 0.5}, ${rightLegX - ankleW - 0.8} ${ankleY + 3} Q ${rightLegX} ${ankleY + 11.5} ${rightLegX + ankleW + 1} ${ankleY + 3} Z`;

  return `<g data-layer="shoes" data-variant="classic">
    <path d="${leftClassic}" fill="${fill}"/>
    <path d="${leftClassic}" fill="url(#garmentGrad-shoes)" opacity="0.72" stroke="${stroke}" stroke-width="0.8"/>
    <path d="${rightClassic}" fill="${fill}"/>
    <path d="${rightClassic}" fill="url(#garmentGrad-shoes)" opacity="0.72" stroke="${stroke}" stroke-width="0.8"/>
    <path d="M ${leftLegX - 3.5} ${footY + 2.2} Q ${leftLegX} ${footY + 3.4} ${leftLegX + 3.2} ${footY + 1.8} M ${rightLegX + 3.5} ${footY + 2.2} Q ${rightLegX} ${footY + 3.4} ${rightLegX - 3.2} ${footY + 1.8}" fill="none" stroke="${detailStroke}" stroke-width="0.6" opacity="0.65"/>
  </g>`;
}

function renderBottom(bottomItem, palette, g) {
  if (!bottomItem || !palette) return '';
  const { fill, shadow, stroke, detailStroke, accent } = palette;
  const type = normalizeTypeString(bottomItem);
  const { cx, waistY, hipY, crotchY, kneeY, ankleY, waistW, hipW, leftLegX, rightLegX } = g;

  if (type.includes('skirt')) {
    const isMini = type.includes('mini');
    const isMaxi = type.includes('maxi');
    const hemY = isMini ? hipY + 60 : isMaxi ? ankleY - 10 : kneeY + 28;
    const flare = isMini ? hipW + 5 : isMaxi ? hipW + 17 : hipW + 13;
    const skirtPath = `M ${cx - waistW - 1} ${waistY - 2} L ${cx + waistW + 1} ${waistY - 2} C ${cx + hipW + 3} ${hipY - 2}, ${cx + flare} ${hemY - 34}, ${cx + flare} ${hemY} Q ${cx} ${hemY + 6.5} ${cx - flare} ${hemY} C ${cx - flare} ${hemY - 34}, ${cx - hipW - 3} ${hipY - 2}, ${cx - waistW - 1} ${waistY - 2} Z`;

    return `<g data-layer="bottoms" data-variant="skirt">
      <path d="M ${cx - flare + 2} ${hemY + 1} Q ${cx} ${hemY + 8} ${cx + flare - 2} ${hemY + 1} L ${cx + flare - 4} ${hemY + 5} Q ${cx} ${hemY + 11} ${cx - flare + 4} ${hemY + 5} Z" fill="#604638" opacity="0.13"/>
      <path d="${skirtPath}" fill="${fill}"/>
      <path d="${skirtPath}" fill="url(#garmentGrad-bottom)" opacity="0.72" stroke="${stroke}" stroke-width="0.85"/>
      <path d="M ${cx - waistW - 1} ${waistY + 3.5} Q ${cx} ${waistY + 5} ${cx + waistW + 1} ${waistY + 3.5}" fill="none" stroke="${detailStroke}" stroke-width="0.7" opacity="0.65"/>
      <path d="M ${cx - 9} ${hipY + 6} Q ${cx - 12} ${(hipY + hemY) * 0.55} ${cx - 14} ${hemY - 3} M ${cx + 9} ${hipY + 6} Q ${cx + 12} ${(hipY + hemY) * 0.55} ${cx + 14} ${hemY - 3}" fill="none" stroke="${shadow}" stroke-width="0.85" opacity="0.5"/>
    </g>`;
  }

  if (type.includes('short')) {
    const hemY = hipY + 52;
    const shortsPath = `M ${cx - waistW - 1} ${waistY - 2} L ${cx + waistW + 1} ${waistY - 2} C ${cx + hipW + 2.5} ${hipY}, ${cx + hipW + 2} ${hemY - 12}, ${cx + hipW} ${hemY} L ${cx + 3.2} ${hemY} L ${cx} ${crotchY + 2} L ${cx - 3.2} ${hemY} L ${cx - hipW} ${hemY} C ${cx - hipW - 2} ${hemY - 12}, ${cx - hipW - 2.5} ${hipY}, ${cx - waistW - 1} ${waistY - 2} Z`;
    return `<g data-layer="bottoms" data-variant="shorts">
      <path d="${shortsPath}" fill="${fill}"/>
      <path d="${shortsPath}" fill="url(#garmentGrad-bottom)" opacity="0.72" stroke="${stroke}" stroke-width="0.85"/>
      <path d="M ${cx - waistW - 1} ${waistY + 3.5} Q ${cx} ${waistY + 5} ${cx + waistW + 1} ${waistY + 3.5} M ${cx} ${waistY + 4} L ${cx} ${crotchY - 2}" fill="none" stroke="${detailStroke}" stroke-width="0.7" opacity="0.6"/>
    </g>`;
  }

  // Tailored trousers / jeans with waistband, pleats, and pressed center creases
  const hemY = ankleY - 3;
  const trousersPath = `M ${cx - waistW - 1} ${waistY - 2} L ${cx + waistW + 1} ${waistY - 2} C ${cx + hipW + 3} ${hipY + 2}, ${cx + hipW + 1.5} ${kneeY}, ${cx + hipW - 4.5} ${hemY} L ${cx + 4.5} ${hemY} L ${cx + 2} ${crotchY + 3} L ${cx - 2} ${crotchY + 3} L ${cx - 4.5} ${hemY} L ${cx - hipW + 4.5} ${hemY} C ${cx - hipW - 1.5} ${kneeY}, ${cx - hipW - 3} ${hipY + 2}, ${cx - waistW - 1} ${waistY - 2} Z`;

  return `<g data-layer="bottoms" data-variant="trousers">
    <path d="${trousersPath}" fill="${fill}"/>
    <path d="${trousersPath}" fill="url(#garmentGrad-bottom)" opacity="0.72" stroke="${stroke}" stroke-width="0.85"/>
    <path d="M ${cx - waistW - 1} ${waistY + 4} Q ${cx} ${waistY + 5.5} ${cx + waistW + 1} ${waistY + 4} M ${cx} ${waistY + 4.5} L ${cx} ${crotchY - 1}" fill="none" stroke="${detailStroke}" stroke-width="0.7" opacity="0.65"/>
    <path d="M ${leftLegX} ${hipY + 12} L ${leftLegX} ${hemY - 5} M ${rightLegX} ${hipY + 12} L ${rightLegX} ${hemY - 5}" fill="none" stroke="${detailStroke}" stroke-width="0.75" opacity="0.45"/>
    <path d="M ${cx - hipW + 4.5} ${hemY - 3.5} L ${cx - 4.5} ${hemY - 3.5} M ${cx + 4.5} ${hemY - 3.5} L ${cx + hipW - 4.5} ${hemY - 3.5}" fill="none" stroke="${detailStroke}" stroke-width="0.6" opacity="0.5"/>
    ${accent ? `<rect x="${cx - waistW - 1}" y="${waistY - 2.5}" width="${(waistW + 1) * 2}" height="5" rx="1" fill="${accent}" opacity="0.9"/>` : ''}
  </g>`;
}

function renderTop(topItem, palette, g) {
  if (!topItem || !palette) return '';
  const { fill, shadow, stroke, detailStroke, accent, highlight } = palette;
  const { sleeveStyle, topLength, styleKind } = resolveTopConstruction(topItem);
  const {
    cx,
    neckY,
    shoulderY,
    bustY,
    elbowY,
    wristY,
    waistY,
    hipY,
    shoulderW,
    bustW,
    waistW,
    hipW,
  } = g;

  const hemY =
    topLength === 'cropped'
      ? waistY - 14
      : topLength === 'longline'
        ? hipY + 14
        : waistY + 8;

  const easeW =
    styleKind === 'sweater'
      ? 3.5
      : styleKind === 'blouse'
        ? 1.6
        : styleKind === 'shirt'
          ? 1.0
          : 0;
  const hemHalfW =
    topLength === 'longline' ? hipW + easeW : waistW + 2 + easeW;
  const bodyBustW = bustW + easeW;

  const detailParts = [];

  if (
    styleKind === 'turtleneck' &&
    sleeveStyle !== 'strapless' &&
    sleeveStyle !== 'off_shoulder'
  ) {
    detailParts.push(
      `<g data-detail="turtleneck-collar">
        <rect x="${cx - 9.2}" y="${neckY - 2}" width="18.4" height="16" rx="3.2" fill="${fill}" stroke="${stroke}" stroke-width="0.85"/>
        <rect x="${cx - 9.2}" y="${neckY - 2}" width="18.4" height="16" rx="3.2" fill="url(#garmentGrad-top)" opacity="0.65"/>
        <path d="M ${cx - 8.2} ${neckY + 5.5} Q ${cx} ${neckY + 8} ${cx + 8.2} ${neckY + 5.5}" fill="none" stroke="${detailStroke}" stroke-width="0.8" opacity="0.68"/>
      </g>`
    );
  } else if (styleKind === 'shirt') {
    const placketTop =
      sleeveStyle === 'strapless'
        ? shoulderY + 24
        : sleeveStyle === 'off_shoulder'
          ? shoulderY + 18
          : shoulderY + 11;
    const collarMarkup =
      sleeveStyle !== 'strapless' &&
      sleeveStyle !== 'off_shoulder' &&
      sleeveStyle !== 'spaghetti_straps'
        ? `<path d="M ${cx - 10.5} ${shoulderY - 1} L ${cx - 14} ${shoulderY + 11.5} L ${cx - 2.2} ${shoulderY + 13} L ${cx} ${shoulderY + 7} L ${cx + 2.2} ${shoulderY + 13} L ${cx + 14} ${shoulderY + 11.5} L ${cx + 10.5} ${shoulderY - 1} Z" fill="${highlight}" stroke="${detailStroke}" stroke-width="0.8"/>`
        : '';
    const buttonYs = [placketTop + 10, placketTop + 26, placketTop + 42].filter(
      (by) => by < hemY - 6
    );
    const buttons = buttonYs
      .map(
        (by) =>
          `<circle cx="${cx}" cy="${by}" r="1.25" fill="${accent || detailStroke}" opacity="0.85"/>`
      )
      .join('');
    detailParts.push(
      `<g data-detail="shirt-placket">
        ${collarMarkup}
        <rect x="${cx - 2.6}" y="${placketTop}" width="5.2" height="${Math.max(8, hemY - placketTop)}" fill="${highlight}" opacity="0.42"/>
        <line x1="${cx - 2.6}" y1="${placketTop}" x2="${cx - 2.6}" y2="${hemY}" stroke="${detailStroke}" stroke-width="0.6" opacity="0.6"/>
        <line x1="${cx + 2.6}" y1="${placketTop}" x2="${cx + 2.6}" y2="${hemY}" stroke="${detailStroke}" stroke-width="0.6" opacity="0.6"/>
        ${buttons}
      </g>`
    );
  } else if (styleKind === 'blouse') {
    const neckLineMarkup =
      sleeveStyle !== 'strapless' && sleeveStyle !== 'off_shoulder'
        ? `<path d="M ${cx - 9.8} ${shoulderY + 1} Q ${cx - 3.8} ${shoulderY + 15.5} ${cx} ${shoulderY + 18.5} Q ${cx + 3.8} ${shoulderY + 15.5} ${cx + 9.8} ${shoulderY + 1}" fill="none" stroke="${detailStroke}" stroke-width="0.9"/>`
        : '';
    detailParts.push(
      `<g data-detail="blouse-drape">
        ${neckLineMarkup}
        <path d="M ${cx - 9.5} ${bustY - 1} Q ${cx - 11.5} ${(bustY + hemY) * 0.54} ${cx - 8.5} ${hemY - 4} M ${cx + 9.5} ${bustY - 1} Q ${cx + 11.5} ${(bustY + hemY) * 0.54} ${cx + 8.5} ${hemY - 4}" fill="none" stroke="${shadow}" stroke-width="0.8" opacity="0.52"/>
      </g>`
    );
  } else if (styleKind === 'sweater') {
    const ribTop = hemY - 6;
    detailParts.push(
      `<g data-detail="sweater-knit">
        <path d="M ${cx - hemHalfW} ${ribTop} Q ${cx} ${ribTop + 4} ${cx + hemHalfW} ${ribTop} L ${cx + hemHalfW} ${hemY} Q ${cx} ${hemY + 4} ${cx - hemHalfW} ${hemY} Z" fill="${shadow}" opacity="0.32"/>
        <path d="M ${cx - 12} ${ribTop + 1} L ${cx - 12} ${hemY + 1} M ${cx - 4} ${ribTop + 2} L ${cx - 4} ${hemY + 2} M ${cx + 4} ${ribTop + 2} L ${cx + 4} ${hemY + 2} M ${cx + 12} ${ribTop + 1} L ${cx + 12} ${hemY + 1}" stroke="${detailStroke}" stroke-width="0.7" opacity="0.6"/>
      </g>`
    );
  } else if (styleKind === 'tshirt') {
    if (sleeveStyle !== 'strapless' && sleeveStyle !== 'off_shoulder') {
      detailParts.push(
        `<g data-detail="tshirt-crew">
          <path d="M ${cx - 10} ${shoulderY} Q ${cx} ${shoulderY + 10.5} ${cx + 10} ${shoulderY}" fill="none" stroke="${detailStroke}" stroke-width="1.3"/>
        </g>`
      );
    }
  }

  let silhouettePath = '';
  let extraMarkup = '';

  if (sleeveStyle === 'strapless') {
    silhouettePath = `M ${cx - bodyBustW} ${shoulderY + 24} Q ${cx - bodyBustW * 0.45} ${shoulderY + 20} ${cx} ${shoulderY + 25} Q ${cx + bodyBustW * 0.45} ${shoulderY + 20} ${cx + bodyBustW} ${shoulderY + 24} L ${cx + hemHalfW} ${hemY} Q ${cx} ${hemY + 4.5} ${cx - hemHalfW} ${hemY} Z`;
  } else if (sleeveStyle === 'spaghetti_straps') {
    extraMarkup = `<path d="M ${cx - 13.5} ${shoulderY + 2} L ${cx - 14.5} ${shoulderY + 22.5} M ${cx + 13.5} ${shoulderY + 2} L ${cx + 14.5} ${shoulderY + 22.5}" stroke="${stroke}" stroke-width="1.6"/>`;
    silhouettePath = `M ${cx - bodyBustW} ${shoulderY + 22.5} Q ${cx} ${shoulderY + 30} ${cx + bodyBustW} ${shoulderY + 22.5} L ${cx + hemHalfW} ${hemY} Q ${cx} ${hemY + 4.5} ${cx - hemHalfW} ${hemY} Z`;
  } else if (sleeveStyle === 'sleeveless') {
    const strapOuter = Math.max(bustW + 1.2, shoulderW - 4.5);
    silhouettePath = `M ${cx - 10.5} ${shoulderY - 1} L ${cx - strapOuter} ${shoulderY + 2.5} C ${cx - strapOuter + 1.2} ${shoulderY + 13.5}, ${cx - bodyBustW - 1.8} ${shoulderY + 22.5}, ${cx - bodyBustW} ${shoulderY + 30} L ${cx - hemHalfW} ${hemY} Q ${cx} ${hemY + 4.5} ${cx + hemHalfW} ${hemY} L ${cx + bodyBustW} ${shoulderY + 30} C ${cx + bodyBustW + 1.8} ${shoulderY + 22.5}, ${cx + strapOuter - 1.2} ${shoulderY + 13.5}, ${cx + strapOuter} ${shoulderY + 2.5} L ${cx + 10.5} ${shoulderY - 1} Q ${cx} ${shoulderY + 11} ${cx - 10.5} ${shoulderY - 1} Z`;
  } else if (sleeveStyle === 'off_shoulder') {
    const sleeveOuter = shoulderW + 7.5 + easeW * 0.4;
    const bandTop = shoulderY + 16;
    const bandBottom = shoulderY + 34;
    silhouettePath = `M ${cx - sleeveOuter} ${bandTop + 3} Q ${cx} ${bandTop - 2} ${cx + sleeveOuter} ${bandTop + 3} L ${cx + sleeveOuter + 1} ${bandBottom} L ${cx + bodyBustW + 1} ${bandBottom + 1} L ${cx + hemHalfW} ${hemY} Q ${cx} ${hemY + 4.5} ${cx - hemHalfW} ${hemY} L ${cx - bodyBustW - 1} ${bandBottom + 1} L ${cx - sleeveOuter - 1} ${bandBottom} Z`;
    extraMarkup = `<path d="M ${cx - sleeveOuter + 1} ${bandTop + 7} Q ${cx} ${bandTop + 3} ${cx + sleeveOuter - 1} ${bandTop + 7}" fill="none" stroke="${detailStroke}" stroke-width="0.8" opacity="0.55"/>`;
  } else {
    const threeQuarterY = Math.round((elbowY + wristY) * 0.52);
    const sleeveEndY =
      sleeveStyle === 'long'
        ? wristY - 5
        : sleeveStyle === 'three_quarter'
          ? threeQuarterY
          : elbowY - 16;
    const sleeveOuter =
      shoulderW +
      (sleeveStyle === 'long' ? 8.2 : sleeveStyle === 'three_quarter' ? 7.8 : 6.8) +
      easeW * 0.45;
    const sleeveInnerX = shoulderW - 1.5;

    silhouettePath = `M ${cx - 10.5} ${shoulderY - 1} C ${cx - 19} ${shoulderY}, ${cx - shoulderW - 0.5} ${shoulderY + 2}, ${cx - shoulderW - 2.5} ${shoulderY + 10} L ${cx - sleeveOuter} ${sleeveEndY} L ${cx - sleeveInnerX} ${sleeveEndY + 1.5} L ${cx - bodyBustW - 1} ${shoulderY + 31} L ${cx - hemHalfW} ${hemY} Q ${cx} ${hemY + 5} ${cx + hemHalfW} ${hemY} L ${cx + bodyBustW + 1} ${shoulderY + 31} L ${cx + sleeveInnerX} ${sleeveEndY + 1.5} L ${cx + sleeveOuter} ${sleeveEndY} L ${cx + shoulderW + 2.5} ${shoulderY + 10} C ${cx + shoulderW + 0.5} ${shoulderY + 2}, ${cx + 19} ${shoulderY}, ${cx + 10.5} ${shoulderY - 1} Q ${cx} ${shoulderY + 10} ${cx - 10.5} ${shoulderY - 1} Z`;

    if (styleKind === 'sweater' && sleeveStyle !== 'short') {
      extraMarkup = `<line x1="${cx - sleeveOuter}" y1="${sleeveEndY - 5}" x2="${cx - sleeveInnerX}" y2="${sleeveEndY - 3.5}" stroke="${detailStroke}" stroke-width="1.1" opacity="0.65"/>
        <line x1="${cx + sleeveOuter}" y1="${sleeveEndY - 5}" x2="${cx + sleeveInnerX}" y2="${sleeveEndY - 3.5}" stroke="${detailStroke}" stroke-width="1.1" opacity="0.65"/>`;
    }
  }

  return `<g data-layer="tops" data-sleeve="${sleeveStyle}" data-length="${topLength}" data-style="${styleKind}">
    <!-- Subtle hem cast shadow -->
    <path d="M ${cx - hemHalfW + 1} ${hemY + 1} Q ${cx} ${hemY + 6} ${cx + hemHalfW - 1} ${hemY + 1} L ${cx + hemHalfW - 2} ${hemY + 4} Q ${cx} ${hemY + 8} ${cx - hemHalfW + 2} ${hemY + 4} Z" fill="#604638" opacity="0.14"/>
    ${sleeveStyle === 'spaghetti_straps' ? extraMarkup : ''}
    <path d="${silhouettePath}" fill="${fill}"/>
    <path d="${silhouettePath}" fill="url(#garmentGrad-top)" opacity="0.72" stroke="${stroke}" stroke-width="0.85"/>
    ${sleeveStyle !== 'spaghetti_straps' ? extraMarkup : ''}
    ${detailParts.join('\n    ')}
  </g>`;
}

function renderDress(dressItem, palette, g) {
  if (!dressItem || !palette) return '';
  const { fill, shadow, stroke, detailStroke, accent } = palette;
  const type = normalizeTypeString(dressItem);
  const {
    cx,
    shoulderY,
    waistY,
    hipY,
    kneeY,
    ankleY,
    shoulderW,
    bustW,
    waistW,
    hipW,
  } = g;

  const isMaxi = type.includes('maxi') || type.includes('evening');
  const isMini = type.includes('mini');
  const hemY = isMaxi ? ankleY - 8 : isMini ? hipY + 60 : kneeY + 34;
  const skirtHalfW = isMaxi ? hipW + 18 : hipW + 13;
  const isSlip = type.includes('slip');

  const topLeftX = isSlip ? cx - bustW : cx - shoulderW + 3;
  const topRightX = isSlip ? cx + bustW : cx + shoulderW - 3;
  const topY = isSlip ? shoulderY + 23 : shoulderY + 9;

  const dressPath = `M ${topLeftX} ${topY} C ${cx - bustW - 1.5} ${shoulderY + 34}, ${cx - waistW - 1} ${waistY - 4}, ${cx - waistW - 1} ${waistY} C ${cx - hipW - 4} ${hipY + 8}, ${cx - skirtHalfW} ${hemY - 38}, ${cx - skirtHalfW} ${hemY} Q ${cx} ${hemY + 8} ${cx + skirtHalfW} ${hemY} C ${cx + skirtHalfW} ${hemY - 38}, ${cx + hipW + 4} ${hipY + 8}, ${cx + waistW + 1} ${waistY} C ${cx + waistW + 1} ${waistY - 4}, ${cx + bustW + 1.5} ${shoulderY + 34}, ${topRightX} ${topY} ${
    isSlip
      ? `Q ${cx} ${shoulderY + 30} ${topLeftX} ${topY}`
      : `C ${cx + 20} ${shoulderY}, ${cx + 12} ${shoulderY - 1}, ${cx + 10} ${shoulderY - 1} Q ${cx} ${shoulderY + 12} ${cx - 10} ${shoulderY - 1} C ${cx - 12} ${shoulderY - 1}, ${cx - 20} ${shoulderY}, ${topLeftX} ${topY}`
  } Z`;

  return `<g data-layer="dresses" data-variant="${isSlip ? 'slip' : 'editorial'}">
    <path d="M ${cx - skirtHalfW + 3} ${hemY + 2} Q ${cx} ${hemY + 10} ${cx + skirtHalfW - 3} ${hemY + 2} L ${cx + skirtHalfW - 5} ${hemY + 6} Q ${cx} ${hemY + 13} ${cx - skirtHalfW + 5} ${hemY + 6} Z" fill="#604638" opacity="0.14"/>
    ${isSlip ? `<path d="M ${cx - 13.5} ${shoulderY + 2} L ${cx - 14.5} ${shoulderY + 23.5} M ${cx + 13.5} ${shoulderY + 2} L ${cx + 14.5} ${shoulderY + 23.5}" stroke="${stroke}" stroke-width="1.5"/>` : ''}
    <path d="${dressPath}" fill="${fill}"/>
    <path d="${dressPath}" fill="url(#garmentGrad-dress)" opacity="0.72" stroke="${stroke}" stroke-width="0.85"/>
    <path d="M ${cx - waistW - 1} ${waistY} Q ${cx} ${waistY + 4} ${cx + waistW + 1} ${waistY}" fill="none" stroke="${accent || detailStroke}" stroke-width="1.2" opacity="0.72"/>
    <path d="M ${cx - 9} ${waistY + 14} Q ${cx - 14} ${(waistY + hemY) * 0.56} ${cx - 17} ${hemY - 5} M ${cx + 9} ${waistY + 14} Q ${cx + 14} ${(waistY + hemY) * 0.56} ${cx + 17} ${hemY - 5}" fill="none" stroke="${shadow}" stroke-width="0.85" opacity="0.48"/>
  </g>`;
}

function renderOuterwear(outerwearItem, palette, g) {
  if (!outerwearItem || !palette) return '';
  const { fill, shadow, stroke, detailStroke, accent, highlight } = palette;
  const type = normalizeTypeString(outerwearItem);
  const { cx, shoulderY, wristY, waistY, hipY, kneeY, shoulderW, hipW } = g;

  const isLongCoat = type.includes('coat') || type.includes('trench');
  const isCropped =
    type.includes('leather') || type.includes('bomber') || type.includes('denim');
  const hemY = isLongCoat ? kneeY + 18 : isCropped ? waistY + 12 : hipY + 18;
  const hemHalfW = isLongCoat ? hipW + 14 : hipW + 6.5;
  const openGap = 8.5;

  const leftPanel = `M ${cx - 11.5} ${shoulderY - 2} C ${cx - 21} ${shoulderY - 1}, ${cx - shoulderW - 2.5} ${shoulderY + 2}, ${cx - shoulderW - 4.5} ${shoulderY + 12} L ${cx - shoulderW - 10.5} ${wristY - 3} L ${cx - shoulderW + 1} ${wristY - 1.5} L ${cx - shoulderW + 4.5} ${shoulderY + 34} L ${cx - hemHalfW} ${hemY} L ${cx - openGap} ${hemY} L ${cx - openGap} ${waistY} L ${cx - 11.5} ${shoulderY - 2} Z`;
  const rightPanel = `M ${cx + 11.5} ${shoulderY - 2} C ${cx + 21} ${shoulderY - 1}, ${cx + shoulderW + 2.5} ${shoulderY + 2}, ${cx + shoulderW + 4.5} ${shoulderY + 12} L ${cx + shoulderW + 10.5} ${wristY - 3} L ${cx + shoulderW - 1} ${wristY - 1.5} L ${cx + shoulderW - 4.5} ${shoulderY + 34} L ${cx + hemHalfW} ${hemY} L ${cx + openGap} ${hemY} L ${cx + openGap} ${waistY} L ${cx + 11.5} ${shoulderY - 2} Z`;

  return `<g data-layer="outerwear" data-variant="${isLongCoat ? 'coat' : isCropped ? 'jacket' : 'blazer'}">
    <!-- Subtle inner cast shadow behind open front -->
    <path d="M ${cx - openGap - 1} ${waistY} L ${cx - openGap - 1} ${hemY} L ${cx - openGap + 2.5} ${hemY} L ${cx - openGap + 2.5} ${waistY} Z M ${cx + openGap + 1} ${waistY} L ${cx + openGap + 1} ${hemY} L ${cx + openGap - 2.5} ${hemY} L ${cx + openGap - 2.5} ${waistY} Z" fill="#252525" opacity="0.1"/>
    <!-- Left panel + sleeve -->
    <path d="${leftPanel}" fill="${fill}"/>
    <path d="${leftPanel}" fill="url(#garmentGrad-outerwear)" opacity="0.72" stroke="${stroke}" stroke-width="0.9"/>
    <!-- Right panel + sleeve -->
    <path d="${rightPanel}" fill="${fill}"/>
    <path d="${rightPanel}" fill="url(#garmentGrad-outerwear)" opacity="0.72" stroke="${stroke}" stroke-width="0.9"/>
    <!-- Sculpted notch lapels -->
    <path d="M ${cx - 11.5} ${shoulderY - 1.5} L ${cx - 21} ${shoulderY + 26} L ${cx - 16.5} ${shoulderY + 28.5} L ${cx - 19.5} ${shoulderY + 33} L ${cx - openGap} ${waistY - 4} Z" fill="${highlight}" opacity="0.32" stroke="${accent || detailStroke}" stroke-width="0.85"/>
    <path d="M ${cx + 11.5} ${shoulderY - 1.5} L ${cx + 21} ${shoulderY + 26} L ${cx + 16.5} ${shoulderY + 28.5} L ${cx + 19.5} ${shoulderY + 33} L ${cx + openGap} ${waistY - 4} Z" fill="${highlight}" opacity="0.32" stroke="${accent || detailStroke}" stroke-width="0.85"/>
    <!-- Subtle cuff stitch lines -->
    <line x1="${cx - shoulderW - 9.8}" y1="${wristY - 9}" x2="${cx - shoulderW + 0.5}" y2="${wristY - 7.5}" stroke="${shadow}" stroke-width="0.8" opacity="0.55"/>
    <line x1="${cx + shoulderW + 9.8}" y1="${wristY - 9}" x2="${cx + shoulderW - 0.5}" y2="${wristY - 7.5}" stroke="${shadow}" stroke-width="0.8" opacity="0.55"/>
  </g>`;
}

function renderBag(bagItem, palette, g) {
  if (!bagItem || !palette) return '';
  const { fill, stroke, detailStroke, accent } = palette;
  const type = normalizeTypeString(bagItem);
  const { cx, shoulderW, wristY } = g;
  const bx = cx + shoulderW + 9;
  const by = wristY + 8;

  if (type.includes('clutch')) {
    return `<g data-layer="bags" data-variant="clutch">
      <rect x="${bx - 12.5}" y="${by + 2}" width="25" height="14.5" rx="2.2" fill="${fill}"/>
      <rect x="${bx - 12.5}" y="${by + 2}" width="25" height="14.5" rx="2.2" fill="url(#garmentGrad-bag)" opacity="0.72" stroke="${stroke}" stroke-width="0.85"/>
      <path d="M ${bx - 12} ${by + 3.5} L ${bx} ${by + 10.5} L ${bx + 12} ${by + 3.5}" fill="none" stroke="${detailStroke}" stroke-width="0.75" opacity="0.75"/>
      <rect x="${bx - 2.5}" y="${by + 9}" width="5" height="2.4" rx="0.8" fill="${accent || '#D5C5B2'}"/>
    </g>`;
  }

  const totePath = `M ${bx - 13.5} ${by + 4} L ${bx + 13.5} ${by + 4} L ${bx + 16} ${by + 34} Q ${bx} ${by + 36.5} ${bx - 16} ${by + 34} Z`;
  return `<g data-layer="bags" data-variant="tote">
    <path d="M ${bx - 7.5} ${by + 4.5} C ${bx - 7.5} ${by - 10}, ${bx + 7.5} ${by - 10}, ${bx + 7.5} ${by + 4.5}" fill="none" stroke="${stroke}" stroke-width="1.65"/>
    <path d="${totePath}" fill="${fill}"/>
    <path d="${totePath}" fill="url(#garmentGrad-bag)" opacity="0.72" stroke="${stroke}" stroke-width="0.85"/>
    <path d="M ${bx - 12} ${by + 9.5} L ${bx + 12} ${by + 9.5}" stroke="${detailStroke}" stroke-width="0.6" opacity="0.5"/>
    <rect x="${bx - 3.2}" y="${by + 11.5}" width="6.4" height="3.8" rx="0.9" fill="${accent || '#D5C5B2'}" stroke="${stroke}" stroke-width="0.45"/>
  </g>`;
}

function renderAccessory(accessoryItem, palette, g) {
  if (!accessoryItem || !palette) return '';
  const { fill, stroke, highlight } = palette;
  const type = normalizeTypeString(accessoryItem);
  const { cx, headY, neckY, shoulderY, waistY, waistW } = g;

  if (type.includes('belt')) {
    return `<g data-layer="accessories" data-variant="belt">
      <rect x="${cx - waistW - 2}" y="${waistY - 3}" width="${(waistW + 2) * 2}" height="5.5" rx="1.4" fill="${fill}"/>
      <rect x="${cx - waistW - 2}" y="${waistY - 3}" width="${(waistW + 2) * 2}" height="5.5" rx="1.4" fill="url(#garmentGrad-accessory)" opacity="0.68" stroke="${stroke}" stroke-width="0.75"/>
      <rect x="${cx - 4.4}" y="${waistY - 4}" width="8.8" height="7.5" rx="1.4" fill="none" stroke="#D5C5B2" stroke-width="1.35"/>
    </g>`;
  }

  if (type.includes('sunglass')) {
    return `<g data-layer="accessories" data-variant="sunglasses">
      <rect x="${cx - 11.2}" y="${headY - 1.8}" width="8.8" height="5.4" rx="2.4" fill="${fill}" stroke="${stroke}" stroke-width="0.7"/>
      <rect x="${cx + 2.4}" y="${headY - 1.8}" width="8.8" height="5.4" rx="2.4" fill="${fill}" stroke="${stroke}" stroke-width="0.7"/>
      <line x1="${cx - 2.4}" y1="${headY + 0.6}" x2="${cx + 2.4}" y2="${headY + 0.6}" stroke="${stroke}" stroke-width="0.9"/>
      <line x1="${cx - 9.5}" y1="${headY - 0.5}" x2="${cx - 6.8}" y2="${headY - 0.5}" stroke="${highlight}" stroke-width="0.65" opacity="0.65"/>
      <line x1="${cx + 4.1}" y1="${headY - 0.5}" x2="${cx + 6.8}" y2="${headY - 0.5}" stroke="${highlight}" stroke-width="0.65" opacity="0.65"/>
    </g>`;
  }

  if (type.includes('hat')) {
    return `<g data-layer="accessories" data-variant="hat">
      <ellipse cx="${cx}" cy="${headY - 14.5}" rx="28" ry="5.2" fill="${fill}" stroke="${stroke}" stroke-width="0.8"/>
      <path d="M ${cx - 14.5} ${headY - 15} C ${cx - 13.5} ${headY - 29.5}, ${cx + 13.5} ${headY - 29.5}, ${cx + 14.5} ${headY - 15} Z" fill="${fill}" stroke="${stroke}" stroke-width="0.8"/>
      <path d="M ${cx - 14.2} ${headY - 17} Q ${cx} ${headY - 15.2} ${cx + 14.2} ${headY - 17}" fill="none" stroke="#D5C5B2" stroke-width="1.6" opacity="0.85"/>
    </g>`;
  }

  if (type.includes('scarf')) {
    return `<g data-layer="accessories" data-variant="scarf">
      <path d="M ${cx - 10.5} ${neckY + 3} Q ${cx} ${neckY + 12.5} ${cx + 10.5} ${neckY + 3} L ${cx + 12.5} ${shoulderY + 8} Q ${cx} ${shoulderY + 15} ${cx - 12.5} ${shoulderY + 8} Z" fill="${fill}"/>
      <path d="M ${cx - 10.5} ${neckY + 3} Q ${cx} ${neckY + 12.5} ${cx + 10.5} ${neckY + 3} L ${cx + 12.5} ${shoulderY + 8} Q ${cx} ${shoulderY + 15} ${cx - 12.5} ${shoulderY + 8} Z" fill="url(#garmentGrad-accessory)" opacity="0.68" stroke="${stroke}" stroke-width="0.8"/>
      <path d="M ${cx + 2.5} ${shoulderY + 9} L ${cx + 9.5} ${shoulderY + 36} L ${cx + 2} ${shoulderY + 38} L ${cx - 2} ${shoulderY + 11} Z" fill="${fill}" stroke="${stroke}" stroke-width="0.75"/>
    </g>`;
  }

  return `<g data-layer="accessories" data-variant="jewelry">
    <path d="M ${cx - 9.5} ${shoulderY + 1.5} Q ${cx} ${shoulderY + 15} ${cx + 9.5} ${shoulderY + 1.5}" fill="none" stroke="${fill}" stroke-width="1.15"/>
    <circle cx="${cx}" cy="${shoulderY + 12.8}" r="2.4" fill="${fill}" stroke="${stroke}" stroke-width="0.55"/>
  </g>`;
}

/**
 * Returns a deterministic summary of which profile options and garment layers
 * will be rendered for a given avatarProfile + outfit.
 */
export function describeRenderedAvatarLayers(
  avatarProfile,
  outfitOrSlots = null,
  wardrobeItems = []
) {
  const profile = resolveProfile(avatarProfile);
  const slots = normalizeSlotsInput(outfitOrSlots, wardrobeItems);

  const primaryDress = slots.dresses[0] || null;
  const primaryTop = primaryDress ? null : slots.tops[0] || null;
  const primaryBottom = primaryDress ? null : slots.bottoms[0] || null;
  const primaryOuterwear = slots.outerwear[0] || null;
  const primaryShoes = slots.shoes[0] || null;
  const primaryBag = slots.bags[0] || null;
  const primaryAccessory = slots.accessories[0] || null;

  return {
    profile,
    slots,
    layers: {
      dress: primaryDress,
      top: primaryTop,
      bottom: primaryBottom,
      outerwear: primaryOuterwear,
      shoes: primaryShoes,
      bag: primaryBag,
      accessory: primaryAccessory,
      usesDefaultBaseSlip: !primaryDress && !primaryTop && !primaryBottom,
    },
  };
}

/**
 * Builds deterministic, XML-safe SVG markup (fixed 260x520 viewBox) for the
 * 2D Luxury Editorial fashion croquis dressed with the resolved outfit layers.
 */
export function buildAvatarSvgMarkup(
  avatarProfile,
  outfitOrSlots = null,
  wardrobeItems = []
) {
  const { profile, layers } = describeRenderedAvatarLayers(
    avatarProfile,
    outfitOrSlots,
    wardrobeItems
  );
  const g = getAvatarLandmarks(profile, 0);

  const skinHex = SKIN_HEX_MAP[profile.skinTone] || '#DBAE8E';
  const hairHex = HAIR_HEX_MAP[profile.hairColor] || '#3E2B23';

  const palettes = {
    top: layers.top ? resolveEditorialGarmentPalette(layers.top, '#F5F0E8') : null,
    bottom: layers.bottom
      ? resolveEditorialGarmentPalette(layers.bottom, '#604638')
      : null,
    dress: layers.dress
      ? resolveEditorialGarmentPalette(layers.dress, '#792F3D')
      : null,
    outerwear: layers.outerwear
      ? resolveEditorialGarmentPalette(layers.outerwear, '#604638')
      : null,
    shoes: layers.shoes
      ? resolveEditorialGarmentPalette(layers.shoes, '#252525')
      : null,
    bag: layers.bag ? resolveEditorialGarmentPalette(layers.bag, '#604638') : null,
    accessory: layers.accessory
      ? resolveEditorialGarmentPalette(layers.accessory, '#792F3D')
      : null,
  };

  const defs = buildEditorialDefs({
    skinHex,
    hairHex,
    garmentPalettes: palettes,
  });

  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${AVATAR_VIEWBOX_WIDTH} ${AVATAR_VIEWBOX_HEIGHT}" width="${AVATAR_VIEWBOX_WIDTH}" height="${AVATAR_VIEWBOX_HEIGHT}" role="img" aria-label="${escapeXml('2D Editorial Fashion Avatar')}">`,
    defs,
    `<rect x="0" y="0" width="${AVATAR_VIEWBOX_WIDTH}" height="${AVATAR_VIEWBOX_HEIGHT}" fill="url(#studioBg)"/>`,
    `<rect x="10" y="10" width="${AVATAR_VIEWBOX_WIDTH - 20}" height="${AVATAR_VIEWBOX_HEIGHT - 20}" rx="8" fill="none" stroke="#D5C5B2" stroke-width="0.75" opacity="0.7"/>`,
    renderHairBack(profile.hairStyle, hairHex, g),
    renderBaseBody(skinHex, hairHex, g),
    layers.usesDefaultBaseSlip ? renderDefaultBaseSlip(g) : '',
    renderShoes(layers.shoes, palettes.shoes, g),
    layers.dress
      ? renderDress(layers.dress, palettes.dress, g)
      : `${renderBottom(layers.bottom, palettes.bottom, g)}${renderTop(layers.top, palettes.top, g)}`,
    renderOuterwear(layers.outerwear, palettes.outerwear, g),
    renderBag(layers.bag, palettes.bag, g),
    renderAccessory(layers.accessory, palettes.accessory, g),
    renderHairFront(profile.hairStyle, hairHex, g),
    `</svg>`,
  ];

  return parts.filter(Boolean).join('\n');
}

/**
 * Wraps the avatar SVG in a lightweight offline HTML document suitable for
 * react-native-webview.
 */
export function buildAvatarHtmlDocument(
  avatarProfile,
  outfitOrSlots = null,
  wardrobeItems = []
) {
  const svg = buildAvatarSvgMarkup(avatarProfile, outfitOrSlots, wardrobeItems);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    background: #F5F0E8;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  svg {
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    display: block;
  }
</style>
</head>
<body>${svg}</body>
</html>`;
}
