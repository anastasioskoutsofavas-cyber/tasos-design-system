export type { Grid, Letter, Shape, WordKind, Words } from "./types.js";
export { buildStream, colourSet, CUT, DEEP, gridRatio, KINDS, layout, parseGrid, REVEAL_SET, SEP, type Stream } from "./layout.js";
export { DEFAULT_COLOURS, resolveColour, REVEAL } from "./colour.js";
export {
  createWordPortrait,
  DEFAULT_FONT,
  preparePortrait,
  SETTLE,
  watchPageTheme,
  type Portrait,
  type PortraitChange,
  type PortraitOptions,
  type Prepared,
} from "./engine.js";
export { DEFAULT_LABEL, mountPortrait, type Mounted, type MountOptions } from "./mount.js";
export { BLUR, lensOf, SOFTEST, type Lens } from "./lens.js";
export { CELL_ASPECT, turnModel, type TurnModel } from "./model.js";
export { pose, TILT, TURN } from "./turn.js";
