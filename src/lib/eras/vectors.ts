export type Vec = Record<string, number>;

export function add(a: Vec, b: Vec, scaleB = 1): Vec {
  const out: Vec = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] ?? 0) + v * scaleB;
  return out;
}

export function scale(a: Vec, s: number): Vec {
  const out: Vec = {};
  for (const [k, v] of Object.entries(a)) out[k] = v * s;
  return out;
}

export function normalize(a: Vec): Vec {
  const sum = Object.values(a).reduce((s, v) => s + v, 0);
  return sum > 0 ? scale(a, 1 / sum) : {};
}

export function cosine(a: Vec, b: Vec): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [k, v] of Object.entries(a)) {
    na += v * v;
    if (k in b) dot += v * b[k];
  }
  for (const v of Object.values(b)) nb += v * v;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}
