// Pluggable segmentation router.
// Phase 1 supports single-garment CIELAB tap-region segmentation.
// Phase 2 multi-garment ML segmentation can plug into SEGMENTATION_MODES.MULTI
// without changing UI or storage contracts.

import { SEGMENTATION_MODES } from '../contracts';
import { segmentGarmentFromSeed } from './singleRegionEngine';

export function getSegmentationCapabilities() {
  return {
    supportedModes: [SEGMENTATION_MODES.SINGLE],
    multiGarmentAvailable: false,
    manualRefinementSupported: true,
    note: 'Phase 1 uses local tap-seeded CIELAB region selection with manual Brush and Eraser refinement.',
  };
}

export function runGarmentSegmentation({
  mode = SEGMENTATION_MODES.SINGLE,
  rgba,
  width,
  height,
  seedX,
  seedY,
  tolerance = 24,
}) {
  if (mode === SEGMENTATION_MODES.MULTI) {
    throw new Error(
      'Multi-garment automatic ML segmentation is planned for Phase 2 and not enabled in Phase 1.'
    );
  }

  return {
    mode: SEGMENTATION_MODES.SINGLE,
    method: 'cielab_region',
    maskAlpha: segmentGarmentFromSeed({
      rgba,
      width,
      height,
      seedX,
      seedY,
      tolerance,
    }),
  };
}
