import { createHmac } from "node:crypto";
import { z } from "zod";
import { db } from "./storage.js";
import { draftRules, jsonCall, type Meter } from "./generate.js";
import { slugSchema } from "./types.js";

// Planning estimates in USD per million input/output tokens, not provider invoices.
const rates: Record<string, [number, number]> = {
  managed: [1, 6],
  "google/gemini-3.5-flash-lite": [0.5, 3],
  "google/gemini-3.8-flash": [1, 6],
  "openai/gpt-4.1-mini": [0.4, 1.6],
  "openai/gpt-4.1": [2, 8],
  "anthropic/claude-haiku-4-5": [1, 5],
  "anthropic/claude-sonnet-4-6": [3, 15],
};
const provider = z.enum(["google", "openai", "anthropic"]);
const textModel = z.string().refine((m) => Object.hasOwn(rates, m));
const routes = z
  .object({
    outline: textModel.optional(),
    session: textModel.optional(),
    author: textModel.optional(),
    book: textModel.optional(),
    expert: textModel.optional(),
    fallback: z.union([textModel, z.literal("none")]).optional(),
    voice: z.enum(["managed", "google/live", "off"]).optional(),
    style: z.enum(["original", "concise", "reflective", "socratic"]).optional(),
    budget: z.number().positive().max(100000).optional(),
    rpm: z.number().int().min(1).max(100).optional(),
  })
  .strict();
type Routes = z.infer<typeof routes>;
type Feature = "outline" | "session" | "author" | "book" | "expert";
const styles = {
  original: "",
  concise: "Keep the explanation brief and direct.",
  reflective: "Invite quiet reflection.",
  socratic: "End with one open question.",
};
async function control(owner: string, action: string, payload: object) {
  const { data, error } = await db().rpc("living_ai_control", {
    p_owner: owner,
    p_action: action,
    p_data: payload,
  });
  if (error)
    throw new Error(
      error.message === "Model in use"
        ? "Change all routes that use this key before disconnecting."
        : "AI settings are unavailable. Please retry.",
    );
  return data;
}
const endpoints = {
  google: "https://generativelanguage.googleapis.com/v1beta/models",
  openai: "https://api.openai.com/v1/models",
  anthropic: "https://api.anthropic.com/v1/models",
};
function headers(vendor: string, key: string): Record<string, string> {
  if (vendor === "google") return { "x-goog-api-key": key };
  if (vendor === "openai") return { Authorization: "Bearer " + key };
  if (vendor === "anthropic")
    return { "x-api-key": key, "anthropic-version": "2023-06-01" };
  throw new Error("Unsupported provider.");
}
export async function studioAI(owner: string, request: unknown) {
  const {
    operation,
    scope,
    config,
    provider: vendor,
    key,
  } = z
    .object({
      action: z.literal("ai"),
      operation: z.enum(["view", "test", "connect", "remove", "save"]),
      scope: z.union([slugSchema, z.literal("")]).default(""),
      config: routes.optional(),
      provider: provider.optional(),
      key: z.string().trim().min(15).max(512).regex(/^\S+$/).optional(),
    })
    .strict()
    .parse(request);
  const view = () => control(owner, "view", { scope });
  if (operation === "test" || operation === "connect") {
    if (!key || !vendor) throw new Error("Enter a provider key.");
    const result = await fetch(endpoints[vendor], {
      headers: headers(vendor, key),
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    }).catch(() => null);
    if (!result?.ok)
      throw new Error(
        "Could not list models. Check the key and its model permissions.",
      );
    const body = await result.json().catch(() => null);
    if (
      !Array.isArray(body?.models || body?.data) ||
      !(body.models || body.data).length
    )
      throw new Error("Could not read the provider’s model list.");
    const ids = new Set<string>(
      (body.models || body.data || []).map((m: any) =>
        String(m.id || m.name).replace(/^models\//, ""),
      ),
    );
    const matches = Object.keys(rates).filter(
      (m) => m.startsWith(vendor + "/") && ids.has(m.split("/")[1]),
    );
    if (operation === "test") return { matches };
    await control(owner, "connect", { provider: vendor, key });
  } else if (operation === "remove") {
    if (!vendor) throw new Error("Choose a provider.");
    await control(owner, "remove", { provider: vendor });
  } else if (operation === "save") {
    if (!config || (scope && config.rpm))
      throw new Error("Check the AI settings.");
    const { providers } = await view();
    for (const model of Object.values(config)) {
      if (
        typeof model === "string" &&
        model.includes("/") &&
        !providers.includes(model.split("/")[0])
      )
        throw new Error("Connect the selected provider first.");
    }
    await control(owner, "save", { scope, config });
  }
  return { ...(await view()), models: Object.keys(rates) };
}

export type AIContext = {
  owner: string;
  scope: string;
  slug: string;
  reader?: string;
  config: Routes;
};
export async function context(
  owner: string,
  slug: string,
  identity?: string,
  bundled = false,
): Promise<AIContext> {
  const scope = bundled ? "" : slug;
  const config = routes.parse(await control(owner, "routes", { scope }));
  const reader = identity
    ? createHmac(
        "sha256",
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
          process.env.SUPABASE_SERVICE_KEY!,
      )
        .update(
          [owner, new Date().toISOString().slice(0, 7), identity].join(":"),
        )
        .digest("hex")
    : undefined;
  return { owner, scope, slug, reader, config };
}
export async function readerContext(slug: string, identity: string) {
  const { data, error } = await db()
    .from("living_book_books")
    .select("owner_id")
    .eq("slug", slug)
    .not("published_revision_id", "is", null)
    .maybeSingle();
  if (error) throw new Error("Publisher unavailable.");
  if (data) return context(data.owner_id, slug, identity);
  if (slug === "think-and-grow-rich" && process.env.DAILY_DIGEST_OWNER_AUTH_ID)
    return context(
      process.env.DAILY_DIGEST_OWNER_AUTH_ID,
      slug,
      identity,
      true,
    );
  throw new Error("No published edition.");
}
export class LimitError extends Error {}
async function reserve(
  ctx: AIContext,
  feature: string,
  model: string,
  amount: number,
) {
  const ticket = await control(ctx.owner, "reserve", {
    scope: ctx.scope,
    slug: ctx.slug,
    reader: ctx.reader,
    feature,
    model,
    amount,
    provider: model.split("/")[0],
  });
  if (ticket.blocked)
    throw new LimitError(
      "The monthly AI budget has insufficient room for this request.",
    );
  if (ticket.throttled)
    throw new LimitError("Please wait a minute before trying again.");
  if (model !== "managed" && !ticket.key)
    throw new Error("Reconnect the provider in AI settings.");
  return ticket;
}
export async function voiceRoute(ctx: AIContext, seconds: number) {
  const model = ctx.config.voice || "managed";
  if (model === "off") throw new LimitError("Voice is disabled for this book.");
  // Live audio is delivered directly to the reader, so reserve the full session.
  const ticket = await reserve(ctx, "voice", model, (seconds / 60) * 0.25);
  return ticket.key as string | undefined;
}
export async function directJSON(
  model: string,
  meter: Meter,
  prompt: string,
  signal: AbortSignal | undefined,
  instructions?: string,
) {
  const [vendor, id] = model.split("/");
  if (!Object.hasOwn(rates, model) || !meter.key)
    throw new Error("Invalid provider configuration.");
  if (vendor === "google")
    return jsonCall(prompt, signal, instructions, id, meter);
  const system =
    (instructions || draftRules) +
    " Output only valid JSON. Do not use code fences.";
  const open = vendor === "openai";
  const messages = [{ role: "user", content: prompt }];
  const response = await fetch(
    open
      ? "https://api.openai.com/v1/chat/completions"
      : "https://api.anthropic.com/v1/messages",
    {
      method: "POST",
      redirect: "error",
      signal: signal || AbortSignal.timeout(75000),
      headers: {
        ...headers(vendor, meter.key),
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: id,
        temperature: 0.2,
        max_tokens: instructions ? 1600 : 6500,
        ...(open
          ? {
              messages: [{ role: "system", content: system }, ...messages],
              response_format: { type: "json_object" },
            }
          : { system, messages }),
      }),
    },
  );
  if (!response.ok)
    throw new Error(`Provider request failed (${response.status}).`);
  const data = await response.json();
  if (data.usage)
    meter.usage = open
      ? {
          input: data.usage.prompt_tokens,
          output: data.usage.completion_tokens,
        }
      : { input: data.usage.input_tokens, output: data.usage.output_tokens };
  const content = open
    ? data.choices?.[0]?.message?.content
    : data.content?.find((c: any) => c.type === "text")?.text;
  try {
    return JSON.parse(content.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ""));
  } catch {
    throw new Error("The provider returned an incomplete answer.");
  }
}
export function router(ctx: AIContext, feature: Feature): typeof jsonCall {
  return async (prompt, signal, instructions, preferred) => {
    const primary = ctx.config[feature] || "managed";
    const fallback = ctx.config.fallback;
    const models =
      fallback && fallback !== "none" && fallback !== primary
        ? [primary, fallback]
        : [primary];
    for (const model of models) {
      const [input, output] = rates[model];
      const price = (a: number, b: number) =>
        Math.ceil(a * input + b * output) / 1e6;
      const max = price(
        Buffer.byteLength(prompt + (instructions || draftRules)) + 512,
        instructions ? 4096 : 6500,
      );
      const ticket = await reserve(ctx, feature, model, max);
      const meter: Meter = { key: ticket.key || undefined };
      const rules =
        instructions && feature === "author"
          ? instructions + " " + styles[ctx.config.style || "original"]
          : instructions;
      try {
        const attemptSignal =
          models.length > 1 && model === primary && model !== "managed"
            ? AbortSignal.any([
                ...(signal ? [signal] : []),
                AbortSignal.timeout(instructions ? 18000 : 55000),
              ])
            : signal;
        return model === "managed"
          ? await jsonCall(prompt, attemptSignal, rules, preferred, meter)
          : await directJSON(model, meter, prompt, attemptSignal, rules);
      } catch (error) {
        if (model === models.at(-1) || signal?.aborted) {
          if (model === "managed") throw error;
          throw new Error(
            "The selected provider could not complete this request. Check AI settings and quota.",
          );
        }
      } finally {
        const usage = meter.usage;
        if (usage && Number.isFinite(usage.input + usage.output))
          await control(ctx.owner, "settle", {
            id: ticket.id,
            amount: price(usage.input, usage.output),
          }).catch(() => {});
      }
    }
  };
}
