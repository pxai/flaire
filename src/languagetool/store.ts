import type { LtIssue } from "./checker";

export type LtStatus = "off" | "idle" | "checking" | "ready" | "error";

export interface LtState {
  status: LtStatus;
  /** Which service is used, e.g. "LanguageTool (free)" */
  service: string;
  issues: LtIssue[];
  error: string | null;
}

let state: LtState = { status: "off", service: "", issues: [], error: null };
let listeners: Array<() => void> = [];
/** Problems the author chose to ignore this session: `${ruleId}|${text}` */
const ignored = new Set<string>();

export function getLtState(): LtState {
  return state;
}

export function setLtState(patch: Partial<LtState>): void {
  state = { ...state, ...patch };
  for (const fn of listeners) fn();
}

export function onLtChange(fn: () => void): () => void {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter(l => l !== fn);
  };
}

export function ignoreKey(issue: Pick<LtIssue, "ruleId" | "actual">): string {
  return `${issue.ruleId}|${issue.actual}`;
}

export function ignoreLtIssue(issue: Pick<LtIssue, "ruleId" | "actual">): void {
  ignored.add(ignoreKey(issue));
}

export function isLtIgnored(issue: Pick<LtIssue, "ruleId" | "actual">): boolean {
  return ignored.has(ignoreKey(issue));
}

/** For tests */
export function resetLtStore(): void {
  state = { status: "off", service: "", issues: [], error: null };
  ignored.clear();
}
