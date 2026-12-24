import { describe, it, expect } from "vitest";
import { detectProvider, resolveEndpoint, normalizeBaseUrl, PROVIDERS } from "../ai/providers";

describe("detectProvider", () => {
  it.each([
    ["https://api.anthropic.com", "anthropic"],
    ["https://api.anthropic.com/v1/messages", "anthropic"],
    ["https://openrouter.ai/api/v1", "openrouter"],
    ["https://api.openai.com/v1", "openai"],
    ["https://opencode.ai/zen/v1", "opencode"],
    ["https://generativelanguage.googleapis.com/v1beta/openai", "gemini"],
    ["http://localhost:11434", "ollama"],
    ["http://my-ollama.lan/v1", "ollama"],
    ["http://localhost:1234/v1", "openai-compatible"],
    ["https://llm.example.com/v1", "openai-compatible"],
  ])("%s → %s", (url, id) => {
    expect(detectProvider(url)).toBe(id);
  });

  it("is case-insensitive and ignores whitespace", () => {
    expect(detectProvider("  HTTPS://API.ANTHROPIC.COM  ")).toBe("anthropic");
  });

  it("falls back to the key prefix when the URL is empty", () => {
    expect(detectProvider("", "sk-ant-abc")).toBe("anthropic");
    expect(detectProvider("", "sk-or-v1-abc")).toBe("openrouter");
    expect(detectProvider("", "sk-proj-abc")).toBeNull();
    expect(detectProvider("", "")).toBeNull();
  });
});

describe("normalizeBaseUrl", () => {
  it("strips /v1 for the Anthropic SDK", () => {
    expect(normalizeBaseUrl("https://api.anthropic.com/v1/", "anthropic")).toBe("https://api.anthropic.com");
    expect(normalizeBaseUrl("https://api.anthropic.com/v1/messages", "anthropic")).toBe("https://api.anthropic.com");
  });

  it("accepts a pasted chat-completions endpoint", () => {
    expect(normalizeBaseUrl("https://openrouter.ai/api/v1/chat/completions", "openrouter")).toBe("https://openrouter.ai/api/v1");
  });

  it("expands bare hosts", () => {
    expect(normalizeBaseUrl("https://openrouter.ai", "openrouter")).toBe("https://openrouter.ai/api/v1");
    expect(normalizeBaseUrl("https://api.openai.com", "openai")).toBe("https://api.openai.com/v1");
    expect(normalizeBaseUrl("http://localhost:11434", "ollama")).toBe("http://localhost:11434/v1");
  });
});

describe("resolveEndpoint", () => {
  it("uses Claude Opus 5.5 by default for Anthropic", () => {
    const r = resolveEndpoint({ aiUrl: "https://api.anthropic.com", aiKey: "sk-ant-x", aiModel: "" });
    expect(r.ok && r.endpoint.model).toBe("claude-opus-5-5");
    expect(r.ok && r.endpoint.baseUrl).toBe("https://api.anthropic.com");
  });

  it("uses the provider's default URL when only a key is given", () => {
    const r = resolveEndpoint({ aiUrl: "", aiKey: "sk-or-v1-x", aiModel: "some/model" });
    expect(r.ok && r.endpoint.baseUrl).toBe(PROVIDERS.openrouter.defaultUrl);
  });

  it("asks for setup when nothing is configured", () => {
    const r = resolveEndpoint({ aiUrl: "", aiKey: "", aiModel: "" });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/Settings/);
  });

  it("requires a key for hosted providers but not for Ollama", () => {
    const hosted = resolveEndpoint({ aiUrl: "https://api.openai.com/v1", aiKey: "", aiModel: "m" });
    expect(!hosted.ok && hosted.error).toMatch(/API key/);
    const local = resolveEndpoint({ aiUrl: "http://localhost:11434", aiKey: "", aiModel: "llama" });
    expect(local.ok).toBe(true);
  });

  it("requires a model when the provider has no default", () => {
    const r = resolveEndpoint({ aiUrl: "https://openrouter.ai/api/v1", aiKey: "k", aiModel: " " });
    expect(!r.ok && r.error).toMatch(/Choose a model/);
  });
});
