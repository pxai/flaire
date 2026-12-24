import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  resolveLtEndpoint, normalizeCheckUrl, buildAnnotation, checkWithLanguageTool,
  FREE_URL, PREMIUM_URL, type LtConfig, type LtMatch,
} from "../languagetool/client";
import { splitParagraphs, checkDocument, LtCache, kindOf } from "../languagetool/checker";
import { filterIssues } from "../languagetool/extension";
import { ignoreLtIssue, resetLtStore } from "../languagetool/store";

const CFG: LtConfig = { url: "", username: "", apiKey: "", language: "auto", preferredVariant: "en-US" };

function match(offset: number, length: number, extra: Partial<LtMatch> = {}): LtMatch {
  return {
    message: "Problem", offset, length, replacements: [{ value: "fix" }],
    rule: { id: "RULE", issueType: "grammar", category: { id: "GRAMMAR", name: "Grammar" } },
    ...extra,
  };
}

function ltReply(matches: LtMatch[], status = 200) {
  return new Response(JSON.stringify({ matches }), { status, headers: { "content-type": "application/json" } });
}

/** A fake LanguageTool server: finds every "teh" in the plain text it is sent. */
function fakeServer() {
  const requests: URLSearchParams[] = [];
  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    const params = new URLSearchParams(String(init.body));
    requests.push(params);
    const parts = JSON.parse(params.get("data")!).annotation as ({ text: string } | { markup: string })[];
    const full = parts.map(p => ("text" in p ? p.text : p.markup)).join("");
    const matches: LtMatch[] = [];
    for (const m of full.matchAll(/\bteh\b/g)) {
      matches.push(match(m.index!, 3, { message: "Possible typo", replacements: [{ value: "the" }], rule: { id: "MORFOLOGIK", issueType: "misspelling", category: { id: "TYPOS", name: "Possible Typo" } } }));
    }
    return ltReply(matches);
  });
  return { fetch, requests };
}

describe("LanguageTool endpoint", () => {
  it("uses the free service without an account, Premium with one", () => {
    expect(resolveLtEndpoint(CFG)).toMatchObject({ url: FREE_URL, service: "free" });
    expect(resolveLtEndpoint({ ...CFG, username: "me@x.org", apiKey: "k" })).toMatchObject({ url: PREMIUM_URL, service: "premium" });
    expect(resolveLtEndpoint({ ...CFG, username: "me@x.org" }).service).toBe("free");
  });

  it("accepts your own server in any common form", () => {
    expect(normalizeCheckUrl("http://localhost:8081")).toBe("http://localhost:8081/v2/check");
    expect(normalizeCheckUrl("http://localhost:8081/v2/")).toBe("http://localhost:8081/v2/check");
    expect(normalizeCheckUrl("https://lt.example.org/v2/check")).toBe("https://lt.example.org/v2/check");
    expect(resolveLtEndpoint({ ...CFG, url: "http://localhost:8081" })).toMatchObject({ service: "custom", label: "LanguageTool server localhost:8081" });
  });
});

describe("buildAnnotation", () => {
  const join = (parts: ReturnType<typeof buildAnnotation>) => parts.map(p => ("text" in p ? p.text : p.markup)).join("");
  const prose = (parts: ReturnType<typeof buildAnnotation>) => parts.filter(p => "text" in p).map(p => (p as { text: string }).text).join("");

  it("keeps the text intact so offsets match the editor", () => {
    const md = "# Title\n\nSome *bold* text with `code` and a [link](http://x.org).\n\n```\nlet x = 1;\n```\n";
    expect(join(buildAnnotation(md))).toBe(md);
  });

  it("marks Markdown syntax, code and links as markup", () => {
    const parts = buildAnnotation("# Title\n\n- Some **bold** text with `code`, see [here](http://x.org).");
    const text = prose(parts);
    expect(text).not.toContain("#");
    expect(text).not.toContain("**");
    expect(text).not.toContain("`code`");
    expect(text).not.toContain("http://x.org");
    expect(text).toContain("Title");
    expect(text).toContain("bold");
    expect(parts.find(p => "markup" in p && p.markup.startsWith("- "))).toBeTruthy();
  });

  it("keeps paragraph breaks inside code blocks", () => {
    const parts = buildAnnotation("Before.\n\n```\ncode\n```\n\nAfter.");
    expect(parts.some(p => "markup" in p && p.markup.includes("code"))).toBe(true);
    expect(prose(parts)).toBe("Before.\n\n\n\n\n\nAfter.");
  });
});

describe("checkWithLanguageTool", () => {
  it("posts the annotated text with language and account", async () => {
    const fetch = vi.fn(async () => ltReply([]));
    await checkWithLanguageTool("Hello.", { ...CFG, username: "me@x.org", apiKey: "secret", language: "auto", preferredVariant: "en-GB" }, fetch as unknown as typeof globalThis.fetch);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(PREMIUM_URL);
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/x-www-form-urlencoded");
    const params = new URLSearchParams(String(init.body));
    expect(JSON.parse(params.get("data")!)).toEqual({ annotation: [{ text: "Hello." }] });
    expect(params.get("language")).toBe("auto");
    expect(params.get("preferredVariants")).toBe("en-GB");
    expect(params.get("username")).toBe("me@x.org");
    expect(params.get("apiKey")).toBe("secret");
  });

  it("sends no account or variant when not needed", async () => {
    const fetch = vi.fn(async () => ltReply([]));
    await checkWithLanguageTool("Hola.", { ...CFG, language: "es" }, fetch as unknown as typeof globalThis.fetch);
    const params = new URLSearchParams(String((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(params.get("language")).toBe("es");
    expect(params.has("preferredVariants")).toBe(false);
    expect(params.has("username")).toBe(false);
  });

  it.each([
    [403, /rejected the username or API key/],
    [429, /request limit/],
    [413, /too long/],
    [400, /LanguageTool error 400: bad language/],
  ])("explains HTTP %i", async (status, message) => {
    const fetch = async () => new Response("Error: bad language", { status });
    const r = await checkWithLanguageTool("x", CFG, fetch as unknown as typeof globalThis.fetch);
    expect(!r.ok && r.error).toMatch(message);
  });

  it("explains an unreachable server", async () => {
    const fetch = async () => { throw new TypeError("Failed to fetch"); };
    const r = await checkWithLanguageTool("x", { ...CFG, url: "http://localhost:8081" }, fetch as unknown as typeof globalThis.fetch);
    expect(!r.ok && r.error).toMatch(/Could not reach LanguageTool server localhost:8081/);
  });
});

describe("checkDocument", () => {
  it("splits paragraphs and skips ones without letters", () => {
    const doc = "First para.\nstill first.\n\n  \n\nSecond.\n\n---\n\nThird";
    expect(splitParagraphs(doc)).toEqual([
      { from: 0, text: "First para.\nstill first." },
      { from: 30, text: "Second." },
      { from: 44, text: "Third" },
    ]);
  });

  it("maps matches back to document positions", async () => {
    const server = fakeServer();
    const doc = "# Chapter\n\nShe saw teh light.\n\nThen teh door.";
    const r = await checkDocument(doc, CFG, { fetch: server.fetch as unknown as typeof fetch, cache: new LtCache() });
    expect(r.ok).toBe(true);
    expect(r.issues.map(i => [doc.slice(i.from, i.to), i.kind, i.replacements[0]])).toEqual([
      ["teh", "spelling", "the"],
      ["teh", "spelling", "the"],
    ]);
    expect(r.issues[1].from).toBe(doc.lastIndexOf("teh"));
    expect(server.requests).toHaveLength(1); // all paragraphs in one request
  });

  it("sends only changed paragraphs next time", async () => {
    const server = fakeServer();
    const cache = new LtCache();
    const opts = { fetch: server.fetch as unknown as typeof fetch, cache };
    await checkDocument("One teh.\n\nTwo.\n\nThree.", CFG, opts);
    const r = await checkDocument("One teh.\n\nTwo edited teh.\n\nThree.", CFG, opts);
    expect(server.requests).toHaveLength(2);
    const sent = JSON.parse(server.requests[1].get("data")!).annotation.map((p: { text?: string }) => p.text ?? "").join("");
    expect(sent).toBe("Two edited teh.");
    expect(r.issues).toHaveLength(2);

    await checkDocument("One teh.\n\nTwo edited teh.\n\nThree.", CFG, opts);
    expect(server.requests).toHaveLength(2); // nothing new to send
  });

  it("re-checks when the language changes", async () => {
    const server = fakeServer();
    const opts = { fetch: server.fetch as unknown as typeof fetch, cache: new LtCache() };
    await checkDocument("Hello.", CFG, opts);
    await checkDocument("Hello.", { ...CFG, language: "en-GB" }, opts);
    expect(server.requests).toHaveLength(2);
  });

  it("batches large documents within the free service's size", async () => {
    const server = fakeServer();
    const para = "word ".repeat(1000).trim(); // ~5,000 characters
    const doc = Array.from({ length: 7 }, (_, i) => `${i} ${para}`).join("\n\n");
    await checkDocument(doc, CFG, { fetch: server.fetch as unknown as typeof fetch, cache: new LtCache() });
    expect(server.requests.length).toBeGreaterThanOrEqual(3);
    for (const req of server.requests) {
      const len = JSON.parse(req.get("data")!).annotation.map((p: { text?: string; markup?: string }) => p.text ?? p.markup).join("").length;
      expect(len).toBeLessThanOrEqual(15000);
    }
  });

  it("reports an error but keeps what is already known", async () => {
    const cache = new LtCache();
    const server = fakeServer();
    await checkDocument("Known teh.", CFG, { fetch: server.fetch as unknown as typeof fetch, cache });
    const failing = async () => new Response("", { status: 429 });
    const r = await checkDocument("Known teh.\n\nNew paragraph.", CFG, { fetch: failing as unknown as typeof fetch, cache });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/request limit/);
    expect(r.issues).toHaveLength(1);
  });

  it("drops matches that touch skipped markup, like the spaces around inline code", async () => {
    const doc = "Run `npm` now, teh end.";
    const fetch = async () => ltReply([
      match(3, 7, { rule: { id: "CONSECUTIVE_SPACES", issueType: "whitespace" } }), // " `npm` "
      match(15, 3, { rule: { id: "MORFOLOGIK", issueType: "misspelling" } }),
    ]);
    const r = await checkDocument(doc, CFG, { fetch: fetch as unknown as typeof globalThis.fetch, cache: new LtCache() });
    expect(r.issues.map(i => i.actual)).toEqual(["teh"]);
  });

  it("classifies rules into spelling, grammar and style", () => {
    expect(kindOf(match(0, 1, { rule: { id: "X", issueType: "misspelling" } }))).toBe("spelling");
    expect(kindOf(match(0, 1, { rule: { id: "X", issueType: "style" } }))).toBe("style");
    expect(kindOf(match(0, 1, { rule: { id: "X", issueType: "uncategorized", category: { id: "REDUNDANCY" } } }))).toBe("style");
    expect(kindOf(match(0, 1, { rule: { id: "X", issueType: "grammar" } }))).toBe("grammar");
  });
});

describe("filterIssues", () => {
  beforeEach(() => resetLtStore());
  const issue = (actual: string, kind: "spelling" | "grammar", ruleId = "R") => ({
    from: 0, to: actual.length, actual, kind, message: "m", replacements: [], ruleId, category: "",
  });

  it("accepts words from the dictionaries, including possessives", () => {
    const out = filterIssues([issue("Elowen", "spelling"), issue("Elowen's", "spelling"), issue("Brannoch", "spelling")], ["elowen"]);
    expect(out.map(i => i.actual)).toEqual(["Brannoch"]);
  });

  it("only applies dictionaries to spelling", () => {
    expect(filterIssues([issue("Elowen", "grammar")], ["Elowen"])).toHaveLength(1);
  });

  it("hides problems ignored this session", () => {
    ignoreLtIssue({ ruleId: "COMMA", actual: "however" });
    const out = filterIssues([issue("however", "grammar", "COMMA"), issue("however", "grammar", "OTHER")], []);
    expect(out.map(i => i.ruleId)).toEqual(["OTHER"]);
  });
});
