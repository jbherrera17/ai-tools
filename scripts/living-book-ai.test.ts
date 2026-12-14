import test from "node:test";
import assert from "node:assert/strict";
import {
  context,
  router,
  studioAI,
  voiceRoute,
  LimitError,
} from "../api/lib/living-book/providers.js";
test("server routes each feature with its own key, explicit fallback, limits and usage", async () => {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
  const original = globalThis.fetch;
  let block = false,
    fail = false,
    calls = 0,
    settled = 0;
  const routes = {
    outline: "openai/gpt-4.1-mini",
    session: "anthropic/claude-haiku-4-5",
    author: "google/gemini-3.5-flash-lite",
    voice: "google/live",
  };
  globalThis.fetch = async (input, init) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input
          : input.url,
    );
    const payload = JSON.parse(String(init?.body || "{}"));
    const headers = new Headers(init?.headers);
    if (url.hostname === "example.supabase.co") {
      assert.equal(payload.p_owner, "publisher");
      if (payload.p_action === "routes") return Response.json(routes);
      if (payload.p_action === "reserve")
        return Response.json(
          block
            ? { blocked: true }
            : { id: "ticket", key: "fake-" + payload.p_data.provider },
        );
      if (payload.p_action === "settle") settled++;
      return Response.json({ providers: ["google"] });
    }
    calls++;
    if (url.hostname === "api.openai.com") {
      assert.equal(headers.get("authorization"), "Bearer fake-openai");
      if (fail) return new Response("secret upstream detail", { status: 503 });
      return Response.json({
        choices: [{ message: { content: '{"answer":"a"}' } }],
        usage: { prompt_tokens: 100, completion_tokens: 20 },
      });
    }
    if (url.hostname === "api.anthropic.com") {
      assert.equal(headers.get("x-api-key"), "fake-anthropic");
      return Response.json({
        content: [{ type: "text", text: '{"answer":"b"}' }],
        usage: { input_tokens: 100, output_tokens: 20 },
      });
    }
    assert.equal(url.hostname, "generativelanguage.googleapis.com");
    assert.equal(headers.get("x-goog-api-key"), "fake-google");
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: { parts: [{ text: '{"answer":"c"}' }] },
        },
      ],
      usageMetadata: { promptTokenCount: 100, totalTokenCount: 120 },
    });
  };
  try {
    const ctx = await context("publisher", "some-book", "reader");
    assert.equal((await router(ctx, "outline")("outline")).answer, "a");
    assert.equal((await router(ctx, "session")("session")).answer, "b");
    assert.equal(
      (await router(ctx, "author")("prompt", undefined, "rules")).answer,
      "c",
    );
    assert.equal(await voiceRoute(ctx, 30), "fake-google");
    assert.equal(settled, 3);
    fail = true;
    await assert.rejects(router(ctx, "outline")("test"), /selected provider/);
    assert.equal(calls, 4);
    ctx.config.fallback = routes.session;
    assert.equal((await router(ctx, "outline")("retry")).answer, "b");
    block = true;
    await assert.rejects(router(ctx, "session")("limit"), LimitError);
    assert.equal(calls, 6);
    await assert.rejects(
      studioAI("publisher", {
        action: "ai",
        operation: "save",
        config: { session: "https://bad.example" },
      }),
    );
    await assert.rejects(
      studioAI("publisher", {
        action: "ai",
        operation: "save",
        config: { session: routes.session },
      }),
      /Connect/,
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("testing a key never persists it and connection returns only settings", async () => {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
  const original = globalThis.fetch;
  const key = "test-placeholder-key";
  let connected = false,
    valid = true;
  globalThis.fetch = async (input, init) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input
          : input.url,
    );
    if (url.hostname === "example.supabase.co") {
      const body = JSON.parse(String(init?.body));
      if (body.p_action === "connect") {
        assert.equal(body.p_data.key, key);
        connected = true;
      } else assert.equal(body.p_action, "view");
      return Response.json({ providers: ["openai"] });
    }
    assert.equal(url.href, "https://api.openai.com/v1/models");
    assert.equal(init?.redirect, "error");
    assert.equal(
      new Headers(init?.headers).get("authorization"),
      "Bearer " + key,
    );
    return Response.json({ data: valid ? [{ id: "gpt-4.1-mini" }] : [] });
  };
  try {
    const payload = { action: "ai", provider: "openai", key };
    assert.deepEqual(
      await studioAI("publisher", { ...payload, operation: "test" }),
      { matches: ["openai/gpt-4.1-mini"] },
    );
    assert.equal(connected, false);
    valid = false;
    await assert.rejects(
      studioAI("publisher", { ...payload, operation: "connect" }),
      /model list/,
    );
    assert.equal(connected, false);
    valid = true;
    const result = await studioAI("publisher", {
      ...payload,
      operation: "connect",
    });
    assert.equal(connected, true);
    assert.equal(JSON.stringify(result).includes(key), false);
  } finally {
    globalThis.fetch = original;
  }
});
