import { createScene } from './intro-scene.js';

const root = new URL('../', import.meta.url);
let scene = null;
let started = 0;
let leaving = 0;
let frozen = 0;
let speed = 1;

const bitmap = async (name) => createImageBitmap(await (await fetch(new URL(`img/${name}.webp`, root))).blob());

async function font(name, file) {
  const face = new FontFace(name, `url(${new URL(`fonts/${file}.woff2`, root)})`);
  self.fonts.add(await face.load());
}

const assets = Promise.all([bitmap('intro-v'), font('Bebas Neue', 'bebas-neue-400').catch(() => {}), font('Share Tech Mono', 'share-tech-mono-400').catch(() => {})]);
assets.catch(() => {});

function frame() {
  const now = performance.now();
  if (leaving) scene.draw(frozen, (now - leaving) * speed);
  else scene.draw(now - started);
  requestAnimationFrame(frame);
}

self.onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      const [v] = await assets;
      scene = createScene(data.canvas.getContext('2d'), { v });
      scene.resize(data.w, data.h, data.dpr);
      scene.draw(0);
      postMessage('ready');
    } catch (e) {
      postMessage('failed');
    }
  } else if (data.type === 'start') {
    started = performance.now();
    frame();
  } else if (data.type === 'resize') {
    scene?.resize(data.w, data.h, data.dpr);
  } else if (data.type === 'leave' && scene) {
    leaving = performance.now();
    frozen = started ? leaving - started : 0;
    speed = data.speed;
  }
};
