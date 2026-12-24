let isOpen: boolean = false;

/** Which panel the right sidebar shows */
export type RightPane = "ai" | "lt";
let pane: RightPane = "ai";

export function getRightPane(): RightPane {
  return pane;
}

export function setRightPane(p: RightPane): void {
  if (pane === p) return;
  pane = p;
  notify();
}
let listeners: Array<() => void> = [];

export function isAiSidebarOpen(): boolean {
  return isOpen;
}

export function toggleAiSidebar(): void {
  isOpen = !isOpen;
  notify();
}

export function setAiSidebarOpen(open: boolean): void {
  if (isOpen === open) return;
  isOpen = open;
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
