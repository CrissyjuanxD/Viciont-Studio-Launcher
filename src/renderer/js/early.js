if (new URLSearchParams(location.search).get('intro') === 'full' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('has-intro');
  const video = document.createElement('video');
  Object.assign(video, { className: 'intro__video', src: 'video/intro.mp4', preload: 'auto', playsInline: true, volume: 0.45, muted: new URLSearchParams(location.search).get('sound') !== '1' });
  window.introVideo = video;
  document.addEventListener('readystatechange', () => {
    document.getElementById('boot').append(video);
    video.play().catch(() => {});
  }, { once: true });
}
