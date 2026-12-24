/**
 * The review format defined in docs/flaire/AGENT_EDITOR.md ("OUTPUT FORMAT"), parsed leniently
 * because not every provider can enforce a JSON schema.
 */
export type AiSeverity = "low" | "medium" | "high";

export const AI_CATEGORIES = [
  "structure", "character", "conflict", "show_vs_tell", "dialogue",
  "pacing", "prose", "grammar", "immersion", "other",
] as const;
export type AiCategory = (typeof AI_CATEGORIES)[number];

export interface AiFeedbackItem {
  extract: string;
  issue: string;
  category: AiCategory;
  severity: AiSeverity;
  suggestion: string;
}

export interface AiFeedback {
  summary: string;
  items: AiFeedbackItem[];
}

/** JSON schema for providers that support structured output (Anthropic). */
export const FEEDBACK_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    issues: {
      type: "array",
      items: {
        type: "object",
        properties: {
          extract: { type: "string" },
          issue: { type: "string" },
          category: { type: "string", enum: [...AI_CATEGORIES] },
          severity: { type: "string", enum: ["low", "medium", "high"] },
          suggestion: { type: "string" },
        },
        required: ["extract", "issue", "category", "severity", "suggestion"],
        additionalProperties: false,
      },
    },
  },
  required: ["summary", "issues"],
  additionalProperties: false,
} as const;

export type ParseResult = { ok: true; feedback: AiFeedback } | { ok: false; error: string };

export function parseFeedback(text: string): ParseResult {
  const json = extractJson(text);
  if (json === undefined) {
    return { ok: false, error: "The AI reply was not in the expected format. Try again, or try another model." };
  }

  let summary = "";
  let rawItems: unknown[] = [];
  if (Array.isArray(json)) {
    rawItems = json;
  } else if (json && typeof json === "object") {
    const obj = json as Record<string, unknown>;
    summary = typeof obj.summary === "string" ? obj.summary.trim() : "";
    const list = obj.issues ?? obj.items ?? obj.feedback;
    if (Array.isArray(list)) rawItems = list;
  }

  const items = rawItems.map(toItem).filter((i): i is AiFeedbackItem => i !== null);
  return { ok: true, feedback: { summary, items } };
}

function toItem(raw: unknown): AiFeedbackItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const issue = str(r.issue) || str(r.problem) || str(r.comment);
  if (!issue) return null;

  const severity = str(r.severity).toLowerCase();
  const category = str(r.category).toLowerCase().replace(/[\s-]+/g, "_");
  return {
    extract: str(r.extract) || str(r.quote) || "entire chapter",
    issue,
    category: (AI_CATEGORIES as readonly string[]).includes(category) ? (category as AiCategory) : "other",
    severity: severity === "high" || severity === "low" ? severity : "medium",
    suggestion: str(r.suggestion) || str(r.correction),
  };
}

/** Find the JSON value in a reply that may wrap it in prose or a ```json fence. */
function extractJson(text: string): unknown {
  const candidates: string[] = [];
  const trimmed = text.trim();
  candidates.push(trimmed);
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fence) candidates.push(fence[1].trim());
  // Try the outermost value first: an array of objects starts with "[" before any "{"
  const pairs = [["{", "}"], ["[", "]"]]
    .map(([open, close]) => ({ a: trimmed.indexOf(open), b: trimmed.lastIndexOf(close) }))
    .filter(({ a, b }) => a !== -1 && b > a)
    .sort((x, y) => x.a - y.a);
  for (const { a, b } of pairs) candidates.push(trimmed.slice(a, b + 1));
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch {
      // try the next candidate
    }
  }
  return undefined;
}

export function isWholeChapter(extract: string): boolean {
  return /^(the )?(entire|whole) chapter$/i.test(extract.trim().replace(/[."']/g, ""));
}

/**
 * Locate an extract in the document. Extracts are either a verbatim passage or
 * "starting words ... ending words". Quote styles, dashes, whitespace and case are forgiven.
 */
export function locateExtract(doc: string, extract: string, from = 0): { from: number; to: number } | null {
  const ex = stripQuotes(extract.trim());
  if (!ex || isWholeChapter(ex)) return null;

  const { text, map } = normalizeWithMap(doc);
  const find = (needle: string, start: number): number => {
    const n = normalize(needle);
    if (!n) return -1;
    return text.indexOf(n, start);
  };
  const startIdx = Math.max(0, map.findIndex(i => i >= from));
  const span = (a: number, len: number) => ({ from: map[a], to: map[a + len - 1] + 1 });

  const whole = find(ex, startIdx);
  if (whole !== -1) return span(whole, normalize(ex).length);

  const parts = ex.split(/\s*(?:\.\.\.|…)\s*/).filter(p => p.trim().length > 0);
  if (parts.length >= 2) {
    const first = parts[0];
    const last = parts[parts.length - 1];
    const a = find(first, startIdx);
    if (a !== -1) {
      const b = find(last, a + normalize(first).length);
      // Keep a "start ... end" range within a sensible distance (a few paragraphs)
      if (b !== -1 && b - a < 4000) return span(a, b - a + normalize(last).length);
      return span(a, normalize(first).length);
    }
  }
  return null;
}

function stripQuotes(s: string): string {
  return s.replace(/^["“”'‘’]+|["“”'‘’]+$/g, "").trim();
}

const CHAR_MAP: Record<string, string> = {
  "“": '"', "”": '"', "„": '"', "«": '"', "»": '"',
  "‘": "'", "’": "'", "‚": "'",
  "—": "-", "–": "-", "…": "...",
};

function normalizeChar(c: string): string {
  return (CHAR_MAP[c] ?? c).toLowerCase();
}

function normalize(s: string): string {
  return normalizeWithMap(s).text;
}

/** Normalized text plus, for each of its characters, the index in the original string. */
function normalizeWithMap(s: string): { text: string; map: number[] } {
  let text = "";
  const map: number[] = [];
  let lastWasSpace = true; // trims leading whitespace
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (/\s/.test(c)) {
      if (!lastWasSpace) {
        text += " ";
        map.push(i);
        lastWasSpace = true;
      }
      continue;
    }
    lastWasSpace = false;
    for (const ch of normalizeChar(c)) {
      text += ch;
      map.push(i);
    }
  }
  if (text.endsWith(" ")) {
    text = text.slice(0, -1);
    map.pop();
  }
  return { text, map };
}
