import { checkWithLanguageTool, markupMask, resolveLtEndpoint, type LtConfig, type LtMatch } from "./client";

export type LtKind = "spelling" | "grammar" | "style";

/** A LanguageTool problem at an absolute position in the document. */
export interface LtIssue {
  from: number;
  to: number;
  /** The text the problem is about */
  actual: string;
  kind: LtKind;
  message: string;
  replacements: string[];
  ruleId: string;
  category: string;
}

export interface Paragraph {
  from: number;
  text: string;
}

/** Paragraphs separated by blank lines, with their offsets. */
export function splitParagraphs(doc: string): Paragraph[] {
  const out: Paragraph[] = [];
  const re = /\n[ \t]*\n/g;
  let start = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(doc))) {
    if (m.index > start) out.push({ from: start, text: doc.slice(start, m.index) });
    start = m.index + m[0].length;
  }
  if (start < doc.length) out.push({ from: start, text: doc.slice(start) });
  return out.filter(p => /\p{L}/u.test(p.text));
}

/** Matches per paragraph text, relative to the paragraph; reused while that paragraph is unchanged. */
export class LtCache {
  private map = new Map<string, LtMatch[]>();
  constructor(private limit = 2000) {}

  get(key: string): LtMatch[] | undefined {
    const v = this.map.get(key);
    if (v) {
      this.map.delete(key);
      this.map.set(key, v); // most recently used last
    }
    return v;
  }

  set(key: string, value: LtMatch[]): void {
    this.map.set(key, value);
    while (this.map.size > this.limit) this.map.delete(this.map.keys().next().value as string);
  }

  clear(): void {
    this.map.clear();
  }
}

export function kindOf(match: LtMatch): LtKind {
  const type = match.rule.issueType ?? "";
  const category = match.rule.category?.id ?? "";
  if (type === "misspelling" || category === "TYPOS") return "spelling";
  if (type === "style" || type === "locale-violation" || category === "STYLE" || category === "REDUNDANCY") return "style";
  return "grammar";
}

const SEPARATOR = "\n\n";

export type CheckDocumentResult = { ok: true; issues: LtIssue[] } | { ok: false; error: string; cancelled?: boolean; issues: LtIssue[] };

/**
 * Check a document, sending only paragraphs not checked before, batched into as few requests
 * as the service allows. On an error, issues from paragraphs already known are still returned.
 */
export async function checkDocument(
  doc: string,
  cfg: LtConfig,
  opts: { fetch: typeof globalThis.fetch; cache: LtCache; signal?: AbortSignal },
): Promise<CheckDocumentResult> {
  const endpoint = resolveLtEndpoint(cfg);
  const prefix = `${endpoint.url}|${cfg.language}|${cfg.preferredVariant}\u0000`;
  const paragraphs = splitParagraphs(doc);
  const missing = [...new Set(paragraphs.map(p => p.text).filter(t => !opts.cache.get(prefix + t)))];

  // Batch unchecked paragraphs up to the request size
  const batches: string[][] = [];
  let current: string[] = [];
  let size = 0;
  for (const text of missing) {
    if (current.length && size + SEPARATOR.length + text.length > endpoint.maxChars) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(text);
    size += (current.length > 1 ? SEPARATOR.length : 0) + text.length;
  }
  if (current.length) batches.push(current);

  let failure: { error: string; cancelled?: boolean } | null = null;
  for (const batch of batches) {
    const reply = await checkWithLanguageTool(batch.join(SEPARATOR), cfg, opts.fetch, opts.signal);
    if (!reply.ok) {
      failure = { error: reply.error, cancelled: reply.cancelled };
      break;
    }
    // Hand each match back to the paragraph it falls in
    let offset = 0;
    for (const text of batch) {
      const end = offset + text.length;
      const mask = markupMask(text);
      // Skipped markup leaves gaps (e.g. two spaces around inline code): drop matches touching it
      const touchesMarkup = (m: LtMatch) => mask.subarray(m.offset, m.offset + m.length).some(v => v === 1);
      const own = reply.matches
        .filter(m => m.offset >= offset && m.offset + m.length <= end)
        .map(m => ({ ...m, offset: m.offset - offset }))
        .filter(m => !touchesMarkup(m));
      opts.cache.set(prefix + text, own);
      offset = end + SEPARATOR.length;
    }
  }

  const issues: LtIssue[] = [];
  for (const p of paragraphs) {
    const matches = opts.cache.get(prefix + p.text);
    if (!matches) continue;
    for (const m of matches) {
      const from = p.from + m.offset;
      const to = from + m.length;
      issues.push({
        from,
        to,
        actual: doc.slice(from, to),
        kind: kindOf(m),
        message: m.message,
        replacements: m.replacements.map(r => r.value).filter(v => v !== undefined).slice(0, 5),
        ruleId: m.rule.id,
        category: m.rule.category?.name ?? "",
      });
    }
  }
  return failure ? { ok: false, ...failure, issues } : { ok: true, issues };
}
