import Anthropic from "@anthropic-ai/sdk";
import { isTauri } from "@tauri-apps/api/core";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import type { AiEndpoint } from "./providers";
import { FEEDBACK_SCHEMA } from "./feedback";

export interface ReviewRequest {
  system: string;
  /** Book summary + chapter: identical across tools, so it is cached where possible */
  chapter: string;
  /** The pass to run */
  instruction: string;
}

export type ReviewReply = { ok: true; text: string } | { ok: false; error: string; cancelled?: boolean };

type FetchLike = typeof globalThis.fetch;

/**
 * In the desktop app requests go through Tauri's HTTP plugin (sent from Rust), so providers
 * that don't allow browser origins, like a local Ollama server, still work.
 */
export function defaultFetch(): FetchLike {
  return isTauri() ? (tauriFetch as FetchLike) : globalThis.fetch.bind(globalThis);
}

export interface ReviewOptions {
  fetch?: FetchLike;
  signal?: AbortSignal;
}

export async function requestReview(
  endpoint: AiEndpoint,
  req: ReviewRequest,
  opts: ReviewOptions = {},
): Promise<ReviewReply> {
  const fetchImpl = opts.fetch ?? defaultFetch();
  if (endpoint.provider.id === "anthropic") return requestAnthropic(endpoint, req, fetchImpl, opts.signal);
  return requestOpenAiCompatible(endpoint, req, fetchImpl, opts.signal);
}

/** Current models: adaptive thinking with an effort level, and JSON schema output. */
const MODERN_CLAUDE = /^claude-(opus-(4-[5-9]|5)|sonnet-(4-6|5)|haiku-5|fable|mythos)/;
/** Models that accept server-side refusal fallbacks (`fallbacks: "default"`). */
const FALLBACK_MODELS = /^claude-(opus-5|fable-5-[12]|sonnet-5-5)/;

async function requestAnthropic(
  endpoint: AiEndpoint,
  req: ReviewRequest,
  fetchImpl: FetchLike,
  signal?: AbortSignal,
): Promise<ReviewReply> {
  const client = new Anthropic({
    apiKey: endpoint.apiKey,
    baseURL: endpoint.baseUrl,
    fetch: fetchImpl,
    // Desktop app: the key is the author's own, kept on their machine and sent only to the API.
    dangerouslyAllowBrowser: true,
  });
  const modern = MODERN_CLAUDE.test(endpoint.model);

  try {
    const stream = client.beta.messages.stream(
      {
        model: endpoint.model,
        max_tokens: 32000,
        system: req.system,
        messages: [{
          role: "user",
          content: [
            { type: "text", text: req.chapter, cache_control: { type: "ephemeral" } },
            { type: "text", text: req.instruction },
          ],
        }],
        ...(modern
          ? { output_config: { effort: "medium", format: { type: "json_schema", schema: FEEDBACK_SCHEMA } } }
          : {}),
        ...(FALLBACK_MODELS.test(endpoint.model)
          ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
          : {}),
      },
      { signal },
    );
    const message = await stream.finalMessage();

    if (message.stop_reason === "refusal") {
      return { ok: false, error: "The model declined to review this text." };
    }
    const text = message.content
      .map(b => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    if (message.stop_reason === "max_tokens") {
      return { ok: false, error: "The AI reply was cut off before it finished. Try again on a shorter file." };
    }
    if (!text) return { ok: false, error: "The AI returned an empty reply." };
    return { ok: true, text };
  } catch (e) {
    return anthropicError(e, endpoint);
  }
}

function anthropicError(e: unknown, endpoint: AiEndpoint): ReviewReply {
  if (e instanceof Anthropic.APIUserAbortError) return { ok: false, error: "Cancelled.", cancelled: true };
  if (e instanceof Anthropic.AuthenticationError) return { ok: false, error: "Anthropic rejected the API key. Check it in Settings." };
  if (e instanceof Anthropic.PermissionDeniedError) return { ok: false, error: "This API key is not allowed to use that model." };
  if (e instanceof Anthropic.NotFoundError) return { ok: false, error: `Model "${endpoint.model}" was not found. Check the model in Settings.` };
  if (e instanceof Anthropic.RateLimitError) return { ok: false, error: "Rate limit reached. Wait a moment and try again." };
  if (e instanceof Anthropic.APIConnectionError) return { ok: false, error: `Could not reach ${endpoint.baseUrl}. Check the URL and your connection.` };
  if (e instanceof Anthropic.APIError) return { ok: false, error: `Anthropic API error ${e.status ?? ""}: ${e.message}`.trim() };
  return { ok: false, error: e instanceof Error ? e.message : String(e) };
}

interface ChatCompletion {
  choices?: { message?: { content?: string | null }; finish_reason?: string }[];
  error?: { message?: string } | string;
}

async function requestOpenAiCompatible(
  endpoint: AiEndpoint,
  req: ReviewRequest,
  fetchImpl: FetchLike,
  signal?: AbortSignal,
): Promise<ReviewReply> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (endpoint.apiKey) headers.Authorization = `Bearer ${endpoint.apiKey}`;
  if (endpoint.provider.id === "openrouter") {
    headers["HTTP-Referer"] = "https://pxai.github.io/flaire/";
    headers["X-Title"] = "Flaire";
  }

  let res: Response;
  try {
    res = await fetchImpl(`${endpoint.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      signal,
      body: JSON.stringify({
        model: endpoint.model,
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: `${req.chapter}\n\n${req.instruction}` },
        ],
      }),
    });
  } catch (e) {
    if (signal?.aborted || (e instanceof DOMException && e.name === "AbortError")) {
      return { ok: false, error: "Cancelled.", cancelled: true };
    }
    return { ok: false, error: `Could not reach ${endpoint.baseUrl}. Check the URL and your connection.` };
  }

  let body: ChatCompletion | null = null;
  const raw = await res.text().catch(() => "");
  try {
    body = JSON.parse(raw) as ChatCompletion;
  } catch {
    body = null;
  }

  if (!res.ok) {
    const label = endpoint.provider.label;
    const detail = typeof body?.error === "string" ? body.error : body?.error?.message ?? raw.slice(0, 200);
    if (res.status === 401 || res.status === 403) return { ok: false, error: `${label} rejected the API key. Check it in Settings.` };
    if (res.status === 404) return { ok: false, error: `${label} could not find model "${endpoint.model}" or the URL. ${detail}`.trim() };
    if (res.status === 429) return { ok: false, error: "Rate limit reached. Wait a moment and try again." };
    return { ok: false, error: `${label} error ${res.status}: ${detail}`.trim() };
  }

  const choice = body?.choices?.[0];
  const text = choice?.message?.content?.trim() ?? "";
  if (choice?.finish_reason === "length") {
    return { ok: false, error: "The AI reply was cut off before it finished. Try again on a shorter file." };
  }
  if (!text) return { ok: false, error: "The AI returned an empty reply." };
  return { ok: true, text };
}
