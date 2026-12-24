import { describe, it, expect, vi } from "vitest";
import { requestReview } from "../ai/client";
import { buildSystemPrompt, buildChapterMessage, buildToolInstruction } from "../ai/prompt";
import { PROVIDERS, type AiEndpoint } from "../ai/providers";

const REQ = { system: "SYSTEM", chapter: "CHAPTER", instruction: "INSTRUCTION" };

function endpoint(id: keyof typeof PROVIDERS, model: string, baseUrl = PROVIDERS[id].defaultUrl, apiKey = "key-123"): AiEndpoint {
  return { provider: PROVIDERS[id], baseUrl, apiKey, model };
}

/** A Messages API streaming response (server-sent events). */
function sse(text: string, stopReason = "end_turn"): Response {
  const events: [string, unknown][] = [
    ["message_start", {
      type: "message_start",
      message: {
        id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content: [],
        stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 },
      },
    }],
    ["content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }],
    ["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }],
    ["content_block_stop", { type: "content_block_stop", index: 0 }],
    ["message_delta", { type: "message_delta", delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 5 } }],
    ["message_stop", { type: "message_stop" }],
  ];
  const body = events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join("");
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("requestReview: Anthropic", () => {
  it("streams through the SDK with caching, structured output and refusal fallback", async () => {
    const fetchMock = vi.fn(async () => sse('{"summary":"ok","issues":[]}'));
    const r = await requestReview(endpoint("anthropic", "claude-opus-5-5"), REQ, { fetch: fetchMock as unknown as typeof fetch });

    expect(r).toEqual({ ok: true, text: '{"summary":"ok","issues":[]}' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(url)).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages/);
    const headers = init.headers as Headers;
    expect(headers.get("authorization")).toBe("Bearer key-123");
    expect(headers.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");

    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("claude-opus-5-5");
    expect(body.stream).toBe(true);
    expect(body.system).toBe("SYSTEM");
    expect(body.fallbacks).toBe("default");
    expect(body.output_config.effort).toBe("medium");
    expect(body.output_config.format.type).toBe("json_schema");
    expect(body.messages[0].content[0]).toEqual({ type: "text", text: "CHAPTER", cache_control: { type: "ephemeral" } });
    expect(body.messages[0].content[1]).toEqual({ type: "text", text: "INSTRUCTION" });
    expect(body).not.toHaveProperty("thinking");
  });

  it("leaves out newer options for older models", async () => {
    const fetchMock = vi.fn(async () => sse("[]"));
    await requestReview(endpoint("anthropic", "claude-haiku-4-5"), REQ, { fetch: fetchMock as unknown as typeof fetch });
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body).not.toHaveProperty("output_config");
    expect(body).not.toHaveProperty("fallbacks");
  });

  it("reports refusals and cut-off replies", async () => {
    const refused = await requestReview(endpoint("anthropic", "claude-opus-5-5"), REQ, {
      fetch: (async () => sse("", "refusal")) as unknown as typeof fetch,
    });
    expect(refused).toEqual({ ok: false, error: "The model declined to review this text." });
    const cut = await requestReview(endpoint("anthropic", "claude-opus-5-5"), REQ, {
      fetch: (async () => sse('{"summ', "max_tokens")) as unknown as typeof fetch,
    });
    expect(!cut.ok && cut.error).toMatch(/cut off/);
  });

  it("explains a rejected key", async () => {
    const fetchMock = async () => json({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, 401);
    const r = await requestReview(endpoint("anthropic", "claude-opus-5-5"), REQ, { fetch: fetchMock as unknown as typeof fetch });
    expect(!r.ok && r.error).toMatch(/rejected the API key/);
  });

  it("reports cancellation", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = async (_u: string, init: RequestInit) => {
      if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
      return sse("[]");
    };
    const r = await requestReview(endpoint("anthropic", "claude-opus-5-5"), REQ, {
      fetch: fetchMock as unknown as typeof fetch,
      signal: controller.signal,
    });
    expect(r).toMatchObject({ ok: false, cancelled: true });
  });
});

describe("requestReview: OpenAI-compatible providers", () => {
  it("posts a chat completion with the system prompt and the chapter", async () => {
    const fetchMock = vi.fn(async () => json({ choices: [{ message: { content: "[]" }, finish_reason: "stop" }] }));
    const r = await requestReview(endpoint("openrouter", "vendor/model"), REQ, { fetch: fetchMock as unknown as typeof fetch });
    expect(r).toEqual({ ok: true, text: "[]" });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer key-123");
    expect(headers["X-Title"]).toBe("Flaire");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("vendor/model");
    expect(body.messages).toEqual([
      { role: "system", content: "SYSTEM" },
      { role: "user", content: "CHAPTER\n\nINSTRUCTION" },
    ]);
  });

  it("sends no Authorization header without a key (Ollama)", async () => {
    const fetchMock = vi.fn(async () => json({ choices: [{ message: { content: "[]" } }] }));
    await requestReview(endpoint("ollama", "llama3", undefined, ""), REQ, { fetch: fetchMock as unknown as typeof fetch });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:11434/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it.each([
    [401, /rejected the API key/],
    [404, /could not find model "m"/],
    [429, /Rate limit/],
    [500, /OpenAI error 500: boom/],
  ])("explains HTTP %i", async (status, message) => {
    const fetchMock = async () => json({ error: { message: "boom" } }, status);
    const r = await requestReview(endpoint("openai", "m"), REQ, { fetch: fetchMock as unknown as typeof fetch });
    expect(!r.ok && r.error).toMatch(message);
  });

  it("explains network errors, cut-off and empty replies", async () => {
    const down = await requestReview(endpoint("openai", "m"), REQ, {
      fetch: (async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch,
    });
    expect(!down.ok && down.error).toMatch(/Could not reach https:\/\/api\.openai\.com\/v1/);

    const cut = await requestReview(endpoint("openai", "m"), REQ, {
      fetch: (async () => json({ choices: [{ message: { content: "[{" }, finish_reason: "length" }] })) as unknown as typeof fetch,
    });
    expect(!cut.ok && cut.error).toMatch(/cut off/);

    const empty = await requestReview(endpoint("openai", "m"), REQ, {
      fetch: (async () => json({ choices: [] })) as unknown as typeof fetch,
    });
    expect(!empty.ok && empty.error).toMatch(/empty reply/);
  });
});

describe("prompts", () => {
  it("puts the editorial guide and the reply format in the shared system prompt", () => {
    const system = buildSystemPrompt();
    expect(system).toContain("# AGENT_EDITOR.md");
    expect(system).toContain("# HOW TO REPLY");
    expect(system).toContain('"issues"');
  });

  it("adds the tool's own guide to the instruction", () => {
    const story = buildToolInstruction("story");
    expect(story).toContain("PASS 1 — Story & Structure");
    expect(story).toContain("# STORY.md");
    expect(buildToolInstruction("grammar")).toContain("# GRAMMAR.md");
  });

  it("includes the book summary when there is one", () => {
    expect(buildChapterMessage({ content: "Text", fileName: "ch1.md", bookSummary: "A lighthouse story." }))
      .toBe('<book_summary file="SUMMARY.md">\nA lighthouse story.\n</book_summary>\n\n<chapter file="ch1.md">\nText\n</chapter>');
    expect(buildChapterMessage({ content: "Text" })).toContain("no SUMMARY.md");
  });
});
