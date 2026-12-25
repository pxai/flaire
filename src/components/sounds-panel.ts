import { t, type MessageKey } from "../i18n";
import { SOUND_GROUPS, MIXES, BINAURAL_BEATS, soundIcon } from "../sounds/catalog";
import { getMix, setActive, setVolume, setMaster, applyMix, allOff, currentMix, onMixChange, isActive } from "../sounds/mix";
import { getMixer } from "../sounds/mixer";
import type { SoundId } from "../sounds/voices";

/**
 * Tools → Background Sounds…: a mixer. Each sound is a tile that turns it on or off, with
 * its own volume; several can play together. Sounds keep playing when the window closes.
 */

export const SOUNDS_ICON = `<svg class="sounds-status-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.8"/></svg>`;

const PLAY_ICON = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5Z"/></svg>`;
const PAUSE_ICON = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`;

const name = (id: SoundId) => t(`sounds.${id}` as MessageKey);

function tile(id: SoundId): string {
  const mix = getMix();
  const on = mix.active.includes(id);
  const beat = BINAURAL_BEATS[id];
  const volume = Math.round(mix.volumes[id] * 100);
  return `
    <div class="sound-tile${on ? " on" : ""}" data-sound="${id}">
      <button type="button" class="sound-toggle" aria-pressed="${on}" data-sound="${id}">
        ${soundIcon(id)}
        <span class="sound-name">${name(id)}</span>
        ${beat ? `<span class="sound-note">${t("tools.hz", { n: beat })}</span>` : ""}
        ${id === "white" || id === "pink" || id === "brown" ? `<span class="sound-swatch sound-swatch-${id}" aria-hidden="true"></span>` : ""}
      </button>
      <input type="range" class="sound-volume" min="0" max="100" value="${volume}" data-sound="${id}"
             aria-label="${t("sounds.volumeOf", { sound: name(id) })}">
    </div>`;
}

let openOverlay: HTMLElement | null = null;

export function isSoundsOpen(): boolean {
  return !!openOverlay;
}

export function closeSounds(): void {
  openOverlay?.dispatchEvent(new Event("close"));
}

export function openSounds(): void {
  closeSounds();
  const mixer = getMixer();
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay sounds-overlay";
  overlay.innerHTML = `
    <div class="modal sounds-modal" role="dialog" aria-labelledby="sounds-title">
      <h2 id="sounds-title">${t("sounds.title")}</h2>
      <p class="settings-hint">${t("sounds.intro")}</p>
      ${mixer.available ? "" : `<p class="settings-hint sounds-unavailable">${t("sounds.unavailable")}</p>`}
      <div class="sounds-transport">
        <button type="button" class="sounds-play primary"></button>
        <label class="sounds-master">${t("sounds.volume")}
          <input type="range" id="sounds-master" min="0" max="100" value="${Math.round(getMix().master * 100)}">
        </label>
        <span class="sounds-meter" aria-hidden="true"><span class="sounds-meter-fill"></span></span>
        <button type="button" class="sounds-all-off">${t("sounds.allOff")}</button>
      </div>
      <h3>${t("sounds.mixes")}</h3>
      <div class="sounds-mixes" role="group" aria-label="${t("sounds.mixes")}">
        ${MIXES.map(m => `<button type="button" class="sounds-mix" data-mix="${m.id}" aria-pressed="false">${t(`sounds.mix.${m.id}` as MessageKey)}</button>`).join("")}
      </div>
      <div class="sounds-groups">
        ${SOUND_GROUPS.map(g => `
          <section class="sounds-group sounds-group-${g.id}" aria-label="${t(`sounds.group.${g.id}` as MessageKey)}">
            <h3>${t(`sounds.group.${g.id}` as MessageKey)}</h3>
            ${g.id === "binaural" ? `<p class="settings-hint">${t("sounds.binauralHint")}</p>` : ""}
            <div class="sounds-grid">${g.sounds.map(tile).join("")}</div>
          </section>`).join("")}
      </div>
      <div class="modal-actions">
        <button class="primary" data-action="done">${t("sounds.done")}</button>
      </div>
    </div>`;

  const playButton = overlay.querySelector<HTMLButtonElement>(".sounds-play")!;
  const meter = overlay.querySelector<HTMLElement>(".sounds-meter-fill")!;

  const refresh = () => {
    const mix = getMix();
    const playing = mixer.isPlaying();
    playButton.innerHTML = playing ? `${PAUSE_ICON}<span>${t("sounds.pause")}</span>` : `${PLAY_ICON}<span>${t("sounds.play")}</span>`;
    playButton.disabled = !mixer.available || (!playing && !mix.active.length);
    playButton.setAttribute("aria-pressed", String(playing));
    overlay.querySelector<HTMLButtonElement>(".sounds-all-off")!.disabled = !mix.active.length;
    overlay.querySelectorAll<HTMLElement>(".sound-tile").forEach(el => {
      const id = el.dataset.sound as SoundId;
      const on = mix.active.includes(id);
      el.classList.toggle("on", on);
      el.querySelector(".sound-toggle")!.setAttribute("aria-pressed", String(on));
      const slider = el.querySelector<HTMLInputElement>(".sound-volume")!;
      if (document.activeElement !== slider) slider.value = String(Math.round(mix.volumes[id] * 100));
    });
    const chosen = currentMix();
    overlay.querySelectorAll<HTMLElement>(".sounds-mix").forEach(el => el.setAttribute("aria-pressed", String(el.dataset.mix === chosen)));
  };

  let frame = 0;
  const animate = () => {
    meter.style.width = `${Math.round(mixer.level() * 100)}%`;
    frame = requestAnimationFrame(animate);
  };

  const offMix = onMixChange(refresh);
  const offPlaying = mixer.onPlayingChange(refresh);

  const close = () => {
    offMix();
    offPlaying();
    cancelAnimationFrame(frame);
    document.removeEventListener("keydown", onKey, true);
    overlay.remove();
    openOverlay = null;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };
  document.addEventListener("keydown", onKey, true);
  overlay.addEventListener("close", close);

  overlay.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    if (target === overlay || target.closest('[data-action="done"]')) return close();
    const toggle = target.closest<HTMLElement>(".sound-toggle");
    if (toggle) {
      const id = toggle.dataset.sound as SoundId;
      const on = !isActive(id);
      setActive(id, on);
      // Turning a sound on means "let me hear it"
      if (on && !mixer.isPlaying()) mixer.play();
      return;
    }
    const preset = target.closest<HTMLElement>(".sounds-mix");
    if (preset) {
      applyMix(preset.dataset.mix as Parameters<typeof applyMix>[0]);
      mixer.play();
      return;
    }
    if (target.closest(".sounds-play")) return mixer.toggle();
    if (target.closest(".sounds-all-off")) return allOff();
  });

  overlay.addEventListener("input", (e) => {
    const input = e.target as HTMLInputElement;
    const value = Number(input.value) / 100;
    if (input.id === "sounds-master") setMaster(value);
    else if (input.dataset.sound) setVolume(input.dataset.sound as SoundId, value);
  });

  document.body.appendChild(overlay);
  openOverlay = overlay;
  refresh();
  animate();
  (overlay.querySelector<HTMLElement>(".sounds-play:not(:disabled)") ?? overlay.querySelector<HTMLElement>(".sound-toggle"))?.focus();
}
