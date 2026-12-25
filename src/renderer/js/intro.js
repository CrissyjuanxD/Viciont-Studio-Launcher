import { scramble } from './fx.js';

const LENGTH = 3000;
const NAME_AT = 1500;
const OUT = 900;
const OUT_FAST = 480;
const VOLUME = 0.4;
const LOGO = 'img/emblem.webp';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const side = () => (Math.random() > 0.5 ? 1 : -1);

function player(on) {
  if (!on) return { ready: Promise.resolve(), play() {}, fade() {}, close() {} };
  let ctx = null;
  let master = null;
  const sounds = {};
  const load = async (name) => {
    const r = await fetch(`audio/${name}.ogg`);
    sounds[name] = await ctx.decodeAudioData(await r.arrayBuffer());
  };
  let ready;
  try {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = VOLUME;
    master.connect(ctx.destination);
    ready = Promise.all([load('intro'), load('intro-out')]).catch(() => {});
  } catch { ready = Promise.resolve(); }
  let current = null;
  const fade = (secs) => {
    if (!current) return;
    const { gain, source } = current;
    current = null;
    gain.gain.setTargetAtTime(0, ctx.currentTime, secs / 3);
    source.stop(ctx.currentTime + secs * 1.6);
  };
  return {
    ready,
    play(name) {
      if (!sounds[name]) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = sounds[name];
      source.connect(gain).connect(master);
      source.start();
      current = { gain, source };
    },
    fade,
    close() { ctx?.close().catch(() => {}); },
  };
}

function markup() {
  const slices = Array.from({ length: 12 }, (_, i) => {
    const vars = [0, 1, 2, 3, 4].map((n) => `--x${n}:${(side() * rand(n === 3 ? 6 : 16, n === 3 ? 18 : 74)).toFixed(0)}%`).join(';');
    return `<i class="intro__slice" style="--i:${i};${vars};--o:${(side() * rand(60, 220)).toFixed(0)}%"></i>`;
  }).join('');
  const cuts = Array.from({ length: 11 }, (_, i) => `<i class="intro__cut" style="--i:${i};--to:${i % 2 ? 103 : -103}%;--d:${(rand(0, 190)).toFixed(0)}ms"></i>`).join('');
  const bars = Array.from({ length: 9 }, () => `<i class="intro__tear" style="top:${rand(2, 94).toFixed(1)}%;height:${rand(0.6, 7).toFixed(1)}%;--x:${(side() * rand(12, 60)).toFixed(0)}%;--at:${[420, 620, 860, 1080, 1290, 1450][(Math.random() * 6) | 0]}ms"></i>`).join('');
  return `
    <div class="intro">
      <div class="intro__cuts">${cuts}</div>
      <div class="intro__glow"></div>
      <div class="intro__noise"></div>
      <div class="intro__beam"></div>
      <div class="intro__stage">
        <div class="intro__mark">
          <i class="intro__ring"></i><i class="intro__ring intro__ring--b"></i>
          <div class="intro__logo">
            <i class="intro__ghost intro__ghost--a"></i>
            <i class="intro__ghost intro__ghost--b"></i>
            ${slices}
          </div>
        </div>
        <p class="intro__name" data-text="VICIONT STUDIOS"><span></span></p>
        <p class="intro__sub mono">LAUNCHER</p>
        <div class="intro__bar"><span></span></div>
      </div>
      <div class="intro__tears">${bars}</div>
      <div class="intro__lines"></div>
      <div class="intro__flash"></div>
      <button class="intro__skip" type="button"><kbd>Enter</kbd>Saltar</button>
    </div>`;
}

export function playIntro(el) {
  const html = document.documentElement;
  const audio = player(new URLSearchParams(location.search).get('sound') === '1');
  el.innerHTML = markup();
  const root = el.firstElementChild;
  const logo = new Image();
  logo.src = LOGO;

  let skipped = false;
  let muted = false;
  let started = false;
  let release;
  const ended = new Promise((r) => { release = r; });

  const start = async () => {
    await Promise.race([Promise.all([logo.decode().catch(() => {}), audio.ready, document.fonts.load("40px 'Bebas Neue'").catch(() => {})]), wait(700)]);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    started = true;
    if (skipped) { release(); return; }
    root.classList.add('is-on');
    audio.play('intro');
    const name = root.querySelector('.intro__name');
    setTimeout(() => {
      name.classList.add('on');
      scramble(name.firstElementChild, name.dataset.text, { duration: 620 });
    }, NAME_AT);
    setTimeout(release, LENGTH);
  };
  start();

  const skip = () => {
    if (skipped) return;
    skipped = true;
    root.classList.add('is-skipped');
    audio.fade(0.18);
    if (started) release();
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
    cut() { muted = true; skip(); },
    async done() {
      await ended;
      window.removeEventListener('keydown', onKey, true);
      const time = skipped ? OUT_FAST : OUT;
      root.classList.add('is-out');
      html.classList.add('is-entering');
      if (!skipped && !muted) audio.play('intro-out');
      setTimeout(() => {
        el.remove();
        html.classList.remove('has-intro', 'is-entering');
      }, time);
      setTimeout(() => audio.close(), 2600);
    },
  };
}
