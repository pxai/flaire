import {
  CloudRain, CloudLightning, Waves, Wind, Droplets, Bird, MoonStar, Flame, TrainFront, Fan,
  AudioWaveform, Headphones, type IconNode,
} from "lucide";
import type { SoundId } from "./voices";

/** The background sounds as the mixer shows them: in groups, with an icon each. */

export type SoundGroupId = "nature" | "indoors" | "noise" | "binaural";

export const SOUND_GROUPS: { id: SoundGroupId; sounds: SoundId[] }[] = [
  { id: "nature", sounds: ["rain", "storm", "waves", "wind", "stream", "birds", "crickets"] },
  { id: "indoors", sounds: ["fire", "train", "fan"] },
  { id: "noise", sounds: ["white", "pink", "brown"] },
  { id: "binaural", sounds: ["focus", "calm", "deep"] },
];

const ICONS: Record<SoundId, IconNode> = {
  rain: CloudRain, storm: CloudLightning, waves: Waves, wind: Wind, stream: Droplets, birds: Bird,
  crickets: MoonStar, fire: Flame, train: TrainFront, fan: Fan,
  white: AudioWaveform, pink: AudioWaveform, brown: AudioWaveform,
  focus: Headphones, calm: Headphones, deep: Headphones,
};

/** The beat each binaural sound makes, in beats per second */
export const BINAURAL_BEATS: Partial<Record<SoundId, number>> = { focus: 14, calm: 10, deep: 6 };

export function soundIcon(id: SoundId): string {
  const body = ICONS[id].map(([tag, attrs]) =>
    `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${String(v)}"`).join(" ")}/>`).join("");
  return `<svg class="sound-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

/** Ready-made mixes: sound and volume (0–1) */
export type MixId = "rainyStudy" | "seaside" | "nightTrain" | "summerNight" | "deepFocus";

export const MIXES: { id: MixId; sounds: Partial<Record<SoundId, number>> }[] = [
  { id: "rainyStudy", sounds: { rain: 0.65, fire: 0.5 } },
  { id: "seaside", sounds: { waves: 0.75, wind: 0.3, birds: 0.35 } },
  { id: "nightTrain", sounds: { train: 0.65, rain: 0.35 } },
  { id: "summerNight", sounds: { crickets: 0.5, stream: 0.35, wind: 0.2 } },
  { id: "deepFocus", sounds: { brown: 0.6, focus: 0.35 } },
];
