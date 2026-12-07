// Pure draft state, strict preset validation, and save-payload helpers
// for AvatarCustomizerModal (Phase 5 — Step 5.2).

import {
  AVATAR_BODY_SILHOUETTES,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_HEIGHT_PRESETS,
  AVATAR_SKIN_TONES,
  createAvatarProfile,
  updateAvatarProfile,
  validateAndNormalizeAvatarProfile,
} from './avatarProfileModel.js';

import { sanitizeHumanForgeConfig } from './humanForgeConfigBridge.js';

const VALID_OPTION_SETS = {
  skinTone: new Set(AVATAR_SKIN_TONES.map((o) => o.id)),
  hairStyle: new Set(AVATAR_HAIR_STYLES.map((o) => o.id)),
  hairColor: new Set(AVATAR_HAIR_COLORS.map((o) => o.id)),
  bodySilhouette: new Set(AVATAR_BODY_SILHOUETTES.map((o) => o.id)),
  heightPreset: new Set(AVATAR_HEIGHT_PRESETS.map((o) => o.id)),
};

export const AVATAR_CUSTOMIZATION_GROUPS = {
  skinTone: AVATAR_SKIN_TONES,
  hairStyle: AVATAR_HAIR_STYLES,
  hairColor: AVATAR_HAIR_COLORS,
  bodySilhouette: AVATAR_BODY_SILHOUETTES,
  heightPreset: AVATAR_HEIGHT_PRESETS,
};

export function isValidAvatarPreferenceValue(key, value) {
  if (typeof key !== 'string' || !VALID_OPTION_SETS[key]) {
    return false;
  }
  if (typeof value !== 'string') {
    return false;
  }
  return VALID_OPTION_SETS[key].has(value.trim().toLowerCase());
}

/**
 * Creates a clean editable draft initialized from an existing saved profile
 * or from safe defaults when no profile exists yet.
 */
export function createInitialAvatarDraft(existingProfile = null) {
  const checked = existingProfile
    ? validateAndNormalizeAvatarProfile(existingProfile, {
        defaultTimestamp: true,
      })
    : { valid: false, profile: null };
  const base = checked.valid ? checked.profile : createAvatarProfile();

  const draft = {
    skinTone: base.skinTone,
    hairStyle: base.hairStyle,
    hairColor: base.hairColor,
    bodySilhouette: base.bodySilhouette,
    heightPreset: base.heightPreset,
  };
  if (base.humanForgeConfig) {
    draft.humanForgeConfig = base.humanForgeConfig;
  }
  return draft;
}

/**
 * Applies a single preference change to the draft only if both the key
 * and preset value are valid. Returns the previous draft unchanged otherwise.
 */
export function applyAvatarDraftChange(draft, key, value) {
  if (!draft || typeof draft !== 'object') {
    return createInitialAvatarDraft();
  }
  if (!isValidAvatarPreferenceValue(key, value)) {
    return draft;
  }
  const normalized = value.trim().toLowerCase();
  if (draft[key] === normalized) {
    return draft;
  }
  return {
    ...draft,
    [key]: normalized,
  };
}

/**
 * Strictly validates that every required avatar preference in the draft
 * matches an approved option in avatarProfileModel.js.
 */
export function validateAvatarDraft(draft) {
  const errors = {};
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
    return { valid: false, errors: { form: 'Avatar preferences are invalid.' } };
  }

  for (const key of Object.keys(VALID_OPTION_SETS)) {
    if (!isValidAvatarPreferenceValue(key, draft[key])) {
      errors[key] = `Please select a valid ${key} option.`;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Builds the complete validated profile payload to pass to onSaveAvatarProfile.
 * Returns null if any draft value is invalid so invalid profiles can never be saved.
 */
export function buildAvatarProfileToSave(
  draft,
  existingProfile = null,
  humanForgeConfigOverride = undefined
) {
  const validation = validateAvatarDraft(draft);
  if (!validation.valid) {
    return null;
  }

  const cleanPatch = {
    skinTone: draft.skinTone.trim().toLowerCase(),
    hairStyle: draft.hairStyle.trim().toLowerCase(),
    hairColor: draft.hairColor.trim().toLowerCase(),
    bodySilhouette: draft.bodySilhouette.trim().toLowerCase(),
    heightPreset: draft.heightPreset.trim().toLowerCase(),
  };

  const candidateHf =
    humanForgeConfigOverride !== undefined
      ? humanForgeConfigOverride
      : draft.humanForgeConfig;
  const sanitizedHf = sanitizeHumanForgeConfig(candidateHf);
  if (sanitizedHf) {
    cleanPatch.humanForgeConfig = sanitizedHf;
  }

  return existingProfile
    ? updateAvatarProfile(existingProfile, cleanPatch)
    : createAvatarProfile(cleanPatch);
}
