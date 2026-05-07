let filePath: string | null = null;
let listeners: Array<() => void> = [];

export function getFilePath(): string | null {
  return filePath;
}

export function setFilePath(path: string | null): void {
  filePath = path;
  notify();
}

export function onChange(fn: () => void): () => void {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter(l => l !== fn);
  };
}

function notify(): void {
  for (const fn of listeners) {
    fn();
  }
}
