import { t } from "../i18n";
/**
 * Which AI service the configured URL (or key) points at. Anthropic is called through its
 * official SDK; every other provider speaks the OpenAI-compatible chat-completions API.
 */
export type AiProviderId =
  | "anthropic"
  | "openrouter"
  | "openai"
  | "opencode"
  | "ollama"
  | "gemini"
  | "openai-compatible";

export interface AiProviderInfo {
  id: AiProviderId;
  label: string;
  /** Base URL used when the user leaves the URL empty (or for a bare host) */
  defaultUrl: string;
  /** Model used when the user leaves the model empty; null = the user must pick one */
  defaultModel: string | null;
  /** Placeholder shown in the model field */
  modelHint: string;
  needsKey: boolean;
}

export const PROVIDERS: Record<AiProviderId, AiProviderInfo> = {
  anthropic: {
    id: "anthropic",
    label: "Anthropic (Claude)",
    defaultUrl: "https://api.anthropic.com",
    defaultModel: "claude-opus-5-5",
    modelHint: "claude-opus-5-5",
    needsKey: true,
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    defaultUrl: "https://openrouter.ai/api/v1",
    defaultModel: null,
    modelHint: "provider/model, as listed on openrouter.ai/models",
    needsKey: true,
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    defaultUrl: "https://api.openai.com/v1",
    defaultModel: null,
    modelHint: "a model id from your OpenAI account",
    needsKey: true,
  },
  opencode: {
    id: "opencode",
    label: "OpenCode Zen",
    defaultUrl: "https://opencode.ai/zen/v1",
    defaultModel: null,
    modelHint: "a model id from opencode.ai/zen",
    needsKey: true,
  },
  ollama: {
    id: "ollama",
    label: "Ollama (local)",
    defaultUrl: "http://localhost:11434/v1",
    defaultModel: null,
    modelHint: "a model you have pulled, e.g. from `ollama list`",
    needsKey: false,
  },
  gemini: {
    id: "gemini",
    label: "Google Gemini",
    defaultUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: null,
    modelHint: "a Gemini model id",
    needsKey: true,
  },
  "openai-compatible": {
    id: "openai-compatible",
    label: "OpenAI-compatible server",
    defaultUrl: "",
    defaultModel: null,
    modelHint: "the model id your server expects",
    needsKey: false,
  },
};

/** Detect the provider from the URL, falling back to the key's prefix when the URL is empty. */
export function detectProvider(url: string, key = ""): AiProviderId | null {
  const u = url.trim().toLowerCase();
  if (!u) {
    const k = key.trim();
    if (k.startsWith("sk-ant-")) return "anthropic";
    if (k.startsWith("sk-or-")) return "openrouter";
    return null;
  }
  if (u.includes("anthropic.com")) return "anthropic";
  if (u.includes("openrouter.ai")) return "openrouter";
  if (u.includes("api.openai.com")) return "openai";
  if (u.includes("opencode.ai")) return "opencode";
  if (u.includes("generativelanguage.googleapis.com")) return "gemini";
  if (u.includes(":11434") || u.includes("ollama")) return "ollama";
  return "openai-compatible";
}

export interface AiEndpoint {
  provider: AiProviderInfo;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export type EndpointResult = { ok: true; endpoint: AiEndpoint } | { ok: false; error: string };

/** Where to set up the AI (a function: it follows the interface language) */
export const setupHint = () => t("aiErr.setupHint");

/** Turn the user's settings into a usable endpoint, or explain what is missing. */
export function resolveEndpoint(settings: { aiUrl: string; aiKey: string; aiModel: string }): EndpointResult {
  const id = detectProvider(settings.aiUrl, settings.aiKey);
  if (!id) return { ok: false, error: `${t("aiErr.noProvider")} ${setupHint()}` };

  const provider = PROVIDERS[id];
  const baseUrl = normalizeBaseUrl(settings.aiUrl.trim() || provider.defaultUrl, id);
  const apiKey = settings.aiKey.trim();
  const model = settings.aiModel.trim() || provider.defaultModel || "";

  if (provider.needsKey && !apiKey) {
    return { ok: false, error: `${t("aiErr.needsKey", { provider: provider.label })} ${setupHint()}` };
  }
  if (!model) {
    return { ok: false, error: `${t("aiErr.chooseModel", { provider: provider.label, hint: provider.modelHint })} ${setupHint()}` };
  }
  return { ok: true, endpoint: { provider, baseUrl, apiKey, model } };
}

/**
 * Accept what people paste: a full endpoint (".../chat/completions", ".../v1/messages") or a
 * bare host. The Anthropic SDK wants the host without "/v1"; OpenAI-style APIs want ".../v1".
 */
export function normalizeBaseUrl(url: string, id: AiProviderId): string {
  let u = url.trim().replace(/\/+$/, "");
  u = u.replace(/\/chat\/completions$/, "").replace(/\/v1\/messages$/, "/v1");
  if (id === "anthropic") return u.replace(/\/v1$/, "");
  if (id === "openrouter" && /^https?:\/\/openrouter\.ai$/.test(u)) return PROVIDERS.openrouter.defaultUrl;
  if (id === "openai" && /^https?:\/\/api\.openai\.com$/.test(u)) return PROVIDERS.openai.defaultUrl;
  if (id === "ollama" && /:11434$/.test(u)) return `${u}/v1`;
  return u;
}
