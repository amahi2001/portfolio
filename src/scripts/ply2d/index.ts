// The renderer from ply2d (MIT, Copyright (c) Daniel White; see /assets/licenses),
// copied from github.com/danielwh2/ply2d at ff25a42 without its controls.
export * from "./types.js";
export {
  MAT_MATTE,
  MAT_SATIN,
  MAT_CHROME,
  MAT_GLASS,
  BAYER4,
  clamp,
  mix,
  smoothstep,
  smootherstep,
  packRgba,
  unpackRgba,
  parseColor,
  wrapAngle,
  wrapAngleDiff,
  dampedSpring,
  rotAxis,
  rotXYZ,
  rotZXY,
  rotMatrix,
  mul3,
  mulVec3,
} from "./math.js";
export { createStage, compositeStage } from "./stage.js";
export {
  decodeStripVolume,
  decodeAtlasPart,
  createVolume,
  computeNormals,
  bevelOccupancy,
  encodeStrip,
  type VolumeBuilder,
  type VoxelSample,
} from "./volume.js";
export {
  makeLight,
  defaultShadeVoxel,
  drawVolumeInverse,
  drawProjectedShadow,
  applyOutlines,
  drawDecal,
} from "./raster.js";
