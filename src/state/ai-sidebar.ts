let isOpen: boolean = false;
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
