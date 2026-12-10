import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyFaceShapePreset,
  getActiveFaceShapeId,
  resolveHumanForgeConfig,
  sanitizeHumanForgeConfig,
} from '../humanForgeConfigBridge.js';
import {
  createAvatarProfile,
  updateAvatarProfile,
  validateAndNormalizeAvatarProfile,
} from '../avatarProfileModel.js';
import {
  buildAvatarProfileToSave,
  createInitialAvatarDraft,
} from '../avatarCustomizerHelper.js';
import {
  applyResetTransition,
  applyUndoTransition,
  commitDiscreteConfigTransition,
  commitSliderDragEndTransition,
} from '../avatarUndoHistory.js';

test('1. sanitizeHumanForgeConfig preserves valid parameters and strips unsafe URIs/base64', () => {
  const sanitized = sanitizeHumanForgeConfig({
    gender: 'female',
    height: 0.65,
    weight: 0.42,
    hair: 'hair_long01',
    hairColor: '#3E2B23',
    eyeColor: '#4A5D4E',
    clothes: ['female_casualsuit02', 'file:///evil.glb', 'data:image/png;base64,AAA'],
    detail: {
      headOval: 0.65,
      noseWidth: -0.2,
      badNaN: Number.NaN,
    },
    photoUri: 'file:///user/secret.jpg',
    base64Blob: 'data:image/jpeg;base64,/9j/4AAQ',
  });

  assert.equal(sanitized.gender, 'female');
  assert.equal(sanitized.height, 0.65);
  assert.equal(sanitized.weight, 0.42);
  assert.equal(sanitized.hair, 'hair_long01');
  assert.equal(sanitized.hairColor, '#3e2b23');
  assert.equal(sanitized.eyeColor, '#4a5d4e');
  assert.deepEqual(sanitized.clothes, ['female_casualsuit02']);
  assert.deepEqual(sanitized.detail, { headOval: 0.65, noseWidth: -0.2 });
  assert.equal('photoUri' in sanitized, false);
  assert.equal('base64Blob' in sanitized, false);
});

test('2. Legacy avatarProfile without humanForgeConfig stays backward-compatible and resolves defaults', () => {
  const legacy = createAvatarProfile({
    skinTone: 'ivory',
    hairStyle: 'sleek_bob',
    hairColor: 'honey_blonde',
    bodySilhouette: 'athletic',
    heightPreset: 'tall',
  });

  assert.equal('humanForgeConfig' in legacy, false);

  const resolved = resolveHumanForgeConfig(legacy, {
    gender: 'female',
    height: 0.5,
    weight: 0.5,
    muscle: 0.3,
  });

  assert.equal(resolved.gender, 'female');
  assert.equal(resolved.hairColor, '#c7a06e');
  assert.equal(resolved.height, 0.78);
  assert.equal(resolved.muscle, 0.65);
});

test('3. humanForgeConfig persists cleanly through avatarProfileModel and avatarCustomizerHelper', () => {
  const initial = createAvatarProfile({ skinTone: 'warm_beige' });
  const draft = createInitialAvatarDraft(initial);
  const hfCfg = {
    gender: 'female',
    height: 0.62,
    weight: 0.44,
    hairColor: '#684736',
    detail: { headHeart: 0.65 },
  };

  const saved = buildAvatarProfileToSave(draft, initial, hfCfg);
  assert.ok(saved);
  assert.equal(saved.skinTone, 'warm_beige');
  assert.equal(saved.humanForgeConfig.height, 0.62);
  assert.equal(saved.humanForgeConfig.detail.headHeart, 0.65);

  const revalidated = validateAndNormalizeAvatarProfile(saved);
  assert.equal(revalidated.valid, true);
  assert.equal(revalidated.profile.humanForgeConfig.hairColor, '#684736');

  // Updating a legacy field preserves existing humanForgeConfig
  const updated = updateAvatarProfile(revalidated.profile, { heightPreset: 'tall' });
  assert.equal(updated.heightPreset, 'tall');
  assert.equal(updated.humanForgeConfig.height, 0.62);
});

test('4. Face shape presets apply and detect active face shape cleanly', () => {
  const base = { gender: 'female', detail: {} };
  assert.equal(getActiveFaceShapeId(base), 'balanced');

  const oval = applyFaceShapePreset(base, 'headOval');
  assert.equal(getActiveFaceShapeId(oval), 'headOval');
  assert.equal(oval.detail.headOval, 0.65);
  assert.equal(oval.detail.headRound, 0);

  const balanced = applyFaceShapePreset(oval, null);
  assert.equal(getActiveFaceShapeId(balanced), 'balanced');
});

test('5. Undo and Reset history handle discrete edits, slider drags, and no-op drags', () => {
  const initial = { gender: 'female', height: 0.5, weight: 0.5, detail: {} };
  const s0 = { config: initial, undoStack: [] };

  const afterHair = commitDiscreteConfigTransition(s0, {
    ...s0.config,
    hairColor: '#1f1b1a',
  });
  assert.equal(afterHair.changed, true);
  assert.equal(afterHair.state.undoStack.length, 1);

  // Slider drag start -> live mutation -> drag end
  const dragStart = { ...afterHair.state.config };
  const liveState = {
    ...afterHair.state,
    config: { ...afterHair.state.config, weight: 0.72 },
  };
  const afterDrag = commitSliderDragEndTransition(liveState, dragStart);
  assert.equal(afterDrag.changed, true);
  assert.equal(afterDrag.state.undoStack.length, 2);

  // Undo reverts weight while preserving hairColor
  const afterUndo = applyUndoTransition(afterDrag.state);
  assert.equal(afterUndo.changed, true);
  assert.equal(afterUndo.state.config.weight, 0.5);
  assert.equal(afterUndo.state.config.hairColor, '#1f1b1a');

  // Reset restores initial config and is itself undoable
  const afterReset = applyResetTransition(afterUndo.state, initial);
  assert.equal(afterReset.changed, true);
  assert.deepEqual(afterReset.state.config, initial);

  const afterUndoReset = applyUndoTransition(afterReset.state);
  assert.equal(afterUndoReset.state.config.hairColor, '#1f1b1a');
});

test('6. sanitizeHumanForgeConfig preserves real HumanForge v0.9.0 fields (gender 0/1, cupSize, firmness, eyes, skinTint), rejects invalid values, and survives save/reload round-trip', () => {
  const femaleCfg = sanitizeHumanForgeConfig({
    gender: 0,
    cupSize: 0.62,
    firmness: 0.45,
    eyes: 'green',
    skin: 'young_caucasian_female',
    skinTint: '#D8B49A',
    hairColor: '#3E2B23',
  });
  assert.equal(femaleCfg.gender, 0);
  assert.equal(femaleCfg.cupSize, 0.62);
  assert.equal(femaleCfg.firmness, 0.45);
  assert.equal(femaleCfg.eyes, 'green');
  assert.equal(femaleCfg.skin, 'young_caucasian_female');
  assert.equal(femaleCfg.skinTint, '#d8b49a');

  const maleCfg = sanitizeHumanForgeConfig({ gender: 1, cupSize: 0.2, firmness: 0.5 });
  assert.equal(maleCfg.gender, 1);

  // Invalid numeric, unsafe string, and invalid HEX values are dropped
  const withInvalids = sanitizeHumanForgeConfig({
    gender: Number.NaN,
    cupSize: Number.POSITIVE_INFINITY,
    firmness: '0.5',
    eyes: 'https://evil.example/eye.png',
    skinTint: 'not-a-hex',
    hairColor: '#123',
    height: 0.55,
  });
  assert.equal('gender' in withInvalids, false);
  assert.equal('cupSize' in withInvalids, false);
  assert.equal('firmness' in withInvalids, false);
  assert.equal('eyes' in withInvalids, false);
  assert.equal('skinTint' in withInvalids, false);
  assert.equal('hairColor' in withInvalids, false);
  assert.equal(withInvalids.height, 0.55);

  // Legacy fields remain backward-compatible
  const legacyCfg = sanitizeHumanForgeConfig({
    gender: 'female',
    breast: 0.5,
    breastFirmness: 0.4,
    skinColor: '#E5C6AE',
    eyeColor: '#4A5D4E',
  });
  assert.equal(legacyCfg.gender, 'female');
  assert.equal(legacyCfg.breast, 0.5);
  assert.equal(legacyCfg.breastFirmness, 0.4);
  assert.equal(legacyCfg.skinColor, '#e5c6ae');
  assert.equal(legacyCfg.eyeColor, '#4a5d4e');

  // Full save -> JSON serialize -> reload -> revalidate round-trip
  const initial = createAvatarProfile({ skinTone: 'warm_beige' });
  const draft = createInitialAvatarDraft(initial);
  const saved = buildAvatarProfileToSave(draft, initial, femaleCfg);
  const persistedRoundTrip = JSON.parse(JSON.stringify(saved));
  const reloaded = validateAndNormalizeAvatarProfile(persistedRoundTrip);
  assert.equal(reloaded.valid, true);
  assert.equal(reloaded.profile.humanForgeConfig.gender, 0);
  assert.equal(reloaded.profile.humanForgeConfig.cupSize, 0.62);
  assert.equal(reloaded.profile.humanForgeConfig.firmness, 0.45);
  assert.equal(reloaded.profile.humanForgeConfig.eyes, 'green');
  assert.equal(reloaded.profile.humanForgeConfig.skinTint, '#d8b49a');
});
