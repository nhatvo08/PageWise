import type {
  LanguageModelV4,
  EmbeddingModelV4,
  LanguageModelV4CallOptions,
  LanguageModelV4StreamPart,
} from "@ai-sdk/provider";
import {
  buildGenerationCallParams,
  createSdkLanguageModel,
  createEmbeddingModelFromConfig,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import { executeTask } from "./ai-task-execution";
import type { ResolvedAiTaskRuntime } from "./ai-task-runtime";

function taskOptions(
  runtime: ResolvedAiTaskRuntime,
  cfg: ResolvedProviderConfig,
  opts: LanguageModelV4CallOptions,
  abortSignal: AbortSignal,
) {
  const primary = runtime.config?.id === cfg.id;
  const params = buildGenerationCallParams(cfg, {
    temperature: runtime.override.temperature ?? (primary ? opts.temperature : undefined),
    includeThoughts: runtime.includeThoughts,
  });
  const prompt = [...opts.prompt];
  const first = prompt[0];
  const prefix = cfg.options.systemPromptPrefix;
  const hasInput = /\{\{\s*input\s*\}\}/.test(runtime.promptTemplate.raw);
  const template = runtime.promptTemplate.render({ input: "" });
  // A template can be placed around note material without moving untrusted
  // user content into a system message.
  const user = prompt.map((message) => message.role).lastIndexOf("user");
  const message = prompt[user];
  const inline = hasInput && message?.role === "user";
  if (inline) {
    prompt[user] = {
      ...message,
      content: message.content.map((part) =>
        part.type === "text" ? { ...part, text: runtime.promptTemplate.render({ input: part.text }) } : part,
      ),
    };
  }
  const instructions = [
    prefix && !(first?.role === "system" && first.content.startsWith(prefix)) ? prefix : "",
    inline ? "" : template,
  ]
    .filter(Boolean)
    .join("\n\n");
  if (instructions) {
    if (first?.role === "system") prompt[0] = { ...first, content: instructions + "\n\n" + first.content };
    else prompt.unshift({ role: "system", content: instructions });
  }
  return {
    ...opts,
    prompt,
    abortSignal,
    ...params,
    temperature: params.temperature,
    // Session-specific reasoning options win. Keep optional thought summaries
    // when a caller supplied only the provider's usual reasoning level.

    providerOptions:
      primary && opts.providerOptions
        ? Object.fromEntries(
            Object.entries({ ...params.providerOptions, ...opts.providerOptions }).map(([k, v]) => [
              k,
              { ...params.providerOptions?.[k], ...v },
            ]),
          )
        : params.providerOptions,
    maxOutputTokens: runtime.override.maxTokens ?? Math.min(cfg.maxTokens, opts.maxOutputTokens ?? cfg.maxTokens),
  };
}

// Bind at the AI SDK model boundary, below structured generation, chat tools
// and streaming. A plain config returned to executors has no binding, so it
// can be used for another provider without re-entering this middleware.
export function bindTaskModels(
  runtime: ResolvedAiTaskRuntime,
): NonNullable<ResolvedProviderConfig["taskBinding"]> {
  return {
    repairModel: runtime.repairConfig ? () => createSdkLanguageModel(runtime.repairConfig!) : undefined,
    strictSchema: runtime.taskParams.strictSchemaMode === true,
    language(model: LanguageModelV4): LanguageModelV4 {
      const select = (cfg: ResolvedProviderConfig) =>
        cfg.id === runtime.config?.id ? model : createSdkLanguageModel(cfg);
      return {
        specificationVersion: "v4",
        provider: model.provider,
        modelId: model.modelId,
        supportedUrls: model.supportedUrls,
        doGenerate: (opts) =>
          executeTask(
            runtime,
            ({ config, signal }) => select(config).doGenerate(taskOptions(runtime, config, opts, signal)),
            opts.abortSignal,
          ),
        doStream: (opts) =>
          executeTask(
            runtime,
            async ({ config, signal, telemetry }) => {
              const response = await select(config).doStream(taskOptions(runtime, config, opts, signal));
              const reader = response.stream.getReader();
              const abort = () => telemetry.onError({ error: signal.reason });
              signal.addEventListener("abort", abort, { once: true });
              const stream = new ReadableStream<LanguageModelV4StreamPart>({
                async pull(controller) {
                  try {
                    const { done, value } = await reader.read();
                    if (done) {
                      signal.removeEventListener("abort", abort);
                      telemetry.onFinish({});
                      controller.close();
                      return;
                    }
                    if (value.type === "finish") {
                      signal.removeEventListener("abort", abort);
                      telemetry.onFinish({ usage: value.usage });
                    }
                    if (value.type === "error") telemetry.onError({ error: value.error });
                    controller.enqueue(value);
                  } catch (error) {
                    telemetry.onError({ error });
                    controller.error(error);
                  }
                },
                cancel(reason) {
                  signal.removeEventListener("abort", abort);
                  telemetry.onError({ error: new DOMException("Cancelled", "AbortError") });
                  return reader.cancel(reason);
                },
              });
              return { ...response, stream };
            },
            opts.abortSignal,
            true,
          ),
      };
    },
    embedding(model: EmbeddingModelV4): EmbeddingModelV4 {
      return {
        specificationVersion: "v4",
        provider: model.provider,
        modelId: model.modelId,
        maxEmbeddingsPerCall: model.maxEmbeddingsPerCall,
        supportsParallelCalls: model.supportsParallelCalls,
        doEmbed: (opts) =>
          executeTask(
            runtime,
            ({ config, signal }) => {
              const selected = config.id === runtime.config?.id ? model : createEmbeddingModelFromConfig(config);
              if (!selected) throw new Error("Missing embedding model");
              return selected.doEmbed({ ...opts, abortSignal: signal });
            },
            opts.abortSignal,
          ),
      };
    },
  };
}
