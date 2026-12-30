import type { LandingCopy } from "./landing-types";
import { LANDING_VI_PART1 } from "./landing-vi-part1";
import { LANDING_VI_PART2 } from "./landing-vi-part2";
import { LANDING_VI_PART3 } from "./landing-vi-part3";

export const LANDING_VI: LandingCopy = {
  ...LANDING_VI_PART1,
  ...LANDING_VI_PART2,
  ...LANDING_VI_PART3,
};
