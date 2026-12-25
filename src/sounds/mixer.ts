import { startVoice, type SoundId, type Voice } from "./voices";
import { getMix, onMixChange, type SoundMix } from "./mix";

/**
 * Plays the mix: one voice per sound that is on, each through its own volume, then the master
 * volume and a limiter (so several loud sounds together don't clip). Volumes fade, so nothing
 * clicks. Pausing stops the voices (no work for the computer) and keeps the mix.
 */

type AudioContextClass = typeof AudioContext;

const FADE = 0.35; // seconds

/** Sliders feel even when the gain grows with the square of their position */
export const volumeToGain = (volume: number) => volume * volume;

interface Playing {
  voice: Voice;
  gain: GainNode;
}

export class Mixer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private playing = new Map<SoundId, Playing>();
  private on = false;
  private listeners: Array<(playing: boolean) => void> = [];
  private samples: Float32Array<ArrayBuffer> | null = null;

  constructor(private AudioCtx: AudioContextClass | undefined = defaultAudioContext()) {
    onMixChange(mix => this.sync(mix));
  }

  /** Whether this computer can play sound at all */
  get available(): boolean {
    return !!this.AudioCtx;
  }

  isPlaying(): boolean {
    return this.on;
  }

  /** Play the sounds that are on (nothing happens if none are). */
  play(): void {
    const mix = getMix();
    if (!this.AudioCtx || !mix.active.length) return;
    this.setOn(true);
    this.sync(mix);
  }

  pause(): void {
    if (!this.on) return;
    this.setOn(false);
    this.sync(getMix());
  }

  toggle(): void {
    if (this.on) this.pause();
    else this.play();
  }

  onPlayingChange(fn: (playing: boolean) => void): () => void {
    this.listeners.push(fn);
    return () => { this.listeners = this.listeners.filter(l => l !== fn); };
  }

  /** How loud the output is right now, 0–1 (for a level meter) */
  level(): number {
    if (!this.analyser || !this.on) return 0;
    this.samples ??= new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const v of this.samples) sum += v * v;
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 4);
  }

  private setOn(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    this.listeners.forEach(fn => fn(on));
  }

  private context(): AudioContext {
    if (!this.ctx) {
      this.ctx = new this.AudioCtx!();
      this.master = this.ctx.createGain();
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.25;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.master.connect(limiter);
      limiter.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    // Browsers start audio suspended until the person does something; play() comes from a click
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  /** Make what plays match the mix. */
  private sync(mix: SoundMix): void {
    // The last sound turned off: stop playing
    if (this.on && !mix.active.length) this.setOn(false);
    const wanted = new Set(this.on ? mix.active : []);

    for (const [id, p] of this.playing) {
      if (!wanted.has(id)) this.fadeOut(id, p);
    }
    if (!wanted.size) return;

    const ctx = this.context();
    const now = ctx.currentTime;
    this.master!.gain.setTargetAtTime(volumeToGain(mix.master), now, FADE / 3);
    for (const id of wanted) {
      let p = this.playing.get(id);
      if (!p) {
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(this.master!);
        p = { voice: startVoice(id, ctx, gain), gain };
        this.playing.set(id, p);
      }
      p.gain.gain.cancelScheduledValues(now);
      p.gain.gain.setTargetAtTime(volumeToGain(mix.volumes[id]), now, FADE / 3);
    }
  }

  private fadeOut(id: SoundId, p: Playing): void {
    this.playing.delete(id);
    const now = this.ctx!.currentTime;
    p.gain.gain.cancelScheduledValues(now);
    p.gain.gain.setTargetAtTime(0, now, FADE / 3);
    setTimeout(() => {
      p.voice.stop();
      p.gain.disconnect();
    }, FADE * 3000);
  }
}

function defaultAudioContext(): AudioContextClass | undefined {
  if (typeof window === "undefined") return undefined;
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext;
}

let shared: Mixer | null = null;

/** The app's one mixer */
export function getMixer(): Mixer {
  shared ??= new Mixer();
  return shared;
}
