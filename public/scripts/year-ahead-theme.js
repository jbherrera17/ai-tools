(() => {
  const preferred = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  let saved;
  try { saved = localStorage.getItem('theme'); } catch { /* Storage is optional. */ }
  document.documentElement.dataset.theme = saved === 'light' || saved === 'dark' ? saved : preferred;
})();
