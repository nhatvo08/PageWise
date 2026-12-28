import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  parseChatRoutingConfig,
  pickRoutedProviderId,
  resolveDeterministicChatTier,
  type ChatRoutingSignals,
  type ChatRoutingTier,
} from "@/lib/ai/chat-router";

export interface ResolvedChatAutoRoute {
  explicitProviderId?: string;
  routedTier?: ChatRoutingTier;
  routedReason?: string;
}

export function resolveChatAutoRouting(args: {
  requestedProviderId?: string | null;
  signals: ChatRoutingSignals;
  locale: "vi" | "en";
}): ResolvedChatAutoRoute {
  const rawReq = args.requestedProviderId?.trim() || "";
  const isExplicitAuto = rawReq === "auto";

  const db = getDb();
  const row = db
    .select({ value: schema.appSettings.value })
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "chatRoutingConfig"))
    .get();
  const cfg = parseChatRoutingConfig(row?.value);

  if (!isExplicitAuto && (rawReq || !cfg.enabled)) {
    return { explicitProviderId: rawReq || undefined };
  }
  if (!cfg.enabled && !isExplicitAuto) {
    return { explicitProviderId: undefined };
  }

  const decision = resolveDeterministicChatTier(args.signals);
  const picked = pickRoutedProviderId(decision.tier, cfg);
  return {
    explicitProviderId: picked || undefined,
    routedTier: decision.tier,
    routedReason: args.locale === "vi" ? decision.reasonVi : decision.reasonEn,
  };
}
