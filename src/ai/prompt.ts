import { AI_PROMPTS } from "../data/ai-prompts";

export type AiTool = "story" | "character" | "immersion" | "dialogue" | "pacing" | "style" | "grammar";

export interface AiToolInfo {
  id: AiTool;
  label: string;
  /** Guide in docs/flaire */
  guide: string;
  /** Heading of the matching pass in AGENT_EDITOR.md */
  pass: string;
}

export const AI_TOOLS: AiToolInfo[] = [
  { id: "story", label: "Story", guide: "STORY", pass: "PASS 1 — Story & Structure" },
  { id: "character", label: "Character", guide: "CHARACTER", pass: "PASS 2 — Character & Conflict" },
  { id: "immersion", label: "Immersion", guide: "IMMERSION", pass: "PASS 3 — Show vs Tell & Immersion" },
  { id: "dialogue", label: "Dialogue", guide: "DIALOGUE", pass: "PASS 4 — Dialogue" },
  { id: "pacing", label: "Pacing", guide: "PACING", pass: "PASS 5 — Pacing & Engagement" },
  { id: "style", label: "Style", guide: "STYLE", pass: "PASS 6 — Prose & Style" },
  { id: "grammar", label: "Grammar", guide: "GRAMMAR", pass: "PASS 7 — Grammar & Technical Issues" },
];

export function getTool(id: AiTool): AiToolInfo {
  return AI_TOOLS.find(t => t.id === id) ?? AI_TOOLS[0];
}

function guideText(name: string): string {
  return AI_PROMPTS.find(p => p.name === name)?.content.trim() ?? "";
}

const OUTPUT_RULES = `# HOW TO REPLY

Reply with one JSON object and nothing else (no prose, no Markdown fence):

{
  "summary": "<two or three sentences: the overall verdict for this pass>",
  "issues": [ <objects in the OUTPUT FORMAT above> ]
}

The editor underlines each "extract" in the author's text, so:
- Copy every "extract" character for character from the chapter, including punctuation. Never paraphrase or translate it.
- Keep it short: one sentence or phrase of up to about 15 words. For a longer passage use "<first few words> ... <last few words>", both parts copied exactly.
- Pick an extract that occurs only once in the chapter.
- Use "entire chapter" only when the issue cannot be tied to a passage.
- Write "issue" and "suggestion" in the same language as the chapter.
- Order issues as they appear in the chapter. Return at most 25, the most useful first if you must choose.
- If this pass does not apply to the chapter, or finds nothing worth changing, return an empty "issues" list and say why in "summary".`;

/**
 * The system prompt is the same for every tool, so a provider that caches prompts reuses it
 * (with the chapter) when the author runs several tools on one chapter.
 */
export function buildSystemPrompt(): string {
  return [
    "You are Flaire's editorial assistant. An author is revising a book manuscript in the Flaire editor and has asked for one focused revision pass on the file they have open.",
    "Follow the editorial guidance below. It describes all seven passes; the author's message says which one to run now.",
    guideText("AGENT_EDITOR"),
    OUTPUT_RULES,
  ].join("\n\n");
}

export interface ChapterContext {
  /** File name shown to the model, if the document is saved */
  fileName?: string | null;
  content: string;
  /** Contents of the book's SUMMARY.md, if there is one */
  bookSummary?: string | null;
}

export function buildChapterMessage(ctx: ChapterContext): string {
  const summary = ctx.bookSummary?.trim()
    ? `<book_summary file="SUMMARY.md">\n${ctx.bookSummary.trim()}\n</book_summary>`
    : "<book_summary>The book has no SUMMARY.md. Judge the chapter on its own and do not invent facts about the rest of the book.</book_summary>";
  const name = ctx.fileName ? ` file="${ctx.fileName.replace(/"/g, "'")}"` : "";
  return `${summary}\n\n<chapter${name}>\n${ctx.content}\n</chapter>`;
}

export function buildToolInstruction(id: AiTool): string {
  const tool = getTool(id);
  return [
    `Run ${tool.pass} (${tool.label}) on the chapter above, and only that pass.`,
    `Use ${tool.guide}.md as the detailed standard for this pass:`,
    `<guide file="${tool.guide}.md">\n${guideText(tool.guide)}\n</guide>`,
    "Ignore the guide's own output format; reply only with the JSON object described in HOW TO REPLY.",
  ].join("\n\n");
}
