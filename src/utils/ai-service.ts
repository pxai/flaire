export type AiTool = "story" | "character" | "immersion" | "dialogue" | "pacing" | "style" | "grammar";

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
    story: `Story analysis (${wordCount} words):\n\n• Stakes: Are the consequences of failure clear and meaningful?\n• Tension: Does each scene escalate or release pressure intentionally?\n• Purpose: Does every scene advance character, plot, or theme?\n• Progression: Do events build logically toward the climax?`,

    character: `Character analysis (${wordCount} words):\n\n• Desire: What does each character want, and why now?\n• Conflict: What internal and external forces oppose them?\n• Change: How do characters evolve across the arc?\n• Emotion: Are emotional beats shown through action and reaction?`,

    immersion: `Immersion analysis (${wordCount} words):\n\n• Show vs Tell: Replace abstract descriptions with sensory evidence\n• Sensory Detail: Engage sight, sound, smell, touch, and taste\n• Dramatization: Convert summary into scene with action and dialogue`,

    dialogue: `Dialogue analysis (${wordCount} words):\n\n• Voice: Does each character have a distinct speech pattern?\n• Subtext: What is unsaid but implied beneath the words?\n• Conflict: Does dialogue reveal tension between characters?`,

    pacing: `Pacing analysis (${wordCount} words):\n\n• Rhythm: Vary sentence and paragraph length for flow\n• Hooks: Do chapter and scene openings grab attention?\n• Momentum: Does each scene drive the reader forward?`,

    style: `Style analysis (${wordCount} words):\n\n• Clarity: Remove jargon, clichés, and vague language\n• Concision: Cut redundant words and tighten phrasing\n• Voice: Is the narrative voice consistent and distinctive?\n• Readability: Ensure sentence variety and clear structure`,

    grammar: `Grammar analysis (${wordCount} words):\n\n• Polish: Check spelling, punctuation, and subject-verb agreement\n• Consistency: Verify tense, point of view, and formatting\n• Correctness: Flag misplaced modifiers and common errors`,
  };

  return { ok: true, feedback: responses[tool] };
}
