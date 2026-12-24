/** The editorial guides in docs/flaire, bundled as text (Vite rewrites this call at build time). */
const promptModules = import.meta.glob<string>("../../docs/flaire/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

export interface PromptFile {
  name: string;
  label: string;
  content: string;
}

function loadPrompts(): PromptFile[] {
  const prompts: PromptFile[] = [];

  for (const [path, content] of Object.entries(promptModules)) {
    const fileName = path.split("/").pop()?.replace(".md", "") ?? "";
    // Skip non-prompt files
    if (fileName === "README") continue;
    prompts.push({
      name: fileName,
      label: fileName.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
      content,
    });
  }

  // Sort: AGENT_EDITOR first, then alphabetical
  prompts.sort((a, b) => {
    if (a.name === "AGENT_EDITOR") return -1;
    if (b.name === "AGENT_EDITOR") return 1;
    return a.name.localeCompare(b.name);
  });

  return prompts;
}

export const AI_PROMPTS = loadPrompts();
