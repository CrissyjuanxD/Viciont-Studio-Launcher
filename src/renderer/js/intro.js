import { LENGTH, OUT } from './intro-scene.js';

const FAST = 1.8;
const VOLUME = 0.45;
const SCREEN = 25;
const SLACK = 15;
const REACH = 300;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = () => performance.timeOrigin + performance.now();

function player(early) {
  if (!early) return { ready: Promise.resolve(), soon: clock, heard: () => null, play() {}, fade() {}, close() {} };
  const { ctx } = early;
  const master = ctx.createGain();
  master.gain.value = VOLUME;
  master.connect(ctx.destination);
  let awake = false;
  let turn = 0;
  let current = null;
  let sounds = {};
  const origin = () => {
    const { contextTime, performanceTime } = ctx.getOutputTimestamp();
    return performance.timeOrigin + performanceTime - contextTime * 1000;
  };
  const wake = async () => {
    while (ctx.state !== 'closed' && !(ctx.getOutputTimestamp().contextTime > 0.05)) await wait(10);
    awake = ctx.state === 'running';
  };
  const ready = Promise.all([early.sounds, wake()]).then(([[intro, out]]) => { sounds = { intro, 'intro-out': out }; }).catch(() => {});
  const fade = (secs) => {
    turn++;
    if (!current) return;
    const { gain, source } = current;
    current = null;
    gain.gain.setTargetAtTime(0, ctx.currentTime, secs / 3);
    source.stop(ctx.currentTime + secs * 1.6);
  };
  return {
    ready,
    soon: () => (awake ? Math.max(clock(), origin() + (ctx.currentTime + 0.03) * 1000) : clock()),
    heard: () => (current ? origin() + current.at * 1000 : null),
    async play(name, when) {
      const mine = ++turn;
      await ready;
      if (mine !== turn || !awake || !sounds[name]) return;
      const at = (when - origin()) / 1000;
      const now = ctx.currentTime + 0.01;
      const late = now - at;
      if (late >= sounds[name].duration) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = sounds[name];
      source.connect(gain).connect(master);
      if (late > 0.02) {
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(1, now + 0.08);
      }
      source.start(Math.max(at, now), Math.max(0, late));
      current = { gain, source, at };
    },
    fade,
    close() { ctx.close().catch(() => {}); },
  };
}

function stage(canvas) {
  let worker = null;
  const size = () => ({ w: canvas.clientWidth, h: canvas.clientHeight, dpr: window.devicePixelRatio || 1 });
  const send = (msg, transfer) => worker?.postMessage(msg, transfer || []);
  const onResize = () => send({ type: 'resize', ...size() });
  const ready = new Promise((resolve) => {
    try {
      worker = window.introWorker;
      worker.onmessage = (e) => resolve(e.data === 'ready');
      worker.onerror = () => resolve(false);
      const canvasOut = canvas.transferControlToOffscreen();
      send({ type: 'init', canvas: canvasOut, ...size() }, [canvasOut]);
    } catch { resolve(false); }
  });
  window.addEventListener('resize', onResize);
  return {
    ready,
    send,
    close() { window.removeEventListener('resize', onResize); worker?.terminate(); },
  };
}

export function playIntro(el) {
  const html = document.documentElement;
  const audio = player(window.introAudio);
  el.innerHTML = '<div class="intro"><canvas class="intro__scene"></canvas><button class="intro__skip" type="button"><kbd>Enter</kbd>Saltar</button></div>';
  const root = el.firstElementChild;
  const scene = stage(root.firstElementChild);

  let skipped = false;
  let playing = false;
  let zero = 0;
  let first = 0;
  let release;
  const ended = new Promise((r) => { release = r; });

  const follow = () => {
    if (skipped) return;
    const real = audio.heard();
    if (real && Math.abs(real - SCREEN - zero) > SLACK && Math.abs(real - SCREEN - first) < REACH) {
      zero = real - SCREEN;
      scene.send({ type: 'sync', at: zero });
    }
    const left = zero + LENGTH - 40 - audio.soon();
    if (left <= 0) release();
    else setTimeout(follow, Math.min(left, 150));
  };

  const start = async () => {
    const ok = await Promise.race([scene.ready, wait(2500).then(() => false)]);
    if (ok) await Promise.race([audio.ready, wait(1200)]);
    if (!ok || skipped) { release(); return; }
    playing = true;
    root.classList.add('is-on');
    zero = audio.soon();
    first = zero;
    scene.send({ type: 'start', at: zero });
    audio.play('intro', zero + SCREEN);
    follow();
  };
  start();

  const skip = () => {
    if (skipped) return;
    skipped = true;
    audio.fade(0.18);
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
      await ended;
      window.removeEventListener('keydown', onKey, true);
      const pace = skipped ? FAST : 1;
      const at = playing && !skipped ? Math.max(zero + LENGTH, audio.soon() - SCREEN) : clock();
      if (playing) scene.send({ type: 'leave', at, speed: pace });
      if (playing && !skipped) {
        audio.play('intro-out', at + SCREEN);
        await wait(at - clock());
      }
      root.classList.add('is-out');
      root.classList.toggle('is-plain', !playing);
      setTimeout(() => {
        el.remove();
        scene.close();
        html.classList.remove('has-intro');
      }, playing ? OUT / pace : 260);
      setTimeout(() => audio.close(), 2600);
    },
  };
}
