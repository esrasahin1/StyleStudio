// Safe, verified WebGL2 prototype compatibility helper for Expo Go + Three.js r163+.
// Ported from HumanForgeSpike (verified on physical iPhone Expo Go).

export function ensureExpoWebGL2Compat(ctx) {
  if (!ctx || typeof ctx !== 'object') {
    return { ok: false, reason: 'Invalid GL context object.' };
  }

  if (ctx.supportsWebGL2 !== true) {
    return {
      ok: false,
      reason: `Device context does not report WebGL 2 support (supportsWebGL2=${String(ctx.supportsWebGL2)}).`,
    };
  }

  const hasWgl1 = typeof WebGLRenderingContext === 'function';
  const hasWgl2 = typeof WebGL2RenderingContext === 'function';

  if (!hasWgl1 || !hasWgl2) {
    return {
      ok: true,
      patched: false,
      reason: 'Global WebGL constructors not present; no patch needed.',
    };
  }

  // Already compliant (e.g. newer Expo Go native binary)
  if (!(ctx instanceof WebGLRenderingContext) && ctx instanceof WebGL2RenderingContext) {
    return {
      ok: true,
      patched: false,
      reason: 'Context already passes WebGL2-only instanceof check.',
    };
  }

  if (!(ctx instanceof WebGL2RenderingContext)) {
    return {
      ok: false,
      reason: 'Context is not an instance of WebGL2RenderingContext.',
    };
  }

  const wgl1Proto = WebGLRenderingContext.prototype;
  const wgl2Proto = WebGL2RenderingContext.prototype;
  const currentParent = Object.getPrototypeOf(wgl2Proto);

  if (currentParent !== wgl1Proto) {
    return {
      ok: false,
      reason: 'Unexpected WebGL2RenderingContext.prototype chain; refusing to mutate.',
    };
  }

  // Step 1: Copy all own properties from WebGLRenderingContext.prototype
  // onto WebGL2RenderingContext.prototype BEFORE detaching.
  const copiedKeys = [];
  const wgl1Keys = Object.getOwnPropertyNames(wgl1Proto);
  for (let i = 0; i < wgl1Keys.length; i += 1) {
    const key = wgl1Keys[i];
    if (key === 'constructor') {
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(wgl2Proto, key)) {
      const desc = Object.getOwnPropertyDescriptor(wgl1Proto, key);
      if (desc) {
        Object.defineProperty(wgl2Proto, key, desc);
        copiedKeys.push(key);
      }
    }
  }

  // Step 2: Detach WebGL2RenderingContext.prototype from WebGLRenderingContext.prototype.
  Object.setPrototypeOf(wgl2Proto, Object.prototype);

  // Step 3: Verify both instanceof checks and essential WebGL1 + WebGL2 APIs.
  const isWgl2 = ctx instanceof WebGL2RenderingContext;
  const isWgl1 = ctx instanceof WebGLRenderingContext;
  const hasWebGL1Methods =
    typeof ctx.createShader === 'function' &&
    typeof ctx.bindTexture === 'function' &&
    typeof ctx.getParameter === 'function' &&
    typeof ctx.texImage2D === 'function';
  const hasWebGL2Methods =
    typeof ctx.createVertexArray === 'function' &&
    typeof ctx.bindVertexArray === 'function';
  const hasConstants = typeof ctx.TEXTURE_2D === 'number';

  if (!isWgl2 || isWgl1 || !hasWebGL1Methods || !hasWebGL2Methods || !hasConstants) {
    Object.setPrototypeOf(wgl2Proto, wgl1Proto);
    return {
      ok: false,
      reason: `Post-check failed (isWgl2=${isWgl2}, isWgl1=${isWgl1}, wgl1=${hasWebGL1Methods}, wgl2=${hasWebGL2Methods}, consts=${hasConstants}). Rolled back.`,
    };
  }

  return {
    ok: true,
    patched: true,
    copiedCount: copiedKeys.length,
    reason: `Detached WebGL2RenderingContext.prototype (${copiedKeys.length} WebGL1 members preserved).`,
  };
}
