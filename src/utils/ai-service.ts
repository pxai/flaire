export type AiTool = "grammar" | "show-dont-tell" | "character" | "conflict" | "engagement";

export type AiResult = { ok: true; feedback: string } | { ok: false; error: string };

export async function queryAiTool(
  tool: AiTool,
  content: string,
): Promise<AiResult> {
  await new Promise(r => setTimeout(r, 300));

  if (!content.trim()) {
    return { ok: false, error: "No content to analyze." };
  }

  const wordCount = content.trim().split(/\s+/).length;
  const responses: Record<AiTool, string> = {
    grammar: `Grammar analysis (${wordCount} words):\n\n• Check subject-verb agreement in long sentences\n• Review punctuation consistency\n• Consider active voice for stronger prose`,
    "show-dont-tell": `Show Don't Tell analysis (${wordCount} words):\n\n• Look for abstract adjectives that could be replaced with sensory details\n• Identify "telling" phrases like "he was angry" → show physical cues\n• Add concrete imagery to describe emotions`,
    character: `Character Development analysis (${wordCount} words):\n\n• Define each character's motivation more clearly\n• Show character growth through actions, not exposition\n• Add internal conflict to deepen characterization`,
    conflict: `Conflict Development analysis (${wordCount} words):\n\n• Ensure the central conflict is introduced early\n• Raise stakes progressively through the middle\n• Add subplots that challenge different aspects of the protagonist`,
    engagement: `Engagement analysis (${wordCount} words):\n\n• Vary sentence length for rhythm\n• Use questions or cliffhangers at chapter ends\n• Add sensory details to immerse the reader`,
  };

  return { ok: true, feedback: responses[tool] };
}
