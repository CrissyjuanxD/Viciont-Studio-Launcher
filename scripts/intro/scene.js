export const LENGTH = 5150;
export const OUT = 800;
const WIDE = 5120 / 3;

const PINK = '#ff2bd6';
const BLUE = '#5b3dff';
const TINTS = [[BLUE, -1], [PINK, 1]];
const KOALA_AT = 1;
const SKIN = '#e5e5e5';
const FAR = '#857d94';
const FOLD = '#a8a3b3';
const EYE = '#6b6b6b';
const NOSE = '#17101f';

const CLOCK = 24;
const SHOT = [[2.708, 0], [2.75, -0.035], [2.792, 0.12], [2.833, 0.46], [2.875, 0.82], [2.917, 0.985], [2.958, 1.025], [3, 1.008], [3.042, 1]];
const WORDS = [
  { y: 45, h: 212, far: 800, color: '#ffffff', at: [617, 728, 778, 882, 932, 1040, 1153], w: [93, 27, 85, 26, 85, 95, 82], slide: [[2.75, 1], [2.792, 0.8], [2.833, 0.47], [2.875, 0.17], [2.917, 0.03], [2.958, -0.022], [3, -0.008], [3.042, 0]] },
  { y: 293, h: 193, far: 1045, color: '#d9d9d9', at: [762, 855, 945, 1043, 1140, 1184, 1283], w: [76, 74, 76, 75, 23, 77, 75], slide: [[2.833, 1], [2.875, 0.82], [2.917, 0.5], [2.958, 0.2], [3, 0.045], [3.042, 0.02], [3.083, -0.012], [3.125, 0]] },
];
const MARK = [1248, 7, 50, 50];
const NAME = [602, -3];
const LIT = [[3.08, 0.9], [3.115, 0.25], [3.15, 1]];

const HIP = [440, 400];
const NECK = [428, 236];
const SHOULDER = [424, 303];
const LEG = [436, 434];
const HEAD = { x: 412, y: 170, a: 99.5, b: 94, r: 8 };
const EARS = [{ x: 327.6, y: 107, r: 54.2, bx: 366, by: 126 }, { x: 513.6, y: 131, r: 54.2, bx: 478, by: 140 }];
const BODY = [[500, 214], [512, 229], [525, 247], [537, 268], [547, 291], [553, 316], [555.5, 340], [553, 364], [546, 387], [533, 410], [514, 430], [490, 446], [462, 455], [436, 456.5], [410, 454], [386, 444], [368, 424], [361, 400], [361, 376], [366, 356], [380, 337], [402, 323], [404, 300], [396, 262], [380, 236], [400, 200], [460, 196]];
const CLIMB = [48.2, -87.6];

const KOALA_CLOCK = 30;
const STILL = 5.05;
const HUG = [2.66, 1.25];
const world = (t) => (t <= HUG[0] ? t : Math.max(HUG[0], t - HUG[1]));
const MOVES = {
  busy: [[1, 1], [2.5, 1], [2.785, 0.66], [3.035, 0.52], [3.568, 0.52], [3.794, 0.22], [4.024, 0]],
  up: [[1, -1.62], [1.25, -1.76], [1.46, -1.44], [1.6, -1.37], [1.67, -1.39], [1.86, -0.52], [1.97, -0.6], [2.2, -0.45], [2.35, -0.41], [2.42, -0.43], [2.63, 0.1], [2.935, -0.1], [3.122, -0.14], [3.278, -0.1], [3.568, -0.13], [3.817, 0.05], [4.024, -0.01], [4.185, 0]],
  away: [[1, 12], [1.26, 16], [1.48, 4], [1.62, 4], [1.73, 8], [1.88, -8], [2, -6], [2.2, -2], [2.34, 0], [2.46, 5], [2.66, 0], [2.96, -24], [3.135, -29], [3.278, -26], [3.568, -28], [3.817, -5], [4.024, 0]],
  rot: [[1, 12], [1.26, 17], [1.48, 12], [1.6, 13], [1.71, 17], [1.87, 11], [1.99, 14], [2.2, 11], [2.34, 13], [2.46, 15], [2.66, 8], [2.96, -2], [3.135, -4], [3.278, -3], [3.568, -4], [3.84, 2], [4.047, -1], [4.231, 0]],
  bend: [[1, -5], [1.26, 5], [1.48, -5], [1.62, -4], [1.74, 7], [1.87, 7], [2, 0], [2.2, -5], [2.34, -4], [2.47, 7], [2.66, 2], [2.96, -7], [3.135, -9], [3.568, -8], [3.84, 2], [4.047, 0]],
  stretch: [[1, 1.05], [1.26, 0.98], [1.48, 1.09], [1.62, 1.08], [1.75, 0.99], [1.87, 0.95], [2, 1], [2.2, 1.08], [2.34, 1.07], [2.47, 0.99], [2.64, 1.06], [2.96, 0.95], [3.135, 0.93], [3.278, 0.955], [3.568, 0.935], [3.829, 1.03], [4.047, 0.995], [4.208, 1]],
  head: [[1, 5], [1.28, 2], [1.5, 13], [1.65, 11], [1.78, 4], [1.92, 9], [2.03, 7], [2.22, 13], [2.36, 10], [2.5, 2], [2.685, 7], [2.985, -8], [3.158, -13], [3.298, -10], [3.588, -12], [3.863, 2.5], [4.071, -2], [4.24, 0]],
  turn: [[1, -48], [2.48, -48], [2.685, -43], [3.01, -18], [3.588, -16], [3.863, 2], [4.071, 0]],
  pitch: [[1, -14], [1.26, -20], [1.5, -18], [1.8, -9], [2, -12], [2.2, -18], [2.48, -9], [2.685, -14], [3.01, 7], [3.178, 9], [3.588, 8], [3.863, -4], [4.093, 0]],
  ear: [[1, 0], [1.26, 3], [1.42, -4], [1.58, 1], [1.72, 3], [1.86, -7], [1.98, 4], [2.1, 0], [2.22, -3], [2.36, 1], [2.48, 3], [2.64, -7], [2.81, 3], [3.01, 6], [3.178, 1], [3.318, 3], [3.61, 2], [3.794, -6], [3.955, 4], [4.117, -3], [4.22, 2], [4.34, 0]],
  lid: [[2.685, 1], [2.91, 0.5], [3.022, 0.42], [3.158, 0], [3.61, 0], [3.737, 1], [3.817, 1], [3.886, 0], [3.921, 0], [4.024, 1], [4.67, 1], [4.74, 0], [4.78, 0], [4.88, 1]],
  smile: [[3.022, 0.3], [3.198, 1], [3.61, 0.9], [3.702, 0], [5, 0]],
  tuck: [[2.66, 0], [3.01, 1], [3.588, 1], [3.886, 0]],
  hand: [[1, 274, 406], [1.27, 274, 406], [1.37, 290, 366], [1.47, 288, 322], [1.99, 288, 322], [2.09, 311, 294], [2.19, 312, 258], [2.5, 312, 258], [2.735, 290, 268], [3.035, 238, 308], [3.588, 235, 310], [3.886, 305, 288]],
  farHand: [[1, 308, 360], [1.46, 308, 360], [1.55, 334, 330], [1.64, 347, 293], [2.17, 347, 293], [2.26, 369, 262], [2.35, 382, 225], [2.52, 382, 225], [2.91, 336, 262], [3.588, 334, 264], [3.886, 352, 268]],
  foot: [[1, 279, 608], [1.25, 271, 601], [1.46, 270, 599], [1.64, 270, 590], [1.75, 290, 538], [1.87, 314, 491], [2.42, 314, 491], [2.55, 306, 452], [2.76, 302, 428], [3.01, 288, 428], [3.588, 288, 428], [3.886, 318, 420]],
  farFoot: [[1, 323, 582], [1.25, 313, 576], [1.46, 312, 573], [1.67, 314, 564], [1.78, 326, 510], [1.9, 342, 469], [2.46, 342, 469], [2.6, 348, 438], [2.835, 346, 420], [3.588, 344, 420], [3.886, 366, 414]],
};

const V_GLITCH = [[0.1, 0.8, 1, 0.16], [0.16, 0, 0, 0], [0.2, 0.7, 0.85, 0.13], [0.24, 0, 0, 0], [0.3, 0.9, 0.7, -0.11], [0.36, 0.9, 0.3, -0.07], [0.41, 0, 0, 0], [0.5, 0.95, 0.55, 0.07], [0.55, 1, 0.05, 0.045], [0.61, 0, 0, 0], [0.67, 1, 0.32, -0.09], [0.73, 1, 0.16, 0.06], [0.79, 0.4, 0, 0.03], [0.84, 1, 0.26, 0.12], [0.9, 1, 0.08, -0.05], [0.945, 0, 0, 0], [0.98, 1, 0, 0.05], [1.04, 1, 0, 0.018], [1.1, 1, 0, 0]];
const K_GLITCH = [[KOALA_AT, 0.85, 0.55, 0.2], [1.045, 0, 0, 0], [1.075, 1, 0.28, -0.12], [1.125, 1, 0.1, 0.06], [1.17, 1, 0, 0.02], [1.21, 1, 0, 0]];
const ALL_GLITCH = [[0, 1, 0, 0], [1.7, 1, 0.1, 0.05], [1.735, 1, 0.05, -0.03], [1.77, 1, 0, 0], [2.92, 1, 0.07, 0.05], [2.96, 1, 0, 0.03], [3, 1, 0.09, -0.06], [3.04, 1, 0, 0], [3.08, 1, 0.045, 0.045], [3.115, 1, 0, -0.018], [3.15, 1, 0, 0], [3.7, 1, 0.03, 0.03], [3.735, 1, 0, -0.018], [3.77, 1, 0, 0]];
const STREAKS = [[0.12, 2], [0.3, 3], [0.5, 2], [0.67, 3], [0.84, 2], [1, 2], [1.7, 1], [3.08, 2], [3.7, 1]];

const clamp = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, p) => a + (b - a) * p;
const smooth = (p) => p * p * (3 - 2 * p);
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

function line(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return mix(keys[i - 1][1], keys[i][1], (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
  return keys[keys.length - 1][1];
}

const beat = (t, clock = CLOCK) => Math.floor(t * clock + 0.01) / clock;

function curve(keys, t) {
  const n = keys.length - 1;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[n][0]) return keys[n].slice(1);
  let i = 0;
  while (keys[i + 1][0] < t) i++;
  const h = (k) => keys[k + 1][0] - keys[k][0];
  const p = (t - keys[i][0]) / h(i);
  return keys[i].slice(1).map((a, c) => {
    const rise = (k) => (keys[k + 1][c + 1] - keys[k][c + 1]) / h(k);
    const slope = (k) => {
      if (k <= 0 || k >= n || rise(k - 1) * rise(k) <= 0) return 0;
      const [x, y] = [2 * h(k) + h(k - 1), h(k) + 2 * h(k - 1)];
      return (x + y) / (x / rise(k - 1) + y / rise(k));
    };
    const b = keys[i + 1][c + 1];
    return a + (b - a) * p * p * (3 - 2 * p) + h(i) * p * (1 - p) * (slope(i) * (1 - p) - slope(i + 1) * p);
  });
}

function step(table, t) {
  let i = -1;
  while (i + 1 < table.length && table[i + 1][0] <= t + 1e-6) i++;
  const [, alpha, slices, ghost] = i < 0 ? [0, 0, 0, 0] : table[i];
  return { i, alpha, slices, ghost };
}

function pose(cel) {
  const { busy, up, away } = cel;
  const p = { ...cel, x: CLIMB[0] * up + away, y: CLIMB[1] * up + 6 * busy };
  p.at = ([x, y]) => {
    const dx = x - HIP[0];
    const dy = y - HIP[1];
    const u = Math.max(-0.4, Math.min(1.4, -dy / 200));
    const q = turn(turn([dx / Math.sqrt(p.stretch), dy * p.stretch], p.bend * u), p.rot);
    return [q[0] + HIP[0] + p.x, q[1] + HIP[1] + p.y];
  };
  const neck = p.at(NECK);
  const shift = turn([16 * busy, 4 * busy], p.rot);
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
  const pts = BODY.map(([x, y], i) => p.at([x - (i ? (i === BODY.length - 1 ? 12 : i === 1 ? 1 : 0) : 8) * p.tuck, y + (i ? (i === BODY.length - 1 ? 18 : i === 1 ? 2 : 0) : 6) * p.tuck]));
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

function shapes(cel) {
  const p = pose(cel);
  const bend = clamp(p.busy * 1.35);
  const body = bodyPath(p);
  const leg = limbPath(p.at(LEG), p.foot, 134, 1, mix(mix(22, 26, clamp(p.busy * 2)), 19.5, p.tuck), 21.3, bend);
  const arm = limbPath(p.at(SHOULDER), p.hand, 174, -1, 21.4, 21.4, bend);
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
    const cx = HEAD.x + R * Math.sin(a) + (nose ? -5 : 3) * (1 - k);
    const cy = y + p.pitch * 1.5;
    g.fillStyle = color;
    if (nose || lid > 0.3) {
      g.beginPath();
      g.ellipse(cx, cy + (nose ? 0 : (1 - lid) * 2), rx * (nose ? Math.max(k, 0.42) : k * mix(1.2, 1, lid)), ry * lid, nose ? rad(5) : 0, 0, 7);
      g.fill();
    } else {
      const w = 11 * k;
      const lift = mix(-2.5, 8.5, p.smile);
      g.strokeStyle = color;
      g.lineWidth = mix(4.6, 5, lid);
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx - w, cy + 1.5 + lift * 0.35);
      g.quadraticCurveTo(cx, cy + 1.5 - lift, cx + w, cy + 1.5 + lift * 0.35);
      g.stroke();
    }
  }
  g.restore();
}

function drawKoala(g, s) {
  fillKoala(g, s, SKIN);
  const { p } = s;
  const fold = clamp(p.busy * 1.6);
  const limb = (paths, root, r, dy) => {
    if (fold <= 0.01) return;
    g.save();
    g.clip(s.body);
    g.lineWidth = 4.4;
    g.strokeStyle = FOLD;
    g.fillStyle = SKIN;
    g.globalAlpha = fold;
    for (const path of paths) g.stroke(path);
    g.globalAlpha = 1;
    for (const path of paths) g.fill(path);
    if (root) {
      const at = p.at(root);
      const off = turn([8, dy], p.rot);
      g.beginPath();
      g.arc(at[0] + off[0], at[1] + off[1], r, 0, 7);
      g.fill();
    }
    g.restore();
  };
  limb(s.leg, LEG, 33, -4);
  limb(s.arm, SHOULDER, 27, 2);
  limb(s.head.paths);
  drawFace(g, s);
}

function drawFar(g, { p, bend }) {
  if (p.busy <= 0.004) return;
  g.fillStyle = FAR;
  for (const path of [...limbPath(p.at([438, 290]), p.farHand, 172, -1, 22, 20, bend), ...limbPath(p.at([446, 424]), p.farFoot, 140, 1, 27, 20.5, bend)]) g.fill(path);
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

const drawings = new Map();
function drawing(t) {
  const at = Math.max(KOALA_AT, Math.min(STILL, beat(t, KOALA_CLOCK)));
  if (!drawings.has(at)) {
    if (drawings.size > 8) drawings.delete(drawings.keys().next().value);
    drawings.set(at, shapes(Object.fromEntries(Object.entries(MOVES).map(([key, keys]) => { const q = curve(keys, at); return [key, q.length > 1 ? q : q[0]]; }))));
  }
  return drawings.get(at);
}
const hug = (t) => smooth(clamp((t - 2.62) / 0.65)) * (1 - smooth(clamp((t - 3.75) / 0.34)));
const rush = (t) => clamp((Math.abs(curve(MOVES.up, t)[0] - curve(MOVES.up, t - 0.04)[0]) - 0.07) / 0.1);

function edge(g) {
  g.beginPath();
  g.moveTo(626, -100);
  g.lineTo(247, 560);
  g.lineTo(3000, 560);
  g.lineTo(3000, -100);
  g.closePath();
  g.clip();
}

export function createScene(ctx, { v, name }) {
  const main = ctx.canvas;
  const tints = { [BLUE]: tinted(v, BLUE), [PINK]: tinted(v, PINK) };
  const names = Object.fromEntries([BLUE, PINK, ...WORDS.map((w) => w.color)].map((c) => [c, tinted(name, c)]));
  let W = 1;
  let H = 1;
  let S = 1;
  let w0;
  let h0;
  let y0;
  let layer;
  let top;
  let veil;
  let back;
  let glow;
  let halo;
  let near = 0;

  const clear = (s) => { s.g.setTransform(1, 0, 0, 1, 0, 0); s.g.globalAlpha = 1; s.g.globalCompositeOperation = 'source-over'; s.g.clearRect(0, 0, W, H); };

  function resize(w, h, dpr = 1) {
    W = Math.max(1, Math.round(w * dpr));
    H = Math.max(1, Math.round(h * dpr));
    if (main.width !== W || main.height !== H) { main.width = W; main.height = H; }
    S = W / WIDE;
    [w0, h0] = [1280 * S, 670 * S];
    y0 = Math.round((H - h0) / 2);
    [layer, top, veil] = [0, 0, 0].map(() => sheet(W, H));
    back = sheet(W, H);
    back.g.save();
    back.g.translate(W / 2, y0 + h0 * 0.44);
    back.g.scale(w0 * 0.62, h0 * 0.92);
    const fill = back.g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (let i = 0; i <= 16; i++) fill.addColorStop(i / 16, `rgba(39, 10, 76, ${smooth(1 - i / 16)})`);
    back.g.fillStyle = fill;
    back.g.fillRect(-2, -2, 4, 4);
    back.g.restore();
    glow = sheet(W, H);
    halo = sheet(W, H);
    clear(layer);
    camera(layer.g, 3.5);
    drawWord(layer.g, WORDS[0], 3.5, WORDS[0].color);
    clear(top);
    camera(top.g, 3.5);
    fillKoala(top.g, drawing(STILL), '#ffffff');
    const z = S * 0.68;
    for (const [to, from, list] of [[glow, layer, [[7, 0.42], [26, 0.42], [70, 0.3]]], [halo, top, [[5, 0.3], [16, 0.34]]]]) for (const [r, a] of list) { to.g.filter = `blur(${r * z}px)`; to.g.globalAlpha = a; to.g.drawImage(from.c, 0, 0); }
  }

  function camera(g, t, dx = 0, skew = 0) {
    const q = line(SHOT, beat(t));
    const hit = t >= 3.08 && t < 3.15 ? (t < 3.115 ? 1.018 : 1.006) : 1;
    const z = mix(0.9 * (1 + 0.01 * clamp(t)) * (1 + 0.07 * near), 0.68, q) * hit * S;
    g.setTransform(1, 0, skew, 1, dx - skew * (y0 + h0 * 0.42), 0);
    g.translate(W / 2, H / 2 + mix(-24, 0, q) * S);
    g.scale(z, z);
    g.translate(-mix(318, 681, q), -mix(286, 258, q));
  }

  function drawWord(g, word, t, color) {
    const n = word.at.length;
    for (let i = 0; i < n; i++) {
      const r = line(word.slide, t - (n - 1 - i) * 0.004);
      if (r < 1) g.drawImage(names[color], (word.at[i] - 3 - NAME[0]) * 2, (word.y - NAME[1]) * 2, (word.w[i] + 6) * 2, word.h * 2, word.at[i] - 3 - r * word.far, word.y, word.w[i] + 6, word.h);
    }
  }

  function drawName(g, t, color) {
    if (t <= 2.75) return;
    g.save();
    edge(g);
    for (const word of WORDS) drawWord(g, word, t, color || word.color);
    if (t >= 3.15) g.drawImage(names[color || '#ffffff'], (MARK[0] - NAME[0]) * 2, (MARK[1] - NAME[1]) * 2, MARK[2] * 2, MARK[3] * 2, ...MARK);
    g.restore();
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
      g.drawImage(image, 0, 0, W, y0, 0, 0, W, y0);
      g.drawImage(image, 0, y0 + h0, W, H - y0 - h0, 0, y0 + h0, W, H - y0 - h0);
      for (const [y, h] of bands(rnd, lo, hi, y0, y0 + h0)) {
        const side = rnd() < 0.5 ? -1 : 1;
        const far = mix(0.18, 1, rnd()) * 330 * amount * S;
        const x = rnd() < 0.86 ? Math.round(side * far) : 0;
        g.drawImage(image, 0, y, W, h, x, y, W, h);
      }
    }
    g.globalAlpha = 1;
  }

  function ghost(g, t, amount, alpha, withV, koala, skew = 0, named = false) {
    for (const [color, side] of TINTS) {
      clear(veil);
      camera(veil.g, t, side * amount * 400 * S, side * skew);
      if (withV) drawV(veil.g, tints[color]);
      if (named) drawName(veil.g, beat(t), color);
      if (koala) fillKoala(veil.g, koala, color);
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = alpha;
      g.drawImage(veil.c, 0, 0);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  function shade(g, t, alpha, paint) {
    clear(veil);
    camera(veil.g, t);
    paint(veil.g);
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = alpha;
    g.drawImage(veil.c, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  function flat(image, alpha) {
    top.g.setTransform(1, 0, 0, 1, 0, 0);
    top.g.globalAlpha = alpha;
    top.g.drawImage(image, 0, 0);
    top.g.globalAlpha = 1;
  }

  function streaks(g, t) {
    STREAKS.forEach(([from, count], i) => {
      if (t < from || t >= from + 0.13) return;
      const n = Math.min(2, Math.floor((t - from) / 0.045));
      const rnd = random(300 + i);
      for (let k = 0; k < count; k++) {
        const y = y0 + mix(0.04, 0.95, rnd()) * h0;
        const h = (rnd() < 0.6 ? mix(2, 5, rnd()) : mix(10, 30, rnd())) * S;
        const x = (rnd() < 0.5 ? -1 : 1) * mix(0.15, 0.6, rnd()) * [1, -0.6, 0.35][n] * w0 + (W - w0) / 2;
        const fill = g.createLinearGradient(x, 0, x + w0, 0);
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

  function scene(g, live, e) {
    const t = world(live);
    near = hug(live);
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
    const koala = t < KOALA_AT ? null : drawing(live);
    const fast = koala && live < HUG[0] ? rush(live) : 0;
    const now = beat(t);
    const lit = LIT.reduce((a, [at, b]) => (t >= at ? b : a), 0);
    if (vg.alpha && vg.ghost) ghost(g, t, vg.ghost, 0.85, true, null, ((vg.i % 3) - 1) * 0.1);
    if (koala) {
      if (kg.alpha && kg.ghost) ghost(g, t, kg.ghost, 0.9, false, koala);
      if (all.ghost && all.alpha) ghost(g, t, all.ghost, 0.85 * all.alpha, true, koala, 0, true);
      else if (fast) for (const [color, back] of [[BLUE, 0.075], [PINK, 0.04]]) shade(g, t, 0.8 * fast, (c) => fillKoala(c, drawing(live - back), color));
      if (t > 2.75 && t < 3.08) for (const [color, back] of [[BLUE, 1.6], [PINK, 0.8]]) shade(g, t, 0.85, (c) => drawName(c, now - back / CLOCK, color));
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
    if (lit) flat(glow.c, lit);
    place(0, 0, 1, (c) => drawName(c, now));
    if (koala) place(500 + kg.i, kg.slices, koala.p.busy > 0.004 ? kg.alpha * clamp(koala.p.busy * 6) : 0, (c) => drawFar(c, koala));
    place(100 + vg.i, vg.slices, vg.alpha, (c) => drawV(c, v));
    if (lit) flat(halo.c, lit);
    if (koala) place(500 + kg.i, kg.slices, kg.alpha, (c) => drawKoala(c, koala));
    if (all.alpha) blit(g, top.c, 800 + all.i, all.slices, all.alpha, 8, 46);

  }

  function draw(ms, leaving = 0) {
    const t = Math.min(ms, LENGTH - 1) / 1000;
    const e = Math.max(0, leaving / 1000);
    scene(ctx, t, e);
  }

  return { resize, draw };
}
