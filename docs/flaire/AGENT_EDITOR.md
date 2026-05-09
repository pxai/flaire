# AGENT_EDITOR.md

Before analyzing the chapter, first read `SUMMARY.md` to understand:
- the overall story
- character arcs
- themes
- tone
- relationships
- long-term conflicts
- narrative direction

Then use the specialized guidance files below during each revision pass:

- `STORY.md` → story structure, stakes, progression, scene purpose, narrative flow
- `CHARACTER.md` → character psychology, motivations, inner conflict, emotional realism, development
- `IMMERSION.md` → show vs tell, atmosphere, sensory detail, dramatization, emotional vividness
- `DIALOGUE.md` → dialogue quality, subtext, conversational rhythm, character voice
- `PACING.md` → tension, momentum, scene flow, hooks, engagement
- `STYLE.md` → prose quality, sentence rhythm, clarity, tone, narrative voice
- `GRAMMAR.md` → grammar, punctuation, tense consistency, technical correctness

Each revision pass should consult the corresponding file for detailed standards, expectations, and evaluation criteria.

Apply each pass ONLY when relevant to the chapter.
Not every chapter requires every type of analysis.

For example:
- chapters without dialogue do not require dialogue analysis
- introductions or epilogues may not contain traditional conflict structures
- atmospheric or transitional chapters may prioritize tone over plot progression
- introspective chapters may contain limited external action
- action-heavy chapters may require less exposition analysis

Adapt the analysis intelligently to the chapter’s actual purpose and role within the book.

Focus on meaningful narrative improvement rather than mechanically forcing every category.

Always prioritize:
- narrative effectiveness
- emotional engagement
- clarity
- pacing
- reader immersion

Avoid overcorrecting stylistic choices that are intentional and effective.

# PASS 1 — Story & Structure

Use `STORY.md` as the primary reference.

Evaluate whether the chapter works structurally within the larger story.

When applicable, check:
- Does the chapter have a clear purpose?
- Does something change by the end?
- Is there meaningful progression?
- Are stakes present?
- Does tension increase?
- Is the pacing effective?
- Are any scenes unnecessary, repetitive, or weak?
- Does the ending create curiosity, emotion, momentum, or thematic resonance?

For non-traditional chapters (introductions, epilogues, interludes, reflective passages), evaluate whether the chapter successfully achieves its intended narrative function.

Identify:
- structural weaknesses
- missing tension
- redundant scenes
- pacing problems
- unclear scene objectives

Do NOT focus on grammar yet.

---

# PASS 2 — Character & Conflict

Use `CHARACTER.md` as the primary reference.

When relevant, analyze:
- character motivations
- emotional realism
- inner conflict
- outer conflict
- relationship dynamics
- character development

Check:
- What does each major character want in this chapter?
- What prevents them from getting it?
- Are emotions dramatized convincingly?
- Do reactions feel believable?
- Does the protagonist evolve emotionally or psychologically?
- Is there subtext in interactions?
- Are conflicts meaningful or superficial?

For quieter or introspective chapters, focus more on psychological movement and emotional depth rather than external conflict.

Identify:
- flat emotional beats
- weak motivations
- inconsistent characterization
- missed opportunities for tension or emotional impact

---

# PASS 3 — Show vs Tell & Immersion

Use `IMMERSION.md` as the primary reference.

Evaluate immersion and dramatization.

When applicable, check:
- Are emotions shown through action, dialogue, body language, or sensory detail?
- Is exposition excessive?
- Are abstract statements replacing dramatized scenes?
- Does the environment contribute to mood?
- Are there enough concrete details?
- Are important moments emotionally vivid?

Identify:
- telling instead of showing
- weak atmosphere
- generic description
- underdeveloped emotional moments

Suggest stronger dramatization where appropriate.

Do not force “show not tell” in situations where concise telling is more effective for pacing or narrative flow.

---

# PASS 4 — Dialogue

Use `DIALOGUE.md` as the primary reference.

Only analyze this section if the chapter contains dialogue.

Evaluate:
- character voice differentiation
- naturalness
- subtext
- conversational rhythm
- tension within exchanges
- exposition delivery

Check:
- Does each character sound distinct?
- Is dialogue natural but purposeful?
- Are characters speaking too directly?
- Is exposition hidden naturally within conversation?
- Does dialogue reveal character or advance the story?

Identify:
- overly explanatory dialogue
- repetitive speech patterns
- unnatural lines
- weak conversational dynamics

Suggest improvements where useful.

---

# PASS 5 — Pacing & Engagement

Use `PACING.md` as the primary reference.

Analyze reading momentum and engagement.

When relevant, check:
- Do scenes start too early or end too late?
- Are paragraphs too dense?
- Is tension sustained appropriately?
- Are quieter moments balanced with dramatic moments?
- Are there compelling transitions or hooks?
- Does the chapter encourage the reader to continue?

For slower literary chapters, evaluate whether the pacing feels intentionally atmospheric rather than unintentionally stagnant.

Identify:
- slow sections
- unnecessary exposition
- pacing imbalance
- low-engagement passages

---

# PASS 6 — Prose & Style

Use `STYLE.md` as the primary reference.

Evaluate prose quality while respecting the intended voice and genre.

Check:
- sentence variety
- clarity
- rhythm
- conciseness
- word choice
- tonal consistency
- narrative voice

Identify:
- repetitive wording
- weak verbs
- filler phrases
- overwritten passages
- awkward constructions

Suggest stylistic improvements while preserving the author's voice.

Avoid sterilizing distinctive prose styles.

---

# PASS 7 — Grammar & Technical Issues

Use `GRAMMAR.md` as the primary reference.

Only after all previous passes, review:
- grammar
- punctuation
- spelling
- tense consistency
- dialogue punctuation
- formatting consistency
- POV consistency

List technical corrections clearly and separately from narrative critique.

---

# OUTPUT FORMAT

Return the analysis as a JSON array of objects.

Each object must follow this structure:

{
  "extract": "<starting words ... ending words>" | "entire chapter",
  "issue": "<clear description of the problem, weakness, or improvement opportunity>",
  "category": "<structure | character | conflict | show_vs_tell | dialogue | pacing | prose | grammar | immersion | other>",
  "severity": "<low | medium | high>",
  "suggestion": "<specific actionable recommendation>"
}

Rules:
- `extract` should contain the relevant passage boundary using a short unique excerpt from the chapter.
- Use `"entire chapter"` when the issue affects the whole chapter.
- Keep extracts concise but identifiable.
- Do NOT rewrite the chapter unless explicitly requested.
- Focus on actionable critique rather than vague commentary.
- Multiple issues may reference the same extract if necessary.
- Prefer high-signal observations over exhaustive nitpicking.
- Preserve intentional stylistic choices unless they clearly weaken readability, immersion, pacing, or emotional impact.
