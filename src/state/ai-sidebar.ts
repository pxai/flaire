export type InitState = "disabled" | "init" | "active";

let isOpen: boolean = false;
let initState: InitState = "disabled";
let listeners: Array<() => void> = [];

export function isAiSidebarOpen(): boolean {
  return isOpen;
}

export function toggleAiSidebar(): void {
  isOpen = !isOpen;
  notify();
}

export function getInitState(): InitState {
  return initState;
}

export function setInitState(state: InitState): void {
  initState = state;
  notify();
}

export function onChange(fn: () => void): () => void {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter(l => l !== fn);
  };
}

function notify(): void {
  for (const fn of listeners) fn();
}
