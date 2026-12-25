import { t } from "../i18n";
import { maskNonProse } from "../spellcheck/checker";

/** What the author configured in Settings → LanguageTool. */
export interface LtConfig {
  /** Empty = languagetool.org (free, or Premium when a username and key are set) */
  url: string;
  username: string;
  apiKey: string;
  /** A LanguageTool language code, or "auto" */
  language: string;
  /** English variant preferred when the language is detected automatically */
  preferredVariant: string;
}

export type LtService = "free" | "premium" | "custom";

export interface LtEndpoint {
  url: string;
  service: LtService;
  label: string;
  /** Characters per request; the free service accepts 20 KB */
  maxChars: number;
}

export const FREE_URL = "https://api.languagetool.org/v2/check";
export const PREMIUM_URL = "https://api.languagetoolplus.com/v2/check";

/** Every language LanguageTool's public service checks (its /v2/languages), "auto" first. */
export const LT_LANGUAGES: string[] = [
  "auto",
  "ar", "ast-ES", "be-BY", "br-FR", "ca-ES", "ca-ES-valencia", "ca-ES-balear", "zh-CN", "crh-UA", "da-DK", "nl", "nl-BE",
  "en-US", "en-GB", "en-AU", "en-CA", "en-NZ", "en-ZA", "eo", "fr", "fr-CA", "fr-CH", "fr-BE", "gl-ES",
  "de-DE", "de-AT", "de-CH", "el-GR", "ga-IE", "it", "ja-JP", "km-KH", "nb", "fa", "pl-PL",
  "pt-PT", "pt-BR", "pt-AO", "pt-MZ", "ro-RO", "ru-RU", "sk-SK", "sl-SI", "es", "es-AR", "sv", "tl-PH", "ta-IN", "uk-UA",
];

/** Variants LanguageTool accepts as preferredVariants when it detects the language itself. */
const LT_VARIANTS = new Set(["en-US", "en-GB", "en-AU", "en-CA", "en-NZ", "en-ZA", "de-DE", "de-AT", "de-CH", "pt-PT", "pt-BR", "pt-AO", "pt-MZ", "ca-ES", "ca-ES-valencia"]);

function hasAccount(cfg: LtConfig): boolean {
  return cfg.username.trim() !== "" && cfg.apiKey.trim() !== "";
}

/** Accept a bare host, ".../v2" or the full ".../v2/check" URL. */
export function normalizeCheckUrl(url: string): string {
  const u = url.trim().replace(/\/+$/, "");
  if (/\/v2\/check$/.test(u)) return u;
  if (/\/v2$/.test(u)) return `${u}/check`;
  return `${u}/v2/check`;
}

export function resolveLtEndpoint(cfg: LtConfig): LtEndpoint {
  if (cfg.url.trim()) {
    const url = normalizeCheckUrl(cfg.url);
    if (url.includes("languagetoolplus.com")) return { url, service: "premium", label: "LanguageTool Premium", maxChars: 60000 };
    if (url.includes("api.languagetool.org")) return { url, service: "free", label: t("lt.free"), maxChars: 15000 };
    let host = url;
    try {
      host = new URL(url).host;
    } catch {
      // keep the URL as written
    }
    return { url, service: "custom", label: t("lt.server", { host }), maxChars: 60000 };
  }
  return hasAccount(cfg)
    ? { url: PREMIUM_URL, service: "premium", label: "LanguageTool Premium", maxChars: 60000 }
    : { url: FREE_URL, service: "free", label: t("lt.free"), maxChars: 15000 };
}

export type AnnotationPart = { text: string } | { markup: string; interpretAs?: string };

const LINE_MARKER = /^([ \t]*)(#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+|\d+[.)][ \t]+)/gm;
const EMPHASIS = /(\*\*|__|\*|_|~~)(?=\S)|(?<=\S)(\*\*|__|\*|_|~~)/g;

/**
 * Split Markdown into prose and markup so LanguageTool checks only the prose. Offsets in
 * LanguageTool's reply refer to the whole text, markup included, so they map 1:1 to the editor.
 */
export function buildAnnotation(text: string): AnnotationPart[] {
  const markup = markupMask(text);
  const parts: AnnotationPart[] = [];
  let i = 0;
  while (i < text.length) {
    let j = i;
    while (j < text.length && markup[j] === markup[i]) j++;
    const chunk = text.slice(i, j);
    if (markup[i]) {
      // Keep paragraph breaks hidden inside markup visible to the checker
      const newlines = chunk.replace(/[^\n]/g, "");
      parts.push(newlines ? { markup: chunk, interpretAs: newlines } : { markup: chunk });
    } else {
      parts.push({ text: chunk });
    }
    i = j;
  }
  return parts;
}

/** 1 for each character of Markdown syntax, code, links or URLs; 0 for prose. */
export function markupMask(text: string): Uint8Array {
  const markup = new Uint8Array(text.length);
  const masked = maskNonProse(text);
  for (let i = 0; i < text.length; i++) {
    if (masked[i] !== text[i]) markup[i] = 1;
  }
  const mark = (re: RegExp, group: number) => {
    for (const m of text.matchAll(re)) {
      const g = m[group] ?? m[group + 1];
      if (!g) continue;
      const start = (m.index ?? 0) + m[0].length - g.length;
      for (let i = start; i < start + g.length; i++) markup[i] = 1;
    }
  };
  mark(LINE_MARKER, 2);
  // Emphasis markers: either group is the marker
  for (const m of text.matchAll(EMPHASIS)) {
    const start = m.index ?? 0;
    for (let i = start; i < start + m[0].length; i++) markup[i] = 1;
  }

  return markup;
}

export interface LtMatch {
  message: string;
  shortMessage?: string;
  offset: number;
  length: number;
  replacements: { value: string }[];
  rule: {
    id: string;
    description?: string;
    issueType?: string;
    category?: { id?: string; name?: string };
  };
}

export type LtReply = { ok: true; matches: LtMatch[] } | { ok: false; error: string; cancelled?: boolean };

type FetchLike = typeof globalThis.fetch;

export async function checkWithLanguageTool(
  text: string,
  cfg: LtConfig,
  fetchImpl: FetchLike,
  signal?: AbortSignal,
): Promise<LtReply> {
  const endpoint = resolveLtEndpoint(cfg);
  const language = cfg.language.trim() || "auto";
  const params = new URLSearchParams();
  params.set("data", JSON.stringify({ annotation: buildAnnotation(text) }));
  params.set("language", language);
  if (language === "auto" && cfg.preferredVariant && LT_VARIANTS.has(cfg.preferredVariant)) params.set("preferredVariants", cfg.preferredVariant);
  if (hasAccount(cfg)) {
    params.set("username", cfg.username.trim());
    params.set("apiKey", cfg.apiKey.trim());
  }

  let res: Response;
  try {
    res = await fetchImpl(endpoint.url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: params.toString(),
      signal,
    });
  } catch (e) {
    if (signal?.aborted || (e instanceof DOMException && e.name === "AbortError")) {
      return { ok: false, error: t("common.cancelled"), cancelled: true };
    }
    return { ok: false, error: t("common.unreachable", { target: endpoint.label }) };
  }

  const raw = await res.text().catch(() => "");
  if (!res.ok) {
    const detail = raw.replace(/^Error:\s*/i, "").trim().slice(0, 200);
    if (res.status === 401 || res.status === 403) {
      return { ok: false, error: t("lt.badKey") };
    }
    if (res.status === 429) {
      return { ok: false, error: t("lt.rateLimit") };
    }
    if (res.status === 413) return { ok: false, error: t("lt.tooLong") };
    return { ok: false, error: `${t("lt.error", { status: res.status })}${detail ? `: ${detail}` : ""}` };
  }

  try {
    const body = JSON.parse(raw) as { matches?: LtMatch[] };
    return { ok: true, matches: Array.isArray(body.matches) ? body.matches : [] };
  } catch {
    return { ok: false, error: t("lt.unexpected") };
  }
}
