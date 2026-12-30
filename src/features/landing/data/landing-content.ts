import type { Locale } from "@/lib/i18n/translations";
import type { LandingCopy } from "./landing-types";
import { LANDING_VI } from "./landing-vi";
import { LANDING_EN } from "./landing-en";

export type {
  CommandCategoryId,
  CommandRefItem,
  HandbookChapter,
  LandingCopy,
  NavChapterItem,
  PillarItem,
  PreviewTabId,
  QuickStartOsId,
  RouteAtlasItem,
  RouteCategoryId,
} from "./landing-types";

export const LANDING_COPY: Record<Locale, LandingCopy> = {
  vi: LANDING_VI,
  en: LANDING_EN,
};
