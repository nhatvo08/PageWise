import { it, expect } from "vitest";
import { applyLocalAiPreset, createEmptyProviderForm } from "@/features/settings";
import { normalizeProviderOptions } from "@/lib/ai/provider-options-schema";

it("scopes slower timeouts and strict JSON repair to local servers", () => {
  const form = { ...createEmptyProviderForm(), providerType: "openai-compatible" as const };
  for (const baseUrl of ["http://localhost:11434/v1", "http://127.0.0.1:1234/v1"]) {
    const local = applyLocalAiPreset({ ...form, baseUrl });
    expect(normalizeProviderOptions(local.options)).toMatchObject({
      timeoutMs: 180000, contextWindow: 8192, jsonRepair: "strict",
    });
  }
  const remote = { ...form, baseUrl: "https://localhost.example.com/v1" };
  expect(applyLocalAiPreset(remote)).toBe(remote);
});
