if (new URLSearchParams(location.search).get('intro') === 'full' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('has-intro');
  try { window.introWorker = new Worker('js/intro-worker.js', { type: 'module' }); } catch {}
}
