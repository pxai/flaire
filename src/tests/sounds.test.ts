import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { fillNoise, makeLoopable, seededRandom, rms, brightness } from "../sounds/noise";
import { SOUND_IDS, startVoice } from "../sounds/voices";
import { SOUND_GROUPS, MIXES, soundIcon } from "../sounds/catalog";
import {
  getMix, setActive, setVolume, setMaster, applyMix, allOff, currentMix, normalizeMix, resetMix, onMixChange, DEFAULT_VOLUME,
} from "../sounds/mix";
import { Mixer, volumeToGain } from "../sounds/mixer";
import { messagesFor, LOCALES, type MessageKey } from "../i18n";

// ── A small stand-in for Web Audio: nodes that record how they are connected ──

class FakeParam {
  value: number;
  events: string[] = [];
  constructor(value = 0) { this.value = value; }
  setValueAtTime(v: number) { this.events.push("set"); this.value = v; return this; }
  linearRampToValueAtTime(v: number) { this.events.push("linear"); this.value = v; return this; }
  exponentialRampToValueAtTime(v: number) {
    if (v <= 0) throw new RangeError("exponential ramps need a positive value");
    this.events.push("exp"); this.value = v; return this;
  }
  setTargetAtTime(v: number) { this.events.push("target"); this.value = v; return this; }
  cancelScheduledValues() { this.events.push("cancel"); return this; }
}

class FakeNode {
  static live = 0;
  outputs: unknown[] = [];
  started = false;
  stopped = false;
  [param: string]: unknown;
  constructor(public kind: string, params: Record<string, number> = {}) {
    for (const [k, v] of Object.entries(params)) this[k] = new FakeParam(v);
  }
  connect(target: unknown) { this.outputs.push(target); return target; }
  disconnect() { this.outputs = []; }
  /** One-shot sources end by themselves */
  oneShot = false;
  start(_when?: number, offset = 0, duration?: number) {
    if (offset < 0) throw new RangeError("negative offset");
    this.oneShot = duration !== undefined;
    this.started = true;
    FakeNode.live++;
  }
  stop() { if (this.started && !this.stopped) FakeNode.live--; this.stopped = true; }
}

class FakeAudioContext {
  static made: FakeAudioContext[] = [];
  currentTime = 0;
  sampleRate = 8000;
  state = "suspended";
  destination = new FakeNode("destination");
  nodes: FakeNode[] = [];
  constructor() { FakeAudioContext.made.push(this); }
  private node(kind: string, params?: Record<string, number>) {
    const n = new FakeNode(kind, params);
    this.nodes.push(n);
    return n;
  }
  resume() { this.state = "running"; return Promise.resolve(); }
  createGain() { return this.node("gain", { gain: 1 }); }
  createBiquadFilter() { return Object.assign(this.node("filter", { frequency: 350, Q: 1 }), { type: "lowpass" }); }
  createStereoPanner() { return this.node("pan", { pan: 0 }); }
  createOscillator() { return Object.assign(this.node("oscillator", { frequency: 440 }), { type: "sine" }); }
  createChannelMerger() { return this.node("merger"); }
  createDynamicsCompressor() { return this.node("limiter", { threshold: 0, knee: 0, ratio: 1, attack: 0, release: 0 }); }
  createAnalyser() {
    return Object.assign(this.node("analyser"), {
      fftSize: 1024,
      getFloatTimeDomainData: (out: Float32Array) => out.fill(0.1),
    });
  }
  createBufferSource() { return Object.assign(this.node("source"), { buffer: null, loop: false }); }
  createBuffer(channels: number, length: number, sampleRate: number) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c: number) => data[c] };
  }
}

const asContext = () => new FakeAudioContext() as unknown as AudioContext;

beforeEach(() => {
  resetMix();
  FakeAudioContext.made = [];
  FakeNode.live = 0;
});

// Only the timers sounds use: faking everything also stops the test runner between tests
const TIMERS: ("setTimeout" | "clearTimeout" | "setInterval" | "clearInterval")[] = ["setTimeout", "clearTimeout", "setInterval", "clearInterval"];

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe("noise colours", () => {
  const sample = (color: "white" | "pink" | "brown") => fillNoise(new Float32Array(48000), color, seededRandom(7));

  it("makes white, pink and brown noise, each deeper than the last", () => {
    const white = brightness(sample("white"));
    const pink = brightness(sample("pink"));
    const brown = brightness(sample("brown"));
    expect(white).toBeGreaterThan(1.8); // white noise: about 2
    expect(pink).toBeLessThan(white / 2);
    expect(brown).toBeLessThan(pink / 4);
  });

  it("is centred on zero and scaled to its peak", () => {
    for (const color of ["white", "pink", "brown"] as const) {
      const data = sample(color);
      const mean = data.reduce((a, b) => a + b, 0) / data.length;
      expect(Math.abs(mean), color).toBeLessThan(0.01);
      expect(Math.max(...data.map(Math.abs)), color).toBeCloseTo(0.9, 5);
      expect(rms(data), color).toBeGreaterThan(0.05);
    }
  });

  it("repeats a run from the same seed", () => {
    expect(fillNoise(new Float32Array(100), "pink", seededRandom(3))).toEqual(fillNoise(new Float32Array(100), "pink", seededRandom(3)));
    expect(fillNoise(new Float32Array(100), "pink", seededRandom(3))).not.toEqual(fillNoise(new Float32Array(100), "pink", seededRandom(4)));
  });

  it("loops without a jump: the end leads into the start", () => {
    const data = fillNoise(new Float32Array(20000), "brown", seededRandom(9));
    const loop = makeLoopable(data, 1000);
    expect(loop.length).toBe(19000);
    // Going round, the last sample leads into the first like any two neighbours do
    let step = 0;
    for (let i = 1; i < loop.length; i++) step += Math.abs(loop[i] - loop[i - 1]);
    step /= loop.length - 1;
    expect(Math.abs(loop[0] - loop[loop.length - 1])).toBeLessThan(4 * step);
  });
});

describe("the sounds", () => {
  it("has a name in every language, and an icon, for every sound, group and mix", () => {
    const grouped = SOUND_GROUPS.flatMap(g => g.sounds);
    expect([...grouped].sort()).toEqual([...SOUND_IDS].sort());
    for (const { id: locale } of LOCALES) {
      const messages = messagesFor(locale);
      for (const id of SOUND_IDS) expect(messages[`sounds.${id}` as MessageKey], `${locale} ${id}`).toBeTruthy();
      for (const g of SOUND_GROUPS) expect(messages[`sounds.group.${g.id}` as MessageKey]).toBeTruthy();
      for (const m of MIXES) expect(messages[`sounds.mix.${m.id}` as MessageKey]).toBeTruthy();
    }
    for (const id of SOUND_IDS) expect(soundIcon(id)).toMatch(/^<svg[^>]*>(<(path|circle|rect|line|polyline|ellipse)\b[^>]*\/>)+<\/svg>$/);
    for (const m of MIXES) for (const id of Object.keys(m.sounds)) expect(SOUND_IDS).toContain(id);
  });

  it("starts every sound, and stops everything it started", () => {
    vi.useFakeTimers({ toFake: TIMERS });
    for (const id of SOUND_IDS) {
      const ctx = new FakeAudioContext();
      const out = ctx.createGain();
      const voice = startVoice(id, ctx as unknown as AudioContext, out as unknown as AudioNode, { horizon: 30, random: seededRandom(1) });
      expect(out.outputs, id).toEqual([]);
      const bus = ctx.nodes.find(n => n.outputs.includes(out));
      expect(bus, `${id} plays into the node it was given`).toBeTruthy();
      expect(ctx.nodes.filter(n => n.started).length, `${id} makes sound`).toBeGreaterThan(0);
      // Events are scheduled ahead while it plays: new nodes, or parameters that move
      const activity = () => ctx.nodes.length + ctx.nodes.reduce((sum, n) =>
        sum + Object.values(n).filter((v): v is FakeParam => v instanceof FakeParam).reduce((a, p) => a + p.events.length, 0), 0);
      const before = activity();
      ctx.currentTime = 40;
      vi.advanceTimersByTime(400);
      if (!["white", "pink", "brown", "fan", "focus", "calm", "deep"].includes(id)) expect(activity(), `${id} keeps going`).toBeGreaterThan(before);
      voice.stop();
      expect(bus!.outputs, `${id} is disconnected`).toEqual([]);
      expect(ctx.nodes.filter(n => n.started && !n.stopped && !n.oneShot), `${id} stops its sources`).toEqual([]);
      const after = activity();
      ctx.currentTime = 80;
      vi.advanceTimersByTime(2000);
      expect(activity(), `${id} schedules nothing after stop`).toBe(after);
    }
  });

  it("plays binaural beats as a different tone in each ear", () => {
    const ctx = new FakeAudioContext();
    startVoice("calm", ctx as unknown as AudioContext, ctx.createGain() as unknown as AudioNode);
    const tones = ctx.nodes.filter(n => n.kind === "oscillator").map(n => (n.frequency as FakeParam).value);
    expect(tones).toEqual([200, 210]); // a 10 Hz beat
    const merger = ctx.nodes.find(n => n.kind === "merger")!;
    expect(ctx.nodes.filter(n => n.outputs.includes(merger))).toHaveLength(2);
  });
});

describe("the mix", () => {
  it("turns sounds on and off, sets volumes, and is saved", () => {
    const seen: number[] = [];
    onMixChange(m => seen.push(m.active.length));
    setActive("rain", true);
    setActive("rain", true);
    setActive("fire", true);
    setVolume("rain", 0.3);
    setVolume("fire", 7);
    setMaster(-1);
    expect(getMix()).toMatchObject({ active: ["rain", "fire"], master: 0 });
    expect(getMix().volumes.rain).toBe(0.3);
    expect(getMix().volumes.fire).toBe(1);
    expect(getMix().volumes.wind).toBe(DEFAULT_VOLUME);
    expect(seen).toEqual([1, 2, 2, 2, 2]);
    expect(normalizeMix(JSON.parse(localStorage.getItem("flaire.sounds")!))).toEqual(getMix());
    setActive("rain", false);
    expect(getMix().active).toEqual(["fire"]);
    allOff();
    expect(getMix().active).toEqual([]);
  });

  it("applies a ready-made mix and recognises it", () => {
    applyMix("seaside");
    expect(getMix().active.sort()).toEqual(["birds", "waves", "wind"]);
    expect(getMix().volumes.waves).toBe(0.75);
    expect(currentMix()).toBe("seaside");
    setActive("rain", true);
    expect(currentMix()).toBeNull();
  });

  it("comes back as it was the next time Flaire starts", async () => {
    applyMix("nightTrain");
    setVolume("train", 0.4);
    vi.resetModules();
    const fresh = await import("../sounds/mix");
    expect(fresh.getMix().active.sort()).toEqual(["rain", "train"]);
    expect(fresh.getMix().volumes.train).toBe(0.4);
  });

  it("ignores stored mixes it can't use", () => {
    expect(normalizeMix(null).active).toEqual([]);
    const mix = normalizeMix({ active: ["rain", "bagpipes", "rain", 3], volumes: { rain: "loud", fire: 0.2 }, master: 2 });
    expect(mix.active).toEqual(["rain"]);
    expect(mix.volumes.rain).toBe(DEFAULT_VOLUME);
    expect(mix.volumes.fire).toBe(0.2);
    expect(mix.master).toBe(1);
  });
});

describe("the mixer", () => {
  const gainsTo = (ctx: FakeAudioContext, target: FakeNode) => ctx.nodes.filter(n => n.kind === "gain" && n.outputs.includes(target));

  it("plays the sounds that are on, each at its volume, through the master volume and a limiter", () => {
    const mixer = new Mixer(FakeAudioContext as unknown as typeof AudioContext);
    mixer.play();
    expect(FakeAudioContext.made).toHaveLength(0); // nothing on: nothing to play
    expect(mixer.isPlaying()).toBe(false);

    setActive("rain", true);
    setVolume("rain", 0.5);
    const states: boolean[] = [];
    mixer.onPlayingChange(p => states.push(p));
    mixer.play();
    const ctx = FakeAudioContext.made[0];
    expect(ctx.state).toBe("running");
    const limiter = ctx.nodes.find(n => n.kind === "limiter")!;
    const master = ctx.nodes.find(n => n.kind === "gain" && n.outputs.includes(limiter))!;
    expect((master.gain as FakeParam).value).toBeCloseTo(volumeToGain(0.8));
    const [rain] = gainsTo(ctx, master);
    expect((rain.gain as FakeParam).value).toBeCloseTo(0.25);
    expect(mixer.level()).toBeGreaterThan(0);

    // Changes are heard at once
    setVolume("rain", 1);
    expect((rain.gain as FakeParam).value).toBe(1);
    setActive("fire", true);
    expect(gainsTo(ctx, master)).toHaveLength(2);
    expect(states).toEqual([true]);
  });

  it("fades a sound out and stops it, and stops when the last sound is turned off", () => {
    vi.useFakeTimers({ toFake: TIMERS });
    const mixer = new Mixer(FakeAudioContext as unknown as typeof AudioContext);
    setActive("waves", true);
    mixer.play();
    const ctx = FakeAudioContext.made[0];
    const live = FakeNode.live;
    expect(live).toBeGreaterThan(0);
    setActive("waves", false);
    expect(mixer.isPlaying()).toBe(false);
    expect(mixer.level()).toBe(0);
    expect(FakeNode.live).toBe(live); // still fading
    vi.advanceTimersByTime(1100);
    expect(ctx.nodes.filter(n => n.started && !n.stopped && !n.oneShot)).toHaveLength(0);
  });

  it("pauses without forgetting the mix, and plays it again", () => {
    vi.useFakeTimers({ toFake: TIMERS });
    const mixer = new Mixer(FakeAudioContext as unknown as typeof AudioContext);
    applyMix("rainyStudy");
    mixer.toggle();
    expect(mixer.isPlaying()).toBe(true);
    mixer.toggle();
    expect(mixer.isPlaying()).toBe(false);
    expect(getMix().active.sort()).toEqual(["fire", "rain"]);
    vi.advanceTimersByTime(1100);
    mixer.play();
    expect(mixer.isPlaying()).toBe(true);
    expect(FakeAudioContext.made).toHaveLength(1); // one audio context, reused
  });

  it("does nothing where there is no sound", () => {
    const mixer = new Mixer(undefined);
    setActive("rain", true);
    mixer.play();
    expect(mixer.available).toBe(false);
    expect(mixer.isPlaying()).toBe(false);
  });

  it("makes the volume sliders feel even", () => {
    expect(volumeToGain(0)).toBe(0);
    expect(volumeToGain(0.5)).toBe(0.25);
    expect(volumeToGain(1)).toBe(1);
  });

  it("uses a context only for sounds that build without errors (no negative offsets or zero ramps)", () => {
    // The fake throws where real Web Audio would: every sound must build cleanly
    expect(() => {
      for (const id of SOUND_IDS) startVoice(id, asContext(), asContext().createGain(), { horizon: 60 }).stop();
    }).not.toThrow();
  });
});
