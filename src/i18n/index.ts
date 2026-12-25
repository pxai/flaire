import en from "./locales/en";
import es from "./locales/es";
import fr from "./locales/fr";
import de from "./locales/de";
import it from "./locales/it";
import pt from "./locales/pt";
import eu from "./locales/eu";

/**
 * The editor's interface language. English (locales/en.ts) is the source: every other locale
 * must have the same keys (TypeScript checks it). Strings may hold {placeholders}.
 */

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, string>;
export type Locale = "en" | "es" | "fr" | "de" | "it" | "pt" | "eu";

export const LOCALES: { id: Locale; label: string }[] = [
  { id: "en", label: "English" },
  { id: "es", label: "Español" },
  { id: "fr", label: "Français" },
  { id: "de", label: "Deutsch" },
  { id: "it", label: "Italiano" },
  { id: "pt", label: "Português" },
  { id: "eu", label: "Euskara" },
];

const MESSAGES: Record<Locale, Messages> = { en, es, fr, de, it, pt, eu };

let current: Locale = "en";
let listeners: Array<(locale: Locale) => void> = [];

/** The locale for a language tag such as "es-MX", or English when there is no translation. */
export function localeFor(tag: string | null | undefined): Locale {
  const base = (tag ?? "").toLowerCase().split(/[-_]/)[0];
  return (base in MESSAGES ? base : "en") as Locale;
}

/** The system's language, as far as the web view knows it. */
export function systemLocale(): Locale {
  if (typeof navigator === "undefined") return "en";
  for (const tag of navigator.languages ?? [navigator.language]) {
    const base = (tag ?? "").toLowerCase().split(/[-_]/)[0];
    if (base in MESSAGES) return base as Locale;
  }
  return "en";
}

export function getLocale(): Locale {
  return current;
}

/** "auto" follows the system. */
export function setLocale(choice: Locale | "auto"): void {
  const next = choice === "auto" ? systemLocale() : localeFor(choice);
  if (typeof document !== "undefined") document.documentElement.lang = next;
  if (next === current) return;
  current = next;
  listeners.forEach(fn => fn(next));
}

export function onLocaleChange(fn: (locale: Locale) => void): () => void {
  listeners.push(fn);
  return () => { listeners = listeners.filter(l => l !== fn); };
}

/** The translated text for `key`, with {name} placeholders filled in. */
export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  const text = MESSAGES[current][key] ?? en[key] ?? key;
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

/** Singular or plural: uses `key` + "_one" / "_other" with {count}. */
export function tn(key: string, count: number, vars?: Record<string, string | number>): string {
  const form = new Intl.PluralRules(current).select(count) === "one" ? "one" : "other";
  return t(`${key}_${form}` as MessageKey, { count: formatNumber(count), ...vars });
}

export function formatNumber(n: number): string {
  return n.toLocaleString(current);
}

export function formatDate(d: Date, options: Intl.DateTimeFormatOptions): string {
  return d.toLocaleDateString(current, options);
}

export function formatTime(d: Date, options: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" }): string {
  return d.toLocaleTimeString(current, options);
}

/** For tests */
export function messagesFor(locale: Locale): Messages {
  return MESSAGES[locale];
}

/** The name of a language such as "pt-BR", in the interface language ("Portuguese (Brazil)"). */
export function languageName(code: string): string {
  try {
    const names = new Intl.DisplayNames([current], { type: "language" });
    const name = names.of(code);
    if (name) return name.charAt(0).toLocaleUpperCase(current) + name.slice(1);
  } catch {
    // unknown code
  }
  return code;
}
