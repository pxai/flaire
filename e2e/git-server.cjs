// A real git server for tests: git's own `git http-backend` behind a small HTTP server, with
// optional Basic authentication. Used by the unit tests and the e2e tests of pushing (US-021).
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, execFileSync } = require("child_process");

/**
 * Start a server with one empty bare repository, `book.git`.
 * @param {{ username?: string, password?: string }} [auth] required credentials, if any
 */
function startGitServer(auth = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "flaire-git-server-"));
  const bare = path.join(root, "book.git");
  execFileSync("git", ["init", "--bare", "--quiet", "--initial-branch=main", bare]);
  execFileSync("git", ["config", "http.receivepack", "true"], { cwd: bare });
  const requests = [];

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    requests.push({ method: req.method, path: url.pathname, authorization: req.headers.authorization ?? null });
    if (auth.username !== undefined) {
      const expected = "Basic " + Buffer.from(`${auth.username}:${auth.password ?? ""}`).toString("base64");
      if (req.headers.authorization !== expected) {
        res.writeHead(401, { "WWW-Authenticate": 'Basic realm="git"' });
        res.end("Unauthorized");
        return;
      }
    }
    const cgi = spawn("git", ["http-backend"], {
      env: {
        ...process.env,
        GIT_PROJECT_ROOT: root,
        GIT_HTTP_EXPORT_ALL: "1",
        PATH_INFO: decodeURIComponent(url.pathname),
        QUERY_STRING: url.search.slice(1),
        REQUEST_METHOD: req.method,
        CONTENT_TYPE: req.headers["content-type"] ?? "",
        CONTENT_LENGTH: req.headers["content-length"] ?? "",
        REMOTE_USER: auth.username || "writer",
        REMOTE_ADDR: "127.0.0.1",
      },
    });
    req.pipe(cgi.stdin);
    const chunks = [];
    cgi.stdout.on("data", c => chunks.push(c));
    cgi.stderr.on("data", () => {});
    cgi.on("close", () => {
      const out = Buffer.concat(chunks);
      const split = out.indexOf("\r\n\r\n");
      const head = out.subarray(0, split).toString("utf8");
      const body = out.subarray(split + 4);
      let status = 200;
      const headers = {};
      for (const line of head.split("\r\n")) {
        const i = line.indexOf(":");
        if (i < 0) continue;
        const key = line.slice(0, i).trim();
        const value = line.slice(i + 1).trim();
        if (key.toLowerCase() === "status") status = parseInt(value, 10);
        else headers[key] = value;
      }
      res.writeHead(status, headers);
      res.end(body);
    });
  });

  return new Promise(resolve => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        url: `http://127.0.0.1:${port}/book.git`,
        bare,
        requests,
        /** The commit a branch points to on the server, or null. */
        head(branch = "main") {
          try {
            return execFileSync("git", ["rev-parse", `refs/heads/${branch}`], { cwd: bare, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
          } catch {
            return null;
          }
        },
        /** The message of a branch's last commit on the server. */
        lastMessage(branch = "main") {
          return execFileSync("git", ["log", "-1", "--format=%s", branch], { cwd: bare }).toString().trim();
        },
        close() {
          return new Promise(done => {
            server.close(() => {
              fs.rmSync(root, { recursive: true, force: true });
              done();
            });
            // Don't wait for idle keep-alive connections to time out
            server.closeAllConnections();
          });
        },
      });
    });
  });
}

module.exports = { startGitServer };
