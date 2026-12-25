import { fillNoise, makeLoopable, seededRandom, type NoiseColor } from "./noise";

/**
 * Every background sound is made here, live, with Web Audio: noise through filters, and
 * events (rain drops, crackles, bird calls, rail joints…) scheduled a little ahead of time.
 * Nothing is downloaded, so it works offline and there are no recordings to license.
 *
 * A voice plays into the node it is given until stop(). It works in an OfflineAudioContext
 * too (the tests render each sound): `horizon` says how far ahead the first events are
 * scheduled.
 */

export interface Voice {
  stop(): void;
}

export interface VoiceOptions {
  /** Seconds of events scheduled at the start (more for offline rendering) */
  horizon?: number;
  random?: () => number;
}

export type SoundId =
  | "white" | "pink" | "brown"
  | "rain" | "storm" | "waves" | "wind" | "fire" | "stream" | "birds" | "crickets" | "train" | "fan"
  | "focus" | "calm" | "deep";

type Build = (kit: Kit) => void;

// ── Building blocks ──────────────────────────────────────────────────────────

const buffers = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();

/** A few seconds of stereo noise that loops without a click (made once per context). */
function noiseBuffer(ctx: BaseAudioContext, color: NoiseColor): AudioBuffer {
  let cache = buffers.get(ctx);
  if (!cache) buffers.set(ctx, (cache = new Map()));
  const key = `noise-${color}`;
  let buffer = cache.get(key);
  if (!buffer) {
    const seconds = 6;
    const fade = Math.round(ctx.sampleRate * 0.25);
    const length = Math.round(ctx.sampleRate * seconds);
    buffer = ctx.createBuffer(2, length - fade, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = makeLoopable(fillNoise(new Float32Array(length), color, seededRandom(17 + ch * 101 + color.length)), fade);
      buffer.getChannelData(ch).set(data);
    }
    cache.set(key, buffer);
  }
  return buffer;
}

/** Schedules sounds, keeps track of what it made, and undoes it all on stop. */
class Kit {
  readonly bus: GainNode;
  private sources: AudioScheduledSourceNode[] = [];
  private timers: ReturnType<typeof setInterval>[] = [];
  private stopped = false;
  readonly random: () => number;
  readonly horizon: number;

  constructor(readonly ctx: BaseAudioContext, out: AudioNode, options: VoiceOptions) {
    this.bus = ctx.createGain();
    this.bus.connect(out);
    this.random = options.random ?? Math.random;
    this.horizon = options.horizon ?? 0.6;
  }

  get now(): number {
    return this.ctx.currentTime;
  }

  /** A number between a and b */
  between(a: number, b: number): number {
    return a + (b - a) * this.random();
  }

  gain(value: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = value;
    return g;
  }

  filter(type: BiquadFilterType, frequency: number, q = 0.7): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    return f;
  }

  /** A stereo position; plain pass-through where panning isn't available */
  pan(value: number): AudioNode {
    if (typeof this.ctx.createStereoPanner !== "function") return this.gain(1);
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, value));
    return p;
  }

  /** Connect nodes in a row; the last one goes to the bus. */
  chain(...nodes: AudioNode[]): AudioNode {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    nodes[nodes.length - 1].connect(this.bus);
    return nodes[0];
  }

  /** Endless noise of a colour, from a random point of the loop. */
  noise(color: NoiseColor): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuffer(this.ctx, color);
    src.loop = true;
    src.start(this.now, this.random() * src.buffer.duration);
    this.sources.push(src);
    return src;
  }

  /** A short piece of noise for one event, starting at `time`. */
  burst(color: NoiseColor, time: number, duration: number): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuffer(this.ctx, color);
    // Longer than the loop (a wave, a roll of thunder): go round it
    const room = src.buffer.duration - duration - 0.01;
    src.loop = room <= 0;
    src.start(time, this.random() * (room > 0 ? room : src.buffer.duration), duration + 0.01);
    return src;
  }

  oscillator(type: OscillatorType, frequency: number, start = true): OscillatorNode {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    if (start) {
      osc.start(this.now);
      this.sources.push(osc);
    }
    return osc;
  }

  /** A gain envelope for one event: up in `attack`, down to silence in `decay`. */
  envelope(time: number, level: number, attack: number, decay: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(level, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
    return g;
  }

  /** Move a parameter to new values now and then, smoothly. */
  drift(param: AudioParam, every: [number, number], next: () => number, smooth: number): void {
    this.events(() => this.between(every[0], every[1]), (time) => param.setTargetAtTime(next(), time, smooth));
  }

  /**
   * Call `event(time)` at intervals given by `gap()`, scheduling a little ahead of the audio
   * clock so timing stays exact even if the page is busy.
   */
  events(gap: () => number, event: (time: number) => void, firstAt?: number): void {
    let next = this.now + (firstAt ?? gap() * this.random());
    const fill = (until: number) => {
      while (next < until && !this.stopped) {
        event(next);
        next += Math.max(0.005, gap());
      }
    };
    fill(this.now + this.horizon);
    this.timers.push(setInterval(() => fill(this.now + 0.6), 200));
  }

  stop(): void {
    this.stopped = true;
    this.timers.forEach(clearInterval);
    for (const src of this.sources) {
      try { src.stop(); } catch { /* already stopped */ }
    }
    this.bus.disconnect();
  }
}

// ── The sounds ───────────────────────────────────────────────────────────────

const noiseColor = (color: NoiseColor, level: number): Build => (k) => {
  k.chain(k.noise(color), k.gain(level));
};

function rainBed(k: Kit, level: number): void {
  k.chain(k.noise("pink"), k.filter("highpass", 500), k.filter("lowpass", 7500), k.gain(0.5 * level));
  k.chain(k.noise("brown"), k.filter("lowpass", 700), k.gain(0.45 * level));
  // Drops on leaves and roofs: short clicks of filtered noise, all over the stereo field
  k.events(() => k.between(0.008, 0.045) / level, (t) => {
    const dur = k.between(0.004, 0.02);
    k.chain(k.burst("white", t, dur), k.filter("bandpass", k.between(1500, 6000), 1.4),
      k.envelope(t, k.between(0.05, 0.3), 0.001, dur), k.pan(k.between(-0.9, 0.9)));
  });
}

const rain: Build = (k) => rainBed(k, 1);

const storm: Build = (k) => {
  rainBed(k, 1.0);
  // Wind through it
  const wind = k.filter("bandpass", 400, 0.8);
  const windLevel = k.gain(0.25);
  k.chain(k.noise("pink"), wind, windLevel);
  k.drift(wind.frequency, [1.5, 3.5], () => k.between(250, 700), 1.2);
  // Thunder: a few rolls of deep noise, now and then
  k.events(() => k.between(12, 30), (t) => {
    const rolls = 2 + Math.floor(k.random() * 3);
    let at = t;
    for (let i = 0; i < rolls; i++) {
      const decay = k.between(2.5, 6);
      k.chain(k.burst("brown", at, 0.4 + decay), k.filter("lowpass", k.between(120, 350)),
        k.envelope(at, k.between(0.25, 0.5), k.between(0.05, 0.5), decay), k.pan(k.between(-0.6, 0.6)));
      at += k.between(0.3, 1.4);
    }
  }, k.between(3, 8));
};

const waves: Build = (k) => {
  // The sea's constant wash
  k.chain(k.noise("brown"), k.filter("lowpass", 450), k.gain(0.35));
  // Each wave swells, breaks into brighter foam, and draws back
  k.events(() => k.between(5, 9), (t) => {
    const rise = k.between(2, 3.5);
    const fall = k.between(3.5, 6);
    const src = k.burst("pink", t, rise + fall + 1);
    const lowpass = k.filter("lowpass", 250, 0.5);
    lowpass.frequency.setValueAtTime(250, t);
    lowpass.frequency.exponentialRampToValueAtTime(k.between(1200, 2400), t + rise);
    lowpass.frequency.exponentialRampToValueAtTime(300, t + rise + fall);
    const g = k.ctx.createGain();
    const level = k.between(0.5, 0.8);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, t + rise + fall);
    k.chain(src, lowpass, g, k.pan(k.between(-0.5, 0.5)));
  }, 0.1);
};

const wind: Build = (k) => {
  // Two layers that move on their own, for a wide sound with gusts
  for (const side of [-0.6, 0.6]) {
    const band = k.filter("bandpass", 500, 0.9);
    const level = k.gain(0.6);
    k.chain(k.noise(side < 0 ? "pink" : "brown"), band, level, k.pan(side));
    k.drift(band.frequency, [1.2, 3.5], () => k.between(220, 950), 1.4);
    k.drift(level.gain, [1.5, 4], () => k.between(0.15, 0.9), 1.6);
  }
};

const fire: Build = (k) => {
  // The low roar of the flames, flickering
  const roar = k.gain(0.5);
  k.chain(k.noise("brown"), k.filter("lowpass", 500), roar);
  k.drift(roar.gain, [0.15, 0.5], () => k.between(0.3, 0.7), 0.15);
  // Crackles: tiny bright clicks, often in little bursts
  k.events(() => (k.random() < 0.3 ? k.between(0.01, 0.04) : k.between(0.05, 0.35)), (t) => {
    const dur = k.between(0.001, 0.006);
    k.chain(k.burst("white", t, dur), k.filter("highpass", k.between(1200, 3500)),
      k.envelope(t, k.between(0.1, 0.38), 0.0005, dur), k.pan(k.between(-0.7, 0.7)));
  });
  // Pops: wood splitting
  k.events(() => k.between(1.5, 5), (t) => {
    k.chain(k.burst("white", t, 0.06), k.filter("bandpass", k.between(200, 700), 3),
      k.envelope(t, k.between(0.3, 0.6), 0.002, 0.05), k.pan(k.between(-0.5, 0.5)));
  });
};

const stream: Build = (k) => {
  k.chain(k.noise("white"), k.filter("bandpass", 1100, 0.5), k.gain(0.3));
  k.chain(k.noise("pink"), k.filter("lowpass", 2200), k.gain(0.3));
  // Bubbling: narrow bands that jump around quickly
  for (const side of [-0.7, 0, 0.7]) {
    const band = k.filter("bandpass", 1200, 8);
    k.chain(k.noise("pink"), band, k.gain(0.9), k.pan(side));
    k.drift(band.frequency, [0.04, 0.12], () => k.between(500, 2600), 0.02);
  }
};

const birds: Build = (k) => {
  // Leaves in a light breeze
  k.chain(k.noise("pink"), k.filter("highpass", 2500), k.gain(0.04));
  k.chain(k.noise("brown"), k.filter("lowpass", 300), k.gain(0.12));
  k.events(() => k.between(0.7, 3.5), (t) => {
    const osc = k.oscillator("sine", 3000, false);
    const g = k.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    const level = k.between(0.12, 0.4); // near and far birds
    let at = t;
    const note = (f0: number, f1: number, dur: number) => {
      osc.frequency.setValueAtTime(f0, at);
      osc.frequency.exponentialRampToValueAtTime(f1, at + dur);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(level, at + dur * 0.2);
      g.gain.linearRampToValueAtTime(0, at + dur);
      at += dur;
    };
    const kind = k.random();
    if (kind < 0.45) {
      // Chirps: a few quick falling notes
      const n = 2 + Math.floor(k.random() * 4);
      const f = k.between(3000, 5200);
      for (let i = 0; i < n; i++) { note(f, f - k.between(700, 1500), k.between(0.05, 0.11)); at += k.between(0.04, 0.09); }
    } else if (kind < 0.75) {
      // A whistle that rises and falls
      const f = k.between(1800, 2900);
      note(f, f * 1.3, k.between(0.15, 0.25));
      note(f * 1.3, f * 0.95, k.between(0.15, 0.3));
    } else {
      // A trill
      const n = 8 + Math.floor(k.random() * 8);
      const f = k.between(4000, 6000);
      for (let i = 0; i < n; i++) { note(f + (i % 2 ? 300 : -300), f, 0.025); at += 0.015; }
    }
    k.chain(osc, g, k.pan(k.between(-0.9, 0.9)));
    osc.start(t);
    osc.stop(at + 0.05);
  });
};

const crickets: Build = (k) => {
  // A still night
  k.chain(k.noise("brown"), k.filter("lowpass", 250), k.gain(0.2));
  for (const [side, rate] of [[-0.6, 0.8], [0.5, 1.05], [0.1, 0.65]] as const) {
    const freq = k.between(4200, 4900);
    const g = k.ctx.createGain();
    g.gain.value = 0;
    k.chain(k.oscillator("sine", freq), g, k.pan(side));
    const level = k.between(0.06, 0.14);
    k.events(() => rate * k.between(0.9, 1.1), (t) => {
      // A chirp: three or four quick pulses
      const pulses = 3 + Math.floor(k.random() * 2);
      for (let i = 0; i < pulses; i++) {
        const at = t + i * 0.04;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(level, at + 0.005);
        g.gain.setValueAtTime(level, at + 0.015);
        g.gain.linearRampToValueAtTime(0, at + 0.02);
      }
    });
  }
};

const train: Build = (k) => {
  // The rumble of the carriage, swaying a little
  const rumble = k.gain(0.5);
  k.chain(k.noise("brown"), k.filter("lowpass", 220), rumble);
  const sway = k.oscillator("sine", 0.23);
  const depth = k.gain(0.12);
  sway.connect(depth);
  depth.connect(rumble.gain);
  k.chain(k.noise("pink"), k.filter("bandpass", 500, 0.7), k.gain(0.15));
  // The rail joints: di-dum … di-dum, as each bogie rolls over them
  const clack = (t: number, level: number) => {
    k.chain(k.burst("white", t, 0.03), k.filter("bandpass", k.between(1200, 1800), 1.5), k.envelope(t, 0.25 * level, 0.001, 0.03));
    const thump = k.oscillator("sine", 70, false);
    k.chain(thump, k.envelope(t, 0.4 * level, 0.002, 0.09));
    thump.start(t);
    thump.stop(t + 0.12);
  };
  k.events(() => k.between(1.55, 1.65), (t) => {
    const level = k.between(0.8, 1);
    clack(t, level);
    clack(t + 0.12, level * 0.9);
    clack(t + 0.45, level * 0.8);
    clack(t + 0.57, level * 0.75);
  });
};

const fan: Build = (k) => {
  const air = k.gain(0.6);
  k.chain(k.noise("brown"), k.filter("lowpass", 700), air);
  k.chain(k.noise("pink"), k.filter("bandpass", 1800, 0.6), k.gain(0.07));
  // The motor's hum, and the blades going round
  k.chain(k.oscillator("sine", 100), k.gain(0.015));
  k.chain(k.oscillator("sine", 200), k.gain(0.006));
  const blades = k.oscillator("sine", 12);
  const depth = k.gain(0.06);
  blades.connect(depth);
  depth.connect(air.gain);
};

/**
 * Binaural beats: a slightly different tone in each ear. The brain hears the difference as a
 * slow beat (here 14, 10 or 6 a second). They need headphones.
 */
const binaural = (beat: number, carrier: number): Build => (k) => {
  const merger = k.ctx.createChannelMerger(2);
  k.oscillator("sine", carrier).connect(merger, 0, 0);
  k.oscillator("sine", carrier + beat).connect(merger, 0, 1);
  k.chain(merger, k.gain(0.13));
};

const BUILDS: Record<SoundId, Build> = {
  white: noiseColor("white", 0.16),
  pink: noiseColor("pink", 0.45),
  brown: noiseColor("brown", 0.7),
  rain, storm, waves, wind, fire, stream, birds, crickets, train, fan,
  focus: binaural(14, 220),
  calm: binaural(10, 200),
  deep: binaural(6, 180),
};

export const SOUND_IDS = Object.keys(BUILDS) as SoundId[];

export function startVoice(id: SoundId, ctx: BaseAudioContext, out: AudioNode, options: VoiceOptions = {}): Voice {
  const kit = new Kit(ctx, out, options);
  BUILDS[id](kit);
  return { stop: () => kit.stop() };
}
