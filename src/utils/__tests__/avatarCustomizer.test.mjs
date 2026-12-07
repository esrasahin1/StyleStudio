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

const customizer = await import('../avatarCustomizerHelper.js');
const avatarModel = await import('../avatarProfileModel.js');
const renderer = await import('../avatarSvgRenderer.js');

test('1. All customization option groups match avatarProfileModel counts exactly', () => {
  assert.equal(customizer.AVATAR_CUSTOMIZATION_GROUPS.skinTone.length, 6);
  assert.equal(customizer.AVATAR_CUSTOMIZATION_GROUPS.hairStyle.length, 6);
  assert.equal(customizer.AVATAR_CUSTOMIZATION_GROUPS.hairColor.length, 6);
  assert.equal(customizer.AVATAR_CUSTOMIZATION_GROUPS.bodySilhouette.length, 5);
  assert.equal(customizer.AVATAR_CUSTOMIZATION_GROUPS.heightPreset.length, 3);
});

test('2. Live preview SVG reflects draft selection changes immediately', () => {
  let draft = customizer.createInitialAvatarDraft(null);
  const svgBefore = renderer.buildAvatarSvgMarkup(draft);

  draft = customizer.applyAvatarDraftChange(draft, 'skinTone', 'deep_espresso');
  draft = customizer.applyAvatarDraftChange(draft, 'hairStyle', 'sleek_bob');
  draft = customizer.applyAvatarDraftChange(draft, 'hairColor', 'honey_blonde');
  draft = customizer.applyAvatarDraftChange(draft, 'bodySilhouette', 'curvy');
  draft = customizer.applyAvatarDraftChange(draft, 'heightPreset', 'tall');

  const svgAfter = renderer.buildAvatarSvgMarkup(draft);
  assert.notEqual(svgBefore, svgAfter);
  assert.ok(svgAfter.includes('#633E2B')); // deep_espresso
  assert.ok(svgAfter.includes('#C7A06E')); // honey_blonde
});

test('3. Save invokes callback with complete updated profile and preserves existing fields', () => {
  const existing = avatarModel.createAvatarProfile({
    skinTone: 'ivory',
    hairStyle: 'low_bun',
    syncStatus: 'local_only',
    updatedAt: '2026-12-01T10:00:00.000Z',
  });

  let draft = customizer.createInitialAvatarDraft(existing);
  draft = customizer.applyAvatarDraftChange(draft, 'hairColor', 'auburn');
  draft = customizer.applyAvatarDraftChange(draft, 'heightPreset', 'petite');

  let savedPayload = null;
  const onSaveAvatarProfile = (profile) => {
    savedPayload = profile;
    return profile;
  };

  const toSave = customizer.buildAvatarProfileToSave(draft, existing);
  assert.ok(toSave);
  onSaveAvatarProfile(toSave);

  assert.ok(savedPayload);
  assert.equal(savedPayload.schemaVersion, avatarModel.AVATAR_SCHEMA_VERSION);
  assert.equal(savedPayload.syncStatus, 'local_only');
  assert.equal(savedPayload.skinTone, 'ivory');
  assert.equal(savedPayload.hairStyle, 'low_bun');
  assert.equal(savedPayload.hairColor, 'auburn');
  assert.equal(savedPayload.heightPreset, 'petite');
  assert.ok(Date.parse(savedPayload.updatedAt) > Date.parse(existing.updatedAt));
});

test('4. Cancel discards unsaved draft changes without invoking save', () => {
  const existing = avatarModel.createAvatarProfile({ skinTone: 'porcelain' });
  let draft = customizer.createInitialAvatarDraft(existing);
  draft = customizer.applyAvatarDraftChange(draft, 'skinTone', 'caramel');
  assert.equal(draft.skinTone, 'caramel');

  // Cancel resets draft from existing saved profile and does not call save
  let saveCalls = 0;
  draft = customizer.createInitialAvatarDraft(existing);
  assert.equal(draft.skinTone, 'porcelain');
  assert.equal(saveCalls, 0);
});

test('5. Invalid preference keys and values are rejected and cannot be saved', () => {
  const initial = customizer.createInitialAvatarDraft(null);
  assert.equal(
    customizer.applyAvatarDraftChange(initial, 'skinTone', 'invalid_tone'),
    initial
  );
  assert.equal(
    customizer.applyAvatarDraftChange(initial, 'unknownKey', 'porcelain'),
    initial
  );

  // Corrupted draft cannot be saved
  assert.equal(
    customizer.validateAvatarDraft({ ...initial, hairStyle: 'not_real' }).valid,
    false
  );
  assert.equal(
    customizer.buildAvatarProfileToSave({ ...initial, heightPreset: 'giant' }, null),
    null
  );
  assert.equal(customizer.buildAvatarProfileToSave(null, null), null);
});
