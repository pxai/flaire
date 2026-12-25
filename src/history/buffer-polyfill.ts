import { Buffer } from "buffer";

// isomorphic-git uses Node's global Buffer, which the webview doesn't have
const g = globalThis as { Buffer?: unknown };
if (!g.Buffer) g.Buffer = Buffer;
