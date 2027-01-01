import "./buffer-polyfill";
import git, { type HttpClient, type GitHttpRequest } from "isomorphic-git";
import type { Repo } from "./git";
import { credentialsFor, type RemoteAuth } from "./remote-url";
export { checkRemoteUrl, shortRemote, credentialsFor, type RemoteAuth } from "./remote-url";

/** The remote Flaire pushes to: git's usual name for it. */
export const REMOTE = "origin";

export type PushFailure = "auth" | "rejected" | "not-found" | "network" | "no-commits" | "other";

export type PushOutcome = { ok: true; branch: string } | { ok: false; reason: PushFailure; detail: string };

type FetchLike = (input: string, init?: { method?: string; headers?: Record<string, string>; body?: Uint8Array }) => Promise<Response>;

/** isomorphic-git's HTTP client over any fetch (in the app, Tauri's, which has no CORS limits). */
export function httpClient(fetchImpl: FetchLike): HttpClient {
  return {
    async request({ url, method = "GET", headers = {}, body }: GitHttpRequest) {
      let data: Uint8Array | undefined;
      if (body) {
        const parts: Uint8Array[] = [];
        for await (const part of body as AsyncIterable<Uint8Array>) parts.push(part);
        data = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
        let at = 0;
        for (const p of parts) { data.set(p, at); at += p.length; }
      }
      const res = await fetchImpl(url, { method, headers, body: data });
      const bytes = new Uint8Array(await res.arrayBuffer());
      const out: Record<string, string> = {};
      res.headers.forEach((value, key) => { out[key] = value; });
      return {
        url: res.url || url,
        method,
        statusCode: res.status,
        statusMessage: res.statusText,
        headers: out,
        body: (async function* () { yield bytes; })(),
      };
    },
  };
}

export async function getRemoteUrl({ fs, dir }: Repo): Promise<string | null> {
  const url = await git.getConfig({ fs, dir, path: `remote.${REMOTE}.url` }).catch(() => undefined);
  return typeof url === "string" && url ? url : null;
}

/** Set the remote's address, or remove the remote with null. */
export async function setRemoteUrl({ fs, dir }: Repo, url: string | null): Promise<void> {
  if (url === null) {
    await git.deleteRemote({ fs, dir, remote: REMOTE }).catch(() => undefined);
    return;
  }
  await git.addRemote({ fs, dir, remote: REMOTE, url: url.trim(), force: true });
}

/** Push the current branch to the remote, and remember it as the branch's upstream. */
export async function pushRepo(repo: Repo, auth: RemoteAuth, fetchImpl: FetchLike): Promise<PushOutcome> {
  const { fs, dir } = repo;
  const url = await getRemoteUrl(repo);
  if (!url) return { ok: false, reason: "other", detail: "no remote" };
  const branch = (await git.currentBranch({ fs, dir, fullname: false }).catch(() => undefined)) || "main";
  const hasHead = await git.resolveRef({ fs, dir, ref: "HEAD" }).then(() => true, () => false);
  if (!hasHead) return { ok: false, reason: "no-commits", detail: "" };
  let refused = false;
  try {
    const result = await git.push({
      fs,
      dir,
      http: httpClient(fetchImpl),
      remote: REMOTE,
      ref: branch,
      onAuth: () => credentialsFor(url, auth),
      // Ask once; if the server says no, don't try the same details again
      onAuthFailure: () => { refused = true; return { cancel: true }; },
    });
    if (!result.ok) return { ok: false, reason: "rejected", detail: result.error ?? "" };
    const status = result.refs[`refs/heads/${branch}`];
    if (status && !status.ok) return { ok: false, reason: "rejected", detail: status.error ?? "" };
    await git.setConfig({ fs, dir, path: `branch.${branch}.remote`, value: REMOTE });
    await git.setConfig({ fs, dir, path: `branch.${branch}.merge`, value: `refs/heads/${branch}` });
    return { ok: true, branch };
  } catch (e) {
    return { ok: false, ...classify(e, refused) };
  }
}

function classify(e: unknown, refused: boolean): { reason: PushFailure; detail: string } {
  const err = e as { code?: string; data?: { statusCode?: number; reason?: string }; message?: string };
  const detail = err?.message ?? String(e);
  if (refused || err?.code === "UserCanceledError") return { reason: "auth", detail };
  if (err?.code === "PushRejectedError") return { reason: "rejected", detail };
  if (err?.code === "HttpError") {
    const status = err.data?.statusCode;
    if (status === 401 || status === 403) return { reason: "auth", detail };
    if (status === 404) return { reason: "not-found", detail };
  }
  if (err?.code === "SmartHttpError") return { reason: "not-found", detail };
  if (e instanceof TypeError || /fetch|network|connect|resolve|dns|timed? ?out/i.test(detail)) return { reason: "network", detail };
  return { reason: "other", detail };
}
