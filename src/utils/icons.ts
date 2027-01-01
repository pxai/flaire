import { createIcons, Bot, PenLine, BookOpen, UserRound, Sparkles, MessageCircle, Gauge, Palette, Menu, Folder, FileText, File, FolderUp, FilePlus, FolderPlus, FolderOpen, ChevronRight, Users, ScrollText, MapPin, Archive, BookMarked, Ellipsis, ChartColumn } from "lucide";

export function refreshIcons(): void {
  createIcons({
    icons: {
      Bot, PenLine, BookOpen, UserRound, Sparkles,
      MessageCircle, Gauge, Palette, Menu,
      Folder, FileText, File, FolderUp, FilePlus, FolderPlus,
      FolderOpen, ChevronRight, Users, ScrollText, MapPin, Archive, BookMarked, Ellipsis, ChartColumn,
    },
  });
}

export function botIcon(): string {
  return `<i data-lucide="bot" class="lucide-icon"></i>`;
}

export function menuIcon(): string {
  return `<i data-lucide="menu" class="lucide-icon"></i>`;
}

export function storyIcon(): string {
  return `<i data-lucide="book-open" class="lucide-icon"></i>`;
}

export function characterIcon(): string {
  return `<i data-lucide="user-round" class="lucide-icon"></i>`;
}

export function immersionIcon(): string {
  return `<i data-lucide="sparkles" class="lucide-icon"></i>`;
}

export function dialogueIcon(): string {
  return `<i data-lucide="message-circle" class="lucide-icon"></i>`;
}

export function pacingIcon(): string {
  return `<i data-lucide="gauge" class="lucide-icon"></i>`;
}

export function styleIcon(): string {
  return `<i data-lucide="palette" class="lucide-icon"></i>`;
}

export function grammarIcon(): string {
  return `<i data-lucide="pen-line" class="lucide-icon"></i>`;
}
