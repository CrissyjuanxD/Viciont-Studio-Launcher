export const LENGTH = 3900;
export const OUT = 800;

const PINK = '#ff2bd6';
const BLUE = '#5b3dff';
const TINTS = [[BLUE, -1], [PINK, 1]];
const NAME_AT = 2.92;
const KOALA_AT = 1;
const SKIN = '#e5e5e5';
const FAR = '#857d94';
const FOLD = '#a8a3b3';
const EYE = '#6b6b6b';
const NOSE = '#17101f';

const HIP = [440, 400];
const NECK = [428, 236];
const SHOULDER = [424, 303];
const LEG = [436, 434];
const HEAD = { x: 412, y: 170, a: 99.5, b: 94, r: 8 };
const EARS = [{ x: 327.6, y: 107, r: 54.2, bx: 366, by: 126 }, { x: 513.6, y: 131, r: 54.2, bx: 478, by: 140 }];
const BODY = [[500, 214], [512, 229], [525, 247], [537, 268], [547, 291], [553, 316], [555.5, 340], [553, 364], [546, 387], [533, 410], [514, 430], [490, 446], [462, 455], [436, 456.5], [410, 454], [386, 444], [368, 424], [361, 400], [361, 376], [366, 356], [380, 337], [402, 323], [404, 300], [396, 262], [380, 236], [400, 200], [460, 196]];
const CLIMB = [48.2, -87.6];
const OUTWARD = [0.876, 0.482];
const LOW = -1.3;
const MID = -0.62;

const RISE = [[0, LOW], [1.12, LOW], [1.52, LOW + 0.17, 'soft'], [1.6, LOW + 0.15], [1.88, MID + 0.03], [2, MID], [2.28, MID + 0.16, 'soft'], [2.36, MID + 0.145], [2.64, 0.03], [2.9, 0]];
const EAR_LAG = [[0, 0], [1.58, 0], [1.7, -6], [1.92, 4], [2.1, 0], [2.34, 0], [2.46, -6], [2.7, 4], [2.9, -1], [3.1, 0]];
const NEAR_HAND = [[LOW, MID, 1.12, 1.42], [MID, 0, 1.86, 2.16]];
const FAR_HAND = [[LOW, MID, 1.32, 1.58], [MID, 0, 2.04, 2.3]];
const NEAR_FOOT = [[LOW, MID, 1.6, 1.84], [MID, 0, 2.36, 2.6]];
const FAR_FOOT = [[LOW, MID, 1.63, 1.87], [MID, 0, 2.39, 2.63]];

const V_GLITCH = [[0.1, 0.8, 1, 0.16], [0.16, 0, 0, 0], [0.2, 0.7, 0.85, 0.13], [0.24, 0, 0, 0], [0.3, 0.9, 0.7, -0.11], [0.36, 0.9, 0.3, -0.07], [0.41, 0, 0, 0], [0.5, 0.95, 0.55, 0.07], [0.55, 1, 0.05, 0.045], [0.61, 0, 0, 0], [0.67, 1, 0.32, -0.09], [0.73, 1, 0.16, 0.06], [0.79, 0.4, 0, 0.03], [0.84, 1, 0.26, 0.12], [0.9, 1, 0.08, -0.05], [0.945, 0, 0, 0], [0.98, 1, 0, 0.05], [1.04, 1, 0, 0.018], [1.1, 1, 0, 0]];
const K_GLITCH = [[KOALA_AT, 0.85, 0.55, 0.2], [1.045, 0, 0, 0], [1.075, 1, 0.28, -0.12], [1.125, 1, 0.1, 0.06], [1.17, 1, 0, 0.02], [1.21, 1, 0, 0]];
const ALL_GLITCH = [[0, 1, 0, 0], [1.7, 1, 0.1, 0.05], [1.735, 1, 0.05, -0.03], [1.77, 1, 0, 0], [2.9, 1, 0.16, 0.09], [2.95, 1, 0.34, -0.12], [3, 0.35, 0, 0.05], [3.03, 1, 0.13, 0.07], [3.08, 1, 0.05, -0.035], [3.13, 1, 0, 0.012], [3.17, 1, 0, 0], [3.7, 1, 0.03, 0.03], [3.735, 1, 0, -0.018], [3.77, 1, 0, 0]];
const STREAKS = [[0.12, 2], [0.3, 3], [0.5, 2], [0.67, 3], [0.84, 2], [1, 2], [1.7, 1], [2.93, 3], [3.7, 1]];
const NAME_GLITCH = [1, 0.62, 0.8, 0.34, 0.2, 0.3, 0.1, 0.04];

const clamp = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, p) => a + (b - a) * p;
const smooth = (p) => p * p * (3 - 2 * p);
const soft = (p) => p * p * p * (p * (p * 6 - 15) + 10);
const wave = (t, a, b) => Math.sin(Math.PI * clamp((t - a) / (b - a)));
const rad = (a) => (a * Math.PI) / 180;
const turn = ([x, y], a) => { const c = Math.cos(rad(a)); const s = Math.sin(rad(a)); return [x * c - y * s, x * s + y * c]; };

function random(seed) {
  let a = Math.imul(seed + 1, 0x9e3779b1);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const normal = (rnd) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t > keys[i][0]) continue;
    const p = (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
    return mix(keys[i - 1][1], keys[i][1], keys[i][2] ? soft(p) : smooth(p));
  }
  return keys[keys.length - 1][1];
}

function step(table, t) {
  let i = -1;
  while (i + 1 < table.length && table[i + 1][0] <= t + 1e-6) i++;
  const [, alpha, slices, ghost] = i < 0 ? [0, 0, 0, 0] : table[i];
  return { i, alpha, slices, ghost };
}

function reach(steps, t) {
  let at = steps[0][0];
  for (const [a, b, from, to] of steps) {
    if (t >= to) { at = b; continue; }
    if (t > from) { const p = (t - from) / (to - from); return [mix(a, b, soft(p)), Math.sin(Math.PI * p ** 0.85)]; }
  }
  return [at, 0];
}

function pose(t) {
  const busy = 1 - soft(clamp((t - 2.24) / 0.7));
  const look = soft(clamp((t - 2.44) / 0.6));
  const up = track(RISE, t);
  const hop = wave(t, 1.55, 1.92) + wave(t, 2.31, 2.68);
  const arms = wave(t, 1.12, 1.62) + wave(t, 1.86, 2.36);
  const sway = wave(t, 1.12, 1.42) - wave(t, 1.32, 1.58) + wave(t, 1.86, 2.16) - wave(t, 2.04, 2.3);
  const grab = (steps, x, y, inside, out) => {
    const [at, lift] = reach(steps, t);
    const n = inside * busy + out * lift;
    return [x + CLIMB[0] * at + OUTWARD[0] * n, y + CLIMB[1] * at + OUTWARD[1] * n];
  };
  const p = {
    busy,
    x: CLIMB[0] * up + 24 * busy + 9 * hop,
    y: CLIMB[1] * up + 6 * busy,
    rot: 15 * busy + 5 * hop + 1.6 * sway * busy,
    bend: (7 * hop - 5 * arms) * busy,
    stretch: 1 + 0.03 * arms * busy - 0.035 * hop * busy + 0.004 * Math.sin((t - 2.95) * 2.3) * clamp((t - 2.95) / 0.4),
    head: mix(9 - 5 * arms + 4 * hop, 0, look),
    turn: mix(-64, 0, look),
    pitch: mix(-14 - 6 * arms, 0, look),
    lid: t < 3.7 ? 1 - wave(t, 3.44, 3.66) ** 0.7 : 1,
    ear: track(EAR_LAG, t) + 2.2 * sway * busy,
    hand: grab(NEAR_HAND, 305, 288, 34, 30),
    foot: grab(NEAR_FOOT, 318, 420, 34, 22),
    farHand: grab(FAR_HAND, 352, 268, 6, 34),
    farFoot: grab(FAR_FOOT, 366, 414, 4, 22),
  };
  p.at = ([x, y]) => {
    const dx = x - HIP[0];
    const dy = y - HIP[1];
    const u = Math.max(-0.4, Math.min(1.4, -dy / 200));
    const q = turn(turn([dx / Math.sqrt(p.stretch), dy * p.stretch], p.bend * u), p.rot);
    return [q[0] + HIP[0] + p.x, q[1] + HIP[1] + p.y];
  };
  const neck = p.at(NECK);
  const shift = turn([mix(16, 0, look), mix(4, 0, look) + 5 * hop * busy], p.rot);
  p.neck = [neck[0] + shift[0], neck[1] + shift[1]];
  return p;
}

function limbPath(a, b, length, bow, r0, r1, bend) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.hypot(dx, dy) + 1e-6;
  const h = Math.sqrt(Math.max(0, length * length - d * d)) * 0.62 * bend * bow;
  const m = [(a[0] + b[0]) / 2 - (dy / d) * h, (a[1] + b[1]) / 2 + (dx / d) * h];
  const left = [];
  const right = [];
  for (let i = 0; i <= 30; i++) {
    const k = i / 30;
    const q = [0, 1].map((n) => (1 - k) ** 2 * a[n] + 2 * k * (1 - k) * m[n] + k * k * b[n]);
    const v = [0, 1].map((n) => 2 * (1 - k) * (m[n] - a[n]) + 2 * k * (b[n] - m[n]));
    const l = Math.hypot(v[0], v[1]) + 1e-6;
    const w = mix(r0, r1, k ** 0.7) / l;
    left.push([q[0] - v[1] * w, q[1] + v[0] * w]);
    right.push([q[0] + v[1] * w, q[1] - v[0] * w]);
  }
  const strip = new Path2D();
  [...left, ...right.reverse()].forEach(([x, y], i) => (i ? strip.lineTo(x, y) : strip.moveTo(x, y)));
  strip.closePath();
  const ends = new Path2D();
  ends.arc(a[0], a[1], r0, 0, 7);
  const tip = new Path2D();
  tip.arc(b[0], b[1], r1, 0, 7);
  return [strip, ends, tip];
}

function bodyPath(p) {
  const pts = BODY.map(p.at);
  const n = pts.length;
  const path = new Path2D();
  path.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => pts[(i + k + n) % n]);
    path.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  path.closePath();
  return path;
}

function headPaths(p) {
  const side = Math.abs(Math.sin(rad(p.turn)));
  const base = new DOMMatrix().translate(p.neck[0], p.neck[1]).rotate(p.rot + p.bend * 0.85 + p.head).translate(-NECK[0], -NECK[1]);
  const paths = EARS.map((ear, i) => {
    const raw = new Path2D();
    raw.ellipse(ear.x, ear.y, ear.r * mix(1, i ? 0.9 : 0.8, side), ear.r, 0, 0, 7);
    const path = new Path2D();
    path.addPath(raw, base.translate((i ? -26 : 46) * side, i ? 0 : -6 * side).translate(ear.bx, ear.by).rotate(p.ear * (i ? 0.8 : 1)).translate(-ear.bx, -ear.by));
    return path;
  });
  const raw = new Path2D();
  raw.ellipse(HEAD.x, HEAD.y, HEAD.a, HEAD.b, rad(HEAD.r), 0, 7);
  const skull = new Path2D();
  skull.addPath(raw, base);
  return { base, paths: [...paths, skull] };
}

function shapes(t) {
  const p = pose(t);
  const bend = clamp(p.busy * 1.35);
  const body = bodyPath(p);
  const leg = limbPath(p.at(LEG), p.foot, 134, 1, mix(22, 31, clamp(p.busy * 2)), 21.3, bend);
  const arm = limbPath(p.at(SHOULDER), p.hand, 148, -1, 21.4, 21.4, bend);
  const head = headPaths(p);
  return { p, bend, body, leg, arm, head };
}

function fillKoala(g, s, color) {
  g.fillStyle = color;
  for (const path of [s.body, ...s.leg, ...s.arm, ...s.head.paths]) g.fill(path);
}

function drawFace(g, { p, head }) {
  g.save();
  const clip = new Path2D();
  for (const path of head.paths) clip.addPath(path);
  g.clip(clip);
  g.transform(head.base.a, head.base.b, head.base.c, head.base.d, head.base.e, head.base.f);
  const R = HEAD.a * 0.99;
  for (const [x, y, rx, ry, color, lid, nose] of [[399, 181, 24, 33, NOSE, 1, true], [359, 161, 7.7, 7.7, EYE, p.lid], [447, 173, 7.7, 7.7, EYE, p.lid]]) {
    const a = Math.asin((x - HEAD.x) / R) + rad(p.turn);
    const k = Math.cos(a);
    if (k < 0.06) continue;
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(HEAD.x + R * Math.sin(a) + (nose ? -5 : 3) * (1 - k), y + p.pitch * 1.5, rx * (nose ? Math.max(k, 0.42) : k), ry * Math.max(lid, 0.12), nose ? rad(5) : 0, 0, 7);
    g.fill();
  }
  g.restore();
}

function drawKoala(g, s) {
  fillKoala(g, s, SKIN);
  const fold = clamp(s.p.busy * 1.6);
  if (fold > 0.01) {
    g.save();
    g.clip(s.body);
    g.lineWidth = 4.4;
    g.strokeStyle = FOLD;
    g.fillStyle = SKIN;
    for (const [paths, root, r, dy] of [[s.leg, LEG, 37, -4], [s.arm, SHOULDER, 27, 2], [s.head.paths]]) {
      g.globalAlpha = fold;
      for (const path of paths) g.stroke(path);
      g.globalAlpha = 1;
      for (const path of paths) g.fill(path);
      if (!root) continue;
      const at = s.p.at(root);
      const off = turn([8, dy], s.p.rot);
      g.beginPath();
      g.arc(at[0] + off[0], at[1] + off[1], r, 0, 7);
      g.fill();
    }
    g.restore();
  }
  drawFace(g, s);
}

function drawFar(g, { p, bend }) {
  if (p.busy <= 0.004) return;
  g.fillStyle = FAR;
  for (const path of [...limbPath(p.at([438, 290]), p.farHand, 158, -1, 22, 20, bend), ...limbPath(p.at([446, 424]), p.farFoot, 140, 1, 27, 20.5, bend)]) g.fill(path);
}

const sheet = (w, h) => { const c = new OffscreenCanvas(Math.max(1, w), Math.max(1, h)); return { c, g: c.getContext('2d') }; };

function tinted(image, color) {
  const { c, g } = sheet(image.width, image.height);
  g.drawImage(image, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

export function createScene(ctx, { v }) {
  const main = ctx.canvas;
  const tints = { [BLUE]: tinted(v, BLUE), [PINK]: tinted(v, PINK) };
  let W = 1;
  let H = 1;
  let S = 1;
  let layer;
  let top;
  let veil;
  let frame;
  let back;
  let grain;
  let lines;
  let words;

  const clear = (s) => { s.g.setTransform(1, 0, 0, 1, 0, 0); s.g.globalAlpha = 1; s.g.globalCompositeOperation = 'source-over'; s.g.clearRect(0, 0, W, H); };

  function wordSheet(text, size, track, family, y, colors) {
    const height = Math.ceil(size * 1.5 * S);
    const first = Math.round(H / 2 + (y - 335 - size * 1.15) * S);
    const made = {};
    for (const color of colors) {
      const s = sheet(W, height);
      s.g.font = `${size * S}px '${family}'`;
      s.g.fillStyle = color;
      s.g.textBaseline = 'alphabetic';
      const widths = [...text].map((ch) => s.g.measureText(ch).width);
      let x = W / 2 - (widths.reduce((a, b) => a + b, 0) + track * S * (text.length - 1)) / 2;
      [...text].forEach((ch, i) => { s.g.fillText(ch, x, H / 2 + (y - 335) * S - first); x += widths[i] + track * S; });
      made[color] = s.c;
    }
    return { made, first, height, color: colors[2] };
  }

  function resize(w, h, dpr = 1) {
    W = Math.max(1, Math.round(w * dpr));
    H = Math.max(1, Math.round(h * dpr));
    if (main.width !== W || main.height !== H) { main.width = W; main.height = H; }
    S = Math.min(W / 1280, H / 670);
    [layer, top, veil, frame] = [0, 0, 0, 0].map(() => sheet(W, H));
    back = sheet(W, H);
    back.g.save();
    back.g.translate(W / 2, H * 0.44);
    back.g.scale(W * 0.62, H * 0.92);
    const fill = back.g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (let i = 0; i <= 16; i++) fill.addColorStop(i / 16, `rgba(39, 10, 76, ${smooth(1 - i / 16)})`);
    back.g.fillStyle = fill;
    back.g.fillRect(-2, -2, 4, 4);
    back.g.restore();
    const noise = sheet(256, 256);
    const px = noise.g.createImageData(256, 256);
    const rnd = random(5);
    for (let i = 0; i < px.data.length; i += 4) { const n = normal(rnd) * 3.4; const c = n > 0 ? 255 : 0; px.data[i] = c; px.data[i + 1] = c; px.data[i + 2] = c; px.data[i + 3] = Math.min(18, Math.abs(n)); }
    noise.g.putImageData(px, 0, 0);
    grain = ctx.createPattern(noise.c, 'repeat');
    const cell = Math.max(1, Math.round(S));
    const line = sheet(1, cell * 3);
    line.g.fillStyle = 'rgba(0, 0, 0, 0.045)';
    line.g.fillRect(0, 0, 1, cell);
    lines = ctx.createPattern(line.c, 'repeat');
    words = [
      wordSheet('VICIONT STUDIOS', 60, 10.4, 'Bebas Neue', 549, [BLUE, PINK, '#ffffff']),
      wordSheet('LAUNCHER', 17.1, 16.5, 'Share Tech Mono', 588, [BLUE, PINK, '#f0abfc']),
    ];
  }

  function camera(g, t, dx = 0, skew = 0) {
    const q = soft(clamp((t - 1) / 2));
    const z = mix(0.9, 0.775, q) * (1 + 0.01 * clamp(t)) * (1 + 0.014 * clamp((t - 3) / 1)) * S;
    g.setTransform(1, 0, skew, 1, dx - skew * H * 0.42, 0);
    g.translate(W / 2, H / 2 + mix(-24, -56, q) * S);
    g.scale(z, z);
    g.translate(-mix(318, 298, q), -mix(286, 257, q));
  }

  const drawV = (g, image) => g.drawImage(image, 0, 0, 596, 514);

  function bands(rnd, lo, hi, from = 0, to = H) {
    const list = [];
    for (let y = from; y < to;) { const h = Math.max(1, Math.round(Math.exp(mix(Math.log(lo), Math.log(hi), rnd())) * S)); list.push([y, Math.min(h, to - y)]); y += h; }
    return list;
  }

  function blit(g, image, seed, amount, alpha, lo = 10, hi = 58) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = alpha;
    if (amount <= 0) g.drawImage(image, 0, 0);
    else {
      const rnd = random(seed);
      for (const [y, h] of bands(rnd, lo, hi)) {
        const side = rnd() < 0.5 ? -1 : 1;
        const far = mix(0.18, 1, rnd()) * 330 * amount * S;
        const x = rnd() < 0.86 ? Math.round(side * far) : 0;
        g.drawImage(image, 0, y, W, h, x, y, W, h);
      }
    }
    g.globalAlpha = 1;
  }

  function ghost(g, t, amount, alpha, withV, koala, skew = 0) {
    for (const [color, side] of TINTS) {
      clear(veil);
      camera(veil.g, t, side * amount * 400 * S, side * skew);
      if (withV) drawV(veil.g, tints[color]);
      if (koala) fillKoala(veil.g, koala, color);
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = alpha;
      g.drawImage(veil.c, 0, 0);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  function streaks(g, t) {
    STREAKS.forEach(([from, count], i) => {
      if (t < from || t >= from + 0.13) return;
      const n = Math.min(2, Math.floor((t - from) / 0.045));
      const rnd = random(300 + i);
      for (let k = 0; k < count; k++) {
        const y = mix(0.04, 0.95, rnd()) * H;
        const h = (rnd() < 0.6 ? mix(2, 5, rnd()) : mix(10, 30, rnd())) * S;
        const x = (rnd() < 0.5 ? -1 : 1) * mix(0.15, 0.6, rnd()) * [1, -0.6, 0.35][n] * W;
        const fill = g.createLinearGradient(x, 0, x + W, 0);
        const a = [0.5, 0.35, 0.45][n];
        fill.addColorStop(0, 'rgba(255, 43, 214, 0)');
        fill.addColorStop(0.32, `rgba(255, 43, 214, ${a})`);
        fill.addColorStop(0.68, `rgba(91, 61, 255, ${a})`);
        fill.addColorStop(1, 'rgba(91, 61, 255, 0)');
        g.globalCompositeOperation = 'screen';
        g.fillStyle = fill;
        g.fillRect(0, y, W, h);
      }
    });
    g.globalCompositeOperation = 'source-over';
  }

  function title(g, t, out, tick, fade) {
    const d = t - NAME_AT;
    if (d < 0) return;
    const n = Math.floor(d * 22);
    let q = NAME_GLITCH[n] || 0;
    let seed = 40 + n;
    if (tick >= 0) { q = 0.25 + 2.2 * out; seed = 140 + tick; }
    const alpha = (n === 1 ? 0 : 1) * fade;
    if (!alpha) return;
    words.forEach((word, i) => {
      if (i && (d <= 0.26 || (d > 0.3 && d < 0.34))) return;
      const rnd = random(seed + i * 17);
      const rows = q ? bands(rnd, 3, 17, 0, word.height).map(([y, h]) => [y, h, normal(rnd) * 62 * q * S, rnd() >= 0.45 * Math.min(1, q)]) : [[0, word.height, 0, true]];
      const split = q > 0.02 ? 14 * q : d > 0.78 && d < 0.85 ? 4 : 0;
      const put = (color, dx) => { for (const [y, h, x, on] of rows) if (on) g.drawImage(word.made[color], 0, y, W, h, x + dx, word.first + y, W, h); };
      if (split) {
        g.globalCompositeOperation = 'screen';
        g.globalAlpha = 0.95 * alpha;
        for (const [color, side] of TINTS) put(color, side * split * S);
        g.globalCompositeOperation = 'source-over';
      }
      g.globalAlpha = alpha;
      put(word.color, 0);
      g.globalAlpha = 1;
    });
  }

  function scene(g, t, e) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = '#05010a';
    g.fillRect(0, 0, W, H);
    g.globalAlpha = (0.62 + 0.38 * smooth(clamp((t - 0.9) / 2))) * (1 - (1 - clamp((t + 0.05) / 0.3)) ** 3);
    g.drawImage(back.c, 0, 0);
    g.globalAlpha = 1;
    streaks(g, t);

    const vg = step(V_GLITCH, t);
    const kg = step(K_GLITCH, t);
    const all = step(ALL_GLITCH, t);
    let out = 0;
    let tick = -1;
    if (e > 0) {
      out = clamp(e / 0.55) ** 3;
      tick = Math.floor(e * 18);
      all.i = 90 + tick;
      all.slices = 0.1 + 0.95 * out;
      all.ghost = 0.05 + 0.75 * out;
      all.alpha = 1 - smooth(clamp((e - 0.12) / 0.36));
    }
    const koala = t >= KOALA_AT ? shapes(t) : null;
    if (vg.alpha && vg.ghost) ghost(g, t, vg.ghost, 0.85, true, null, ((vg.i % 3) - 1) * 0.1);
    if (koala) {
      if (kg.alpha && kg.ghost) ghost(g, t, kg.ghost, 0.9, false, koala);
      if (all.ghost && all.alpha) ghost(g, t, all.ghost, 0.85 * all.alpha, true, koala);
      else if (t > 1.12 && t < 2.96) {
        for (const [color, lag] of [[BLUE, 0.085], [PINK, 0.045]]) {
          clear(veil);
          camera(veil.g, t);
          fillKoala(veil.g, shapes(t - lag), color);
          g.globalCompositeOperation = 'screen';
          g.globalAlpha = 0.85;
          g.drawImage(veil.c, 0, 0);
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = 1;
        }
      }
    }

    clear(top);
    const place = (seed, amount, alpha, paint) => {
      if (!alpha) return;
      if (amount <= 0 && alpha === 1) { camera(top.g, t); paint(top.g); return; }
      clear(layer);
      camera(layer.g, t);
      paint(layer.g);
      blit(top.g, layer.c, seed, amount, alpha);
    };
    top.g.imageSmoothingQuality = 'high';
    layer.g.imageSmoothingQuality = 'high';
    if (koala) place(500 + kg.i, kg.slices, koala.p.busy > 0.004 ? kg.alpha * clamp(koala.p.busy * 6) : 0, (c) => drawFar(c, koala));
    place(100 + vg.i, vg.slices, vg.alpha, (c) => drawV(c, v));
    if (koala) place(500 + kg.i, kg.slices, kg.alpha, (c) => drawKoala(c, koala));
    if (all.alpha) blit(g, top.c, 800 + all.i, all.slices, all.alpha, 8, 46);

    title(g, t, out, tick, e > 0 ? all.alpha : 1);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = lines;
    g.fillRect(0, 0, W, H);
    const rnd = random(900 + Math.floor((t + e) * 30));
    const [gx, gy] = [Math.floor(rnd() * 256), Math.floor(rnd() * 256)];
    g.translate(-gx, -gy);
    g.globalAlpha = 1 - clamp(e / 0.5);
    g.fillStyle = grain;
    g.fillRect(0, 0, W + 256, H + 256);
    g.globalAlpha = 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  function draw(ms, leaving = 0) {
    const t = Math.min(ms, LENGTH - 1) / 1000;
    const e = Math.max(0, leaving / 1000);
    if (!e) { scene(ctx, t, 0); return; }
    scene(frame.g, t, e);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    const rnd = random(77);
    const edge = ctx.createLinearGradient(0, 0, W, 0);
    edge.addColorStop(0, '#a855f7');
    edge.addColorStop(1, '#ec4899');
    for (const [y, h] of bands(rnd, 16, 92)) {
      const p = clamp((e - 0.13 - rnd() * 0.2) / 0.42);
      const q = p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
      const x = Math.round(W * q) * (rnd() < 0.5 ? 1 : -1);
      if (Math.abs(x) >= W) continue;
      ctx.drawImage(frame.c, 0, y, W, h, x, y, W, h);
      if (q > 0) { ctx.fillStyle = edge; ctx.fillRect(x, y + h - Math.max(1, Math.round(S)), W, Math.max(1, Math.round(S))); }
    }
  }

  return { resize, draw };
}
