if (new URLSearchParams(location.search).get('intro') === 'full' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('has-intro');
}
