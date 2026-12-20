import { describe, expect, it } from "vitest";
import {
  PROVIDER_PRESETS,
  applyApiProtocolToForm,
  applyPresetToForm,
  createEmptyProviderForm,
  prepareProviderFormForSave,
  syncProviderFormModels,
  validateProviderForm,
} from "@/features/settings";

describe("Provider connection form helpers", () => {
  it("applies provider presets and protocol changes consistently", () => {
    const empty = createEmptyProviderForm();
    const google = PROVIDER_PRESETS.find((preset) => preset.id === "google")!;
    const withGoogle = applyPresetToForm(empty, google);
    expect(withGoogle.name).toBe("Google Gemini");
    expect(withGoogle.providerType).toBe("google");
    expect(withGoogle.model).toBe("gemini-2.5-flash");
    expect(withGoogle.models.find((model) => model.id === "gemini-2.5-flash")?.roles).toContain(
      "chat"
    );

    const withResponses = applyApiProtocolToForm(withGoogle, "openai-responses");
    expect(withResponses.providerType).toBe("openai-compatible");
    expect(withResponses.options.openaiApiMode).toBe("responses");

    const withAnthropic = applyApiProtocolToForm(withGoogle, "anthropic");
    expect(withAnthropic.providerType).toBe("anthropic");
    expect(withAnthropic.embeddingModel).toBe("");
    expect(withAnthropic.models.some((model) => model.kind === "embedding")).toBe(
      false
    );
  });

  it("keeps primary chat/embedding models in sync with role assignments", () => {
    const form = syncProviderFormModels({
      ...createEmptyProviderForm(),
      models: [
        { id: "gpt-5-mini", kind: "chat", roles: [] },
        { id: "gpt-5", kind: "chat", roles: ["fast"] },
        { id: "text-embedding-3-small", kind: "embedding", roles: [] },
      ],
    });
    expect(form.model).toBe("gpt-5-mini");
    expect(form.embeddingModel).toBe("text-embedding-3-small");
    expect(form.models.find((model) => model.id === "gpt-5")?.roles).toContain(
      "fast"
    );
    expect(
      form.models.find((model) => model.id === "gpt-5-mini")?.roles
    ).toContain("chat");
  });

  it("blocks incomplete model lists and removes blank rows before saving", () => {
    const base = createEmptyProviderForm();
    base.name = "Acme";
    base.models = [{ id: "", kind: "chat", roles: [] }];
    expect(validateProviderForm(base).canSubmit).toBe(false);
    expect(validateProviderForm(base).hasEmptyModel).toBe(true);

    const complete = {
      ...base,
      providerKey: "acme-gateway",
      models: [
        { id: "gpt-5-mini", kind: "chat" as const, roles: ["chat" as const] },
        { id: "gpt-5", kind: "chat" as const, roles: [] },
      ],
    };
    expect(validateProviderForm(complete).canSubmit).toBe(true);

    const withBlank = prepareProviderFormForSave({
      ...complete,
      models: [...complete.models, { id: "", kind: "chat", roles: [] }],
    });
    expect(withBlank.models.map((model) => model.id)).toEqual([
      "gpt-5-mini",
      "gpt-5",
    ]);

    expect(
      validateProviderForm({
        ...complete,
        models: [
          { id: "same", kind: "chat", roles: [] },
          { id: "same", kind: "chat", roles: [] },
        ],
      }).hasDuplicateModel
    ).toBe(true);
    expect(
      validateProviderForm({ ...complete, providerKey: "Acme Gateway" })
        .providerKeyValid
    ).toBe(false);
  });
});
