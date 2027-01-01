// Small helpers for git remotes that don't need isomorphic-git, so the interface can use them
// without loading it

export interface RemoteAuth {
  /** Empty = chosen from the server (a token alone is enough for GitHub, GitLab and Bitbucket). */
  username: string;
  /** A password or, for most servers, an access token. */
  token: string;
}

/** The username and password isomorphic-git sends. */
export interface BasicAuth {
  username?: string;
  password?: string;
}

/** What the remote dialog accepts: an http(s) address. SSH addresses (git@host:…) can't be used. */
export function checkRemoteUrl(url: string): "ok" | "empty" | "ssh" | "invalid" {
  const u = url.trim();
  if (!u) return "empty";
  if (/^(ssh:\/\/|git@|[\w.-]+@[\w.-]+:)/.test(u)) return "ssh";
  try {
    const parsed = new URL(u);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") && parsed.hostname ? "ok" : "invalid";
  } catch {
    return "invalid";
  }
}

/** "https://github.com/me/book.git" → "github.com/me/book" */
export function shortRemote(url: string): string {
  return url.trim().replace(/^[a-z]+:\/\//i, "").replace(/^[^@/]+@/, "").replace(/\.git$/, "").replace(/\/+$/, "");
}

/**
 * The username and password to send. With a token and no username, each service's own
 * convention: GitHub takes the token as the username, GitLab and Bitbucket a fixed name.
 */
export function credentialsFor(url: string, { username, token }: RemoteAuth): BasicAuth {
  if (username.trim()) return { username: username.trim(), password: token };
  if (!token) return {};
  const host = (() => { try { return new URL(url).hostname; } catch { return ""; } })();
  if (/(^|\.)gitlab\./.test(host)) return { username: "oauth2", password: token };
  if (/(^|\.)bitbucket\.org$/.test(host)) return { username: "x-token-auth", password: token };
  return { username: token, password: "x-oauth-basic" };
}

