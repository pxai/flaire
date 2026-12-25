/**
 * Noise colours, as samples. Pure functions (no Web Audio), so they can be tested.
 *
 * - white: every frequency equally loud; bright, like hiss
 * - pink: equal energy per octave (falls 3 dB per octave); softer, like steady rain
 * - brown: falls 6 dB per octave; deep, like a waterfall or distant thunder
 */

export type NoiseColor = "white" | "pink" | "brown";

/** A small, fast, seedable random generator (mulberry32), so tests can repeat a run. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fill `out` with noise of a colour, scaled to a peak of `peak`. */
export function fillNoise(out: Float32Array, color: NoiseColor, random: () => number = Math.random, peak = 0.9): Float32Array {
  const white = () => random() * 2 - 1;
  if (color === "white") {
    for (let i = 0; i < out.length; i++) out[i] = white();
  } else if (color === "pink") {
    // Paul Kellet's filter: a sum of first-order filters approximating -3 dB/octave
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < out.length; i++) {
      const w = white();
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
    }
  } else {
    // Integrated white noise, leaking back towards zero so it doesn't drift away
    let last = 0;
    for (let i = 0; i < out.length; i++) {
      last = (last + 0.02 * white()) / 1.02;
      out[i] = last;
    }
  }
  removeDc(out);
  return normalize(out, peak);
}

/**
 * Make a buffer loop without a click: blend its last `fade` samples into its start and drop
 * them. Returns a shorter view of the same samples.
 */
export function makeLoopable(data: Float32Array, fade: number): Float32Array {
  const n = data.length - fade;
  if (fade <= 0 || n <= fade) return data;
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    // Equal-power crossfade: noise halves are uncorrelated
    data[i] = data[i] * Math.sin(t * Math.PI / 2) + data[n + i] * Math.cos(t * Math.PI / 2);
  }
  return data.subarray(0, n);
}

function removeDc(data: Float32Array): void {
  let sum = 0;
  for (const v of data) sum += v;
  const mean = sum / (data.length || 1);
  for (let i = 0; i < data.length; i++) data[i] -= mean;
}

export function normalize(data: Float32Array, peak: number): Float32Array {
  let max = 0;
  for (const v of data) max = Math.max(max, Math.abs(v));
  if (max > 0) for (let i = 0; i < data.length; i++) data[i] *= peak / max;
  return data;
}

/** Root mean square of samples. */
export function rms(data: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
  return Math.sqrt(sum / (data.length || 1));
}

/**
 * How bright a signal is: the energy of its sample-to-sample changes over its own energy.
 * White noise is about 2; the deeper the noise, the closer to 0.
 */
export function brightness(data: ArrayLike<number>): number {
  let diff = 0, energy = 0;
  for (let i = 1; i < data.length; i++) {
    const d = data[i] - data[i - 1];
    diff += d * d;
    energy += data[i] * data[i];
  }
  return energy ? diff / energy : 0;
}
