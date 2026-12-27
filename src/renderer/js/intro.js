const LENGTH = 5.15;
const OUT = 800;
const FAST = 1.8;
const LATEST = 4000;
const TINTS = [['#5b3dff', -1], ['#ff2bd6', 1]];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, p) => a + (b - a) * p;
const smooth = (p) => p * p * (3 - 2 * p);
const sheet = (w, h) => new OffscreenCanvas(w, h).getContext('2d');

function random(seed) {
  let a = Math.imul(seed + 1, 0x9e3779b1);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function split(rnd, lo, hi, H, S) {
  const list = [];
  for (let y = 0; y < H;) {
    const h = Math.max(1, Math.round(Math.exp(mix(Math.log(lo), Math.log(hi), rnd())) * S));
    list.push([y, Math.min(h, H - y)]);
    y += h;
  }
  return list;
}

function freeze(paint, W, H, S) {
  const still = sheet(W, H);
  paint(still);
  const ghosts = TINTS.map(([color, side]) => {
    const g = sheet(W, H);
    g.drawImage(still.canvas, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = color;
    g.fillRect(0, 0, W, H);
    return [g.canvas, side];
  });
  const out = sheet(W, H);
  return (e) => {
    const push = clamp(e / 0.55) ** 3;
    const alpha = 1 - smooth(clamp((e - 0.12) / 0.36));
    out.globalCompositeOperation = 'source-over';
    out.globalAlpha = 1;
    out.fillStyle = '#05010a';
    out.fillRect(0, 0, W, H);
    out.globalCompositeOperation = 'screen';
    out.globalAlpha = 0.85 * alpha;
    for (const [ghost, side] of ghosts) out.drawImage(ghost, side * (0.05 + 0.75 * push) * 400 * S, 0);
    out.globalCompositeOperation = 'lighten';
    out.globalAlpha = alpha;
    const rnd = random(890 + Math.floor(e * 18));
    for (const [y, h] of split(rnd, 8, 46, H, S)) {
      const side = rnd() < 0.5 ? -1 : 1;
      const far = mix(0.18, 1, rnd()) * 330 * (0.1 + 0.95 * push) * S;
      const x = rnd() < 0.86 ? Math.round(side * far) : 0;
      out.drawImage(still.canvas, 0, y, W, h, x, y, W, h);
    }
    return out.canvas;
  };
}

function strips(root, video, still) {
  const box = root.getBoundingClientRect();
  const at = video.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const [W, H] = [Math.round(box.width * dpr), Math.round(box.height * dpr)];
  const S = Math.min(W / 1280, H / 670);
  const canvas = Object.assign(document.createElement('canvas'), { className: 'intro__strips', width: W, height: H });
  const ctx = canvas.getContext('2d');
  const k = video.videoWidth / at.width / dpr;
  const [x0, y0] = [(box.left - at.left) * dpr, (box.top - at.top) * dpr];
  const edge = ctx.createLinearGradient(0, 0, W, 0);
  edge.addColorStop(0, '#a855f7');
  edge.addColorStop(1, '#ec4899');
  const line = Math.max(1, Math.round(S));
  const rnd = random(77);
  const moves = split(rnd, 16, 92, H, S).map(([y, h]) => [y, h, 0.13 + rnd() * 0.2, rnd() < 0.5 ? 1 : -1]);
  const glitch = still ? freeze((g) => g.drawImage(video, x0 * k, y0 * k, W * k, H * k, 0, 0, W, H), W, H, S) : null;
  const draw = (e) => {
    const frame = glitch?.(e);
    ctx.clearRect(0, 0, W, H);
    for (const [y, h, from, side] of moves) {
      const p = clamp((e - from) / 0.42);
      const q = p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
      const x = Math.round(W * q) * side;
      if (Math.abs(x) >= W) continue;
      if (frame) ctx.drawImage(frame, 0, y, W, h, x, y, W, h);
      else {
        ctx.fillStyle = '#05010a';
        ctx.fillRect(x, y, W, h);
        ctx.drawImage(video, x0 * k, (y0 + y) * k, W * k, h * k, x, y, W, h);
      }
      if (q > 0) {
        ctx.fillStyle = edge;
        ctx.fillRect(x, y + h - line, W, line);
      }
    }
  };
  return { canvas, draw };
}

export function playIntro(el) {
  const html = document.documentElement;
  const video = window.introVideo;
  const root = document.createElement('div');
  root.className = 'intro';
  root.innerHTML = '<div class="fx-noise"></div><button class="intro__skip" type="button"><kbd>Enter</kbd>Saltar</button>';
  root.prepend(video);
  el.replaceChildren(root);

  let skipped = false;
  let failed = false;
  let wanted = false;
  let release;
  const ended = new Promise((r) => { release = r; });
  const running = () => video.currentTime > 0;

  const t0 = performance.now();
  const watch = () => {
    if (skipped || failed) return;
    if (!running() && (video.error || performance.now() - t0 > LATEST)) {
      failed = true;
      release();
      return;
    }
    root.classList.toggle('is-on', running());
    const left = (LENGTH - video.currentTime) * 1000;
    if (left <= 0) {
      if (!wanted) video.pause();
      release();
      return;
    }
    setTimeout(watch, Math.max(8, Math.min(left - 30, 100)));
  };
  watch();

  const hush = async () => {
    const from = video.volume;
    for (let i = 5; i >= 0; i--) {
      video.volume = from * i / 6;
      await wait(30);
    }
    video.pause();
  };
  const forget = () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
    window.introVideo = null;
  };
  const skip = () => {
    if (skipped) return;
    skipped = true;
    release();
  };
  const onKey = (e) => {
    if (e.key !== 'Enter' || e.repeat || document.querySelector('.modal, .updating')) return;
    e.preventDefault();
    e.stopPropagation();
    skip();
  };
  window.addEventListener('keydown', onKey, true);
  root.querySelector('.intro__skip').addEventListener('click', skip);

  return {
    covers: true,
    cut: skip,
    async done() {
      wanted = true;
      await ended;
      window.removeEventListener('keydown', onKey, true);
      const shown = running() && !failed;
      const pace = skipped ? FAST : 1;
      let over = false;
      const end = () => {
        if (over) return;
        over = true;
        document.body.append(video);
        el.remove();
        html.classList.remove('has-intro');
        if (shown && !skipped) setTimeout(forget, 1200);
        else forget();
      };
      if (!shown) {
        root.classList.add('is-out', 'is-plain');
        setTimeout(end, 260);
        return;
      }
      if (skipped) hush();
      else if (video.paused) video.play().catch(() => {});
      const { canvas, draw } = strips(root, video, skipped);
      const start = performance.now() - (skipped ? 0 : Math.max(0, video.currentTime - LENGTH) * 1000);
      const frame = () => {
        const e = (performance.now() - start) * pace;
        if (e >= OUT) { end(); return; }
        draw(e / 1000);
        requestAnimationFrame(frame);
      };
      draw(0);
      root.append(canvas);
      root.classList.add('is-out');
      requestAnimationFrame(frame);
      setTimeout(end, OUT / pace + 500);
    },
  };
}
