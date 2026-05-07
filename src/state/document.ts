let filePath: string | null = null;
let dirty: boolean = false;
let listeners: Array<() => void> = [];

export function getFilePath(): string | null {
  return filePath;
}

export function setFilePath(path: string | null): void {
  filePath = path;
  dirty = false;
  notify();
}

export function isDirty(): boolean {
  return dirty;
}

export function markDirty(): void {
  dirty = true;
  notify();
}

export function markClean(): void {
  dirty = false;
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
