import type { SpaceColour } from "./space-schema";

/** Paler fill for large surfaces such as the phone's space tiles. */
export const SPACE_WASH_CLASS: Record<SpaceColour, string> = {
  sage: "bg-space-sage/55",
  sand: "bg-space-sand/55",
  mist: "bg-space-mist/55",
  heather: "bg-space-heather/55",
  clay: "bg-space-clay/55",
  straw: "bg-space-straw/55",
};
