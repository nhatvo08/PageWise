import type { LandingCopy } from "./landing-types";
import { LANDING_EN_PART1 } from "./landing-en-part1";
import { LANDING_EN_PART2 } from "./landing-en-part2";
import { LANDING_EN_PART3 } from "./landing-en-part3";

export const LANDING_EN: LandingCopy = {
  ...LANDING_EN_PART1,
  ...LANDING_EN_PART2,
  ...LANDING_EN_PART3,
};
