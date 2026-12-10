// Offline WebView HTML5 Canvas for Phase 1 garment segmentation (tap-seeded CIELAB),
// manual Brush / Eraser mask refinement with Undo & Reset, and OKLAB luminance-preserving
// recoloring directly from the immutable original working image.

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { WORKING_IMAGE_JPEG_QUALITY } from '../services/imageProcessing/imagePreprocessor';
import { PRECISION_EDITING_CONFIG } from '../services/imageProcessing/maskEditorEngine';
import { SEGMENTATION_CONFIG } from '../services/imageProcessing/segmentation/singleRegionEngine';

const EMBEDDED_SEG_CONFIG = JSON.stringify(SEGMENTATION_CONFIG);
const EMBEDDED_EDIT_CONFIG = JSON.stringify(PRECISION_EDITING_CONFIG);
const EMBEDDED_EXPORT_JPEG_QUALITY = JSON.stringify(WORKING_IMAGE_JPEG_QUALITY);

const CANVAS_HTML = `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; -webkit-user-select: none; user-select: none; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #EFE8DC;
    display: flex;
    align-items: center;
    justify-content: center;
    touch-action: none;
  }
  canvas {
    max-width: 100%;
    max-height: 100%;
    width: auto;
    height: auto;
    display: block;
    touch-action: none;
    transform-origin: center center;
  }
</style>
</head>
<body>
<canvas id="view"></canvas>
<script>
(function() {
  const view = document.getElementById('view');
  const ctx = view.getContext('2d', { willReadFrequently: true });
  // Internal working-resolution offscreen canvas (stays strictly at imgW x imgH)
  const workCanvas = document.createElement('canvas');
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });

  let imgW = 0;
  let imgH = 0;
  let origData = null;     // Immutable Uint8ClampedArray (RGBA, imgW x imgH)
  let recolorBuf = null;   // Reusable Uint8ClampedArray (RGBA, imgW x imgH)
  let workImgData = null;  // Reusable ImageData (imgW x imgH)
  let edgeMap = null;      // Cached 3x3 smoothed Sobel edge map (computed once per image)
  let mask = null;         // Current Uint8ClampedArray (0..255, imgW x imgH)
  let cachedMeanMaskL = null;
  let latestRecolorReqId = 0;
  let undoStack = [];
  const SEG_CFG = ${EMBEDDED_SEG_CONFIG};
  const EDIT_CFG = ${EMBEDDED_EDIT_CONFIG};
  const EXPORT_JPEG_QUALITY = ${EMBEDDED_EXPORT_JPEG_QUALITY};
  let tool = 'tap';        // 'tap' | 'add_tap' | 'brush' | 'erase'
  let maskEditingEnabled = true;
  let brushRadius = 26;
  let tolerance = SEG_CFG.defaultTolerance;
  let showMaskOverlay = true;
  let activeTargetHex = null;
  let isDrawing = false;
  let lastPt = null;
  let seedMarker = null;
  let seedTimer = null;

  // Viewport pinch-to-zoom & two-finger pan state (CSS transform only, original pixels untouched)
  let zoomScale = EDIT_CFG.minZoom;
  let panX = 0;
  let panY = 0;
  let baseDisplayW = 0;
  let baseDisplayH = 0;
  let isPinching = false;
  let pinchLockedUntilRelease = false;
  let activeGestureNotified = false;
  let pendingTapPt = null;
  let pendingTapStart = null;
  let pinchStartDist = 0;
  let pinchStartScale = EDIT_CFG.minZoom;
  let pinchStartPanX = 0;
  let pinchStartPanY = 0;
  let pinchStartMidX = 0;
  let pinchStartMidY = 0;

  function send(payload) {
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify(payload));
    }
  }

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function srgbToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  function linearToSrgb(c) {
    const cl = clamp01(c);
    return cl <= 0.0031308 ? 12.92 * cl : 1.055 * Math.pow(cl, 1 / 2.4) - 0.055;
  }

  function rgbToOklab(r, g, b) {
    const lr = srgbToLinear(clamp01(r));
    const lg = srgbToLinear(clamp01(g));
    const lb = srgbToLinear(clamp01(b));
    const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
    const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
    const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;
    const l_ = Math.cbrt(Math.max(0, l));
    const m_ = Math.cbrt(Math.max(0, m));
    const s_ = Math.cbrt(Math.max(0, s));
    return {
      L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
      a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
      b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
    };
  }

  function oklabToRgb(L, a, b) {
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.291485548 * b;
    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;
    const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
    return [
      Math.round(clamp01(linearToSrgb(lr)) * 255),
      Math.round(clamp01(linearToSrgb(lg)) * 255),
      Math.round(clamp01(linearToSrgb(lb)) * 255),
    ];
  }

  function hexToOklab(hex) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    const r = ((num >> 16) & 255) / 255;
    const g = ((num >> 8) & 255) / 255;
    const b = (num & 255) / 255;
    return rgbToOklab(r, g, b);
  }

  function pivotXyz(t) {
    return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  }

  function rgb255ToLab(r255, g255, b255) {
    const r = srgbToLinear(r255 / 255);
    const g = srgbToLinear(g255 / 255);
    const b = srgbToLinear(b255 / 255);
    const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
    const y = (r * 0.2126 + g * 0.7152 + b * 0.0722);
    const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    const fx = pivotXyz(x);
    const fy = pivotXyz(y);
    const fz = pivotXyz(z);
    return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
  }

  function deltaE(c1, c2) {
    const dL = c1.L - c2.L;
    const da = c1.a - c2.a;
    const db = c1.b - c2.b;
    return Math.sqrt(dL * dL * SEG_CFG.dLWeight + da * da + db * db);
  }

  function deltaEShadowAware(c1, c2, edgeVal) {
    const dL = c1.L - c2.L;
    const da = c1.a - c2.a;
    const db = c1.b - c2.b;
    const chromaDist = Math.hypot(da, db);
    const useShadow =
      chromaDist <= SEG_CFG.shadowChromaLimit &&
      edgeVal < SEG_CFG.shadowEdgeLimit;
    const lWeight = useShadow ? SEG_CFG.shadowDLWeight : SEG_CFG.dLWeight;
    return Math.sqrt(dL * dL * lWeight + da * da + db * db);
  }

  function computeCoverage() {
    if (!mask || mask.length === 0) return 0;
    let count = 0;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] >= 128) count++;
    }
    return count / mask.length;
  }

  function pushUndo() {
    if (!mask) return;
    undoStack.push(new Uint8ClampedArray(mask));
    if (undoStack.length > 12) undoStack.shift();
  }

  function invalidateMaskStatsCache() {
    cachedMeanMaskL = null;
  }

  function computeMeanMaskL() {
    if (cachedMeanMaskL !== null) return cachedMeanMaskL;
    let sumL = 0;
    let wSum = 0;
    const step = mask.length > 250000 ? 4 : 1;
    for (let p = 0; p < mask.length; p += step) {
      const a = mask[p];
      if (a < 32) continue;
      const idx = p * 4;
      const lab = rgbToOklab(origData[idx] / 255, origData[idx + 1] / 255, origData[idx + 2] / 255);
      const w = a / 255;
      sumL += lab.L * w;
      wSum += w;
    }
    cachedMeanMaskL = wSum > 0 ? sumL / wSum : 0.55;
    return cachedMeanMaskL;
  }

  function buildRecoloredBuffer(hex) {
    if (!recolorBuf || recolorBuf.length !== origData.length) {
      recolorBuf = new Uint8ClampedArray(origData.length);
    }
    recolorBuf.set(origData);
    if (!hex || !mask) return recolorBuf;
    const target = hexToOklab(hex);
    const meanL = computeMeanMaskL();
    const total = mask.length;

    for (let p = 0; p < total; p++) {
      const alpha = mask[p];
      if (alpha === 0) continue;
      const idx = p * 4;
      const r0 = origData[idx];
      const g0 = origData[idx + 1];
      const b0 = origData[idx + 2];
      const src = rgbToOklab(r0 / 255, g0 / 255, b0 / 255);
      const midW = Math.sin(Math.PI * clamp01(src.L));
      const outL = clamp01(src.L + (target.L - meanL) * 0.62 * midW);
      const chromaEnv = Math.pow(Math.sin(Math.PI * clamp01(outL)), 0.75);
      const scale = 0.25 + 0.75 * chromaEnv;
      const rgb = oklabToRgb(outL, target.a * scale, target.b * scale);
      if (alpha === 255) {
        recolorBuf[idx] = rgb[0];
        recolorBuf[idx + 1] = rgb[1];
        recolorBuf[idx + 2] = rgb[2];
      } else {
        const t = alpha / 255;
        recolorBuf[idx] = Math.round(r0 * (1 - t) + rgb[0] * t);
        recolorBuf[idx + 1] = Math.round(g0 * (1 - t) + rgb[1] * t);
        recolorBuf[idx + 2] = Math.round(b0 * (1 - t) + rgb[2] * t);
      }
    }
    return recolorBuf;
  }

  function syncDisplayCanvasSize() {
    if (!imgW || !imgH) return false;
    const vw = window.innerWidth || document.documentElement.clientWidth || imgW;
    const vh = window.innerHeight || document.documentElement.clientHeight || imgH;
    const imgRatio = imgW / imgH;
    const viewRatio = vw / vh;
    let cssW;
    let cssH;
    if (viewRatio > imgRatio) {
      cssH = vh;
      cssW = vh * imgRatio;
    } else {
      cssW = vw;
      cssH = vw / imgRatio;
    }
    baseDisplayW = cssW;
    baseDisplayH = cssH;
    view.style.width = cssW.toFixed(2) + 'px';
    view.style.height = cssH.toFixed(2) + 'px';

    const dpr = Math.max(1, Number(window.devicePixelRatio) || 1);
    const scaleBoost = zoomScale > 1.05 ? zoomScale : 1;
    const targetW = Math.min(imgW, Math.max(1, Math.round(cssW * dpr * scaleBoost)));
    const targetH = Math.min(imgH, Math.max(1, Math.round(cssH * dpr * scaleBoost)));
    if (view.width !== targetW || view.height !== targetH) {
      view.width = targetW;
      view.height = targetH;
      return true;
    }
    return false;
  }

  function blitWorkToDisplay() {
    if (!imgW || !imgH || !view.width || !view.height) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, view.width, view.height);
    ctx.drawImage(workCanvas, 0, 0, imgW, imgH, 0, 0, view.width, view.height);
  }

  function renderView(prebuiltRecolorBuf) {
    if (!origData || !imgW || !imgH) return;
    if (!workImgData || workImgData.width !== imgW || workImgData.height !== imgH) {
      workImgData = workCtx.createImageData(imgW, imgH);
    }

    const baseBuf =
      prebuiltRecolorBuf ||
      (activeTargetHex ? buildRecoloredBuffer(activeTargetHex) : origData);
    const out = workImgData.data;
    out.set(baseBuf);

    if (showMaskOverlay && mask) {
      // Subtle Burgundy mask overlay (#792F3D) for clear selection feedback
      for (let p = 0; p < mask.length; p++) {
        const a = mask[p];
        if (a === 0) continue;
        const idx = p * 4;
        const mix = (a / 255) * 0.42;
        out[idx] = Math.round(out[idx] * (1 - mix) + 121 * mix);
        out[idx + 1] = Math.round(out[idx + 1] * (1 - mix) + 47 * mix);
        out[idx + 2] = Math.round(out[idx + 2] * (1 - mix) + 61 * mix);
      }
    }

    workCtx.putImageData(workImgData, 0, 0);

    // Temporary Luxury Editorial seed target indicator (Ivory + Burgundy)
    if (seedMarker && showMaskOverlay) {
      const rOuter = Math.max(8, Math.round(Math.min(imgW, imgH) * 0.022));
      const rInner = Math.max(4, Math.round(rOuter * 0.52));
      workCtx.save();
      workCtx.beginPath();
      workCtx.arc(seedMarker.x, seedMarker.y, rOuter, 0, Math.PI * 2);
      workCtx.strokeStyle = '#F5F0E8';
      workCtx.lineWidth = Math.max(3, Math.round(rOuter * 0.28));
      workCtx.stroke();

      workCtx.beginPath();
      workCtx.arc(seedMarker.x, seedMarker.y, rInner, 0, Math.PI * 2);
      workCtx.strokeStyle = '#792F3D';
      workCtx.lineWidth = Math.max(2, Math.round(rOuter * 0.18));
      workCtx.stroke();

      workCtx.beginPath();
      workCtx.arc(seedMarker.x, seedMarker.y, Math.max(2, Math.round(rOuter * 0.16)), 0, Math.PI * 2);
      workCtx.fillStyle = '#792F3D';
      workCtx.fill();
      workCtx.restore();
    }

    blitWorkToDisplay();
  }

  function detectBorderLeak(m) {
    if (!m || imgW < 3 || imgH < 3) return { isLeak: false, cornersHit: 0, coverage: 0 };
    const inset = Math.min(2, Math.floor(Math.min(imgW, imgH) / 4));
    const corners = [
      [inset, inset],
      [imgW - 1 - inset, inset],
      [inset, imgH - 1 - inset],
      [imgW - 1 - inset, imgH - 1 - inset],
    ];
    let cornersHit = 0;
    for (let i = 0; i < corners.length; i++) {
      if (m[corners[i][1] * imgW + corners[i][0]] >= 128) cornersHit++;
    }
    let selected = 0;
    for (let i = 0; i < m.length; i++) {
      if (m[i] >= 128) selected++;
    }
    const coverage = selected / m.length;
    const isLeak =
      cornersHit >= SEG_CFG.borderLeakMinCorners &&
      coverage > SEG_CFG.borderLeakMinCoverage;
    return { isLeak, cornersHit, coverage };
  }

  function computeEdgeMap(rgba, w, h) {
    const total = w * h;
    const out = new Uint8Array(total);
    if (!rgba || w < 3 || h < 3) return out;

    const luma = new Float32Array(total);
    const cb = new Float32Array(total);
    const cr = new Float32Array(total);
    for (let p = 0; p < total; p++) {
      const idx = p * 4;
      const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2];
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      luma[p] = y;
      cb[p] = b - y;
      cr[p] = r - y;
    }

    const sL = new Float32Array(total);
    const sCb = new Float32Array(total);
    const sCr = new Float32Array(total);
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const p = row + x, pU = p - w, pD = p + w;
        sL[p] = (luma[pU - 1] + 2 * luma[pU] + luma[pU + 1] + 2 * luma[p - 1] + 4 * luma[p] + 2 * luma[p + 1] + luma[pD - 1] + 2 * luma[pD] + luma[pD + 1]) * 0.0625;
        sCb[p] = (cb[pU - 1] + 2 * cb[pU] + cb[pU + 1] + 2 * cb[p - 1] + 4 * cb[p] + 2 * cb[p + 1] + cb[pD - 1] + 2 * cb[pD] + cb[pD + 1]) * 0.0625;
        sCr[p] = (cr[pU - 1] + 2 * cr[pU] + cr[pU + 1] + 2 * cr[p - 1] + 4 * cr[p] + 2 * cr[p + 1] + cr[pD - 1] + 2 * cr[pD] + cr[pD + 1]) * 0.0625;
      }
    }

    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const p = row + x, pU = p - w, pD = p + w;
        const gxL = -sL[pU - 1] + sL[pU + 1] - 2 * sL[p - 1] + 2 * sL[p + 1] - sL[pD - 1] + sL[pD + 1];
        const gyL = -sL[pU - 1] - 2 * sL[pU] - sL[pU + 1] + sL[pD - 1] + 2 * sL[pD] + sL[pD + 1];
        const gxCb = -sCb[pU - 1] + sCb[pU + 1] - 2 * sCb[p - 1] + 2 * sCb[p + 1] - sCb[pD - 1] + sCb[pD + 1];
        const gyCb = -sCb[pU - 1] - 2 * sCb[pU] - sCb[pU + 1] + sCb[pD - 1] + 2 * sCb[pD] + sCb[pD + 1];
        const gxCr = -sCr[pU - 1] + sCr[pU + 1] - 2 * sCr[p - 1] + 2 * sCr[p + 1] - sCr[pD - 1] + sCr[pD + 1];
        const gyCr = -sCr[pU - 1] - 2 * sCr[pU] - sCr[pU + 1] + sCr[pD - 1] + 2 * sCr[pD] + sCr[pD + 1];
        const mag = Math.hypot(gxL, gyL) * 0.25 + Math.hypot(gxCb, gyCb) * 0.22 + Math.hypot(gxCr, gyCr) * 0.22;
        out[p] = mag >= 255 ? 255 : Math.round(mag);
      }
    }
    return out;
  }

  function keepSeedConnectedComponent(bin, sx, sy) {
    const total = imgW * imgH;
    const out = new Uint8Array(total);
    const start = sy * imgW + sx;
    if (!bin[start]) return out;
    const q = new Int32Array(total);
    let head = 0, tail = 0;
    out[start] = 1;
    q[tail++] = start;
    while (head < tail) {
      const pos = q[head++];
      const x = pos % imgW;
      const y = (pos - x) / imgW;
      if (x > 0 && bin[pos - 1] && !out[pos - 1]) { out[pos - 1] = 1; q[tail++] = pos - 1; }
      if (x < imgW - 1 && bin[pos + 1] && !out[pos + 1]) { out[pos + 1] = 1; q[tail++] = pos + 1; }
      if (y > 0 && bin[pos - imgW] && !out[pos - imgW]) { out[pos - imgW] = 1; q[tail++] = pos - imgW; }
      if (y < imgH - 1 && bin[pos + imgW] && !out[pos + imgW]) { out[pos + imgW] = 1; q[tail++] = pos + imgW; }
    }
    return out;
  }

  function erodeOnce(bin) {
    const out = new Uint8Array(imgW * imgH);
    for (let y = 1; y < imgH - 1; y++) {
      const row = y * imgW;
      for (let x = 1; x < imgW - 1; x++) {
        const p = row + x;
        if (bin[p] && bin[p - 1] && bin[p + 1] && bin[p - imgW] && bin[p + imgW]) out[p] = 1;
      }
    }
    return out;
  }

  function dilateConstrainedOnce(bin, allowed) {
    const out = new Uint8Array(bin);
    for (let y = 1; y < imgH - 1; y++) {
      const row = y * imgW;
      for (let x = 1; x < imgW - 1; x++) {
        const p = row + x;
        if (out[p] || !allowed[p]) continue;
        if (bin[p - 1] || bin[p + 1] || bin[p - imgW] || bin[p + imgW]) out[p] = 1;
      }
    }
    return out;
  }

  function pruneBridgesAndFilterComponent(rawBin, sx, sy, overrideMaxPasses) {
    const start = sy * imgW + sx;
    const baseComp = keepSeedConnectedComponent(rawBin, sx, sy);
    const maxPasses =
      typeof overrideMaxPasses === 'number'
        ? overrideMaxPasses
        : Math.min(imgW, imgH) >= 240
          ? 2
          : 1;
    let eroded = baseComp;
    let applied = 0;
    for (let pass = 0; pass < maxPasses; pass++) {
      const next = erodeOnce(eroded);
      if (!next[start]) break;
      eroded = next;
      applied++;
    }
    if (applied === 0) return baseComp;
    let kept = keepSeedConnectedComponent(eroded, sx, sy);
    for (let pass = 0; pass < applied; pass++) {
      kept = dilateConstrainedOnce(kept, baseComp);
    }
    if (!kept[start]) return baseComp;
    let keptCount = 0;
    for (let i = 0; i < kept.length; i++) {
      if (kept[i]) keptCount++;
    }
    return keptCount < 9 ? baseComp : kept;
  }

  function fillClosedInternalHoles(bin) {
    const total = imgW * imgH;
    const out = new Uint8Array(bin);
    if (imgW < 3 || imgH < 3) return out;

    const exterior = new Uint8Array(total);
    const q = new Int32Array(total);
    let head = 0, tail = 0;
    const enqueueBg = function(p) {
      if (!out[p] && !exterior[p]) {
        exterior[p] = 1;
        q[tail++] = p;
      }
    };
    for (let x = 0; x < imgW; x++) {
      enqueueBg(x);
      enqueueBg((imgH - 1) * imgW + x);
    }
    for (let y = 1; y < imgH - 1; y++) {
      enqueueBg(y * imgW);
      enqueueBg(y * imgW + (imgW - 1));
    }
    while (head < tail) {
      const pos = q[head++];
      const x = pos % imgW;
      const y = (pos - x) / imgW;
      if (x > 0) enqueueBg(pos - 1);
      if (x < imgW - 1) enqueueBg(pos + 1);
      if (y > 0) enqueueBg(pos - imgW);
      if (y < imgH - 1) enqueueBg(pos + imgW);
    }

    const maxHole = Math.max(
      SEG_CFG.minInternalHolePixels,
      Math.round(total * SEG_CFG.maxInternalHoleRatio)
    );
    const visitedHole = new Uint8Array(total);
    const comp = new Int32Array(total);
    for (let p = 0; p < total; p++) {
      if (out[p] || exterior[p] || visitedHole[p]) continue;
      let ch = 0, ct = 0;
      visitedHole[p] = 1;
      comp[ct++] = p;
      while (ch < ct) {
        const curr = comp[ch++];
        const x = curr % imgW;
        const y = (curr - x) / imgW;
        const nbs = [
          x > 0 ? curr - 1 : -1,
          x < imgW - 1 ? curr + 1 : -1,
          y > 0 ? curr - imgW : -1,
          y < imgH - 1 ? curr + imgW : -1,
        ];
        for (let i = 0; i < 4; i++) {
          const np = nbs[i];
          if (np < 0 || out[np] || exterior[np] || visitedHole[np]) continue;
          visitedHole[np] = 1;
          comp[ct++] = np;
        }
      }
      if (ct <= maxHole) {
        for (let i = 0; i < ct; i++) out[comp[i]] = 1;
      }
    }
    return out;
  }

  function computeAdaptiveSeed(sx, sy) {
    const r = SEG_CFG.seedPatchRadius;
    const samples = [];
    let sumL = 0, sumA = 0, sumB = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = sx + dx, ny = sy + dy;
        if (nx < 0 || nx >= imgW || ny < 0 || ny >= imgH) continue;
        const idx = (ny * imgW + nx) * 4;
        const lab = rgb255ToLab(origData[idx], origData[idx + 1], origData[idx + 2]);
        samples.push(lab);
        sumL += lab.L; sumA += lab.a; sumB += lab.b;
      }
    }
    const cnt = Math.max(1, samples.length);
    const seedLab = { L: sumL / cnt, a: sumA / cnt, b: sumB / cnt };
    let sumDev = 0;
    for (let i = 0; i < samples.length; i++) {
      sumDev += deltaE(seedLab, samples[i]);
    }
    const localMad = sumDev / cnt;
    const adaptiveBonus =
      localMad > SEG_CFG.textureNoiseFloor
        ? Math.min(
            SEG_CFG.maxAdaptiveTolBonus,
            (localMad - SEG_CFG.textureNoiseFloor) * SEG_CFG.textureBonusScale
          )
        : 0;
    return { seedLab, adaptiveBonus };
  }

  function runSinglePassRegionGrow(sx, sy, tol, maxPrunePasses) {
    const total = imgW * imgH;
    const rawBin = new Uint8Array(total);
    const seedInfo = computeAdaptiveSeed(sx, sy);
    const seedLab = seedInfo.seedLab;
    const effectiveTol = tol + seedInfo.adaptiveBonus;

    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0, tail = 0;
    const start = sy * imgW + sx;
    visited[start] = 1;
    rawBin[start] = 1;
    queue[tail++] = start;
    const stepTol = Math.max(
      SEG_CFG.stepTolMin,
      Math.min(SEG_CFG.stepTolMax, effectiveTol * SEG_CFG.stepTolRatio)
    );
    const edgeFloor = SEG_CFG.edgeSoftFloor;
    const edgeWeight = SEG_CFG.edgePenaltyWeight;
    const edgeHardStop = SEG_CFG.edgeHardStop;

    while (head < tail) {
      const pos = queue[head++];
      const x = pos % imgW;
      const y = (pos - x) / imgW;
      const cIdx = pos * 4;
      const cLab = rgb255ToLab(origData[cIdx], origData[cIdx + 1], origData[cIdx + 2]);
      const nbs = [
        x > 0 ? pos - 1 : -1,
        x < imgW - 1 ? pos + 1 : -1,
        y > 0 ? pos - imgW : -1,
        y < imgH - 1 ? pos + imgW : -1,
      ];
      for (let i = 0; i < 4; i++) {
        const np = nbs[i];
        if (np < 0 || visited[np]) continue;
        const nIdx = np * 4;
        const nLab = rgb255ToLab(origData[nIdx], origData[nIdx + 1], origData[nIdx + 2]);
        const nEdge = edgeMap ? edgeMap[np] : 0;
        const stepDistRaw = deltaE(cLab, nLab);
        if (stepDistRaw >= 4 && nEdge >= edgeHardStop) {
          visited[np] = 1;
          continue;
        }
        const seedDist = deltaEShadowAware(seedLab, nLab, nEdge);
        const stepDist = stepDistRaw;
        const edgePenalty =
          stepDistRaw >= 2.5 && nEdge > edgeFloor
            ? (nEdge - edgeFloor) * edgeWeight
            : 0;
        if (seedDist <= effectiveTol && stepDist + edgePenalty <= stepTol) {
          visited[np] = 1;
          rawBin[np] = 1;
          queue[tail++] = np;
        } else if (seedDist > effectiveTol) {
          visited[np] = 1;
        }
      }
    }

    const filteredBin = pruneBridgesAndFilterComponent(rawBin, sx, sy, maxPrunePasses);
    const filledBin = fillClosedInternalHoles(filteredBin);
    const nextMask = new Uint8ClampedArray(total);
    for (let i = 0; i < total; i++) {
      if (filledBin[i]) nextMask[i] = 255;
    }

    // 1px soft feathering
    const feathered = new Uint8ClampedArray(nextMask);
    for (let y = 1; y < imgH - 1; y++) {
      for (let x = 1; x < imgW - 1; x++) {
        const p = y * imgW + x;
        const sum = nextMask[p] * 4 + nextMask[p - 1] + nextMask[p + 1] + nextMask[p - imgW] + nextMask[p + imgW];
        const avg = Math.round(sum / 8);
        if (nextMask[p] === 255 && avg < 255) feathered[p] = avg;
        else if (nextMask[p] === 0 && avg >= 96) feathered[p] = Math.min(180, avg);
      }
    }
    return feathered;
  }

  function computeMaskMeanLab(m) {
    if (!origData || !m || m.length === 0) return null;
    let sumL = 0, sumA = 0, sumB = 0, cnt = 0;
    const step = m.length > 200000 ? 4 : 1;
    for (let p = 0; p < m.length; p += step) {
      if (m[p] < 128) continue;
      const idx = p * 4;
      const lab = rgb255ToLab(origData[idx], origData[idx + 1], origData[idx + 2]);
      sumL += lab.L; sumA += lab.a; sumB += lab.b; cnt++;
    }
    return cnt > 0 ? { L: sumL / cnt, a: sumA / cnt, b: sumB / cnt } : null;
  }

  function computePerimeterTouchRatio(m) {
    if (!m || imgW < 3 || imgH < 3) return 0;
    const totalPerim = 2 * imgW + 2 * (imgH - 2);
    let touched = 0;
    for (let x = 0; x < imgW; x++) {
      if (m[x] >= 128) touched++;
      if (m[(imgH - 1) * imgW + x] >= 128) touched++;
    }
    for (let y = 1; y < imgH - 1; y++) {
      if (m[y * imgW] >= 128) touched++;
      if (m[y * imgW + (imgW - 1)] >= 128) touched++;
    }
    return totalPerim > 0 ? touched / totalPerim : 0;
  }

  function segmentFromTap(sx, sy, isAdditive) {
    if (!origData || !imgW || !imgH) return;

    if (seedTimer) clearTimeout(seedTimer);
    seedMarker = { x: sx, y: sy };
    seedTimer = setTimeout(function() {
      seedMarker = null;
      renderView();
    }, 900);

    const hasExisting = Boolean(mask && mask.some(function(v) { return v >= 128; }));
    const prunePasses = isAdditive && hasExisting ? 1 : null;

    let usedTol = tolerance;
    let candidate = runSinglePassRegionGrow(sx, sy, usedTol, prunePasses);
    let leakInfo = detectBorderLeak(candidate);
    let autoTightened = false;

    if (leakInfo.isLeak) {
      for (let i = 0; i < SEG_CFG.autoTightenFactors.length; i++) {
        const factor = SEG_CFG.autoTightenFactors[i];
        const tighterTol = Math.max(6, Math.round(tolerance * factor * 10) / 10);
        const retryMask = runSinglePassRegionGrow(sx, sy, tighterTol, prunePasses);
        const retryLeak = detectBorderLeak(retryMask);
        candidate = retryMask;
        leakInfo = retryLeak;
        usedTol = tighterTol;
        autoTightened = true;
        if (!retryLeak.isLeak) break;
      }
    }

    if (!isAdditive || !hasExisting) {
      pushUndo();
      mask = candidate;
      invalidateMaskStatsCache();
      renderView();
      send({
        type: 'MASK_UPDATED',
        coverage: leakInfo.coverage,
        canUndo: undoStack.length > 0,
        borderLeakDetected: leakInfo.isLeak,
        autoTightened: autoTightened,
        usedTolerance: usedTol,
        addedRegion: false,
        addRejected: false,
        rejectReason: null,
        colorDifferenceWarning: false,
        colorDeltaE: 0,
      });
      return;
    }

    // Additive mode (Add Area +): run safety checks before touching mask or undoStack
    const existingCoverage = computeCoverage();
    if (leakInfo.isLeak) {
      renderView();
      send({
        type: 'MASK_UPDATED',
        coverage: existingCoverage,
        canUndo: undoStack.length > 0,
        borderLeakDetected: true,
        autoTightened: autoTightened,
        usedTolerance: usedTol,
        addedRegion: false,
        addRejected: true,
        rejectReason: 'candidate_border_leak',
        colorDifferenceWarning: false,
        colorDeltaE: 0,
      });
      return;
    }

    const perimRatio = computePerimeterTouchRatio(candidate);
    if (
      perimRatio > SEG_CFG.addMaxBorderEdgeRatio &&
      leakInfo.coverage > SEG_CFG.addMaxBorderCoverage
    ) {
      renderView();
      send({
        type: 'MASK_UPDATED',
        coverage: existingCoverage,
        canUndo: undoStack.length > 0,
        borderLeakDetected: true,
        autoTightened: autoTightened,
        usedTolerance: usedTol,
        addedRegion: false,
        addRejected: true,
        rejectReason: 'background_band_detected',
        colorDifferenceWarning: false,
        colorDeltaE: 0,
      });
      return;
    }

    const merged = new Uint8ClampedArray(mask.length);
    let addedNewPixels = 0;
    for (let i = 0; i < mask.length; i++) {
      const prevVal = mask[i];
      const candVal = candidate[i];
      if (candVal >= 128 && prevVal < 128) addedNewPixels++;
      merged[i] = candVal > prevVal ? candVal : prevVal;
    }

    if (addedNewPixels < 4) {
      renderView();
      send({
        type: 'MASK_UPDATED',
        coverage: existingCoverage,
        canUndo: undoStack.length > 0,
        borderLeakDetected: false,
        autoTightened: autoTightened,
        usedTolerance: usedTol,
        addedRegion: false,
        addRejected: true,
        rejectReason: 'already_selected',
        colorDifferenceWarning: false,
        colorDeltaE: 0,
      });
      return;
    }

    const mergedLeak = detectBorderLeak(merged);
    if (mergedLeak.isLeak) {
      renderView();
      send({
        type: 'MASK_UPDATED',
        coverage: existingCoverage,
        canUndo: undoStack.length > 0,
        borderLeakDetected: true,
        autoTightened: autoTightened,
        usedTolerance: usedTol,
        addedRegion: false,
        addRejected: true,
        rejectReason: 'merged_border_leak',
        colorDifferenceWarning: false,
        colorDeltaE: 0,
      });
      return;
    }

    const existingLab = computeMaskMeanLab(mask);
    const candidateLab = computeMaskMeanLab(candidate);
    const colorDeltaE =
      existingLab && candidateLab
        ? Math.round(deltaE(existingLab, candidateLab) * 10) / 10
        : 0;
    const colorDifferenceWarning = colorDeltaE > SEG_CFG.colorDiffWarningThreshold;

    // Commit merge with its own Undo step
    pushUndo();
    mask = merged;
    invalidateMaskStatsCache();
    renderView();
    send({
      type: 'MASK_UPDATED',
      coverage: mergedLeak.coverage,
      canUndo: undoStack.length > 0,
      borderLeakDetected: false,
      autoTightened: autoTightened,
      usedTolerance: usedTol,
      addedRegion: true,
      addRejected: false,
      rejectReason: null,
      colorDifferenceWarning: colorDifferenceWarning,
      colorDeltaE: colorDeltaE,
    });
  }

  function clampPan() {
    if (zoomScale <= EDIT_CFG.minZoom) {
      zoomScale = EDIT_CFG.minZoom;
      panX = 0;
      panY = 0;
      return;
    }
    const bw = view.offsetWidth || baseDisplayW;
    const bh = view.offsetHeight || baseDisplayH;
    const vw = window.innerWidth || document.documentElement.clientWidth || bw;
    const vh = window.innerHeight || document.documentElement.clientHeight || bh;
    const maxPanX = Math.max(0, (bw * zoomScale - vw) / 2);
    const maxPanY = Math.max(0, (bh * zoomScale - vh) / 2);
    panX = Math.max(-maxPanX, Math.min(maxPanX, panX));
    panY = Math.max(-maxPanY, Math.min(maxPanY, panY));
  }

  function applyTransform() {
    clampPan();
    if (zoomScale <= EDIT_CFG.minZoom && panX === 0 && panY === 0) {
      view.style.transform = 'none';
      view.style.willChange = 'auto';
    } else {
      view.style.willChange = 'transform';
      view.style.transform =
        'translate3d(' +
        panX.toFixed(2) +
        'px, ' +
        panY.toFixed(2) +
        'px, 0) scale(' +
        zoomScale.toFixed(4) +
        ')';
    }
  }

  function resetZoomPan() {
    zoomScale = EDIT_CFG.minZoom;
    panX = 0;
    panY = 0;
    isPinching = false;
    pinchLockedUntilRelease = false;
    pendingTapPt = null;
    pendingTapStart = null;
    applyTransform();
  }

  function notifyGestureStart() {
    if (!activeGestureNotified) {
      activeGestureNotified = true;
      send({ type: 'GESTURE_START' });
    }
  }

  function notifyGestureEnd() {
    if (activeGestureNotified) {
      activeGestureNotified = false;
      send({ type: 'GESTURE_END' });
    }
  }

  function cancelInProgressStroke() {
    if (isDrawing) {
      isDrawing = false;
      lastPt = null;
      if (undoStack.length > 0) {
        mask = undoStack.pop();
        invalidateMaskStatsCache();
      }
      renderView();
    }
  }

  function getEffectiveBrushRadius() {
    const base =
      (brushRadius / EDIT_CFG.brushReferenceDimension) * Math.max(imgW, imgH);
    return Math.max(
      EDIT_CFG.minBrushRadiusPx,
      Math.round(base / Math.max(EDIT_CFG.minZoom, zoomScale))
    );
  }

  function applyBrushAt(cx, cy, mode, fixedRadius) {
    const r =
      typeof fixedRadius === 'number' ? fixedRadius : getEffectiveBrushRadius();
    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(imgW - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(imgH - 1, Math.ceil(cy + r));
    const innerR = r * 0.72;
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const d = Math.hypot(px - cx, py - cy);
        if (d > r) continue;
        const f = d <= innerR ? 1 : Math.max(0, 1 - (d - innerR) / (r - innerR));
        const p = py * imgW + px;
        if (mode === 'erase') {
          const val = Math.round(mask[p] * (1 - f));
          mask[p] = val < 12 ? 0 : val;
        } else {
          mask[p] = Math.max(mask[p], Math.round(255 * f));
        }
      }
    }
    invalidateMaskStatsCache();
  }

  function paintLine(p1, p2, mode) {
    const r = getEffectiveBrushRadius();
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const step = Math.max(
      EDIT_CFG.minInterpolationStepPx,
      r * EDIT_CFG.interpolationStepRatio
    );
    const steps = Math.max(1, Math.ceil(dist / step));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      applyBrushAt(p1.x + (p2.x - p1.x) * t, p1.y + (p2.y - p1.y) * t, mode, r);
    }
  }

  function getCanvasPoint(clientX, clientY) {
    const rect = view.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;
    if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return null;
    const x = Math.floor(relX * imgW);
    const y = Math.floor(relY * imgH);
    return {
      x: Math.max(0, Math.min(imgW - 1, x)),
      y: Math.max(0, Math.min(imgH - 1, y)),
    };
  }

  function getTouchDistance(t1, t2) {
    return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
  }

  function getTouchMidpoint(t1, t2) {
    return {
      x: (t1.clientX + t2.clientX) * 0.5,
      y: (t1.clientY + t2.clientY) * 0.5,
    };
  }

  function startPinchGesture(t1, t2) {
    cancelInProgressStroke();
    pendingTapPt = null;
    pendingTapStart = null;
    isPinching = true;
    pinchLockedUntilRelease = true;
    pinchStartDist = Math.max(1, getTouchDistance(t1, t2));
    pinchStartScale = zoomScale;
    pinchStartPanX = panX;
    pinchStartPanY = panY;
    const mid = getTouchMidpoint(t1, t2);
    pinchStartMidX = mid.x;
    pinchStartMidY = mid.y;
  }

  function updatePinchGesture(t1, t2) {
    if (!isPinching) return;
    const dist = Math.max(1, getTouchDistance(t1, t2));
    const rawScale = pinchStartScale * (dist / pinchStartDist);
    const nextScale = Math.max(
      EDIT_CFG.minZoom,
      Math.min(EDIT_CFG.maxZoom, rawScale)
    );
    const mid = getTouchMidpoint(t1, t2);
    if (nextScale <= EDIT_CFG.minZoom) {
      zoomScale = EDIT_CFG.minZoom;
      panX = 0;
      panY = 0;
    } else {
      const vw = window.innerWidth || document.documentElement.clientWidth || 0;
      const vh = window.innerHeight || document.documentElement.clientHeight || 0;
      const cx = vw * 0.5;
      const cy = vh * 0.5;
      const ratio = nextScale / Math.max(EDIT_CFG.minZoom, pinchStartScale);
      zoomScale = nextScale;
      panX = mid.x - cx - ratio * (pinchStartMidX - cx - pinchStartPanX);
      panY = mid.y - cy - ratio * (pinchStartMidY - cy - pinchStartPanY);
    }
    applyTransform();
  }

  function setMaskEditingEnabled(enabled) {
    const nextEnabled = Boolean(enabled);
    if (!nextEnabled) {
      cancelInProgressStroke();
      pendingTapPt = null;
      pendingTapStart = null;
    }
    maskEditingEnabled = nextEnabled;
  }

  function onSinglePointerDown(clientX, clientY, deferTap) {
    if (!origData || !maskEditingEnabled) return;
    const pt = getCanvasPoint(clientX, clientY);
    if (!pt) return;
    notifyGestureStart();
    if (tool === 'tap' || tool === 'add_tap') {
      if (deferTap) {
        pendingTapPt = pt;
        pendingTapStart = { x: clientX, y: clientY };
      } else {
        segmentFromTap(pt.x, pt.y, tool === 'add_tap');
      }
      return;
    }
    isDrawing = true;
    lastPt = pt;
    pushUndo();
    applyBrushAt(pt.x, pt.y, tool);
    renderView();
  }

  function onSinglePointerMove(clientX, clientY) {
    if (!origData || !maskEditingEnabled) return;
    if (pendingTapPt && pendingTapStart) {
      if (Math.hypot(clientX - pendingTapStart.x, clientY - pendingTapStart.y) > 12) {
        pendingTapPt = null;
        pendingTapStart = null;
      }
      return;
    }
    if (!isDrawing) return;
    const pt = getCanvasPoint(clientX, clientY);
    if (!pt) {
      lastPt = null;
      return;
    }
    paintLine(lastPt || pt, pt, tool);
    lastPt = pt;
    renderView();
  }

  function onSinglePointerUp() {
    if (!maskEditingEnabled) {
      cancelInProgressStroke();
      pendingTapPt = null;
      pendingTapStart = null;
      notifyGestureEnd();
      return;
    }
    if (pendingTapPt && !pinchLockedUntilRelease) {
      const tapTarget = pendingTapPt;
      pendingTapPt = null;
      pendingTapStart = null;
      segmentFromTap(tapTarget.x, tapTarget.y, tool === 'add_tap');
    } else {
      pendingTapPt = null;
      pendingTapStart = null;
    }
    if (isDrawing) {
      isDrawing = false;
      lastPt = null;
      send({ type: 'MASK_UPDATED', coverage: computeCoverage(), canUndo: undoStack.length > 0 });
    }
    notifyGestureEnd();
  }

  document.addEventListener('gesturestart', (e) => { e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturechange', (e) => { e.preventDefault(); }, { passive: false });
  document.addEventListener('gestureend', (e) => { e.preventDefault(); }, { passive: false });

  document.body.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (!origData) return;
    if (e.touches.length >= 2) {
      notifyGestureStart();
      startPinchGesture(e.touches[0], e.touches[1]);
      return;
    }
    if (!maskEditingEnabled || pinchLockedUntilRelease) return;
    if (e.touches[0]) {
      onSinglePointerDown(e.touches[0].clientX, e.touches[0].clientY, true);
    }
  }, { passive: false });

  document.body.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!origData) return;
    if (e.touches.length >= 2) {
      notifyGestureStart();
      if (!isPinching) {
        startPinchGesture(e.touches[0], e.touches[1]);
      } else {
        updatePinchGesture(e.touches[0], e.touches[1]);
      }
      return;
    }
    if (!maskEditingEnabled || pinchLockedUntilRelease || isPinching) return;
    if (e.touches[0]) {
      onSinglePointerMove(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: false });

  document.body.addEventListener('touchend', (e) => {
    e.preventDefault();
    if (e.touches.length >= 2) {
      startPinchGesture(e.touches[0], e.touches[1]);
      return;
    }
    if (e.touches.length === 1) {
      if (isPinching) {
        isPinching = false;
      }
      return;
    }
    isPinching = false;
    const wasPinchLocked = pinchLockedUntilRelease;
    pinchLockedUntilRelease = false;
    if (wasPinchLocked) {
      pendingTapPt = null;
      pendingTapStart = null;
      if (syncDisplayCanvasSize()) {
        blitWorkToDisplay();
      }
      notifyGestureEnd();
      return;
    }
    onSinglePointerUp();
  }, { passive: false });

  window.addEventListener('resize', () => {
    if (!origData) return;
    const resized = syncDisplayCanvasSize();
    applyTransform();
    if (resized) {
      blitWorkToDisplay();
    }
  });

  document.body.addEventListener('touchcancel', () => {
    cancelInProgressStroke();
    pendingTapPt = null;
    pendingTapStart = null;
    isPinching = false;
    pinchLockedUntilRelease = false;
    notifyGestureEnd();
  });

  view.addEventListener('mousedown', (e) => onSinglePointerDown(e.clientX, e.clientY, false));
  window.addEventListener('mousemove', (e) => onSinglePointerMove(e.clientX, e.clientY));
  window.addEventListener('mouseup', () => onSinglePointerUp());

  function exportResultAndMask(requestId) {
    if (!origData || !imgW || !imgH) {
      send({ type: 'EXPORT_ERROR', requestId, error: 'No image loaded' });
      return;
    }
    // Render clean recolored image (without burgundy overlay) directly on reusable workCanvas
    if (!workImgData || workImgData.width !== imgW || workImgData.height !== imgH) {
      workImgData = workCtx.createImageData(imgW, imgH);
    }
    const recBuf = activeTargetHex ? buildRecoloredBuffer(activeTargetHex) : origData;
    workImgData.data.set(recBuf);
    workCtx.putImageData(workImgData, 0, 0);
    const resultDataUri = workCanvas.toDataURL('image/jpeg', EXPORT_JPEG_QUALITY);
    if (showMaskOverlay) {
      renderView(recBuf);
    }

    // Export grayscale alpha mask PNG
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = imgW;
    maskCanvas.height = imgH;
    const mCtx = maskCanvas.getContext('2d');
    const mBuf = new Uint8ClampedArray(imgW * imgH * 4);
    for (let p = 0; p < mask.length; p++) {
      const v = mask[p];
      const idx = p * 4;
      mBuf[idx] = v;
      mBuf[idx + 1] = v;
      mBuf[idx + 2] = v;
      mBuf[idx + 3] = 255;
    }
    mCtx.putImageData(new ImageData(mBuf, imgW, imgH), 0, 0);
    const maskDataUri = maskCanvas.toDataURL('image/png');

    send({ type: 'EXPORT_DONE', requestId, resultDataUri, maskDataUri });
  }

  window.__HANDLE_CMD__ = function(cmd) {
    if (!cmd || !cmd.type) return;
    if (cmd.type === 'LOAD_IMAGE') {
      const img = new Image();
      img.onload = function() {
        imgW = img.naturalWidth || img.width;
        imgH = img.naturalHeight || img.height;
        workCanvas.width = imgW;
        workCanvas.height = imgH;
        workCtx.drawImage(img, 0, 0, imgW, imgH);
        origData = new Uint8ClampedArray(workCtx.getImageData(0, 0, imgW, imgH).data);
        recolorBuf = new Uint8ClampedArray(origData.length);
        workImgData = workCtx.createImageData(imgW, imgH);
        edgeMap = computeEdgeMap(origData, imgW, imgH);
        mask = new Uint8ClampedArray(imgW * imgH);
        invalidateMaskStatsCache();
        latestRecolorReqId = 0;
        undoStack = [];
        activeTargetHex = cmd.initialTargetHex || null;
        showMaskOverlay = cmd.showMaskOverlay !== false;
        if (typeof cmd.editingEnabled === 'boolean') {
          setMaskEditingEnabled(cmd.editingEnabled);
        }
        if (typeof cmd.tolerance === 'number') tolerance = cmd.tolerance;
        if (typeof cmd.brushSize === 'number') brushRadius = cmd.brushSize;
        seedMarker = null;
        resetZoomPan();
        syncDisplayCanvasSize();

        if (cmd.maskDataUri) {
          const mImg = new Image();
          mImg.onload = function() {
            const mc = document.createElement('canvas');
            mc.width = imgW;
            mc.height = imgH;
            const mCtx = mc.getContext('2d');
            mCtx.drawImage(mImg, 0, 0, imgW, imgH);
            const md = mCtx.getImageData(0, 0, imgW, imgH).data;
            for (let p = 0; p < mask.length; p++) {
              mask[p] = md[p * 4];
            }
            invalidateMaskStatsCache();
            renderView();
            send({ type: 'IMAGE_LOADED', width: imgW, height: imgH, coverage: computeCoverage(), canUndo: false });
          };
          mImg.onerror = function() {
            renderView();
            send({ type: 'IMAGE_LOADED', width: imgW, height: imgH, coverage: 0, canUndo: false });
          };
          mImg.src = cmd.maskDataUri;
        } else {
          renderView();
          send({ type: 'IMAGE_LOADED', width: imgW, height: imgH, coverage: 0, canUndo: false });
        }
      };
      img.onerror = function() {
        send({ type: 'IMAGE_ERROR', error: 'Failed to decode image in canvas.' });
      };
      img.src = cmd.imageDataUri;
      return;
    }

    if (cmd.type === 'SET_TOOL') { tool = cmd.tool || 'tap'; return; }
    if (cmd.type === 'SET_EDITING_ENABLED') {
      setMaskEditingEnabled(cmd.enabled);
      return;
    }
    if (cmd.type === 'SET_BRUSH_SIZE') { brushRadius = Number(cmd.size) || 24; return; }
    if (cmd.type === 'SET_TOLERANCE') { tolerance = Number(cmd.tolerance) || 24; return; }
    if (cmd.type === 'SET_OVERLAY') { showMaskOverlay = Boolean(cmd.visible); renderView(); return; }
    if (cmd.type === 'RECOLOR') {
      if (typeof cmd.editingEnabled === 'boolean') {
        setMaskEditingEnabled(cmd.editingEnabled);
      }
      const reqId = typeof cmd.requestId === 'number' ? cmd.requestId : 0;
      if (reqId > 0 && reqId < latestRecolorReqId) {
        return;
      }
      if (reqId > 0) latestRecolorReqId = reqId;
      activeTargetHex = cmd.hex || null;
      showMaskOverlay = Boolean(cmd.showOverlay);
      const recBuf = activeTargetHex ? buildRecoloredBuffer(activeTargetHex) : origData;
      renderView(recBuf);
      if (cmd.emitPreview) {
        // Reuse the already-rendered workCanvas (no 2nd buildRecoloredBuffer, no canvas allocation)
        if (showMaskOverlay && workImgData) {
          workImgData.data.set(recBuf);
          workCtx.putImageData(workImgData, 0, 0);
        }
        send({
          type: 'PREVIEW_UPDATED',
          requestId: reqId,
          hex: activeTargetHex,
          resultDataUri: workCanvas.toDataURL('image/jpeg', EXPORT_JPEG_QUALITY),
        });
        if (showMaskOverlay) {
          renderView(recBuf);
        }
      }
      return;
    }
    if (cmd.type === 'UNDO') {
      if (undoStack.length > 0) {
        mask = undoStack.pop();
        invalidateMaskStatsCache();
        renderView();
        send({ type: 'MASK_UPDATED', coverage: computeCoverage(), canUndo: undoStack.length > 0 });
      }
      return;
    }
    if (cmd.type === 'RESET_MASK') {
      if (mask) {
        pushUndo();
        mask = new Uint8ClampedArray(imgW * imgH);
        invalidateMaskStatsCache();
        activeTargetHex = null;
        showMaskOverlay = true;
        renderView();
        send({ type: 'MASK_UPDATED', coverage: 0, canUndo: undoStack.length > 0 });
      }
      return;
    }
    if (cmd.type === 'EXPORT') {
      exportResultAndMask(cmd.requestId);
    }
  };

  send({ type: 'READY' });
})();
</script>
</body>
</html>`;

const InteractiveMaskCanvas = forwardRef(function InteractiveMaskCanvas(
  {
    aspectRatio = 3 / 4,
    editingEnabled = true,
    onReady,
    onImageLoaded,
    onMaskUpdated,
    onPreviewUpdated,
    onExportDone,
    onExportError,
    onGestureStart,
    onGestureEnd,
    onError,
  },
  ref
) {
  const webViewRef = useRef(null);
  const isReadyRef = useRef(false);

  const sendCommand = (cmd) => {
    if (!webViewRef.current) return;
    const serialized = JSON.stringify(cmd).replace(/</g, '\\u003c');
    webViewRef.current.injectJavaScript(
      `window.__HANDLE_CMD__ && window.__HANDLE_CMD__(${serialized}); true;`
    );
  };

  useEffect(() => {
    if (isReadyRef.current) {
      sendCommand({ type: 'SET_EDITING_ENABLED', enabled: Boolean(editingEnabled) });
    }
  }, [editingEnabled]);

  useImperativeHandle(ref, () => ({
    loadImage: (imageDataUri, options = {}) =>
      sendCommand({
        type: 'LOAD_IMAGE',
        imageDataUri,
        maskDataUri: options.maskDataUri || null,
        initialTargetHex: options.initialTargetHex || null,
        showMaskOverlay: options.showMaskOverlay !== false,
        editingEnabled:
          typeof options.editingEnabled === 'boolean'
            ? options.editingEnabled
            : Boolean(editingEnabled),
        tolerance: options.tolerance,
        brushSize: options.brushSize,
      }),
    setTool: (tool) => sendCommand({ type: 'SET_TOOL', tool }),
    setEditingEnabled: (enabled) =>
      sendCommand({ type: 'SET_EDITING_ENABLED', enabled: Boolean(enabled) }),
    setBrushSize: (size) => sendCommand({ type: 'SET_BRUSH_SIZE', size }),
    setTolerance: (tolerance) => sendCommand({ type: 'SET_TOLERANCE', tolerance }),
    setOverlayVisible: (visible) => sendCommand({ type: 'SET_OVERLAY', visible }),
    recolor: (hex, options = {}) =>
      sendCommand({
        type: 'RECOLOR',
        hex,
        showOverlay: Boolean(options.showOverlay),
        emitPreview: Boolean(options.emitPreview),
        requestId:
          typeof options.requestId === 'number' ? options.requestId : undefined,
        editingEnabled:
          typeof options.editingEnabled === 'boolean'
            ? options.editingEnabled
            : undefined,
      }),
    undo: () => sendCommand({ type: 'UNDO' }),
    resetMask: () => sendCommand({ type: 'RESET_MASK' }),
    exportAssets: (requestId) => sendCommand({ type: 'EXPORT', requestId }),
  }));

  const handleMessage = (event) => {
    let msg;
    try {
      msg = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (msg.type === 'READY') {
      isReadyRef.current = true;
      sendCommand({ type: 'SET_EDITING_ENABLED', enabled: Boolean(editingEnabled) });
      if (onReady) onReady();
    } else if (msg.type === 'IMAGE_LOADED' && onImageLoaded) onImageLoaded(msg);
    else if (msg.type === 'MASK_UPDATED' && onMaskUpdated) onMaskUpdated(msg);
    else if (msg.type === 'PREVIEW_UPDATED' && onPreviewUpdated) onPreviewUpdated(msg);
    else if (msg.type === 'EXPORT_DONE' && onExportDone) onExportDone(msg);
    else if (msg.type === 'EXPORT_ERROR') {
      if (onExportError) {
        onExportError(msg);
      } else if (onError) {
        onError(msg.error || 'Image processing error.');
      }
    }
    else if (msg.type === 'GESTURE_START' && onGestureStart) onGestureStart();
    else if (msg.type === 'GESTURE_END' && onGestureEnd) onGestureEnd();
    else if (msg.type === 'IMAGE_ERROR' && onError) {
      onError(msg.error || 'Image processing error.');
    }
  };

  const clampedRatio = Math.max(0.55, Math.min(1.4, aspectRatio || 3 / 4));

  return (
    <View style={[styles.container, { aspectRatio: clampedRatio }]}>
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: CANVAS_HTML }}
        onMessage={handleMessage}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        scalesPageToFit={false}
        javaScriptEnabled
        domStorageEnabled={false}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        style={styles.webView}
      />
    </View>
  );
});

export default InteractiveMaskCanvas;

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#B8A38E',
    backgroundColor: '#EFE8DC',
  },
  webView: {
    flex: 1,
    backgroundColor: '#EFE8DC',
  },
});
