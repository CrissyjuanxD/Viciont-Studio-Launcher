const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const [ffmpeg, frames = '283'] = process.argv.slice(2).filter((a) => !a.startsWith('--') && path.resolve(a) !== __filename);
const [W, H, FPS] = [2560, 1440, 60];
const OUT = path.join(__dirname, '..', '..', 'src', 'renderer', 'video', 'intro.mp4');
const TYPES = { '.js': 'text/javascript', '.webp': 'image/webp' };
const PAGE = `<!doctype html><script type="module">
import { createScene, LENGTH } from './scene.js';
const image = async (name) => createImageBitmap(await (await fetch(name + '.webp')).blob());
window.run = async (count) => {
  const ctx = new OffscreenCanvas(${W}, ${H}).getContext('2d', { willReadFrequently: true });
  const scene = createScene(ctx, { v: await image('v'), name: await image('name') });
  scene.resize(${W}, ${H}, 1);
  for (let i = 0; i < count; i++) {
    const ms = i * 1000 / ${FPS};
    scene.draw(Math.min(ms, LENGTH), Math.max(0, ms - LENGTH));
    await fetch('/frame', { method: 'POST', body: ctx.getImageData(0, 0, ${W}, ${H}).data });
  }
};
window.dispatchEvent(new Event('ready-to-run'));
window.loaded = true;
</script>`;

if (!ffmpeg) {
  console.log('Uso: electron scripts/intro/render.js <ruta de ffmpeg>');
  app.exit(1);
}

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'vsl-intro-')));
app.commandLine.appendSwitch('force-color-profile', 'srgb');

const encoder = spawn(ffmpeg, [
  '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-', '-i', path.join(__dirname, 'sound.flac'),
  '-vf', 'scale=1600:900:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv444p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-refs', '1', '-bf', '0', '-x264-params', 'aq-mode=3',
  '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', OUT,
], { stdio: ['pipe', 'inherit', 'inherit'], windowsHide: true });

const server = http.createServer((req, res) => {
  if (req.method === 'POST') {
    req.pipe(encoder.stdin, { end: false });
    req.on('end', () => res.end());
    return;
  }
  const name = path.basename(new URL(req.url, 'http://x').pathname);
  if (!name) {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(PAGE);
    return;
  }
  fs.readFile(path.join(__dirname, name), (e, body) => {
    res.writeHead(e ? 404 : 200, { 'Content-Type': TYPES[path.extname(name)] || 'text/plain' });
    res.end(body);
  });
});

app.whenReady().then(() => server.listen(0, '127.0.0.1', async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  await win.loadURL(`http://127.0.0.1:${server.address().port}/`);
  await win.webContents.executeJavaScript(`new Promise((r) => (window.loaded ? r() : window.addEventListener('ready-to-run', r, { once: true }))).then(() => run(${Number(frames)}))`);
  encoder.on('close', (code) => app.exit(code));
  encoder.stdin.end();
}));
