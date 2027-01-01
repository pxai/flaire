import { t } from "../i18n";
import { modal } from "./explorer-dialogs";
import { checkRemoteUrl } from "../history/remote-url";

export interface RemoteDetails {
  url: string;
  username: string;
  token: string;
}

export type RemoteChoice = { action: "save"; details: RemoteDetails } | { action: "remove" } | null;

function escapeAttr(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Ask for the remote git repository a book's history is pushed to: its https address and,
 * for private repositories or pushing, a username and a password or access token.
 */
export function openRemoteDialog(current: RemoteDetails | null): Promise<RemoteChoice> {
  const v = current ?? { url: "", username: "", token: "" };
  return modal<RemoteChoice>("explorer-dialog remote-dialog", `
      <h2>${t("remote.title")}</h2>
      <p>${t("remote.intro")}</p>
      <form class="settings-section remote-form" novalidate>
        <label>${t("remote.url")}
          <input type="url" id="remote-url" value="${escapeAttr(v.url)}" placeholder="https://github.com/you/your-book.git" autocomplete="off" spellcheck="false">
        </label>
        <label>${t("remote.username")}
          <input type="text" id="remote-username" value="${escapeAttr(v.username)}" placeholder="${t("remote.optional")}" autocomplete="off" spellcheck="false">
        </label>
        <label>${t("remote.token")}
          <input type="password" id="remote-token" value="${escapeAttr(v.token)}" autocomplete="off">
        </label>
        <p class="settings-hint">${t("remote.tokenHint")}</p>
        <p class="remote-error" role="alert" hidden></p>
      </form>
      <div class="modal-actions">
        ${current ? `<button data-action="remove" class="danger modal-action-left">${t("remote.remove")}</button>` : ""}
        <button data-action="cancel">${t("common.cancel")}</button>
        <button data-action="save" class="primary">${t("remote.save")}</button>
      </div>`, null, (el, close) => {
    const url = el.querySelector<HTMLInputElement>("#remote-url")!;
    const username = el.querySelector<HTMLInputElement>("#remote-username")!;
    const token = el.querySelector<HTMLInputElement>("#remote-token")!;
    const error = el.querySelector<HTMLElement>(".remote-error")!;
    const save = () => {
      const check = checkRemoteUrl(url.value);
      if (check !== "ok") {
        error.textContent = t(check === "ssh" ? "remote.errorSsh" : check === "empty" ? "remote.errorEmpty" : "remote.errorInvalid");
        error.hidden = false;
        url.focus();
        return;
      }
      close({ action: "save", details: { url: url.value.trim(), username: username.value.trim(), token: token.value } });
    };
    el.querySelector("form")!.addEventListener("submit", e => { e.preventDefault(); save(); });
    el.querySelectorAll("input").forEach(i => i.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); save(); }
    }));
    el.querySelector('[data-action="save"]')!.addEventListener("click", save);
    el.querySelector('[data-action="cancel"]')!.addEventListener("click", () => close(null));
    el.querySelector('[data-action="remove"]')?.addEventListener("click", () => close({ action: "remove" }));
    url.focus();
    url.select();
  });
}
