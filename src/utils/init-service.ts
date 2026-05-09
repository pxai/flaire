import { invoke } from "@tauri-apps/api/core";
import { AI_PROMPTS } from "../data/ai-prompts";

export type InitResult = { ok: true } | { ok: false; error: string };

export async function initFlaireFolder(baseDir: string): Promise<InitResult> {
  try {
    await invoke("init_flaire_folder", {
      baseDir,
      prompts: AI_PROMPTS.map(p => ({ name: p.name, content: p.content })),
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}
