import { createIcons, Bot, PenLine, Eye, User, Swords, Target, Menu } from "lucide";

export function refreshIcons(): void {
  createIcons({
    icons: {
      Bot,
      PenLine,
      Eye,
      User,
      Swords,
      Target,
      Menu,
    },
  });
}

export function botIcon(): string {
  return `<i data-lucide="bot" class="lucide-icon"></i>`;
}

export function grammarIcon(): string {
  return `<i data-lucide="pen-line" class="lucide-icon"></i>`;
}

export function showDontTellIcon(): string {
  return `<i data-lucide="eye" class="lucide-icon"></i>`;
}

export function characterIcon(): string {
  return `<i data-lucide="user" class="lucide-icon"></i>`;
}

export function conflictIcon(): string {
  return `<i data-lucide="swords" class="lucide-icon"></i>`;
}

export function engagementIcon(): string {
  return `<i data-lucide="target" class="lucide-icon"></i>`;
}

export function menuIcon(): string {
  return `<i data-lucide="menu" class="lucide-icon"></i>`;
}
