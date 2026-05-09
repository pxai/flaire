export interface Tab {
  id: string;
  filePath: string | null;
  title: string;
  savedContent: string;
  editorContent: string;
  readOnly: boolean;
}

const tabs: Tab[] = [];
let activeTabId: string | null = null;
let listeners: Array<() => void> = [];
let untitledCounter = 0;

function generateId(): string {
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function generateTitle(): string {
  untitledCounter += 1;
  return `Untitled-${untitledCounter}`;
}

export function getTabs(): Tab[] {
  return tabs;
}

export function getActiveTabId(): string | null {
  return activeTabId;
}

export function getActiveTab(): Tab | null {
  if (!activeTabId) return null;
  return tabs.find(t => t.id === activeTabId) ?? null;
}

export function createTab(filePath: string | null = null, content: string = "", readOnly: boolean = false): string {
  const id = generateId();
  const title = filePath ? filePath.split("/").pop() || filePath : generateTitle();
  tabs.push({ id, filePath, title, savedContent: content, editorContent: content, readOnly });
  activeTabId = id;
  notify();
  return id;
}

export function switchTab(id: string): void {
  if (tabs.some(t => t.id === id)) {
    activeTabId = id;
    notify();
  }
}

export function closeTab(id: string): boolean {
  const index = tabs.findIndex(t => t.id === id);
  if (index === -1) return false;

  tabs.splice(index, 1);

  if (tabs.length === 0) {
    activeTabId = null;
  } else if (activeTabId === id) {
    const newIndex = Math.min(index, tabs.length - 1);
    activeTabId = tabs[newIndex].id;
  }

  notify();
  return true;
}

export function updateSavedContent(id: string, content: string): void {
  const tab = tabs.find(t => t.id === id);
  if (tab) {
    tab.savedContent = content;
    notify();
  }
}

export function setTabEditorContent(id: string, content: string): void {
  const tab = tabs.find(t => t.id === id);
  if (tab) {
    tab.editorContent = content;
  }
}

export function setTabFilePath(id: string, filePath: string): void {
  const tab = tabs.find(t => t.id === id);
  if (tab) {
    tab.filePath = filePath;
    tab.title = filePath.split("/").pop() || filePath;
    notify();
  }
}

export function setTabTitle(id: string, title: string): void {
  const tab = tabs.find(t => t.id === id);
  if (tab) {
    tab.title = title;
    notify();
  }
}

export function isTabDirty(id: string): boolean {
  const tab = tabs.find(t => t.id === id);
  if (!tab) return false;
  return tab.editorContent !== tab.savedContent;
}

export function hasAnyTab(): boolean {
  return tabs.length > 0;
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
