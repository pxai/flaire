import { checkText, type Speller } from "./checker";

/**
 * Spelling with Hunspell in a worker (see hunspell.worker.ts). The checker is synchronous, so
 * before each check the words it will look up are collected, sent to the worker in one batch,
 * and the checker then runs on the answers. Suggestions are the slow part: a few are fetched
 * per check, and `pending` says more are wanted (the editor checks again to fill them in).
 */

/** Languages checked with Hunspell rather than nspell. */
export const HUNSPELL_LANGUAGES = new Set(["eu"]);

export function usesHunspell(language: string): boolean {
  return HUNSPELL_LANGUAGES.has(language);
}

/** New misspelled words to fetch suggestions for in one check. */
export const SUGGESTIONS_PER_CHECK = 6;

export interface HunspellWorker {
  postMessage(message: unknown): void;
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  terminate(): void;
}

const defaultWorker = (): HunspellWorker =>
  new Worker(new URL("./hunspell.worker.ts", import.meta.url), { type: "module" });

export class HunspellClient {
  private worker: HunspellWorker | null = null;
  private seq = 0;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private loading: Promise<void> | null = null;
  /** Whether each word is spelled right */
  readonly known = new Map<string, boolean>();
  /** Suggestions for misspelled words (empty: none) */
  readonly suggestions = new Map<string, string[]>();

  constructor(readonly language: string, private createWorker: () => HunspellWorker = defaultWorker) {}

  private call<T>(message: Record<string, unknown>): Promise<T> {
    if (!this.worker) {
      const worker = this.createWorker();
      worker.onmessage = (event: MessageEvent) => {
        const { id, result, error } = event.data ?? {};
        const waiting = this.pending.get(id);
        if (!waiting) return;
        this.pending.delete(id);
        if (error) waiting.reject(new Error(error));
        else waiting.resolve(result);
      };
      worker.onerror = (event: ErrorEvent) => this.fail(new Error(event.message || "The spelling worker stopped"));
      this.worker = worker;
    }
    const id = ++this.seq;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.worker!.postMessage({ ...message, id });
    });
  }

  /** The worker died: fail what's waiting and start afresh next time. */
  private fail(error: Error): void {
    for (const waiting of this.pending.values()) waiting.reject(error);
    this.pending.clear();
    this.worker?.terminate();
    this.worker = null;
    this.loading = null;
  }

  load(): Promise<void> {
    this.loading ??= this.call<boolean>({ type: "load", language: this.language }).then(
      () => undefined,
      (e) => { this.loading = null; throw e; },
    );
    return this.loading;
  }

  /** Look up words not seen before. */
  async check(words: Iterable<string>): Promise<void> {
    const fresh = [...new Set(words)].filter(w => !this.known.has(w));
    if (!fresh.length) return;
    await this.load();
    const results = await this.call<boolean[]>({ type: "check", words: fresh });
    fresh.forEach((w, i) => this.known.set(w, results[i]));
  }

  /** Fetch suggestions for misspelled words that have none yet. */
  async suggest(words: string[]): Promise<void> {
    const fresh = [...new Set(words)].filter(w => !this.suggestions.has(w));
    if (!fresh.length) return;
    await this.load();
    const results = await this.call<string[][]>({ type: "suggest", words: fresh });
    fresh.forEach((w, i) => this.suggestions.set(w, results[i] ?? []));
  }

  dispose(): void {
    this.fail(new Error("Closed"));
  }
}

const clients = new Map<string, HunspellClient>();

export function hunspellFor(language: string): HunspellClient {
  let client = clients.get(language);
  if (!client) {
    client = new HunspellClient(language);
    clients.set(language, client);
  }
  return client;
}

export interface PreparedSpeller {
  speller: Speller;
  /** Misspelled words still without suggestions: check again to fetch them */
  pending: boolean;
}

/**
 * Collect the words a check of `text` will look up, find out which are misspelled, fetch
 * suggestions for the first few that have none, and return a speller that answers from that.
 */
export async function prepareSpeller(
  client: HunspellClient,
  text: string,
  options: { ignore?: Iterable<string>; language?: string },
): Promise<PreparedSpeller> {
  // A dry run of the checker records every word it would look up (in document order). Answering
  // "wrong" makes it ask about every form: "X's" and "X", and a compound with its parts.
  const asked: string[] = [];
  const recorder: Speller = {
    correct(word) {
      asked.push(word);
      if (word.includes("-")) asked.push(...word.split("-").filter(Boolean));
      return false;
    },
    suggest: () => [],
  };
  checkText(text, recorder, { ...options, maxSuggestions: 0 });

  await client.check(asked);
  const wrong = [...new Set(asked)].filter(w => client.known.get(w) === false && !client.suggestions.has(w));
  await client.suggest(wrong.slice(0, SUGGESTIONS_PER_CHECK));

  return {
    speller: {
      correct: (word) => client.known.get(word) ?? true,
      suggest: (word) => client.suggestions.get(word) ?? [],
      canSuggest: (word) => client.suggestions.has(word),
    },
    pending: wrong.length > SUGGESTIONS_PER_CHECK,
  };
}
