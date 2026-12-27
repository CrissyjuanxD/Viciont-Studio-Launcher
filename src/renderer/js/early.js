if (new URLSearchParams(location.search).get('intro') === 'full' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('has-intro');
  if (new URLSearchParams(location.search).get('sound') === '1') {
    try {
      const ctx = new AudioContext();
      const load = async (name) => ctx.decodeAudioData(await (await fetch(`audio/${name}.ogg`)).arrayBuffer());
      window.introAudio = { ctx, sounds: Promise.all([load('intro'), load('intro-out')]) };
      window.introAudio.sounds.catch(() => {});
    } catch {}
  }
  try { window.introWorker = new Worker('js/intro-worker.js', { type: 'module' }); } catch {}
}
