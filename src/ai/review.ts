import { t } from "../i18n";
import { readTextFile } from "@tauri-apps/plugin-fs";
import { findProjectRoot } from "../spellcheck/dictionaries";
import { requestReview, type ReviewOptions } from "./client";
import { parseFeedback, isWholeChapter, locateExtract, type AiFeedbackItem } from "./feedback";
import { buildChapterMessage, buildSystemPrompt, buildToolInstruction, type AiTool } from "./prompt";
import { resolveEndpoint } from "./providers";
import type { AiMark } from "./extension";

export interface AiIssue extends AiFeedbackItem {
  id: string;
}

export interface AiReview {
  tool: AiTool;
  providerLabel: string;
  model: string;
  summary: string;
  issues: AiIssue[];
}

export type ReviewResult = { ok: true; review: AiReview } | { ok: false; error: string; cancelled?: boolean; needsSetup?: boolean };

export interface ReviewInput {
  tool: AiTool;
  content: string;
  filePath: string | null;
  settings: { aiUrl: string; aiKey: string; aiModel: string };
}

let counter = 0;

/** Ask the configured AI provider for one revision pass over a document. */
export async function runReview(input: ReviewInput, opts: ReviewOptions = {}): Promise<ReviewResult> {
  if (!input.content.trim()) return { ok: false, error: t("aiErr.noText") };

  const resolved = resolveEndpoint(input.settings);
  if (!resolved.ok) return { ok: false, error: resolved.error, needsSetup: true };
  const { endpoint } = resolved;

  const reply = await requestReview(
    endpoint,
    {
      system: buildSystemPrompt(),
      chapter: buildChapterMessage({
        fileName: input.filePath?.split(/[\\/]/).pop() ?? null,
        content: input.content,
        bookSummary: input.filePath ? await readBookSummary(input.filePath) : null,
      }),
      instruction: buildToolInstruction(input.tool),
    },
    opts,
  );
  if (!reply.ok) return reply;

  const parsed = parseFeedback(reply.text);
  if (!parsed.ok) return parsed;

  const run = ++counter;
  return {
    ok: true,
    review: {
      tool: input.tool,
      providerLabel: endpoint.provider.label,
      model: endpoint.model,
      summary: parsed.feedback.summary,
      issues: parsed.feedback.items.map((item, i) => ({ ...item, id: `ai-${run}-${i}` })),
    },
  };
}

/** The book's SUMMARY.md (AGENT_EDITOR.md asks for it), if the project has one. */
async function readBookSummary(filePath: string): Promise<string | null> {
  try {
    const root = await findProjectRoot(filePath);
    return await readTextFile(`${root.replace(/\/+$/, "")}/SUMMARY.md`);
  } catch {
    return null;
  }
}

/**
 * Place each issue on its passage in the current text. Issues are in reading order, so each
 * search starts after the previous match, which picks the right one of repeated phrases.
 */
export function locateIssues(content: string, issues: AiIssue[]): { marks: AiMark[]; missing: Set<string> } {
  const marks: AiMark[] = [];
  const missing = new Set<string>();
  let cursor = 0;
  for (const issue of issues) {
    if (isWholeChapter(issue.extract)) continue;
    const range = locateExtract(content, issue.extract, cursor) ?? locateExtract(content, issue.extract, 0);
    if (!range) {
      missing.add(issue.id);
      continue;
    }
    cursor = range.from;
    marks.push({ id: issue.id, from: range.from, to: range.to, severity: issue.severity });
  }
  return { marks, missing };
}
