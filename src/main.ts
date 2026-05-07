import "./style.css";
import { createApp } from "./components/app";

document.addEventListener("DOMContentLoaded", () => {
  const root = document.getElementById("app");
  if (root) {
    createApp(root);
  }
});
