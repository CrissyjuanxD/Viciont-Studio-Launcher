import { createScene } from './intro-scene.js';

const root = new URL('../', import.meta.url);
let scene = null;
let started = 0;
let target = 0;
let last = 0;
let leaving = 0;
let exit = 0;
let frozen = 0;
let speed = 1;

const bitmap = async (name) => createImageBitmap(await (await fetch(new URL(`img/${name}.webp`, root))).blob());

const assets = Promise.all([bitmap('intro-v'), bitmap('intro-name')]);
assets.catch(() => {});

const local = (at) => at - performance.timeOrigin;

function frame() {
  const now = performance.now();
  const pull = (now - last) * 0.4;
  last = now;
  started += Math.max(-pull, Math.min(pull, target - started));
  if (exit && !leaving && now >= exit) {
    leaving = exit;
    frozen = Math.max(0, leaving - started);
  }
  if (leaving) scene.draw(frozen, (now - leaving) * speed);
  else scene.draw(Math.max(0, now - started));
  requestAnimationFrame(frame);
}

self.onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      const [v, name] = await assets;
      scene = createScene(data.canvas.getContext('2d'), { v, name });
      scene.resize(data.w, data.h, data.dpr);
      scene.draw(0);
      postMessage('ready');
    } catch (e) {
      postMessage('failed');
    }
  } else if (data.type === 'start') {
    started = local(data.at);
    target = started;
    last = performance.now();
    frame();
  } else if (data.type === 'sync') {
    target = local(data.at);
  } else if (data.type === 'resize') {
    scene?.resize(data.w, data.h, data.dpr);
  } else if (data.type === 'leave' && scene) {
    exit = local(data.at);
    speed = data.speed;
  }
};
