import { LENGTH, OUT } from './intro-scene.js';

const FAST = 1.8;
const VOLUME = 0.45;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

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
  const audio = player(new URLSearchParams(location.search).get('sound') === '1');
  el.innerHTML = '<div class="intro"><canvas class="intro__scene"></canvas><button class="intro__skip" type="button"><kbd>Enter</kbd>Saltar</button></div>';
  const root = el.firstElementChild;
  const scene = stage(root.firstElementChild);

  let skipped = false;
  let playing = false;
  let release;
  const ended = new Promise((r) => { release = r; });

  const start = async () => {
    const [ok] = await Promise.all([Promise.race([scene.ready, wait(2500).then(() => false)]), Promise.race([audio.ready, wait(900)])]);
    if (!ok || skipped) { release(); return; }
    playing = true;
    root.classList.add('is-on');
    scene.send({ type: 'start' });
    audio.play('intro');
    setTimeout(release, LENGTH);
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
      if (playing) scene.send({ type: 'leave', speed: skipped ? FAST : 1 });
      root.classList.add('is-out');
      root.classList.toggle('is-plain', !playing);
      if (playing && !skipped) audio.play('intro-out');
      setTimeout(() => {
        el.remove();
        scene.close();
        html.classList.remove('has-intro');
      }, playing ? OUT / (skipped ? FAST : 1) : 260);
      setTimeout(() => audio.close(), 2600);
    },
  };
}
