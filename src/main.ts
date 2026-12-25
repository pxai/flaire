import "@fontsource/libre-baskerville/400.css";
import "@fontsource/libre-baskerville/400-italic.css";
import "@fontsource/libre-baskerville/700.css";
import "@fontsource/eb-garamond/400.css";
import "@fontsource/eb-garamond/400-italic.css";
import "@fontsource/eb-garamond/700.css";
import "./style.css";
import { createApp } from "./components/app";

document.addEventListener("DOMContentLoaded", async () => {
  const root = document.getElementById("app");
  if (!root) return;
  // The online demo (vite --mode demo) runs on an in-memory book instead of Tauri
  if (import.meta.env.MODE === "demo") {
    const { startDemo } = await import("./demo");
    createApp(root, await startDemo());
    return;
  }
  createApp(root);
});
